import { ApprovalRuleType } from '../entities/ApprovalRule';
import { DispatchStatus } from '../entities/CommunicationUnitDispatch';
import { ParserFactoryUnit } from './emailParser.service';

export interface EngineApprovalRule {
  id: number;
  factoryUnitId: number | null;
  ruleType: ApprovalRuleType;
  approverIdentifier: string;
  displayName: string | null;
  active: boolean;
}

export interface EmailReplyInput {
  senderName: string;
  senderEmail: string;
  body: string;
  receivedAt?: Date | string;
}

export interface EvaluateUnitDispatchInput {
  unit: ParserFactoryUnit;
  allUnitsInThread: ParserFactoryUnit[];
  hasDePara: boolean;
  replies: EmailReplyInput[];
  rules: EngineApprovalRule[];
}

export interface EvaluatedUnitDispatchResult {
  status: DispatchStatus;
  approverName: string | null;
  approverEmail: string | null;
  approvalType: ApprovalRuleType | null;
  lastReplySnippet: string | null;
  adjustedOrders: string[];
  approvedAt: Date | null;
}

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripQuotedReply(rawBody: string): string {
  const lines = rawBody.split(/\r?\n/);
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (
      trimmed.startsWith('>') ||
      /^Em\s+.+escreveu:/i.test(trimmed) ||
      /^On\s+.+wrote:/i.test(trimmed) ||
      /^De:\s+.+Enviada\s+em:/i.test(trimmed) ||
      /^From:\s+.+Sent:/i.test(trimmed) ||
      /^-{3,}\s*Original Message/i.test(trimmed)
    ) {
      break;
    }
    kept.push(line);
  }

  return kept.join('\n').trim();
}

function findMatchingRule(
  reply: EmailReplyInput,
  applicableRules: EngineApprovalRule[],
): EngineApprovalRule | null {
  const emailNorm = normalizeForMatch(reply.senderEmail);
  const nameNorm = normalizeForMatch(reply.senderName);

  for (const rule of applicableRules) {
    const identifierNorm = normalizeForMatch(rule.approverIdentifier).trim();
    if (!identifierNorm) continue;

    if (emailNorm.includes(identifierNorm) || nameNorm.includes(identifierNorm)) {
      return rule;
    }
  }

  return null;
}

function unitMatchesText(textNorm: string, unit: ParserFactoryUnit): boolean {
  const tokens = [unit.code, unit.name, ...unit.aliases].filter(Boolean);
  return tokens.some((token) => {
    const tokenNorm = normalizeForMatch(token).trim();
    if (!tokenNorm) return false;
    const regex = new RegExp(`(^|[^a-z0-9])${escapeRegex(tokenNorm)}([^a-z0-9]|$)`, 'i');
    return regex.test(textNorm);
  });
}

function extractUnitSpecificSnippet(cleanBody: string, unit: ParserFactoryUnit): string | null {
  const lines = cleanBody.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const tokens = [unit.code, unit.name, ...unit.aliases].filter(Boolean);

  const matchedLines: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const lineNorm = normalizeForMatch(lines[i]);
    const isUnitLine = tokens.some((token) => {
      const tokenNorm = normalizeForMatch(token).trim();
      if (!tokenNorm) return false;
      const prefixRegex = new RegExp(`^(?:[-*•]\\s*)?${escapeRegex(tokenNorm)}\\s*[:\\-–]`, 'i');
      return prefixRegex.test(lineNorm);
    });

    if (isUnitLine) {
      matchedLines.push(lines[i]);
      // Collect following lines until another unit prefix or blank
      for (let j = i + 1; j < lines.length; j += 1) {
        const nextNorm = normalizeForMatch(lines[j]);
        if (/^[a-z]{2,5}\s*[:\-–]/i.test(nextNorm)) break;
        matchedLines.push(lines[j]);
      }
      break;
    }
  }

  return matchedLines.length > 0 ? matchedLines.join('\n') : null;
}

function extractAdjustedOrders(text: string): string[] {
  const matches = text.toUpperCase().match(/\b((?:BRITB|BRSEST|BRSAJ|BRVDC|BRITP|EXP)[A-Z0-9-]{3,25})\b/g);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

function classifyReplyText(text: string): {
  decision: 'ACTIVE' | 'NEEDS_REVIEW';
  adjustedOrders: string[];
} {
  const adjustedOrders = extractAdjustedOrders(text);
  const normalized = normalizeForMatch(text);

  // Detect positive "no OP" phrases before checking negatives to avoid false negative on "nao"
  const hasNoOpPositive =
    /\bsem\s+ops?\b/.test(normalized) ||
    /\bnao\s+(?:tem|ha|possui|existem?)\s+ops?\b/.test(normalized);

  const sanitizedForNegativeCheck = normalized
    .replace(/\bnao\s+(?:tem|ha|possui|existem?)\s+ops?\b/g, ' ')
    .replace(/\bsem\s+ops?\b/g, ' ');

  const hasPositiveSignal =
    hasNoOpPositive ||
    adjustedOrders.length > 0 ||
    /\bajustad[oa]s?\b/.test(normalized) ||
    /\batualizad[oa]s?\b/.test(normalized) ||
    /\bfeito\b/.test(normalized) ||
    /\bfeitas?\b/.test(normalized) ||
    /\bok\b/.test(normalized) ||
    /\bliberad[oa]s?\b/.test(normalized) ||
    /\bconcluid[oa]s?\b/.test(normalized);

  const hasNegativeOrAmbiguousSignal =
    /\?/.test(text) ||
    /\bnao\b/.test(sanitizedForNegativeCheck) ||
    /\bpendente\b/.test(sanitizedForNegativeCheck) ||
    /\bfalta(?:ndo)?\b/.test(sanitizedForNegativeCheck) ||
    /\baguardando\b/.test(sanitizedForNegativeCheck) ||
    /\bduvida\b/.test(sanitizedForNegativeCheck) ||
    /\bverificar\b/.test(sanitizedForNegativeCheck) ||
    /\bconfirmar\b/.test(sanitizedForNegativeCheck) ||
    /\berro\b/.test(sanitizedForNegativeCheck) ||
    /\bparado\b/.test(sanitizedForNegativeCheck) ||
    /\bbloqueado\b/.test(sanitizedForNegativeCheck);

  if (hasPositiveSignal && !hasNegativeOrAmbiguousSignal) {
    return { decision: 'ACTIVE', adjustedOrders };
  }

  return { decision: 'NEEDS_REVIEW', adjustedOrders };
}

/**
 * Evaluates email replies for a single factory unit dispatch using tolerant 3-level classification.
 */
export function evaluateUnitDispatch(
  input: EvaluateUnitDispatchInput,
): EvaluatedUnitDispatchResult {
  if (!input.hasDePara) {
    return {
      status: DispatchStatus.MISSING_DE_PARA,
      approverName: null,
      approverEmail: null,
      approvalType: null,
      lastReplySnippet: null,
      adjustedOrders: [],
      approvedAt: null,
    };
  }

  const applicableRules = input.rules.filter((rule) => {
    if (!rule.active) return false;
    if (rule.ruleType === ApprovalRuleType.PCP_LOCAL) {
      return rule.factoryUnitId === input.unit.id;
    }
    return rule.factoryUnitId === null || rule.factoryUnitId === input.unit.id;
  });

  let latestReviewCandidate: EvaluatedUnitDispatchResult | null = null;

  for (const reply of input.replies) {
    const matchedRule = findMatchingRule(reply, applicableRules);
    if (!matchedRule) continue;

    const cleanBody = stripQuotedReply(reply.body);
    if (!cleanBody) continue;

    const cleanNorm = normalizeForMatch(cleanBody);
    let scopedText = cleanBody;

    if (input.allUnitsInThread.length > 1) {
      const mentionedUnits = input.allUnitsInThread.filter((u) => unitMatchesText(cleanNorm, u));
      if (mentionedUnits.length > 0) {
        const mentionsCurrentUnit = mentionedUnits.some((u) => u.id === input.unit.id);
        if (!mentionsCurrentUnit) {
          continue;
        }
        const unitSnippet = extractUnitSpecificSnippet(cleanBody, input.unit);
        if (unitSnippet) {
          scopedText = unitSnippet;
        }
      }
    }

    const { decision, adjustedOrders } = classifyReplyText(scopedText);
    const approverName = matchedRule.displayName || reply.senderName;
    const approverEmail = reply.senderEmail.trim().toLowerCase();
    const snippet = scopedText.slice(0, 500);

    if (decision === 'ACTIVE') {
      const approvedAt = reply.receivedAt ? new Date(reply.receivedAt) : new Date();
      return {
        status: DispatchStatus.ACTIVE,
        approverName,
        approverEmail,
        approvalType: matchedRule.ruleType,
        lastReplySnippet: snippet,
        adjustedOrders,
        approvedAt,
      };
    }

    latestReviewCandidate = {
      status: DispatchStatus.NEEDS_REVIEW,
      approverName,
      approverEmail,
      approvalType: matchedRule.ruleType,
      lastReplySnippet: snippet,
      adjustedOrders,
      approvedAt: null,
    };
  }

  if (latestReviewCandidate) {
    return latestReviewCandidate;
  }

  return {
    status: DispatchStatus.PENDING_PCP,
    approverName: null,
    approverEmail: null,
    approvalType: null,
    lastReplySnippet: null,
    adjustedOrders: [],
    approvedAt: null,
  };
}

/**
 * Returns true only when all dispatches in the thread are resolved (ACTIVE or ARCHIVED).
 */
export function computeAllUnitsResolved(
  dispatches: Array<{ status: DispatchStatus }>,
): boolean {
  if (dispatches.length === 0) return false;
  return dispatches.every(
    (dispatch) =>
      dispatch.status === DispatchStatus.ACTIVE || dispatch.status === DispatchStatus.ARCHIVED,
  );
}
