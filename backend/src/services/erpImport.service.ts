import crypto from 'crypto';
import { In } from 'typeorm';
import * as XLSX from 'xlsx';
import { AppDataSource } from '../config/data-source';
import { Brand, ProductModel, ProductSku } from '../entities';
import { AppError } from '../middlewares/errorHandler.middleware';

export interface ParsedErpRow {
  brandCode: string;
  brandName: string;
  skuCode: string;
  erpDescription: string;
  unitMeasure: string | null;
}

export interface ParsedErpWorkbookResult {
  totalRowsRead: number;
  deduplicatedRows: ParsedErpRow[];
  skippedRows: number;
}

export interface ErpImportSummaryDto {
  totalRowsRead: number;
  deduplicatedRows: number;
  skippedRows: number;
  brandsProcessed: number;
  modelsUpserted: number;
  skusUpserted: number;
}

const CHUNK_SIZE = 500;

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

function buildShortName(erpDescription: string): string {
  return erpDescription.trim().slice(0, 150);
}

function buildQrSlug(brandCode: string, erpDescription: string): string {
  const baseSlug = `${brandCode}-${erpDescription}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);

  const hash = crypto
    .createHash('sha1')
    .update(`${brandCode}::${erpDescription}`)
    .digest('hex')
    .slice(0, 8);

  return `${baseSlug || 'modelo'}-${hash}`;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Parses an ERP .xlsx/.xls buffer: skips the first 3 report rows, reads header on row 4,
 * and deduplicates (Marca, Descrição, Produto) in memory.
 */
export function parseErpWorkbook(buffer: Buffer): ParsedErpWorkbookResult {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new AppError(400, 'EMPTY_WORKBOOK', 'The uploaded spreadsheet has no sheets');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawRows.length < 4) {
    throw new AppError(
      400,
      'INVALID_ERP_TEMPLATE',
      'Spreadsheet must have at least 4 rows (3 header/title rows + column headers on row 4)',
    );
  }

  const headerRow = rawRows[3].map(normalizeHeader);
  const brandIdx = headerRow.findIndex((h) => h === 'MARCA');
  const skuIdx = headerRow.findIndex((h) => h === 'PRODUTO' || h === 'SKU');
  const descIdx = headerRow.findIndex((h) => h === 'DESCRICAO');
  const unitIdx = headerRow.findIndex((h) => h === 'UND' || h === 'UNIDADE');

  if (brandIdx === -1 || skuIdx === -1 || descIdx === -1) {
    throw new AppError(
      400,
      'INVALID_ERP_HEADERS',
      'Row 4 must contain columns: Marca, Produto, Descrição (and optional Und)',
    );
  }

  const dataRows = rawRows.slice(4);
  const seenComposite = new Set<string>();
  const seenSkus = new Set<string>();
  const deduplicatedRows: ParsedErpRow[] = [];
  let skippedRows = 0;

  for (const row of dataRows) {
    const rawBrand = String(row[brandIdx] ?? '').trim();
    const rawSku = String(row[skuIdx] ?? '').trim().toUpperCase();
    const rawDesc = String(row[descIdx] ?? '').trim();
    const rawUnit = unitIdx !== -1 ? String(row[unitIdx] ?? '').trim() : '';

    if (!rawBrand || !rawSku || !rawDesc) {
      skippedRows += 1;
      continue;
    }

    const brandCode = normalizeHeader(rawBrand).replace(/[^A-Z0-9_-]/g, '');
    const compositeKey = `${brandCode}::${rawDesc.toUpperCase()}::${rawSku}`;

    if (seenComposite.has(compositeKey) || seenSkus.has(rawSku)) {
      skippedRows += 1;
      continue;
    }

    seenComposite.add(compositeKey);
    seenSkus.add(rawSku);

    deduplicatedRows.push({
      brandCode,
      brandName: rawBrand,
      skuCode: rawSku,
      erpDescription: rawDesc,
      unitMeasure: rawUnit || null,
    });
  }

  return {
    totalRowsRead: dataRows.length,
    deduplicatedRows,
    skippedRows,
  };
}

/**
 * Imports ERP catalog into PostgreSQL using batched upserts inside a single transaction (no N+1 queries).
 */
export async function importErpCatalog(buffer: Buffer): Promise<ErpImportSummaryDto> {
  const parsed = parseErpWorkbook(buffer);

  if (parsed.deduplicatedRows.length === 0) {
    return {
      totalRowsRead: parsed.totalRowsRead,
      deduplicatedRows: 0,
      skippedRows: parsed.skippedRows,
      brandsProcessed: 0,
      modelsUpserted: 0,
      skusUpserted: 0,
    };
  }

  const brandMap = new Map<string, string>();
  for (const row of parsed.deduplicatedRows) {
    if (!brandMap.has(row.brandCode)) {
      brandMap.set(row.brandCode, row.brandName);
    }
  }

  const summary = await AppDataSource.transaction(async (manager) => {
    const brandRepo = manager.getRepository(Brand);
    const modelRepo = manager.getRepository(ProductModel);

    // 1. Batch upsert Brands
    const brandValues = Array.from(brandMap.entries()).map(([code, name]) => ({
      code,
      name,
      active: true,
    }));
    await brandRepo.upsert(brandValues, ['code']);

    const brandEntities = await brandRepo.find({
      where: { code: In(Array.from(brandMap.keys())) },
    });
    const brandIdByCode = new Map<string, number>(brandEntities.map((b) => [b.code, b.id]));

    // 2. Batch upsert ProductModels
    const uniqueModelMap = new Map<
      string,
      { brandId: number; erpDescription: string; shortName: string; qrSlug: string; active: boolean }
    >();

    for (const row of parsed.deduplicatedRows) {
      const brandId = brandIdByCode.get(row.brandCode);
      if (!brandId) continue;

      const modelKey = `${brandId}::${row.erpDescription}`;
      if (!uniqueModelMap.has(modelKey)) {
        uniqueModelMap.set(modelKey, {
          brandId,
          erpDescription: row.erpDescription,
          shortName: buildShortName(row.erpDescription),
          qrSlug: buildQrSlug(row.brandCode, row.erpDescription),
          active: true,
        });
      }
    }

    const modelValues = Array.from(uniqueModelMap.values());
    for (const chunk of chunkArray(modelValues, CHUNK_SIZE)) {
      await modelRepo.upsert(chunk, ['brandId', 'erpDescription']);
    }

    const modelEntities = await modelRepo.find({
      where: { brandId: In(Array.from(brandIdByCode.values())) },
    });
    const modelIdByKey = new Map<string, number>(
      modelEntities.map((m) => [`${m.brandId}::${m.erpDescription}`, m.id]),
    );

    // 3. Batch upsert ProductSkus (preserving existing combination column)
    const skuValues: Array<{
      modelId: number;
      skuCode: string;
      unitMeasure: string | null;
      active: boolean;
    }> = [];

    for (const row of parsed.deduplicatedRows) {
      const brandId = brandIdByCode.get(row.brandCode);
      if (!brandId) continue;
      const modelId = modelIdByKey.get(`${brandId}::${row.erpDescription}`);
      if (!modelId) continue;

      skuValues.push({
        modelId,
        skuCode: row.skuCode,
        unitMeasure: row.unitMeasure,
        active: true,
      });
    }

    for (const chunk of chunkArray(skuValues, CHUNK_SIZE)) {
      await manager
        .createQueryBuilder()
        .insert()
        .into(ProductSku)
        .values(chunk)
        .orUpdate(['modelId', 'unitMeasure', 'active'], ['skuCode'])
        .execute();
    }

    return {
      brandsProcessed: brandValues.length,
      modelsUpserted: modelValues.length,
      skusUpserted: skuValues.length,
    };
  });

  return {
    totalRowsRead: parsed.totalRowsRead,
    deduplicatedRows: parsed.deduplicatedRows.length,
    skippedRows: parsed.skippedRows,
    brandsProcessed: summary.brandsProcessed,
    modelsUpserted: summary.modelsUpserted,
    skusUpserted: summary.skusUpserted,
  };
}
