import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { env } from '../src/config/env';
import { verifyWebhookSecret } from '../src/middlewares/webhook.middleware';
import { parseErpWorkbook } from '../src/services/erpImport.service';
import {
  saveBase64Attachment,
  sanitizeFileName,
} from '../src/services/storage.service';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

describe('webhook.middleware', () => {
  it('allows valid X-Webhook-Secret and rejects missing/mismatched secrets safely', () => {
    const nextValid = vi.fn();
    const resValid = createMockRes();
    const reqValid = {
      header: (name: string) =>
        name.toLowerCase() === 'x-webhook-secret' ? env.WEBHOOK_SECRET : undefined,
    } as unknown as Request;

    verifyWebhookSecret(reqValid, resValid, nextValid);
    expect(nextValid).toHaveBeenCalledOnce();

    // Different length secret should not throw RangeError
    const nextDiffLen = vi.fn();
    const resDiffLen = createMockRes();
    const reqDiffLen = {
      header: () => 'short',
    } as unknown as Request;

    verifyWebhookSecret(reqDiffLen, resDiffLen, nextDiffLen);
    expect(nextDiffLen).not.toHaveBeenCalled();
    expect(resDiffLen.statusCode).toBe(401);

    // Missing secret
    const nextMissing = vi.fn();
    const resMissing = createMockRes();
    const reqMissing = {
      header: () => undefined,
    } as unknown as Request;

    verifyWebhookSecret(reqMissing, resMissing, nextMissing);
    expect(nextMissing).not.toHaveBeenCalled();
    expect(resMissing.statusCode).toBe(401);
  });
});

describe('storage.service', () => {
  it('sanitizes filenames against path traversal and validates allowed MIME types', async () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('..\\..\\secret\\ficha técnica (1).pdf')).toBe(
      'ficha_tecnica_1_.pdf',
    );

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sic-storage-test-'));
    try {
      const saved = await saveBase64Attachment(
        {
          fileName: '../comunicado.png',
          mimeType: 'image/png',
          contentBase64: Buffer.from('fake-png-bytes').toString('base64'),
          isInline: true,
        },
        tmpDir,
      );

      expect(saved.originalName).toBe('comunicado.png');
      expect(saved.storagePath.startsWith(`${tmpDir}${path.sep}`)).toBe(true);
      expect(saved.sizeBytes).toBe(14);

      await expect(
        saveBase64Attachment(
          {
            fileName: 'malware.exe',
            mimeType: 'application/x-msdownload',
            contentBase64: Buffer.from('mz').toString('base64'),
          },
          tmpDir,
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_ATTACHMENT_MIME' });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('erpImport.service', () => {
  it('skips first 3 rows, reads row 4 headers, and deduplicates (Marca, Descrição, Produto)', () => {
    const rows = [
      ['RELATÓRIO ERP DASS'],
      ['FILIAL SEST'],
      ['Gerado em 03/12/2026'],
      ['Marca', 'Produto', 'Descrição', 'Und'],
      ['FILA', '1455228', 'TENIS FILA VELOCE MASCULINO', 'PAR'],
      ['FILA', '1455228', 'TENIS FILA VELOCE MASCULINO', 'PAR'], // duplicate
      ['NIKE', '9988771', 'NIKE AIR MAX EXCEE', 'PAR'],
      ['', '0000', 'INVALIDO', 'PAR'], // missing brand
    ];

    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'Catalogo');
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const parsed = parseErpWorkbook(buffer);

    expect(parsed.totalRowsRead).toBe(4);
    expect(parsed.deduplicatedRows).toHaveLength(2);
    expect(parsed.skippedRows).toBe(2);
    expect(parsed.deduplicatedRows[0]).toEqual({
      brandCode: 'FILA',
      brandName: 'FILA',
      skuCode: '1455228',
      erpDescription: 'TENIS FILA VELOCE MASCULINO',
      unitMeasure: 'PAR',
    });
  });
});
