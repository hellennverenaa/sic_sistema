import { EventEmitter } from 'events';
import { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppDataSource } from '../src/config/data-source';
import { tvConfirmBodySchema } from '../src/controllers/public.controller';
import {
  Brand,
  CombinationScope,
  CommunicationAttachment,
  CommunicationChange,
  CommunicationSku,
  CommunicationUnitDispatch,
  DispatchStatus,
  FactoryUnit,
  TvConfirmation,
  UserRole,
} from '../src/entities';
import { AuthenticatedUser } from '../src/middlewares/auth.middleware';
import { approveDispatch } from '../src/services/admin.service';
import {
  CommunicationCardDto,
  confirmTvAlert,
  listPublicCommunications,
  validateStoredName,
} from '../src/services/communicationQuery.service';
import { sseHub, SseHubService } from '../src/services/sseHub.service';

function createSseMockPair() {
  const req = new EventEmitter() as unknown as Request;
  const headers = new Map<string, string>();
  const chunks: string[] = [];

  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    flushHeaders: vi.fn(),
    write(chunk: string) {
      chunks.push(chunk);
      return true;
    },
  } as unknown as Response;

  return { req, res, headers, chunks };
}

function makeSampleCard(overrides: Partial<CommunicationCardDto> = {}): CommunicationCardDto {
  return {
    dispatchId: 101,
    communicationId: 55,
    status: DispatchStatus.ACTIVE,
    unit: { id: 1, code: 'SEST', name: 'Sudoeste' },
    brand: { id: 2, code: 'FILA', name: 'FILA' },
    model: {
      id: 10,
      shortName: 'VELOCE',
      erpDescription: 'TENIS FILA VELOCE MASCULINO',
      qrSlug: 'fila-veloce',
    },
    rawModelName: 'TENIS FILA VELOCE',
    projectCode: 'PRJ-01',
    operation: 'COSTURA',
    subject: 'Alteração Veloce (Unidade: SEST)',
    combinationScope: CombinationScope.SPECIFIC_SKUS,
    effectiveSchedule: 'Turno A',
    senderName: 'Engenharia',
    senderEmail: 'eng@dass.com.br',
    approverName: 'PCP SEST',
    approverEmail: 'pcp.sest@dass.com.br',
    approvalType: 'MANUAL',
    approvedAt: '2026-12-03T14:00:00.000Z',
    createdAt: '2026-12-03T13:00:00.000Z',
    adjustedOrders: ['OP-9901', 'OP-9902'],
    lastReplySnippet: null,
    changes: [
      {
        id: 1,
        processName: 'COSTURA',
        fromText: 'Linha 40 branca',
        toText: 'Linha 40 preta',
        targetSkuCodes: ['1455228'],
        sortOrder: 0,
      },
    ],
    skus: [
      {
        id: 1,
        productSkuId: 500,
        skuCode: '1455228',
        combinationLabel: 'BLACK/WHITE',
      },
    ],
    attachmentCount: 1,
    ...overrides,
  };
}

function makeMockQueryBuilder(options: {
  getOneResult?: unknown;
  getManyResult?: unknown[];
  getCountResult?: number;
  getRawOneResult?: unknown;
  getRawManyResult?: unknown[];
  onSelect?: (cols: string[]) => void;
}) {
  const qb: Record<string, unknown> = {};
  const chainMethods = [
    'innerJoin',
    'innerJoinAndSelect',
    'leftJoin',
    'leftJoinAndSelect',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'offset',
    'limit',
    'groupBy',
    'setParameter',
    'addSelect',
  ];

  for (const method of chainMethods) {
    qb[method] = vi.fn().mockReturnValue(qb);
  }

  qb.select = vi.fn((cols: unknown) => {
    if (Array.isArray(cols) && options.onSelect) {
      options.onSelect(cols.map(String));
    }
    return qb;
  });

  qb.getOne = vi.fn().mockResolvedValue(options.getOneResult ?? null);
  qb.getMany = vi.fn().mockResolvedValue(options.getManyResult ?? []);
  qb.getCount = vi.fn().mockResolvedValue(options.getCountResult ?? 0);
  qb.getRawOne = vi.fn().mockResolvedValue(options.getRawOneResult ?? null);
  qb.getRawMany = vi.fn().mockResolvedValue(options.getRawManyResult ?? []);

  return qb;
}

describe('Phase 3 — SSE Hub, Public Queries, Approval Gate & TV Confirmation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    sseHub.clearAll();
  });

  it('SseHubService sets gateway-safe headers, sends 25s heartbeat, broadcasts to brand+MASTER, and cleans up on close', () => {
    vi.useFakeTimers();
    const hub = new SseHubService();

    const filaSest = createSseMockPair();
    const masterSest = createSseMockPair();
    const nikeSest = createSseMockPair();
    const filaItb = createSseMockPair();

    hub.subscribe('sest', 'fila', filaSest.req, filaSest.res);
    hub.subscribe('SEST', 'MASTER', masterSest.req, masterSest.res);
    hub.subscribe('SEST', 'NIKE', nikeSest.req, nikeSest.res);
    hub.subscribe('ITB', 'FILA', filaItb.req, filaItb.res);

    expect(filaSest.headers.get('content-type')).toBe('text/event-stream');
    expect(filaSest.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(filaSest.headers.get('connection')).toBe('keep-alive');
    expect(filaSest.headers.get('x-accel-buffering')).toBe('no');
    expect(filaSest.chunks[0]).toContain('event: connected');
    expect(hub.getConnectionCount()).toBe(4);

    // Heartbeat every 25s
    vi.advanceTimersByTime(25_000);
    expect(filaSest.chunks.some((c) => c === ': ping\n\n')).toBe(true);

    // Broadcast FILA on SEST -> hits FILA@SEST and MASTER@SEST only
    const card = makeSampleCard();
    const delivered = hub.broadcastNewCommunication('SEST', 'FILA', card);
    expect(delivered).toBe(2);

    const filaEvent = filaSest.chunks.find((c) => c.startsWith('event: new-communication'));
    const masterEvent = masterSest.chunks.find((c) => c.startsWith('event: new-communication'));
    expect(filaEvent).toBeDefined();
    expect(masterEvent).toBeDefined();
    expect(filaEvent).toContain('"dispatchId":101');
    expect(filaEvent).toContain('"skus"');
    expect(filaEvent).toContain('"changes"');
    expect(nikeSest.chunks.some((c) => c.startsWith('event: new-communication'))).toBe(false);
    expect(filaItb.chunks.some((c) => c.startsWith('event: new-communication'))).toBe(false);

    // Cleanup on req close
    (filaSest.req as unknown as EventEmitter).emit('close');
    expect(hub.getConnectionCount('SEST', 'FILA')).toBe(0);
    expect(hub.getConnectionCount()).toBe(3);

    hub.clearAll();
  });

  it('approveDispatch blocks approval (422 MISSING_DE_PARA) when communication has zero DE/PARA blocks', async () => {
    const mockUser: AuthenticatedUser = {
      authUserId: 'u1',
      email: 'pcp.sest@dass.com.br',
      displayName: 'PCP SEST',
      role: UserRole.PCP,
      factoryUnitId: 1,
      brandId: null,
    };

    const dispatchQb = makeMockQueryBuilder({
      getOneResult: {
        id: 101,
        communicationId: 55,
        factoryUnitId: 1,
        status: DispatchStatus.MISSING_DE_PARA,
        communication: { id: 55, brandId: 2 },
      },
    });

    const changeRepoMock = {
      count: vi.fn().mockResolvedValue(0),
    };
    const dispatchRepoMock = {
      createQueryBuilder: vi.fn().mockReturnValue(dispatchQb),
      save: vi.fn(),
    };

    vi.spyOn(AppDataSource, 'transaction').mockImplementation(async (cb: unknown) => {
      const manager = {
        getRepository: (entity: unknown) => {
          if (entity === CommunicationUnitDispatch) return dispatchRepoMock;
          if (entity === CommunicationChange) return changeRepoMock;
          throw new Error('Unexpected repository');
        },
      };
      return (cb as (m: typeof manager) => Promise<unknown>)(manager);
    });

    const broadcastSpy = vi.spyOn(sseHub, 'broadcastNewCommunication');

    await expect(approveDispatch(mockUser, 101, {})).rejects.toMatchObject({
      statusCode: 422,
      code: 'MISSING_DE_PARA',
    });

    expect(dispatchRepoMock.save).not.toHaveBeenCalled();
    expect(broadcastSpy).not.toHaveBeenCalled();
  });

  it('approveDispatch activates dispatch with MANUAL authorship and emits SSE with full card payload', async () => {
    const mockUser: AuthenticatedUser = {
      authUserId: 'u1',
      email: 'pcp.sest@dass.com.br',
      displayName: 'Maria PCP',
      role: UserRole.PCP,
      factoryUnitId: 1,
      brandId: null,
    };

    const dispatchEntity = {
      id: 101,
      communicationId: 55,
      factoryUnitId: 1,
      status: DispatchStatus.PENDING_PCP,
      effectiveSchedule: null as string | null,
      approverName: null as string | null,
      approverEmail: null as string | null,
      approvalType: null as string | null,
      adjustedOrders: [] as string[],
      approvedAt: null as Date | null,
      communication: { id: 55, brandId: 2 },
    };

    const txDispatchQb = makeMockQueryBuilder({ getOneResult: dispatchEntity });
    const txDispatchRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(txDispatchQb),
      save: vi.fn(async (d) => d),
    };
    const txChangeRepo = {
      count: vi.fn().mockResolvedValue(1),
    };

    vi.spyOn(AppDataSource, 'transaction').mockImplementation(async (cb: unknown) => {
      const manager = {
        getRepository: (entity: unknown) => {
          if (entity === CommunicationUnitDispatch) return txDispatchRepo;
          if (entity === CommunicationChange) return txChangeRepo;
          throw new Error('Unexpected repository');
        },
      };
      return (cb as (m: typeof manager) => Promise<unknown>)(manager);
    });

    // Post-commit hydration mocks for getDispatchCardById
    const hydratedDispatchEntity = {
      id: 101,
      communicationId: 55,
      factoryUnitId: 1,
      status: DispatchStatus.ACTIVE,
      effectiveSchedule: 'Turno A',
      approverName: 'Maria PCP',
      approverEmail: 'pcp.sest@dass.com.br',
      approvalType: 'MANUAL',
      lastReplySnippet: null,
      adjustedOrders: ['OP-100', 'OP-200'],
      approvedAt: new Date('2026-12-03T14:15:00.000Z'),
      factoryUnit: { id: 1, code: 'SEST', name: 'Sudoeste' },
      communication: {
        id: 55,
        brandId: 2,
        modelId: 10,
        rawModelName: 'TENIS FILA VELOCE',
        projectCode: 'PRJ-01',
        operation: 'COSTURA',
        subject: 'Alteração Veloce',
        combinationScope: CombinationScope.SPECIFIC_SKUS,
        senderName: 'Engenharia',
        senderEmail: 'eng@dass.com.br',
        createdAt: new Date('2026-12-03T13:00:00.000Z'),
        brand: { id: 2, code: 'FILA', name: 'FILA' },
        model: {
          id: 10,
          shortName: 'VELOCE',
          erpDescription: 'TENIS FILA VELOCE MASCULINO',
          qrSlug: 'fila-veloce',
        },
      },
    };

    const cardQb = makeMockQueryBuilder({ getOneResult: hydratedDispatchEntity });
    const changesQb = makeMockQueryBuilder({
      getManyResult: [
        {
          id: 1,
          communicationId: 55,
          processName: 'COSTURA',
          fromText: 'Linha A',
          toText: 'Linha B',
          targetSkuCodes: ['1455228'],
          sortOrder: 0,
        },
      ],
    });
    const skusQb = makeMockQueryBuilder({
      getManyResult: [
        {
          id: 1,
          communicationId: 55,
          productSkuId: 500,
          skuCode: '1455228',
          combinationLabel: 'BLACK/WHITE',
        },
      ],
    });
    const attCountQb = makeMockQueryBuilder({
      getRawManyResult: [{ communicationId: 55, count: 2 }],
    });

    vi.spyOn(AppDataSource, 'getRepository').mockImplementation((entity: unknown) => {
      if (entity === CommunicationUnitDispatch) {
        return { createQueryBuilder: vi.fn().mockReturnValue(cardQb) } as never;
      }
      if (entity === CommunicationChange) {
        return { createQueryBuilder: vi.fn().mockReturnValue(changesQb) } as never;
      }
      if (entity === CommunicationSku) {
        return { createQueryBuilder: vi.fn().mockReturnValue(skusQb) } as never;
      }
      if (entity === CommunicationAttachment) {
        return { createQueryBuilder: vi.fn().mockReturnValue(attCountQb) } as never;
      }
      throw new Error('Unexpected repository');
    });

    const broadcastSpy = vi
      .spyOn(sseHub, 'broadcastNewCommunication')
      .mockReturnValue(1);

    const result = await approveDispatch(mockUser, 101, {
      adjustedOrders: ['OP-100', 'OP-200'],
      effectiveSchedule: 'Turno A',
    });

    expect(dispatchEntity.status).toBe(DispatchStatus.ACTIVE);
    expect(dispatchEntity.approvalType).toBe('MANUAL');
    expect(dispatchEntity.approverName).toBe('Maria PCP');
    expect(dispatchEntity.approverEmail).toBe('pcp.sest@dass.com.br');
    expect(dispatchEntity.adjustedOrders).toEqual(['OP-100', 'OP-200']);

    expect(broadcastSpy).toHaveBeenCalledOnce();
    expect(broadcastSpy).toHaveBeenCalledWith(
      'SEST',
      'FILA',
      expect.objectContaining({
        dispatchId: 101,
        status: DispatchStatus.ACTIVE,
        approverName: 'Maria PCP',
        adjustedOrders: ['OP-100', 'OP-200'],
      }),
    );

    expect(result.dispatch).not.toHaveProperty('rawBody');
    expect(result.dispatch).not.toHaveProperty('evaluationMatrix');
    expect(result.dispatch.changes).toHaveLength(1);
    expect(result.dispatch.skus).toHaveLength(1);
    expect(result.dispatch.attachmentCount).toBe(2);
  });

  it('listPublicCommunications uses lean projection (no rawBody/evaluationMatrix) and returns KPIs + metadata in 1 request', async () => {
    const selectedColumns: string[] = [];

    const unitRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 1,
        code: 'SEST',
        name: 'Sudoeste',
        active: true,
        enableRequisitions: true,
      }),
      find: vi.fn().mockResolvedValue([
        { id: 1, code: 'SEST', name: 'Sudoeste', active: true, enableRequisitions: true },
      ]),
    };

    const brandRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 2,
        code: 'FILA',
        name: 'FILA',
        active: true,
      }),
      find: vi.fn().mockResolvedValue([
        { id: 2, code: 'FILA', name: 'FILA', active: true },
      ]),
    };

    const listQb = makeMockQueryBuilder({
      onSelect: (cols) => selectedColumns.push(...cols),
      getManyResult: [
        {
          id: 201,
          communicationId: 77,
          factoryUnitId: 1,
          status: DispatchStatus.ACTIVE,
          effectiveSchedule: 'Imediato',
          approverName: 'Carlos PCP',
          approverEmail: 'carlos@dass.com.br',
          approvalType: 'AUTO_OP',
          lastReplySnippet: 'OPs 1234 ajustadas',
          adjustedOrders: ['1234'],
          approvedAt: new Date('2026-12-03T12:00:00.000Z'),
          factoryUnit: { id: 1, code: 'SEST', name: 'Sudoeste' },
          communication: {
            id: 77,
            brandId: 2,
            modelId: 10,
            rawModelName: 'VELOCE',
            projectCode: 'P-9',
            operation: 'SOLADO',
            subject: 'Troca de adesivo',
            combinationScope: CombinationScope.ALL_COMBINATIONS,
            senderName: 'Ana Engenharia',
            senderEmail: 'ana@dass.com.br',
            createdAt: new Date('2026-12-03T11:00:00.000Z'),
            brand: { id: 2, code: 'FILA', name: 'FILA' },
            model: {
              id: 10,
              shortName: 'VELOCE',
              erpDescription: 'TENIS FILA VELOCE',
              qrSlug: 'fila-veloce',
            },
          },
        },
      ],
      getCountResult: 1,
    });

    const kpiQb = makeMockQueryBuilder({
      getRawOneResult: { totalActive: 14, alerts24h: 3 },
    });

    const dispatchRepo = {
      createQueryBuilder: vi
        .fn()
        .mockReturnValueOnce(listQb)
        .mockReturnValueOnce(kpiQb),
    };

    const changesQb = makeMockQueryBuilder({
      getManyResult: [
        {
          id: 9,
          communicationId: 77,
          processName: 'SOLADO',
          fromText: 'Adesivo X',
          toText: 'Adesivo Y',
          targetSkuCodes: [],
          sortOrder: 0,
        },
      ],
    });
    const skusQb = makeMockQueryBuilder({
      getManyResult: [
        {
          id: 3,
          communicationId: 77,
          productSkuId: 90,
          skuCode: '1455228',
          combinationLabel: 'BLACK/WHITE',
        },
      ],
    });
    const attCountQb = makeMockQueryBuilder({
      getRawManyResult: [{ communicationId: 77, count: 1 }],
    });

    vi.spyOn(AppDataSource, 'getRepository').mockImplementation((entity: unknown) => {
      if (entity === FactoryUnit) return unitRepo as never;
      if (entity === Brand) return brandRepo as never;
      if (entity === CommunicationUnitDispatch) return dispatchRepo as never;
      if (entity === CommunicationChange) {
        return { createQueryBuilder: vi.fn().mockReturnValue(changesQb) } as never;
      }
      if (entity === CommunicationSku) {
        return { createQueryBuilder: vi.fn().mockReturnValue(skusQb) } as never;
      }
      if (entity === CommunicationAttachment) {
        return { createQueryBuilder: vi.fn().mockReturnValue(attCountQb) } as never;
      }
      throw new Error('Unexpected repository');
    });

    const response = await listPublicCommunications({
      unitCode: 'SEST',
      brandCode: 'FILA',
      page: 1,
      limit: 20,
      includeMetadata: true,
    });

    expect(selectedColumns.length).toBeGreaterThan(0);
    expect(selectedColumns).not.toContain('c.rawBody');
    expect(selectedColumns).not.toContain('c.evaluationMatrix');

    expect(response.kpis).toEqual({ totalActive: 14, alerts24h: 3 });
    expect(response.metadata?.units).toHaveLength(1);
    expect(response.metadata?.brands).toHaveLength(1);
    expect(response.items).toHaveLength(1);

    const item = response.items[0];
    expect(item).not.toHaveProperty('rawBody');
    expect(item).not.toHaveProperty('evaluationMatrix');
    expect(item.senderName).toBe('Ana Engenharia');
    expect(item.approverName).toBe('Carlos PCP');
    expect(item.adjustedOrders).toEqual(['1234']);
    expect(item.changes).toHaveLength(1);
    expect(item.skus).toHaveLength(1);
    expect(item.attachmentCount).toBe(1);
  });

  it('confirmTvAlert validates Zod schema strictly and records TvConfirmation for ACTIVE dispatch', async () => {
    // Reject unknown fields (strict)
    expect(() =>
      tvConfirmBodySchema.parse({
        dispatchId: 101,
        unitCode: 'SEST',
        tvIdentifier: 'TV-FILA-01',
        extraField: 'should-fail',
      }),
    ).toThrow();

    const unitRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 1,
        code: 'SEST',
        name: 'Sudoeste',
        active: true,
        enableRequisitions: true,
      }),
    };

    const dispatchRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 101,
        factoryUnitId: 1,
        status: DispatchStatus.ACTIVE,
      }),
    };

    const confirmationRepo = {
      create: vi.fn((data) => data),
      save: vi.fn(async (entity) => ({
        ...entity,
        id: 555,
        confirmedAt: new Date('2026-12-03T14:20:00.000Z'),
      })),
    };

    vi.spyOn(AppDataSource, 'getRepository').mockImplementation((entity: unknown) => {
      if (entity === FactoryUnit) return unitRepo as never;
      if (entity === CommunicationUnitDispatch) return dispatchRepo as never;
      if (entity === TvConfirmation) return confirmationRepo as never;
      throw new Error('Unexpected repository');
    });

    const confirmed = await confirmTvAlert({
      dispatchId: 101,
      unitCode: 'sest',
      tvIdentifier: 'TV-FILA-01',
      confirmedByUser: 'Operador Linha 3',
    });

    expect(confirmed).toEqual({
      id: 555,
      dispatchId: 101,
      factoryUnitId: 1,
      unitCode: 'SEST',
      tvIdentifier: 'TV-FILA-01',
      confirmedByUser: 'Operador Linha 3',
      confirmedAt: '2026-12-03T14:20:00.000Z',
    });
  });

  it('validateStoredName rejects path traversal attempts', () => {
    expect(() => validateStoredName('../../etc/passwd')).toThrow();
    expect(() => validateStoredName('..\\secret.pdf')).toThrow();
    expect(() => validateStoredName('dir/file.png')).toThrow();
    expect(validateStoredName('170000-uuid-ficha_tecnica.pdf')).toBe(
      '170000-uuid-ficha_tecnica.pdf',
    );
  });
});
