import { describe, expect, it } from 'vitest';
import { ApprovalRuleType } from '../src/entities/ApprovalRule';
import { DispatchStatus } from '../src/entities/CommunicationUnitDispatch';
import {
  computeAllUnitsResolved,
  EngineApprovalRule,
  evaluateUnitDispatch,
} from '../src/services/approvalEngine.service';
import { ParserFactoryUnit } from '../src/services/emailParser.service';

const SEST: ParserFactoryUnit = {
  id: 1,
  code: 'SEST',
  name: 'Santo Estêvão',
  aliases: ['SEST', 'SANTO ESTEVAO'],
};

const ITB: ParserFactoryUnit = {
  id: 5,
  code: 'ITB',
  name: 'Itaberaba',
  aliases: ['ITB', 'ITABERABA'],
};

const RULES: EngineApprovalRule[] = [
  {
    id: 1,
    factoryUnitId: 1,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'gilvan',
    displayName: 'Gilvan (PCP Local SEST)',
    active: true,
  },
  {
    id: 2,
    factoryUnitId: 5,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'humberson',
    displayName: 'Humberson (PCP Local ITB)',
    active: true,
  },
  {
    id: 3,
    factoryUnitId: null,
    ruleType: ApprovalRuleType.PCP_CORPORATE,
    approverIdentifier: 'vinicius.baldissera',
    displayName: 'Vinicius Baldissera (PCP Corporativo)',
    active: true,
  },
];

describe('approvalEngine.service', () => {
  it('releases only SEST on PCP Corporate reply "SEST: FPs atualizadas, sem OPs" (allUnitsResolved: false)', () => {
    const replies = [
      {
        senderName: 'Vinicius Baldissera',
        senderEmail: 'vinicius.baldissera@dass.com.br',
        body: 'SEST: FPs atualizadas, sem OPs.\n\nEm 03/12/2026 escreveu:\n> Comunicado original...',
        receivedAt: '2026-12-03T10:00:00Z',
      },
    ];

    const sestDispatch = evaluateUnitDispatch({
      unit: SEST,
      allUnitsInThread: [SEST, ITB],
      hasDePara: true,
      replies,
      rules: RULES,
    });

    const itbDispatch = evaluateUnitDispatch({
      unit: ITB,
      allUnitsInThread: [SEST, ITB],
      hasDePara: true,
      replies,
      rules: RULES,
    });

    expect(sestDispatch.status).toBe(DispatchStatus.ACTIVE);
    expect(sestDispatch.approverName).toBe('Vinicius Baldissera (PCP Corporativo)');
    expect(sestDispatch.approvalType).toBe(ApprovalRuleType.PCP_CORPORATE);
    expect(sestDispatch.adjustedOrders).toEqual([]);

    expect(itbDispatch.status).toBe(DispatchStatus.PENDING_PCP);
    expect(computeAllUnitsResolved([sestDispatch, itbDispatch])).toBe(false);
  });

  it('releases ITB with adjustedOrders when PCP ITB replies with BRITB list (allUnitsResolved: true)', () => {
    const replies = [
      {
        senderName: 'Vinicius Baldissera',
        senderEmail: 'vinicius.baldissera@dass.com.br',
        body: 'SEST: FPs atualizadas, sem OPs.',
        receivedAt: '2026-12-03T10:00:00Z',
      },
      {
        senderName: 'Humberson Silva',
        senderEmail: 'humberson@dass.com.br',
        body: 'Ordens ajustadas:\nBRITB005924-A\nBRITB005925-B',
        receivedAt: '2026-12-03T11:30:00Z',
      },
    ];

    const sestDispatch = evaluateUnitDispatch({
      unit: SEST,
      allUnitsInThread: [SEST, ITB],
      hasDePara: true,
      replies,
      rules: RULES,
    });

    const itbDispatch = evaluateUnitDispatch({
      unit: ITB,
      allUnitsInThread: [SEST, ITB],
      hasDePara: true,
      replies,
      rules: RULES,
    });

    expect(sestDispatch.status).toBe(DispatchStatus.ACTIVE);
    expect(itbDispatch.status).toBe(DispatchStatus.ACTIVE);
    expect(itbDispatch.approverName).toBe('Humberson (PCP Local ITB)');
    expect(itbDispatch.adjustedOrders).toEqual(['BRITB005924-A', 'BRITB005925-B']);
    expect(computeAllUnitsResolved([sestDispatch, itbDispatch])).toBe(true);
  });

  it('sends ambiguous or questioning reply to NEEDS_REVIEW', () => {
    const result = evaluateUnitDispatch({
      unit: SEST,
      allUnitsInThread: [SEST],
      hasDePara: true,
      replies: [
        {
          senderName: 'Gilvan Santos',
          senderEmail: 'gilvan@dass.com.br',
          body: 'Ajustadas parcialmente, mas podemos confirmar a semana de vigência?',
        },
      ],
      rules: RULES,
    });

    expect(result.status).toBe(DispatchStatus.NEEDS_REVIEW);
    expect(result.approverName).toBe('Gilvan (PCP Local SEST)');
    expect(result.approverEmail).toBe('gilvan@dass.com.br');
    expect(result.lastReplySnippet).toContain('podemos confirmar');
    expect(result.approvedAt).toBeNull();
  });

  it('forces MISSING_DE_PARA when hasDePara is false even with positive reply', () => {
    const result = evaluateUnitDispatch({
      unit: SEST,
      allUnitsInThread: [SEST],
      hasDePara: false,
      replies: [
        {
          senderName: 'Gilvan Santos',
          senderEmail: 'gilvan@dass.com.br',
          body: 'Ok, tudo liberado.',
        },
      ],
      rules: RULES,
    });

    expect(result.status).toBe(DispatchStatus.MISSING_DE_PARA);
    expect(result.approvedAt).toBeNull();
  });
});
