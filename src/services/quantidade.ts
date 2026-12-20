// Converte "2 colheres de sopa" em gramas, usando as medidas caseiras do alimento.
import type { Macros, Medida } from '../types';
import type { AlimentoBusca } from './busca';
import type { Unidade } from './parser';
import { normalizar } from './texto';

export const UNIDADES_PESO: Unidade[] = ['g', 'kg', 'ml', 'l'];

const NOMES: Record<Unidade, [string, string]> = {
  g: ['g', 'g'],
  kg: ['kg', 'kg'],
  ml: ['ml', 'ml'],
  l: ['litro', 'litros'],
  'colher-sopa': ['colher de sopa', 'colheres de sopa'],
  'colher-sobremesa': ['colher de sobremesa', 'colheres de sobremesa'],
  'colher-cha': ['colher de chá', 'colheres de chá'],
  'colher-cafe': ['colher de café', 'colheres de café'],
  'colher-servir': ['colher de servir', 'colheres de servir'],
  xicara: ['xícara', 'xícaras'],
  copo: ['copo', 'copos'],
  concha: ['concha', 'conchas'],
  escumadeira: ['escumadeira', 'escumadeiras'],
  prato: ['prato', 'pratos'],
  fatia: ['fatia', 'fatias'],
  pedaco: ['pedaço', 'pedaços'],
  porcao: ['porção', 'porções'],
  unidade: ['unidade', 'unidades'],
  scoop: ['scoop', 'scoops'],
  lata: ['lata', 'latas'],
  pote: ['pote', 'potes'],
  sache: ['sachê', 'sachês'],
  dose: ['dose', 'doses'],
};

const PROCURA: Record<Unidade, string[]> = {
  g: [], kg: [], ml: [], l: [],
  'colher-sopa': ['colher sopa'],
  'colher-sobremesa': ['colher sobremesa'],
  'colher-cha': ['colher cha'],
  'colher-cafe': ['colher cafe'],
  'colher-servir': ['colher servir'],
  xicara: ['xicara'],
  copo: ['copo americano duplo', 'copo americano pequeno', 'copo'],
  concha: ['concha'],
  escumadeira: ['escumadeira'],
  prato: ['prato fundo', 'prato raso', 'prato'],
  fatia: ['fatia', 'pedaco unidade fatia'],
  pedaco: ['pedaco', 'pedaco unidade fatia', 'unidade'],
  porcao: ['porcao media', 'porcao'],
  unidade: ['unidade media', 'pedaco unidade fatia', 'unidade', 'un', 'pedaco', 'porcao media'],
  scoop: ['scoop', 'dosador', 'medida'],
  lata: ['lata'],
  pote: ['pote'],
  sache: ['sache'],
  dose: ['dose', 'taca', 'calice'],
};

export function nomeUnidade(u: Unidade, quantidade: number): string {
  const [um, varios] = NOMES[u];
  return quantidade > 1 ? varios : um;
}

export function formatarNumero(n: number, casas = 1): string {
  const f = 10 ** casas;
  const v = Math.round(n * f) / f;
  return v.toLocaleString('pt-BR', { maximumFractionDigits: casas });
}

function contemPalavras(nome: string, chave: string): boolean {
  const n = ' ' + normalizar(nome) + ' ';
  return chave.split(' ').every((p) => n.includes(' ' + p + ' ') || n.includes(' ' + p));
}

/** Acha a medida caseira do alimento que corresponde à unidade falada. */
export function acharMedida(medidas: Medida[], unidade: Unidade, tamanho: string | null): Medida | null {
  for (const chave of PROCURA[unidade]) {
    let achadas = medidas.filter((m) => contemPalavras(m.nome, chave));
    if (achadas.length === 0) continue;
    if (tamanho) {
      const t = achadas.filter((m) => normalizar(m.nome).includes(tamanho));
      if (t.length > 0) achadas = t;
    } else if (achadas.length > 1) {
      const cheia = achadas.filter((m) => /cheia|media|duplo|fundo/.test(normalizar(m.nome)));
      if (cheia.length > 0) achadas = cheia;
    }
    return achadas[0];
  }
  return null;
}

export interface Quantidade {
  quantidade: number;
  unidade: Unidade;
  tamanho: string | null;
}

export interface QuantidadeResolvida {
  gramas: number | null;
  texto: string;
  /** Quando o app não sabe o peso da medida: o que falta perguntar. */
  falta?: string;
}

/** Calcula o peso em gramas de uma quantidade falada. */
export function resolverQuantidade(
  q: Quantidade,
  alimento: Pick<AlimentoBusca, 'medidas' | 'base' | 'chave'>,
  aprendidas?: Map<string, number>,
): QuantidadeResolvida {
  const n = q.quantidade;
  const numero = formatarNumero(n, 2);
  switch (q.unidade) {
    case 'g':
      return { gramas: n, texto: `${numero} g` };
    case 'kg':
      return { gramas: n * 1000, texto: `${numero} kg` };
    case 'ml':
    case 'l': {
      const ml = q.unidade === 'l' ? n * 1000 : n;
      let gramas = ml;
      if (alimento.base === 'g') {
        const comMl = alimento.medidas.find((m) => m.ml && m.ml > 0);
        if (comMl?.ml) gramas = (ml * comMl.gramas) / comMl.ml;
      }
      return {
        gramas,
        texto: q.unidade === 'l' ? `${numero} ${nomeUnidade('l', n)}` : `${numero} ml`,
      };
    }
    default: {
      const tam = q.tamanho ? ` ${q.tamanho}${n > 1 && /a$|o$/.test(q.tamanho) ? 's' : ''}` : '';
      const base = `${numero} ${nomeUnidade(q.unidade, n)}${tam}`;
      const aprendida = aprendidas?.get(`${alimento.chave}|${q.unidade}`);
      if (aprendida) {
        const g = aprendida * n;
        return { gramas: g, texto: `${base} (${formatarNumero(g)} g)` };
      }
      const medida = acharMedida(alimento.medidas, q.unidade, q.tamanho);
      if (!medida) {
        return { gramas: null, texto: base, falta: `Quantos gramas tem 1 ${nomeUnidade(q.unidade, 1)}?` };
      }
      const g = medida.gramas * n;
      return { gramas: g, texto: `${base} (${formatarNumero(g)} g)` };
    }
  }
}

export function calcularMacros(por100: Macros, gramas: number): Macros {
  const f = gramas / 100;
  return { kcal: por100.kcal * f, prot: por100.prot * f, carb: por100.carb * f, gord: por100.gord * f };
}

export function somarMacros(lista: Macros[]): Macros {
  return lista.reduce(
    (s, m) => ({ kcal: s.kcal + m.kcal, prot: s.prot + m.prot, carb: s.carb + m.carb, gord: s.gord + m.gord }),
    { kcal: 0, prot: 0, carb: 0, gord: 0 },
  );
}
