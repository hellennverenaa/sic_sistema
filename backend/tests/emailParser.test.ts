import { describe, expect, it } from 'vitest';
import { CombinationScope } from '../src/entities/Communication';
import {
  parseEmail,
  ParserBrand,
  ParserFactoryUnit,
  ParserProductSku,
} from '../src/services/emailParser.service';

const FACTORY_UNITS: ParserFactoryUnit[] = [
  {
    id: 1,
    code: 'SEST',
    name: 'Santo Estêvão',
    aliases: ['SEST', 'SANTO ESTEVAO', 'FILIAL SEST'],
  },
  {
    id: 5,
    code: 'ITB',
    name: 'Itaberaba',
    aliases: ['ITB', 'ITABERABA'],
  },
];

const BRANDS: ParserBrand[] = [
  { id: 1, code: 'NIKE', name: 'Nike' },
  { id: 2, code: 'FILA', name: 'Fila' },
];

describe('emailParser.service', () => {
  it('parses multi-unit Veloce (Unidade: SEST/ITB) with 5 separated SKUs and 2 DE/PARA processes', () => {
    const productSkusByCode = new Map<string, ParserProductSku>([
      [
        '1455228',
        {
          id: 101,
          skuCode: '1455228',
          combination: null,
          modelId: 50,
          brandId: 2,
          modelName: 'TENIS FILA VELOCE MASCULINO',
        },
      ],
      [
        '1455229',
        {
          id: 102,
          skuCode: '1455229',
          combination: 'WHITE/NAVY',
          modelId: 50,
          brandId: 2,
          modelName: 'TENIS FILA VELOCE MASCULINO',
        },
      ],
    ]);

    const subject = 'COMUNICADO TÉCNICO - FILA VELOCE (Unidade: SEST/ITB)';
    const body = `
Projeto: PRJ-VELOCE-2026
Operação: DUBLAGEM

SEST: a partir das semanas 7-8
ITB: a partir da semana 9

SKUs afetados:
SKU 1455228 - TENIS FILA VELOCE MASCULINO BLACK/WHITE
SKU 1455229 - TENIS FILA VELOCE MASCULINO WHITE/NAVY
SKU 1455230 - TENIS FILA VELOCE MASCULINO RED/BLACK
SKU 1455231 - TENIS FILA VELOCE MASCULINO GREY/LIME
SKU 1455232 - TENIS FILA VELOCE MASCULINO BLUE/WHITE

PROCESSO: DUBLAGEM
De: Espuma PU 4mm densidade 28
Para: Espuma PU 6mm densidade 33

PROCESSO: COSTURA
De: Linha Poliéster 60 cor Preta
Para: Linha Poliéster 40 cor Grafite

Consumo: SIM
Ferramental: NÃO
`;

    const result = parseEmail(
      {
        subject,
        body,
        from: '"Maria Engenharia" <maria.engenharia@dass.com.br>',
      },
      {
        factoryUnits: FACTORY_UNITS,
        brands: BRANDS,
        productSkusByCode,
      },
    );

    expect(result.senderName).toBe('Maria Engenharia');
    expect(result.senderEmail).toBe('maria.engenharia@dass.com.br');
    expect(result.projectCode).toBe('PRJ-VELOCE-2026');
    expect(result.operation).toBe('DUBLAGEM');
    expect(result.brandId).toBe(2);
    expect(result.modelId).toBe(50);
    expect(result.combinationScope).toBe(CombinationScope.SPECIFIC_SKUS);

    expect(result.units).toHaveLength(2);
    expect(result.units).toEqual([
      {
        factoryUnitId: 1,
        unitCode: 'SEST',
        effectiveSchedule: 'a partir das semanas 7-8',
      },
      {
        factoryUnitId: 5,
        unitCode: 'ITB',
        effectiveSchedule: 'a partir da semana 9',
      },
    ]);

    expect(result.skus).toHaveLength(5);
    expect(result.skus[0]).toEqual({
      skuCode: '1455228',
      combinationLabel: 'TENIS FILA VELOCE MASCULINO BLACK/WHITE',
      productSkuId: 101,
      needsCombinationEnrichment: true,
    });
    expect(result.skus[1].needsCombinationEnrichment).toBe(false);
    expect(result.skus[4]).toEqual({
      skuCode: '1455232',
      combinationLabel: 'TENIS FILA VELOCE MASCULINO BLUE/WHITE',
      productSkuId: null,
      needsCombinationEnrichment: false,
    });

    expect(result.hasDePara).toBe(true);
    expect(result.changes).toEqual([
      {
        processName: 'DUBLAGEM',
        fromText: 'Espuma PU 4mm densidade 28',
        toText: 'Espuma PU 6mm densidade 33',
        targetSkuCodes: ['1455228', '1455229', '1455230', '1455231', '1455232'],
        sortOrder: 0,
      },
      {
        processName: 'COSTURA',
        fromText: 'Linha Poliéster 60 cor Preta',
        toText: 'Linha Poliéster 40 cor Grafite',
        targetSkuCodes: ['1455228', '1455229', '1455230', '1455231', '1455232'],
        sortOrder: 1,
      },
    ]);

    expect(result.evaluationMatrix).toEqual({
      Consumo: true,
      Ferramental: false,
    });
  });

  it('flags hasDePara = false when no De/Para block is present', () => {
    const result = parseEmail(
      {
        subject: 'Alteração Nike Air (Unidade: SEST)',
        body: 'Favor aplicar em todas as combinações a partir da semana 10.',
        senderName: 'Engenharia',
        senderEmail: 'eng@dass.com.br',
      },
      {
        factoryUnits: FACTORY_UNITS,
        brands: BRANDS,
      },
    );

    expect(result.hasDePara).toBe(false);
    expect(result.changes).toHaveLength(0);
    expect(result.combinationScope).toBe(CombinationScope.ALL_COMBINATIONS);
    expect(result.brandId).toBe(1);
  });
});
