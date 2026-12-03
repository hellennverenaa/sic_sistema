import 'reflect-metadata';
import { IsNull } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { ApprovalRule, ApprovalRuleType, Brand, FactoryUnit } from '../entities';

const FACTORY_UNITS = [
  {
    id: 1,
    code: 'SEST',
    name: 'Santo Estêvão',
    active: true,
    enableRequisitions: true,
    aliases: ['SEST', 'SANTO ESTEVAO', 'SANTO ESTÊVÃO', 'FILIAL SEST'],
  },
  {
    id: 2,
    code: 'SAJ',
    name: 'Santo Antônio de Jesus',
    active: true,
    enableRequisitions: true,
    aliases: ['SAJ', 'SANTO ANTONIO DE JESUS', 'SANTO ANTÔNIO DE JESUS'],
  },
  {
    id: 5,
    code: 'ITB',
    name: 'Itaberaba',
    active: true,
    enableRequisitions: true,
    aliases: ['ITB', 'ITABERABA'],
  },
  {
    id: 6,
    code: 'VDC',
    name: 'Vitória da Conquista',
    active: true,
    enableRequisitions: true,
    aliases: ['VDC', 'VITORIA DA CONQUISTA', 'VITÓRIA DA CONQUISTA'],
  },
  {
    id: 7,
    code: 'ITP',
    name: 'Itapipoca',
    active: true,
    enableRequisitions: true,
    aliases: ['ITP', 'ITAPIPOCA'],
  },
  {
    id: 8,
    code: 'IVT',
    name: 'Ivoti',
    active: false,
    enableRequisitions: false,
    aliases: ['IVT', 'IVOTI'],
  },
];

const BRANDS = [
  { code: 'NIKE', name: 'Nike', active: true },
  { code: 'FILA', name: 'Fila', active: true },
  { code: 'OSKLEN', name: 'Osklen', active: true },
  { code: 'UMBRO', name: 'Umbro', active: true },
];

const APPROVAL_RULES = [
  {
    factoryUnitId: 1,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'gilvan',
    displayName: 'Gilvan (PCP Local SEST)',
    active: true,
  },
  {
    factoryUnitId: 1,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'vinicius.leal',
    displayName: 'Vinicius Leal (PCP Local SEST)',
    active: true,
  },
  {
    factoryUnitId: 1,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'hellen',
    displayName: 'Hellen (PCP Local SEST)',
    active: true,
  },
  {
    factoryUnitId: 5,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'humberson',
    displayName: 'Humberson (PCP Local ITB)',
    active: true,
  },
  {
    factoryUnitId: 5,
    ruleType: ApprovalRuleType.PCP_LOCAL,
    approverIdentifier: 'carolina.santana',
    displayName: 'Carolina Santana (PCP Local ITB)',
    active: true,
  },
  {
    factoryUnitId: null,
    ruleType: ApprovalRuleType.PCP_CORPORATE,
    approverIdentifier: 'vinicius.baldissera',
    displayName: 'Vinicius Baldissera (PCP Corporativo)',
    active: true,
  },
  {
    factoryUnitId: null,
    ruleType: ApprovalRuleType.VIA_VERDE,
    approverIdentifier: 'alexandra.mezz',
    displayName: 'Alexandra Mezz (Via Verde)',
    active: true,
  },
];

export async function runInitialSeed(): Promise<void> {
  const unitRepo = AppDataSource.getRepository(FactoryUnit);
  const brandRepo = AppDataSource.getRepository(Brand);
  const ruleRepo = AppDataSource.getRepository(ApprovalRule);

  await unitRepo.upsert(FACTORY_UNITS, ['id']);
  await brandRepo.upsert(BRANDS, ['code']);

  for (const rule of APPROVAL_RULES) {
    const existing = await ruleRepo.findOne({
      where: {
        factoryUnitId: rule.factoryUnitId === null ? IsNull() : rule.factoryUnitId,
        ruleType: rule.ruleType,
        approverIdentifier: rule.approverIdentifier,
      },
    });

    if (!existing) {
      await ruleRepo.save(ruleRepo.create(rule));
    }
  }
}

if (require.main === module) {
  (async () => {
    try {
      await AppDataSource.initialize();
      await runInitialSeed();
      console.log('✅ Initial seed completed successfully.');
    } catch (error) {
      console.error('❌ Failed to run initial seed:', error);
      process.exitCode = 1;
    } finally {
      if (AppDataSource.isInitialized) {
        await AppDataSource.destroy();
      }
    }
  })();
}
