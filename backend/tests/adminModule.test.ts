import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDataSource } from '../src/config/data-source';
import {
  adminHistoryQuerySchema,
  adminUsersQuerySchema,
  createAdminUserBodySchema,
  updateAdminUserBodySchema,
  updateBrandBodySchema,
  updateFactoryUnitBodySchema,
} from '../src/controllers/admin.controller';
import {
  ApprovalRule,
  ApprovalRuleType,
  AuditAction,
  AuditLog,
  Brand,
  FactoryUnit,
  UserRole,
} from '../src/entities';
import { AuthenticatedUser } from '../src/middlewares/auth.middleware';
import { getAdminSettings } from '../src/services/admin.service';
import { listAuditHistory, logAudit } from '../src/services/audit.service';

const masterUser: AuthenticatedUser = {
  authUserId: 'master-1',
  email: 'master@dass.com.br',
  displayName: 'Master Admin',
  role: UserRole.MASTER,
  factoryUnitId: null,
  brandId: null,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Admin Module Schemas, Audit & Aggregated Settings', () => {
  it('validates strict Zod schemas and rejects unknown properties', () => {
    expect(() =>
      createAdminUserBodySchema.parse({
        email: 'pcp@dass.com.br',
        displayName: 'João PCP',
        role: UserRole.PCP,
        unknownField: true,
      }),
    ).toThrow();

    expect(() =>
      updateAdminUserBodySchema.parse({
        role: UserRole.ADMIN_BRAND,
        extra: 'nope',
      }),
    ).toThrow();

    expect(() =>
      updateFactoryUnitBodySchema.parse({
        aliases: ['SEST', 'SANTO ESTEVAO'],
        enableRequisitions: true,
        hack: 1,
      }),
    ).toThrow();

    expect(() =>
      updateBrandBodySchema.parse({
        name: 'FILA',
        active: true,
        extra: 123,
      }),
    ).toThrow();

    const parsedUsersQuery = adminUsersQuerySchema.parse({});
    expect(parsedUsersQuery.page).toBe(1);
    expect(parsedUsersQuery.limit).toBe(10);

    const parsedHistoryQuery = adminHistoryQuerySchema.parse({});
    expect(parsedHistoryQuery.page).toBe(1);
    expect(parsedHistoryQuery.limit).toBe(15);
  });

  it('logAudit persists AuditLog and never throws when repository fails', async () => {
    const createSpy = vi.fn((data) => data);
    const saveSpy = vi.fn().mockResolvedValue({ id: 1 });

    vi.spyOn(AppDataSource, 'getRepository').mockImplementation((entity: unknown) => {
      if (entity === AuditLog) {
        return { create: createSpy, save: saveSpy } as never;
      }
      throw new Error('Unexpected repository');
    });

    await logAudit({
      action: AuditAction.DISPATCH_APPROVED,
      entityType: 'CommunicationUnitDispatch',
      entityId: 42,
      actorName: 'Maria PCP',
      actorEmail: 'maria@dass.com.br',
      factoryUnitCode: 'sest',
      summary: 'Comunicado #42 liberado',
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.DISPATCH_APPROVED,
        entityType: 'CommunicationUnitDispatch',
        entityId: '42',
        factoryUnitCode: 'SEST',
      }),
    );
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // Should not throw even when repository throws
    vi.spyOn(AppDataSource, 'getRepository').mockImplementation(() => {
      throw new Error('DB down');
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(
      logAudit({
        action: AuditAction.UNIT_UPDATED,
        entityType: 'FactoryUnit',
        entityId: 1,
        actorName: 'Master',
        summary: 'Test failure safety',
      }),
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalled();
  });

  it('listAuditHistory uses lean projection without metadata JSONB and applies filters', async () => {
    let selectedCols: string[] = [];
    const qb: Record<string, unknown> = {
      select: vi.fn((cols: string[]) => {
        selectedCols = cols;
        return qb;
      }),
      andWhere: vi.fn(() => qb),
      orderBy: vi.fn(() => qb),
      addOrderBy: vi.fn(() => qb),
      offset: vi.fn(() => qb),
      limit: vi.fn(() => qb),
      getMany: vi.fn().mockResolvedValue([
        {
          id: 9,
          action: AuditAction.RULE_CREATED,
          entityType: 'ApprovalRule',
          entityId: '3',
          actorName: 'Master Admin',
          actorEmail: 'master@dass.com.br',
          factoryUnitCode: 'SEST',
          summary: 'Regra criada',
          createdAt: new Date('2026-12-03T15:00:00.000Z'),
        },
      ]),
      getCount: vi.fn().mockResolvedValue(1),
    };

    vi.spyOn(AppDataSource, 'getRepository').mockImplementation((entity: unknown) => {
      if (entity === AuditLog) {
        return { createQueryBuilder: () => qb } as never;
      }
      throw new Error('Unexpected repository');
    });

    const result = await listAuditHistory(masterUser, {
      action: AuditAction.RULE_CREATED,
      unitCode: 'sest',
      search: 'Regra',
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      page: 1,
      limit: 15,
    });

    expect(selectedCols.length).toBeGreaterThan(0);
    expect(selectedCols).not.toContain('a.metadata');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].createdAt).toBe('2026-12-03T15:00:00.000Z');
    expect(result.pagination).toEqual({
      page: 1,
      limit: 15,
      total: 1,
      totalPages: 1,
    });
  });

  it('getAdminSettings returns units, brands and approvalRules in a single aggregated call', async () => {
    const unitRepo = {
      find: vi.fn().mockResolvedValue([
        {
          id: 1,
          code: 'SEST',
          name: 'Santo Estêvão',
          active: true,
          enableRequisitions: false,
          aliases: ['SEST', 'SANTO ESTEVAO'],
        },
      ]),
    };

    const brandRepo = {
      find: vi.fn().mockResolvedValue([
        { id: 1, code: 'FILA', name: 'FILA', active: true },
      ]),
    };

    const ruleQb: Record<string, unknown> = {
      leftJoinAndSelect: vi.fn(() => ruleQb),
      orderBy: vi.fn(() => ruleQb),
      getMany: vi.fn().mockResolvedValue([
        {
          id: 10,
          factoryUnitId: 1,
          factoryUnit: { code: 'SEST' },
          ruleType: ApprovalRuleType.PCP_LOCAL,
          approverIdentifier: 'pcp@dass.com.br',
          displayName: 'PCP SEST',
          active: true,
        },
      ]),
    };

    vi.spyOn(AppDataSource, 'getRepository').mockImplementation((entity: unknown) => {
      if (entity === FactoryUnit) return unitRepo as never;
      if (entity === Brand) return brandRepo as never;
      if (entity === ApprovalRule) return { createQueryBuilder: () => ruleQb } as never;
      throw new Error('Unexpected repository');
    });

    const settings = await getAdminSettings(masterUser);

    expect(settings.units).toHaveLength(1);
    expect(settings.units[0].aliases).toEqual(['SEST', 'SANTO ESTEVAO']);
    expect(settings.brands).toHaveLength(1);
    expect(settings.approvalRules).toHaveLength(1);
    expect(settings.approvalRules[0].unitCode).toBe('SEST');
  });
});
