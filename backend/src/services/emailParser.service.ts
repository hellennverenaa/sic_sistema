import { CombinationScope } from '../entities/Communication';

export interface ParserFactoryUnit {
  id: number;
  code: string;
  name: string;
  aliases: string[];
}

export interface ParserBrand {
  id: number;
  code: string;
  name: string;
}

export interface ParserProductSku {
  id: number;
  skuCode: string;
  combination: string | null;
  modelId: number;
  brandId: number;
  modelName?: string;
}

export interface EmailParserInput {
  subject: string;
  body: string;
  senderName?: string;
  senderEmail?: string;
  from?: string;
}

export interface EmailParserContext {
  factoryUnits: ParserFactoryUnit[];
  brands: ParserBrand[];
  productSkusByCode?: Map<string, ParserProductSku>;
}

export interface ParsedUnitDispatchTarget {
  factoryUnitId: number;
  unitCode: string;
  effectiveSchedule: string | null;
}

export interface ParsedCommunicationSku {
  skuCode: string;
  combinationLabel: string | null;
  productSkuId: number | null;
  needsCombinationEnrichment: boolean;
}

export interface ParsedCommunicationChange {
  processName: string;
  fromText: string;
  toText: string;
  targetSkuCodes: string[];
  sortOrder: number;
}

export type CommunicationOperation =
  | 'FITILHO'
  | 'SERIGRAFIA'
  | 'DUBLAGEM'
  | 'INTERNO'
  | 'ALTERACAO';

export interface ParsedEmailResult {
  senderName: string;
  senderEmail: string;
  units: ParsedUnitDispatchTarget[];
  brandId: number | null;
  modelId: number | null;
  rawModelName: string | null;
  projectCode: string | null;
  operation: CommunicationOperation | null;
  combinationScope: CombinationScope;
  skus: ParsedCommunicationSku[];
  changes: ParsedCommunicationChange[];
  hasDePara: boolean;
  evaluationMatrix: Record<string, boolean> | null;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWordMatch(haystackNormalized: string, needleRaw: string): boolean {
  const needle = normalizeText(needleRaw).trim();
  if (!needle) return false;
  const regex = new RegExp(`(^|[^A-Z0-9])${escapeRegex(needle)}([^A-Z0-9]|$)`, 'i');
  return regex.test(haystackNormalized);
}

function parseSender(input: EmailParserInput): { senderName: string; senderEmail: string } {
  if (input.senderEmail && input.senderName) {
    return {
      senderName: input.senderName.trim(),
      senderEmail: input.senderEmail.trim().toLowerCase(),
    };
  }

  const fromRaw = (input.from ?? '').trim();
  const angleMatch = fromRaw.match(/^(?:"?([^"<]+)"?\s*)?<([^>\s]+@[^>\s]+)>$/);
  if (angleMatch) {
    const email = angleMatch[2].trim().toLowerCase();
    const name = (input.senderName ?? angleMatch[1] ?? email.split('@')[0]).trim();
    return { senderName: name, senderEmail: email };
  }

  const emailOnlyMatch = fromRaw.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  const email = (input.senderEmail ?? emailOnlyMatch?.[1] ?? 'desconhecido@dass.com.br')
    .trim()
    .toLowerCase();
  const name = (input.senderName ?? (emailOnlyMatch ? email.split('@')[0] : fromRaw) ?? 'Desconhecido').trim();

  return { senderName: name || 'Desconhecido', senderEmail: email };
}

function extractUnitScheduleFromLines(
  lines: string[],
  unit: ParserFactoryUnit,
  generalSchedule: string | null,
): string | null {
  const tokens = [unit.code, unit.name, ...unit.aliases].filter(Boolean);

  for (const line of lines) {
    const normalizedLine = normalizeText(line);
    const matchedToken = tokens.find((token) => {
      const norm = normalizeText(token).trim();
      if (!norm) return false;
      const prefixRegex = new RegExp(`^(?:\\s*[-*•]?\\s*)${escapeRegex(norm)}\\s*[:\\-–]`, 'i');
      return prefixRegex.test(normalizedLine);
    });

    if (matchedToken) {
      const colonIdx = line.search(/[:\-–]/);
      if (colonIdx !== -1) {
        const after = line.slice(colonIdx + 1).trim();
        if (after && /(semana|sem\b|a partir|lote|op\b|imediato|data|\d)/i.test(after)) {
          return after;
        }
      }
    }
  }

  return generalSchedule;
}

function extractUnits(
  subject: string,
  body: string,
  factoryUnits: ParserFactoryUnit[],
): ParsedUnitDispatchTarget[] {
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const subjectNorm = normalizeText(subject);
  const bodyNorm = normalizeText(body);

  let generalSchedule: string | null = null;
  for (const line of lines) {
    const match = line.match(/^(?:vig[eê]ncia|a partir d[aeo]|previs[aã]o|in[ií]cio)\s*[:\-–]\s*(.+)$/i);
    if (match) {
      generalSchedule = match[1].trim();
      break;
    }
  }

  const matchedUnits: ParsedUnitDispatchTarget[] = [];
  const seenUnitIds = new Set<number>();

  for (const unit of factoryUnits) {
    const tokens = [unit.code, unit.name, ...unit.aliases].filter(Boolean);
    const matchesSubject = tokens.some((token) => hasWordMatch(subjectNorm, token));
    const matchesBody = tokens.some((token) => hasWordMatch(bodyNorm, token));

    if ((matchesSubject || matchesBody) && !seenUnitIds.has(unit.id)) {
      seenUnitIds.add(unit.id);
      matchedUnits.push({
        factoryUnitId: unit.id,
        unitCode: unit.code,
        effectiveSchedule: extractUnitScheduleFromLines(lines, unit, generalSchedule),
      });
    }
  }

  return matchedUnits;
}

function extractSkus(
  body: string,
  productSkusByCode?: Map<string, ParserProductSku>,
): {
  skus: ParsedCommunicationSku[];
  resolvedModelId: number | null;
  resolvedBrandId: number | null;
  resolvedModelName: string | null;
} {
  const lines = body.split(/\r?\n/);
  const seenSkuCodes = new Set<string>();
  const skus: ParsedCommunicationSku[] = [];

  let resolvedModelId: number | null = null;
  let resolvedBrandId: number | null = null;
  let resolvedModelName: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Matches "SKU 1455228 - TENIS FILA..." or "SKU: 1455228 - ..." or "1455228 - TENIS..."
    const skuMatch =
      line.match(/^(?:[-*•]\s*)?SKU\s*[:#-]?\s*([A-Z0-9]{5,20})\s*(?:[-–:|]\s*(.+))?$/i) ??
      line.match(/^(?:[-*•]\s*)?(\d{5,12})\s*[-–]\s*(.+)$/);

    if (!skuMatch) continue;

    const skuCode = skuMatch[1].trim().toUpperCase();
    const combinationLabel = skuMatch[2]?.trim() ? skuMatch[2].trim() : null;

    if (seenSkuCodes.has(skuCode)) continue;
    seenSkuCodes.add(skuCode);

    const catalogSku = productSkusByCode?.get(skuCode);
    if (catalogSku) {
      if (resolvedModelId === null) resolvedModelId = catalogSku.modelId;
      if (resolvedBrandId === null) resolvedBrandId = catalogSku.brandId;
      if (resolvedModelName === null && catalogSku.modelName) {
        resolvedModelName = catalogSku.modelName;
      }
    }

    const needsCombinationEnrichment = Boolean(
      catalogSku && (!catalogSku.combination || catalogSku.combination.trim() === '') && combinationLabel,
    );

    skus.push({
      skuCode,
      combinationLabel,
      productSkuId: catalogSku?.id ?? null,
      needsCombinationEnrichment,
    });
  }

  return { skus, resolvedModelId, resolvedBrandId, resolvedModelName };
}

function resolveBrandFallback(subject: string, body: string, brands: ParserBrand[]): number | null {
  const subjectNorm = normalizeText(subject);
  for (const brand of brands) {
    if (hasWordMatch(subjectNorm, brand.code) || hasWordMatch(subjectNorm, brand.name)) {
      return brand.id;
    }
  }

  const bodyNorm = normalizeText(body);
  for (const brand of brands) {
    if (hasWordMatch(bodyNorm, brand.code) || hasWordMatch(bodyNorm, brand.name)) {
      return brand.id;
    }
  }

  return null;
}

function resolveCombinationScope(body: string, skuCount: number): CombinationScope {
  if (skuCount > 0) {
    return CombinationScope.SPECIFIC_SKUS;
  }

  const normalized = normalizeText(body);
  if (
    /\bTODAS\s+AS\s+COMBINACOES\b/.test(normalized) ||
    /\bTODOS\s+OS\s+SKUS\b/.test(normalized) ||
    /\bTODAS\s+AS\s+CORES\b/.test(normalized)
  ) {
    return CombinationScope.ALL_COMBINATIONS;
  }

  return CombinationScope.UNKNOWN;
}

function extractChanges(body: string, skuCodes: string[]): ParsedCommunicationChange[] {
  const lines = body.split(/\r?\n/);
  const changes: ParsedCommunicationChange[] = [];

  let currentProcess = 'GERAL';
  let currentFrom: string[] = [];
  let currentTo: string[] = [];
  let activeField: 'from' | 'to' | null = null;
  let sortOrder = 0;

  const flushCurrent = (): void => {
    const fromText = currentFrom.join(' ').trim();
    const toText = currentTo.join(' ').trim();
    if (fromText && toText) {
      changes.push({
        processName: currentProcess,
        fromText,
        toText,
        targetSkuCodes: skuCodes,
        sortOrder,
      });
      sortOrder += 1;
    }
    currentFrom = [];
    currentTo = [];
    activeField = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (activeField === 'to' && currentFrom.length > 0 && currentTo.length > 0) {
        flushCurrent();
      }
      continue;
    }

    const processMatch = line.match(/^(?:PROCESSO|SETOR|ETAPA)\s*[:\-–]\s*(.+)$/i);
    if (processMatch) {
      flushCurrent();
      currentProcess = processMatch[1].trim();
      continue;
    }

    // Inline format: "De: X -> Para: Y"
    const inlineMatch = line.match(/^DE\s*[:\-–]\s*(.+?)\s*(?:->|=>|PARA\s*[:\-–])\s*(?:PARA\s*[:\-–]\s*)?(.+)$/i);
    if (inlineMatch) {
      flushCurrent();
      currentFrom = [inlineMatch[1].trim()];
      currentTo = [inlineMatch[2].trim()];
      flushCurrent();
      continue;
    }

    const deMatch = line.match(/^DE\s*[:\-–]\s*(.*)$/i);
    if (deMatch) {
      if (currentFrom.length > 0 && currentTo.length > 0) {
        flushCurrent();
      } else {
        currentFrom = [];
        currentTo = [];
      }
      if (deMatch[1].trim()) {
        currentFrom.push(deMatch[1].trim());
      }
      activeField = 'from';
      continue;
    }

    const paraMatch = line.match(/^PARA\s*[:\-–]\s*(.*)$/i);
    if (paraMatch) {
      if (paraMatch[1].trim()) {
        currentTo.push(paraMatch[1].trim());
      }
      activeField = 'to';
      continue;
    }

    // Stop collecting multi-line De/Para when another section header starts
    if (/^(?:SKU|UNIDADE|PROJETO|OPERA[CÇ][AÃ]O|AVALIA[CÇ][AÃ]O|OBS|OBSERVA[CÇ][AÃ]O|ANEXO)\b/i.test(line)) {
      flushCurrent();
      continue;
    }

    if (activeField === 'from') {
      currentFrom.push(line);
    } else if (activeField === 'to') {
      currentTo.push(line);
    }
  }

  flushCurrent();
  return changes;
}

function extractProjectCode(subject: string, body: string): string | null {
  const combined = `${subject}\n${body}`;
  const match = combined.match(/(?:C[ÓO]D(?:IGO)?\.?\s*(?:DO\s*)?PROJETO|PROJETO)\s*[:\-–]\s*([A-Z0-9._/-]{2,60})/i);
  return match ? match[1].trim() : null;
}

function extractOperation(subject: string, body: string): CommunicationOperation | null {
  const combined = normalizeText(`${subject}\n${body}`);

  const explicitMatch = combined.match(/OPERACAO\s*[:\-–]\s*([A-Z]+)/);
  const candidate = explicitMatch ? explicitMatch[1] : combined;

  if (/\bFITILHO\b/.test(candidate)) return 'FITILHO';
  if (/\bSERIGRAFIA\b/.test(candidate)) return 'SERIGRAFIA';
  if (/\bDUBLAGEM\b/.test(candidate)) return 'DUBLAGEM';
  if (/\bINTERNO\b/.test(candidate)) return 'INTERNO';
  if (/\bALTERACAO\b/.test(candidate)) return 'ALTERACAO';

  return null;
}

function extractRawModelName(subject: string, body: string): string | null {
  const bodyModelMatch = body.match(/^(?:MODELO|PRODUTO)\s*[:\-–]\s*(.+)$/im);
  if (bodyModelMatch) {
    return bodyModelMatch[1].trim();
  }

  const cleanedSubject = subject
    .replace(/^(?:RE|FW|FWD|ENC)\s*:\s*/gi, '')
    .replace(/^(?:COMUNICADO|ALTERA[CÇ][AÃ]O)\s*(?:T[ÉE]CNIC[AO])?\s*[:\-–]?\s*/i, '')
    .replace(/\(\s*Unidade\s*:[^)]+\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleanedSubject || null;
}

function extractEvaluationMatrix(body: string): Record<string, boolean> | null {
  const matrix: Record<string, boolean> = {};
  const lines = body.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Supports: "Consumo: SIM", "Matéria-Prima - NÃO", "| Ferramental | SIM |"
    const pipeMatch = line.match(/^\|?\s*([^|]+?)\s*\|\s*(SIM|N[ÃA]O|NAO)\s*\|?$/i);
    const kvMatch =
      pipeMatch ??
      line.match(/^(?:[-*•]\s*)?([A-Za-zÀ-ÿ0-9\s/()-]{2,80}?)\s*[:\-–]\s*(SIM|N[ÃA]O|NAO)\s*$/i);

    if (kvMatch) {
      const key = kvMatch[1].trim();
      const val = normalizeText(kvMatch[2]);
      if (key && !/^(DE|PARA|PROCESSO|SKU|UNIDADE)$/i.test(key)) {
        matrix[key] = val === 'SIM';
      }
    }
  }

  return Object.keys(matrix).length > 0 ? matrix : null;
}

/**
 * Pure parser for technical communication emails.
 * Extracts units, schedules, separated SKUs, mandatory DE/PARA blocks, and metadata.
 */
export function parseEmail(
  input: EmailParserInput,
  context: EmailParserContext,
): ParsedEmailResult {
  const { senderName, senderEmail } = parseSender(input);
  const units = extractUnits(input.subject, input.body, context.factoryUnits);
  const { skus, resolvedModelId, resolvedBrandId, resolvedModelName } = extractSkus(
    input.body,
    context.productSkusByCode,
  );

  const brandId = resolvedBrandId ?? resolveBrandFallback(input.subject, input.body, context.brands);
  const combinationScope = resolveCombinationScope(input.body, skus.length);
  const skuCodes = skus.map((s) => s.skuCode);
  const changes = extractChanges(input.body, skuCodes);

  return {
    senderName,
    senderEmail,
    units,
    brandId,
    modelId: resolvedModelId,
    rawModelName: resolvedModelName ?? extractRawModelName(input.subject, input.body),
    projectCode: extractProjectCode(input.subject, input.body),
    operation: extractOperation(input.subject, input.body),
    combinationScope,
    skus,
    changes,
    hasDePara: changes.length > 0,
    evaluationMatrix: extractEvaluationMatrix(input.body),
  };
}
