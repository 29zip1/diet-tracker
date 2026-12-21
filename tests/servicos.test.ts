import { lerRotuloDaFoto } from '../src/services/rotuloFoto';
import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { BancoDieta } from '../src/database/db';
import { aplicarBackup, gerarBackup, gerarCsv, serializarBackup, validarBackup } from '../src/services/backup';
import { corDoDia, gramasDaMeta, metaDoDia, porcentagensDaMeta, proteinaAtingida } from '../src/services/metas';
import { conferirCalorias, lerRotulo } from '../src/services/rotulo';
import { converterProduto } from '../src/services/off';
import { gerarCalendario } from '../src/services/lembretes';
import { lerNumero } from '../src/services/numeros';
import { acharMedida, resolverQuantidade } from '../src/services/quantidade';
import type { Meta, Registro } from '../src/types';

const meta = (vigenteDesde: string, kcal: number, extra: Partial<Meta> = {}): Meta => ({
  id: vigenteDesde,
  vigenteDesde,
  kcal,
  modo: 'pct',
  protPct: 41,
  carbPct: 39,
  gordPct: 20,
  protG: 0,
  carbG: 0,
  gordG: 0,
  aguaMl: 2000,
  criadoEm: '2026-12-01T00:00:00Z',
  editadoEm: '2026-12-01T00:00:00Z',
  ...extra,
});

describe('metas', () => {
  it('confere a conta do Muse: 1.650 kcal com 41/39/20%', () => {
    expect(gramasDaMeta(meta('2026-12-01', 1650))).toEqual({ prot: 169, carb: 161, gord: 37 });
  });
  it('cada dia usa a meta da época', () => {
    const metas = [meta('2026-12-10', 1650), meta('2027-01-10', 1700, { protPct: 40 })];
    expect(metaDoDia(metas, '2026-12-20')!.kcal).toBe(1650);
    expect(metaDoDia(metas, '2027-01-10')!.kcal).toBe(1700);
    expect(metaDoDia(metas, '2026-12-01')!.kcal).toBe(1650); // antes da primeira: usa a primeira
  });
  it('gramas → porcentagem', () => {
    expect(porcentagensDaMeta(1650, 169, 161, 37)).toEqual({ prot: 41, carb: 39, gord: 20 });
  });
  it('cores com margem', () => {
    expect(corDoDia(1707, 1650, 5, 10)).toBe('verde'); // 3,5% acima
    expect(corDoDia(1538, 1650, 5, 10)).toBe('amarelo'); // 6,8% abaixo
    expect(corDoDia(2142, 1650, 5, 10)).toBe('vermelho');
    expect(proteinaAtingida(189, 169, 5)).toBe(true);
    expect(proteinaAtingida(121, 169, 5)).toBe(false);
  });
});

describe('rótulo', () => {
  it('tabela nova (100 g + porção)', () => {
    const t = `INFORMAÇÃO NUTRICIONAL
Porções por embalagem: 30
Porção: 30 g (1 scoop)
100 g 30 g %VD*
Valor energético (kcal) 380 114 6
Carboidratos totais (g) 6,7 2,0 1
Açúcares totais (g) 0 0
Proteínas (g) 86,7 26 52
Gorduras totais (g) 1,0 0,3 0
Gorduras saturadas (g) 0,5 0,2 1
Fibras alimentares (g) 0 0 0
Sódio (mg) 150 45 2`;
    const r = lerRotulo(t);
    expect(r.por100).toMatchObject({ kcal: 380, carb: 6.7, prot: 86.7, gord: 1 });
    expect(r.porcaoGramas).toBe(30);
  });
  it('tabela antiga (só porção)', () => {
    const t = `Porção de 25 g (1 fatia)
Valor energético 70 kcal = 294 kJ 4%
Carboidratos 12 g 4%
Proteínas 2,5 g 3%
Gorduras totais 1,2 g 2%`;
    const r = lerRotulo(t);
    expect(r.por100.kcal).toBe(280);
    expect(r.por100.carb).toBe(48);
    expect(r.por100.prot).toBe(10);
    expect(r.por100.gord).toBe(4.8);
  });
  it('confere calorias', () => {
    expect(conferirCalorias({ kcal: 380, prot: 86.7, carb: 6.7, gord: 1 }).ok).toBe(true);
    expect(conferirCalorias({ kcal: 100, prot: 30, carb: 30, gord: 10 }).ok).toBe(false);
  });
});

describe('Open Food Facts', () => {
  it('converte produto', () => {
    const p = converterProduto(
      { code: '789', product_name: 'Leite em pó desnatado', brands: 'Camponesa, Outra', nutriments: { 'energy-kcal_100g': 355, proteins_100g: 34, carbohydrates_100g: 52, fat_100g: 1 } },
      '789',
    )!;
    expect(p.marca).toBe('Camponesa');
    expect(p.por100).toEqual({ kcal: 355, prot: 34, carb: 52, gord: 1 });
    expect(p.incompleto).toBe(false);
  });
  it('energia só em kJ', () => {
    const p = converterProduto({ product_name: 'X', nutriments: { energy_100g: 1000 } })!;
    expect(p.por100.kcal).toBe(239);
    expect(p.incompleto).toBe(true);
  });
});

describe('quantidades', () => {
  const medidas = [
    { nome: 'Colher sopa cheia', gramas: 25 },
    { nome: 'Colher sopa rasa', gramas: 15 },
    { nome: 'Pedaço/ Unidade/ Fatia (M)', gramas: 50 },
    { nome: 'Copo americano duplo', gramas: 240, ml: 240 },
  ];
  it('acha medidas', () => {
    expect(acharMedida(medidas, 'colher-sopa', null)!.gramas).toBe(25);
    expect(acharMedida(medidas, 'colher-sopa', 'rasa')!.gramas).toBe(15);
    expect(acharMedida(medidas, 'unidade', null)!.gramas).toBe(50);
    expect(acharMedida(medidas, 'fatia', null)!.gramas).toBe(50);
    expect(acharMedida(medidas, 'concha', null)).toBeNull();
  });
  it('resolve', () => {
    const a = { medidas, base: 'g' as const, chave: 'x' };
    expect(resolverQuantidade({ quantidade: 2, unidade: 'colher-sopa', tamanho: null }, a).gramas).toBe(50);
    expect(resolverQuantidade({ quantidade: 1.5, unidade: 'kg', tamanho: null }, a).gramas).toBe(1500);
    expect(resolverQuantidade({ quantidade: 1, unidade: 'pote', tamanho: null }, a).gramas).toBeNull();
    expect(resolverQuantidade({ quantidade: 1, unidade: 'pote', tamanho: null }, a, new Map([['x|pote', 170]])).gramas).toBe(170);
  });
  it('lê números brasileiros', () => {
    expect(lerNumero('1.650')).toBe(1650);
    expect(lerNumero('36,5')).toBe(36.5);
    expect(lerNumero('')).toBeNull();
  });
});

describe('lembretes', () => {
  it('gera calendário diário com alerta', () => {
    const t = gerarCalendario([{ id: 'a', rotulo: 'Registrar o almoço', hora: '13:30' }], new Date(2026, 11, 20, 10));
    expect(t).toContain('DTSTART:20261220T133000');
    expect(t).toContain('RRULE:FREQ=DAILY');
    expect(t).toContain('BEGIN:VALARM');
  });
});

describe('backup', () => {
  let db: BancoDieta;
  beforeEach(async () => {
    db = new BancoDieta(`teste-${Math.random()}`);
    await db.open();
  });
  const reg = (id: string): Registro => ({
    id,
    data: '2026-12-20',
    refeicao: 'cafe',
    ordem: 1,
    nome: 'Pão francês',
    quantidadeTexto: '50 g',
    gramas: 50,
    macros: { kcal: 150, prot: 4.9, carb: 29.5, gord: 1.1 },
    ref: { tipo: 'tbca', codigo: 'BRC0002A' },
    criadoEm: '2026-12-20T10:00:00Z',
    editadoEm: '2026-12-20T10:00:00Z',
  });
  it('salva, valida e restaura', async () => {
    await db.registros.bulkAdd([reg('a'), reg('b')]);
    await db.metas.add(meta('2026-12-20', 1650));
    const arq = await gerarBackup(db, '1.0.0');
    const texto = serializarBackup(arq);
    const v = await validarBackup(texto);
    expect(v.ok).toBe(true);
    const outro = new BancoDieta(`teste-${Math.random()}`);
    await outro.open();
    if (v.ok) await aplicarBackup(outro, v.arquivo);
    expect(await outro.registros.count()).toBe(2);
    expect(await outro.metas.count()).toBe(1);
  });
  it('recusa arquivo alterado', async () => {
    await db.registros.add(reg('a'));
    const arq = await gerarBackup(db, '1.0.0');
    const texto = serializarBackup(arq).replace('"kcal": 150', '"kcal": 999');
    const v = await validarBackup(texto);
    expect(v.ok).toBe(false);
  });
  it('planilha', () => {
    const csv = gerarCsv([reg('a')]);
    expect(csv).toContain('20/12/2026;Café da manhã;Pão francês;50 g;50;150;4,9;29,5;1,1');
  });
});

// ---------- 1.1: conferência do Open Food Facts (casos reais de 20/12/2026) ----------

describe('Open Food Facts: conferência dos números', () => {
  it('Nescau só com valores do preparado: incompleto, nunca 0', () => {
    const p = converterProduto({
      code: '7891000412855',
      product_name: 'Achocolatado em pó Nescau',
      nutriments: { 'energy-kcal_prepared_100g': 86, 'proteins_prepared_100g': 3.5, 'carbohydrates_prepared_100g': 13, 'fat_prepared_100g': 2.1 },
    })!;
    expect(p.incompleto).toBe(true);
    expect(p.soPreparado).toBe(true);
  });
  it('Nescau com valor do preparado no lugar do pó: aviso', () => {
    const p = converterProduto({ product_name: 'Achocolatado em pó Nescau 550 g Refil', nutriments: { 'energy-kcal_100g': 86, proteins_100g: 3.5, carbohydrates_100g: 13, fat_100g: 2.1 } })!;
    expect(p.avisos.length).toBeGreaterThan(0);
  });
  it('Nescau com 51 g de sal: aviso', () => {
    const p = converterProduto({ product_name: 'Achocolatado em pó Nescau', nutriments: { 'energy-kcal_100g': 69, proteins_100g: 0.6, carbohydrates_100g: 16, fat_100g: 0.3, salt_100g: 51 } })!;
    expect(p.avisos.some((a) => a.includes('sal'))).toBe(true);
  });
  it('Ketchup Cepêra com kcal e kJ que não batem: aviso', () => {
    const p = converterProduto({ product_name: 'Ketchup Original Cepêra', nutriments: { 'energy-kcal_100g': 17.5, 'energy-kj_100g': 450, proteins_100g: 1.5, carbohydrates_100g: 25, fat_100g: 0 } })!;
    expect(p.avisos.length).toBeGreaterThan(0);
  });
  it('Leite em pó Camponesa com valor de porção (129 kcal): aviso', () => {
    const p = converterProduto({ product_name: 'Leite em Pó Integral Camponesa 200g', nutriments: { 'energy-kcal_100g': 129, proteins_100g: 6.6, carbohydrates_100g: 9.8, fat_100g: 7 } })!;
    expect(p.avisos.length).toBeGreaterThan(0);
  });
  it('Leite em pó desnatado Camponesa certo: sem aviso', () => {
    const p = converterProduto({ brands: ['xx:Camponesa'], product_name: 'Leite em Pó Desnatado', nutriments: { 'energy-kcal_100g': 355, proteins_100g: 34, carbohydrates_100g: 55, fat_100g: 0 } })!;
    expect(p.avisos).toEqual([]);
    expect(p.marca).toBe('Camponesa');
  });
});

describe('rótulo: campos completos e "não contém"', () => {
  it('parmesão Isis só com a porção', async () => {
    const { lerRotulo } = await import('../src/services/rotulo');
    const r = lerRotulo(
      'Porção: 10 g (1 colher de sopa)\nValor energético 45 kcal\nProteínas 3,9 g\nGorduras totais 3,3 g\nGorduras saturadas 2,0 g\nSódio 159 mg\nNão contém quantidades significativas de carboidratos, açúcares totais, açúcares adicionados, gorduras trans e fibras alimentares.',
    );
    expect(r.por100).toMatchObject({ kcal: 450, prot: 39, gord: 33, carb: 0, saturada: 20, trans: 0, fibra: 0 });
  });
});

describe('foto da tabela (leitor no aparelho)', () => {
  // textos reais que o leitor tirou da foto do Nescau (no navegador e no computador)
  const navegador = `INFORMAÇÃO NUTRICIONAL
Porções por embalagem: Cerca de 18
Porção: 209 (2 colheres de sopa) o
NE o 1oomI"] 209 VD"
Valorenergético (kcal) — —=—=&86 76 4.
Carboidratos (gq —=—=—=————=—=—=13 17 6
Agicares totais (g) === 12 | 19
Açúcares adicionados (q) | 7 , 15%
Proteinas (9) 35 206) 1,
Gorduras totais (g) 1221 104 1.
Gorduras saturadas (q) = = 13 02, +—`;
  const computador = `Porção: 209 (2 colheres de sopa) o
E o 1oomI"] 209 VD"
Valorenergético (kcal) — —=—=&86 76 4.
Carboidratos (gq === 13 17 8)
Protenas (g) 35 06, 1,
Gorduras totais (g) ca 04, 1.`;

  it('Nescau: usa a coluna da porção (20 g), não a do preparado (100 ml), e acerta os números', () => {
    const r = lerRotuloDaFoto(navegador);
    expect(r.seguro).toBe(true);
    expect(r.por100).toEqual({ kcal: 380, carb: 85, prot: 3, gord: 2 });
    expect(r.porcaoGramas).toBe(20);
  });

  it('o que fica em dúvida fica em branco, nunca um número inventado', () => {
    const r = lerRotuloDaFoto(computador);
    expect(r.por100).toEqual({ kcal: 380, carb: 85, prot: 3 });
  });

  it('tabela com coluna de 100 g e vírgulas lidas certo', () => {
    const r = lerRotuloDaFoto(`Porção: 30 g (1 xícara)
100 g 30 g %VD*
Valor energético (kcal) 400 120 6
Carboidratos (g) 70 21 7
Proteínas (g) 10 3,0 6
Gorduras totais (g) 8,5 2,6 4`);
    expect(r.por100).toEqual({ kcal: 400, carb: 70, prot: 10, gord: 8.5 });
  });

  it('leitura ruim: não preenche nada', () => {
    const r = lerRotuloDaFoto(`Porção: 20 g
100 mi 209 %V0
Valorenergótico (kiçal) 86 76 4
camoeos (o) 18 IM
Proteinas(g) 35 06 1
Sodiras totais (9) 21 04 1`);
    expect(r.seguro).toBe(false);
    expect(r.por100).toEqual({});
  });
});
