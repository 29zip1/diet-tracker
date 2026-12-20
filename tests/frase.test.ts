import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IndiceAlimentos, type LinhaTbca } from '../src/services/busca';
import { prepararConfirmacao } from '../src/services/confirmacao';
import { numerosEmAlgarismos } from '../src/services/numeros';
import { lerFrase } from '../src/services/parser';
import { BASICOS } from '../src/services/basicos';

const tbca = JSON.parse(readFileSync(new URL('../public/dados/tbca.json', import.meta.url), 'utf-8')) as { itens: LinhaTbca[] };
const indice = new IndiceAlimentos(tbca.itens);

describe('números por extenso', () => {
  it('converte', () => {
    expect(numerosEmAlgarismos('cento e vinte gramas de arroz')).toBe('120 gramas de arroz');
    expect(numerosEmAlgarismos('quinze gramas')).toBe('15 gramas');
    expect(numerosEmAlgarismos('duas colheres e meia')).toBe('2.5 colheres');
    expect(numerosEmAlgarismos('uma e meia xícara')).toBe('1.5 xícara');
    expect(numerosEmAlgarismos('meia xícara de aveia')).toBe('0.5 xícara de aveia');
    expect(numerosEmAlgarismos('café meio a meio')).toBe('café meio a meio');
    expect(numerosEmAlgarismos('dois mil e quinhentos ml')).toBe('2500 ml');
    expect(numerosEmAlgarismos('1,5 kg')).toBe('1.5 kg');
    expect(numerosEmAlgarismos('trezentos e cinquenta gramas')).toBe('350 gramas');
  });
});

describe('frase do Jonas', () => {
  const frase = 'café da manhã, 150 ml de café com 15 g de leite em pó, 50 g de pão francês e 120 g de soja texturizada';
  it('separa refeição e itens', () => {
    const l = lerFrase(frase);
    expect(l.refeicao).toBe('cafe');
    expect(l.itens.map((i) => [i.quantidade, i.unidade, i.nome])).toEqual([
      [150, 'ml', 'café'],
      [15, 'g', 'leite em pó'],
      [50, 'g', 'pão francês'],
      [120, 'g', 'soja texturizada'],
    ]);
  });
  it('acha os alimentos e pergunta a soja e o leite em pó', () => {
    const c = prepararConfirmacao(frase, indice);
    const r = c.itens.map((i) => ({ nome: i.alimento?.nome, pend: i.pendente, op: i.opcoes.map((o) => o.rotulo ?? o.alimento.nome), kcal: i.macros?.kcal }));
    console.log(JSON.stringify(r, null, 1));
    expect(c.itens[0].alimento?.ref).toEqual({ tipo: 'tbca', codigo: 'BRC0007H' });
    expect(c.itens[2].alimento?.ref).toEqual({ tipo: 'tbca', codigo: 'BRC0002A' });
    expect(c.itens[3].pendente).toBe(true);
    expect(c.itens[3].opcoes.map((o) => o.rotulo)).toEqual(['Hidratada', 'Seca']);
  });
});

describe('outras frases', () => {
  const casos: [string, unknown][] = [
    ['no almoço comi 150 gramas de arroz, 1 concha de feijão e 120 g de frango grelhado', null],
    ['2 ovos cozidos e uma banana', null],
    ['jantar: duas colheres de sopa de azeite', null],
    ['pão francês 50g', null],
    ['cento e vinte gramas de batata doce', null],
    ['1 copo de leite desnatado', null],
    ['200 ml de iogurte natural', null],
    ['30g de whey', null],
    ['uma fatia de queijo minas', null],
    ['arroz e feijão', null],
    ['1 pote de iogurte grego', null],
    ['uma maçã', null],
    ['100 g de mandioca cozida', null],
    ['café com leite', null],
    ['café com açúcar 100 ml', null],
    ['3 colheres de sopa cheias de arroz integral', null],
    ['2 fatias de pão de forma integral', null],
    ['200 g de patinho moído', null],
    ['1 lata de atum', null],
  ];
  for (const [f] of casos) {
    it(f, () => {
      const c = prepararConfirmacao(f, indice);
      console.log(f, '=>', c.refeicao, JSON.stringify(c.itens.map((i) => [i.falado.nome, i.quantidadeTexto, i.alimento?.nome?.slice(0, 60), i.pendente ? 'PERGUNTA:' + i.opcoes.map((o) => o.rotulo ?? o.alimento.nome.slice(0, 40)).join(' / ') : '', i.macros ? Math.round(i.macros.kcal) : null, i.aviso ?? ''])));
      expect(c.itens.length).toBeGreaterThan(0);
    });
  }
});

describe('básicos', () => {
  it('todos os códigos existem', () => {
    const cods = new Set(tbca.itens.map((i) => i[0]));
    const faltam = Object.values(BASICOS).flatMap((b) => b.codigos).filter((c) => !cods.has(c));
    expect(faltam).toEqual([]);
  });
});
