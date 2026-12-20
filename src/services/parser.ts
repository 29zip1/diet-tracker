// Lê a frase falada ou escrita e separa a refeição e os itens, cada um com
// quantidade, unidade e o nome do alimento. Não procura alimento: isso é da busca.
import type { Refeicao } from '../types';
import { numerosEmAlgarismos } from './numeros';
import { semAcento } from './texto';

export type Unidade =
  | 'g' | 'kg' | 'ml' | 'l'
  | 'colher-sopa' | 'colher-sobremesa' | 'colher-cha' | 'colher-cafe' | 'colher-servir'
  | 'xicara' | 'copo' | 'concha' | 'escumadeira' | 'prato' | 'fatia' | 'pedaco' | 'porcao'
  | 'unidade' | 'scoop' | 'lata' | 'pote' | 'sache' | 'dose';

export interface ItemFalado {
  /** Trecho como foi dito: "120 g de soja texturizada". */
  texto: string;
  /** Nome do alimento como foi dito: "soja texturizada". */
  nome: string;
  quantidade: number | null;
  unidade: Unidade | null;
  /** Detalhe da medida: "cheia", "rasa", "duplo", "pequeno", "fundo", "raso". */
  tamanho: string | null;
}

export interface FraseLida {
  refeicao: Refeicao | null;
  itens: ItemFalado[];
}

// Expressões sem acento (o texto é comparado já sem acento).
const UNIDADES: [Unidade, string][] = [
  ['kg', 'kg|quilos?|kilos?|quilogramas?'],
  ['g', 'gramas?|grs?|g'],
  ['ml', 'mililitros?|mls?'],
  ['l', 'litros?|l'],
  ['colher-sopa', 'colher(?:es)?\\s+(?:de\\s+)?sopa|cs'],
  ['colher-sobremesa', 'colher(?:es)?\\s+(?:de\\s+)?sobremesa'],
  ['colher-cha', 'colher(?:es)?\\s+(?:de\\s+)?cha|colherinhas?'],
  ['colher-cafe', 'colher(?:es)?\\s+(?:de\\s+)?cafe'],
  ['colher-servir', 'colher(?:es)?\\s+(?:de\\s+)?(?:servir|arroz(?=\\s+(?:de|do|da)\\s))|colheroes|colherao'],
  ['colher-sopa', 'colher(?:es)?'],
  ['xicara', 'xicaras?(?:\\s+de\\s+cha)?|xic'],
  ['copo', 'copos?(?:\\s+americanos?)?'],
  ['concha', 'conchas?'],
  ['escumadeira', 'escumadeiras?'],
  ['prato', 'pratos?'],
  ['fatia', 'fatias?|rodelas?'],
  ['pedaco', 'pedacos?|bifes?|files?|postas?|filezinhos?'],
  ['porcao', 'porcoes|porcao'],
  ['unidade', 'unidades?|unid|und|un'],
  ['scoop', 'scoops?|dosador(?:es)?|medidores?|medidas?'],
  ['lata', 'latas?|latinhas?'],
  ['pote', 'potes?|potinhos?'],
  ['sache', 'saches?|sachets?'],
  ['dose', 'doses?|tacas?|calices?'],
];

const TAMANHOS = 'cheias?|rasas?|duplos?|pequenos?|grandes?|medios?|medias?|fundos?|rasos?|cheios?';

const UNIDADE_RE = UNIDADES.map(([, re]) => `(?:${re})`).join('|');

function qualUnidade(trecho: string): Unidade | null {
  const t = trecho.trim();
  for (const [u, re] of UNIDADES) {
    if (new RegExp(`^(?:${re})$`).test(t)) return u;
  }
  return null;
}

function normalizarTamanho(t: string | undefined): string | null {
  if (!t) return null;
  const s = t.replace(/s$/, '');
  if (s === 'cheia' || s === 'cheio') return 'cheia';
  if (s === 'rasa') return 'rasa';
  if (s === 'raso') return 'raso';
  if (s === 'duplo' || s === 'grande') return 'duplo';
  if (s === 'pequeno') return 'pequeno';
  if (s === 'fundo') return 'fundo';
  return null;
}

const REFEICOES_RE: [Refeicao, RegExp][] = [
  ['cafe', /\b(?:(?:no|na|do|de|pro|para o)\s+)?(?:cafe\s+da\s+manha|cafe-da-manha|desjejum|primeira\s+refeicao)\b/],
  ['almoco', /\b(?:(?:no|do|de|pro|para o)\s+)?(?:almoco|almocei)\b/],
  ['jantar', /\b(?:(?:no|na|do|da|de|pro|para o|para a)\s+)?(?:jantar|janta|jantei)\b/],
  [
    'lanches',
    /\b(?:(?:no|na|do|da|de|pro|para o)\s+)?(?:lanches?(?:\s+da\s+(?:manha|tarde|noite))?|lanchei|ceia|merenda|pre[\s-]?treino|pos[\s-]?treino|outros)\b/,
  ],
];

// Expressões de ligação e verbos de comer e beber, que o ditado deixa no meio da frase.
// Viram separador de item ("e além do mais bebi um café" → ", um café").
const LIGACOES = new RegExp(
  [
    '\\b(?:e\\s+)?(?:eu\\s+)?(?:comi|tomei|bebi|almocei|jantei|lanchei|belisquei|provei)\\b',
    '\\b(?:e\\s+)?alem\\s+d[eoa]s?\\s+mais\\b',
    '\\b(?:e\\s+)?alem\\s+d(?:e|o|a|os|as|isso)\\b',
    '\\b(?:e\\s+)?ainda\\b',
    '\\b(?:e\\s+)?(?:tambem|depois|ai|entao|tipo assim|mais ou menos)\\b',
    '\\b(?:e\\s+)?(?:pra|para)\\s+beber\\b',
    '\\bde\\s+sobremesa\\b',
  ].join('|'),
  'g',
);

/** Apaga trechos do texto (mantendo o tamanho, posição a posição) e põe um separador. */
function apagar(texto: string, plano: string, re: RegExp, troca: string): [string, string] {
  let t = texto;
  let p = plano;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(plano))) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const pre = (troca + ' '.repeat(m[0].length)).slice(0, m[0].length);
    t = t.slice(0, m.index) + pre + t.slice(m.index + m[0].length);
    p = p.slice(0, m.index) + pre + p.slice(m.index + m[0].length);
  }
  return [t, p];
}

const ENCHIMENTO = /^(?:e\s+|eu\s+)?(?:comi|tomei|bebi|almocei|jantei|lanchei|foi|teve|tive|hoje|agora|registrar|registra|anota|anotar|adiciona|adicionar|coloca|colocar|mais|tambem|depois|e)\b\s*/;

/** Lê a frase inteira. */
export function lerFrase(frase: string, conhecido?: (nome: string) => boolean): FraseLida {
  let texto = numerosEmAlgarismos(frase).replace(/\s+/g, ' ').trim();
  let plano = semAcento(texto);

  let refeicao: Refeicao | null = null;
  for (const [r, re] of REFEICOES_RE) {
    const m = re.exec(plano);
    // "lanche" no meio de um nome de alimento ("pão de lanche") não conta como refeição
    if (m && (r !== 'lanches' || m.index < 25)) {
      refeicao = r;
      texto = texto.slice(0, m.index) + ' '.repeat(m[0].length) + texto.slice(m.index + m[0].length);
      plano = semAcento(texto);
      break;
    }
  }
  // "café 150 ml de café...": o primeiro "café" é a refeição
  if (!refeicao) {
    const m = /^\s*cafe(?=\s+\d)/.exec(plano);
    if (m) {
      refeicao = 'cafe';
      texto = ' '.repeat(m[0].length) + texto.slice(m[0].length);
      plano = semAcento(texto);
    }
  }

  [texto, plano] = apagar(texto, plano, LIGACOES, ',');

  // Separadores de item: vírgula, ponto e vírgula, quebra de linha, "+", " e ", " mais ",
  // e "com" quando vem uma quantidade depois ("café com 15 g de leite").
  const sep = /\s*(?:[,;\n+]|\.(?=\s|$)|:)\s*|\s+(?:e|mais|tambem|depois)\s+|\s+com\s+(?=\d)/g;
  const partes: [number, number][] = [];
  let ini = 0;
  let m: RegExpExecArray | null;
  while ((m = sep.exec(plano))) {
    partes.push([ini, m.index]);
    ini = m.index + m[0].length;
  }
  partes.push([ini, plano.length]);

  const itens: ItemFalado[] = [];
  for (const [a, b] of partes) {
    for (const [c, d] of porQuantidades(plano, a, b)) {
      for (const trecho of porCom(texto.slice(c, d), conhecido).flatMap((t) => porNomes(t, conhecido))) {
        const so = soQuantidade(trecho);
        if (so) {
          // "pão francês 50 g", "1 melão 150 g": a quantidade é do item anterior
          const ant = itens[itens.length - 1];
          if (ant && (ant.quantidade === null || ant.unidade === 'unidade' || ant.unidade === 'fatia')) {
            ant.quantidade = so.quantidade;
            ant.unidade = so.unidade;
            ant.texto = `${ant.texto} ${trecho.trim()}`;
          }
          continue;
        }
        const item = lerItem(trecho);
        if (item) itens.push(item);
      }
    }
  }
  return { refeicao, itens };
}

/** Cada quantidade nova no meio do trecho começa um item novo ("120 g de arroz 80 g de feijão"). */
function porQuantidades(plano: string, a: number, b: number): [number, number][] {
  const r: [number, number][] = [];
  const trecho = plano.slice(a, b);
  const re = /(^|\s)(\d+(?:\.\d+)?)\s*(?=[a-z%]|$)/g;
  let inicio = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(trecho))) {
    const pos = m.index + m[1].length;
    if (pos === 0 || trecho.slice(inicio, pos).trim() === '') continue;
    const antes = trecho.slice(0, pos).trim().split(/\s+/).pop() ?? '';
    const depois = trecho.slice(pos + m[2].length).trim().split(/\s+/)[0] ?? '';
    // "pão de 7 grãos", "omelete de 2 ovos", "integral 12 grãos", "leite 2%"
    if (/^(?:de|do|da|dos|das|x)$/.test(antes)) continue;
    if (/^(?:graos?|%|anos?|horas?|minutos?|min|cereais|camadas?)$/.test(depois)) continue;
    r.push([a + inicio, a + pos]);
    inicio = pos;
  }
  r.push([a + inicio, b]);
  return r;
}

/**
 * "pão na chapa com manteiga" são dois itens; "café com leite" e "café com açúcar" são um só
 * (quando o nome junto é um alimento conhecido).
 */
function porCom(trecho: string, conhecido?: (nome: string) => boolean): string[] {
  const plano = semAcento(trecho);
  const m = /\s+com\s+(?!\d)/.exec(plano);
  if (!m) return [trecho];
  const antes = trecho.slice(0, m.index);
  const depois = trecho.slice(m.index + m[0].length);
  if (!depois.trim() || !antes.trim()) return [trecho];
  const it = lerItem(trecho);
  if (!it || !conhecido || conhecido(it.nome)) return [trecho];
  return [antes, ...porCom(depois, conhecido)];
}

/**
 * "arroz feijão bife": nomes conhecidos falados em sequência, sem "e" nem vírgula, viram itens
 * separados. Só separa quando cada pedaço é um alimento conhecido e o nome inteiro não é.
 */
function porNomes(trecho: string, conhecido?: (nome: string) => boolean): string[] {
  if (!conhecido) return [trecho];
  const it = lerItem(trecho);
  if (!it || it.nome.split(/\s+/).length < 2 || conhecido(it.nome)) return [trecho];
  const ps = it.nome.split(/\s+/);
  // menor número de pedaços em que todos são conhecidos
  const melhor: (string[] | null)[] = new Array(ps.length + 1).fill(null);
  melhor[0] = [];
  for (let i = 1; i <= ps.length; i++) {
    for (let j = 0; j < i; j++) {
      const prev = melhor[j];
      if (!prev) continue;
      const pedaco = ps.slice(j, i).join(' ');
      if (/^(?:de|do|da|dos|das|com|sem|e|em|no|na)$/i.test(ps[j]) || /^(?:de|do|da|dos|das|com|sem|e|em|no|na)$/i.test(ps[i - 1])) continue;
      if (!conhecido(pedaco)) continue;
      const cand = [...prev, pedaco];
      if (!melhor[i] || cand.length < melhor[i]!.length) melhor[i] = cand;
    }
  }
  const r = melhor[ps.length];
  if (!r || r.length < 2) return [trecho];
  // a quantidade falada fica com o primeiro alimento
  const inicio = trecho.slice(0, trecho.length - it.nome.length - (trecho.length - trecho.trimEnd().length));
  return [inicio + r[0], ...r.slice(1)];
}

/** Trecho que é só quantidade e unidade ("150 g", "2 rodelas"), sem alimento. */
function soQuantidade(trecho: string): { quantidade: number; unidade: Unidade } | null {
  const plano = semAcento(trecho).trim();
  const m = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${UNIDADE_RE})$`).exec(plano);
  if (!m) return null;
  const unidade = qualUnidade(m[2]);
  return unidade ? { quantidade: Number(m[1]), unidade } : null;
}

/** Lê um item: "120 g de soja", "2 ovos", "pão francês 50g", "arroz". */
export function lerItem(trechoOriginal: string): ItemFalado | null {
  let texto = trechoOriginal.trim();
  let plano = semAcento(texto);
  // tira palavras de enchimento no começo ("comi", "e", "mais")
  for (let k = 0; k < 4; k++) {
    const e = ENCHIMENTO.exec(plano);
    if (!e || e[0].length === 0) break;
    texto = texto.slice(e[0].length).trim();
    plano = semAcento(texto);
  }
  if (!/[a-z0-9]/.test(plano)) return null;

  const PREP = '(?:\\s+(?:de|do|da|dos|das|d)\\b)?';
  const NUM = '(\\d+(?:\\.\\d+)?)';
  const TAM = `(?:\\s+(${TAMANHOS}))?`;

  // 1) quantidade antes: "120 g de soja", "2 colheres de sopa cheias de arroz", "2 ovos", "120g soja"
  let m = new RegExp(`^${NUM}\\s*(?:x(?![a-z])\\s*)?(?:(${UNIDADE_RE})\\b${TAM}${PREP}${TAM})?\\s*(.*)$`).exec(plano);
  if (m) {
    const quantidade = Number(m[1]);
    const unidade = m[2] ? qualUnidade(m[2]) : null;
    return montar(texto, plano, quantidade, unidade, normalizarTamanho(m[3] ?? m[4]), m[5] ?? '');
  }

  // 2) quantidade depois: "pão francês 50 g", "soja 120 gramas", "arroz 2 colheres"
  m = new RegExp(`^(.*?)\\s+${NUM}\\s*(?:(${UNIDADE_RE})\\b${TAM})?\\s*$`).exec(plano);
  if (m && m[1].trim()) {
    const quantidade = Number(m[2]);
    const unidade = m[3] ? qualUnidade(m[3]) : null;
    const nome = limparNome(texto.slice(0, m[1].length));
    return {
      texto: texto.trim(),
      nome,
      quantidade,
      unidade: unidade ?? (quantidade > 20 ? 'g' : 'unidade'),
      tamanho: normalizarTamanho(m[4]),
    };
  }

  // 3) unidade sem número: "colher de sopa de azeite", "fatia de queijo"
  m = new RegExp(`^(${UNIDADE_RE})\\b${TAM}${PREP}${TAM}\\s+(.+)$`).exec(plano);
  if (m) {
    const unidade = qualUnidade(m[1]);
    if (unidade && !['g', 'kg', 'ml', 'l'].includes(unidade)) {
      const nome = limparNome(texto.slice(plano.length - m[4].length));
      return { texto: texto.trim(), nome, quantidade: 1, unidade, tamanho: normalizarTamanho(m[2] ?? m[3]) };
    }
  }

  // 4) sem quantidade: "arroz"
  const nome = limparNome(texto);
  if (!nome) return null;
  return { texto: texto.trim(), nome, quantidade: null, unidade: null, tamanho: null };
}

function montar(
  texto: string,
  plano: string,
  quantidade: number,
  unidade: Unidade | null,
  tamanho: string | null,
  resto: string,
): ItemFalado | null {
  const nome = limparNome(texto.slice(plano.length - resto.length));
  if (!nome) return null;
  // Sem unidade: número pequeno é contagem ("2 ovos"); número grande é grama ("150 arroz").
  const u = unidade ?? (quantidade > 20 ? 'g' : 'unidade');
  return { texto: texto.trim(), nome, quantidade, unidade: u, tamanho };
}

function limparNome(nome: string): string {
  let n = nome.trim();
  let p = semAcento(n);
  // "de", "do"... soltos no começo; tamanho da medida solto ("cheia de")
  const inicio = new RegExp(`^(?:(?:de|do|da|dos|das|d|um|uma|uns|umas|pouco|pouquinho|porcao|${TAMANHOS})\\b\\s*)+`);
  const mi = inicio.exec(p);
  if (mi) {
    n = n.slice(mi[0].length);
    p = semAcento(n);
  }
  // "abacaxi em rodelas", "manga picada": o jeito de cortar não muda o alimento
  const corte = /\s+(?:em\s+(?:rodelas?|fatias?|cubos?|pedacos?|tiras?|bolinhas?)|picad[oa]s?|cortad[oa]s?|fatiad[oa]s?)\b/g;
  let pc = semAcento(n);
  let mc: RegExpExecArray | null;
  while ((mc = corte.exec(pc))) {
    n = n.slice(0, mc.index) + n.slice(mc.index + mc[0].length);
    pc = semAcento(n);
    corte.lastIndex = mc.index;
  }
  n = n.replace(/[\s.!?,]+$/, '').replace(/^[\s,]+/, '').trim();
  return n;
}

/** Refeição sugerida pelo horário, quando você não diz qual é. */
export function refeicaoPorHorario(agora: Date = new Date()): Refeicao {
  const h = agora.getHours() + agora.getMinutes() / 60;
  if (h >= 5 && h < 10.5) return 'cafe';
  if (h >= 10.5 && h < 15) return 'almoco';
  if (h >= 15 && h < 18.5) return 'lanches';
  if (h >= 18.5 && h < 22.5) return 'jantar';
  return 'lanches';
}
