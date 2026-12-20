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
  ['colher-servir', 'colher(?:es)?\\s+(?:de\\s+)?(?:servir|arroz)|colheroes|colherao'],
  ['colher-sopa', 'colher(?:es)?'],
  ['xicara', 'xicaras?(?:\\s+de\\s+cha)?|xic'],
  ['copo', 'copos?(?:\\s+americanos?)?'],
  ['concha', 'conchas?'],
  ['escumadeira', 'escumadeiras?'],
  ['prato', 'pratos?'],
  ['fatia', 'fatias?'],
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

const ENCHIMENTO = /^(?:e\s+|eu\s+)?(?:comi|tomei|bebi|almocei|jantei|lanchei|foi|teve|tive|hoje|agora|registrar|registra|anota|anotar|adiciona|adicionar|coloca|colocar|mais|tambem|depois|e)\b\s*/;

/** Lê a frase inteira. */
export function lerFrase(frase: string): FraseLida {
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

  // Separadores de item: vírgula, ponto e vírgula, quebra de linha, "+", " e ", " mais ",
  // e "com" quando vem uma quantidade depois ("café com 15 g de leite").
  const sep = /\s*(?:[,;\n+]|\.(?=\s|$)|:)\s*|\s+(?:e|mais|tambem|depois)\s+|\s+com\s+(?=\d)/g;
  const itens: ItemFalado[] = [];
  let ini = 0;
  let m: RegExpExecArray | null;
  const partes: [number, number][] = [];
  while ((m = sep.exec(plano))) {
    partes.push([ini, m.index]);
    ini = m.index + m[0].length;
  }
  partes.push([ini, plano.length]);

  for (const [a, b] of partes) {
    const item = lerItem(texto.slice(a, b));
    if (item) itens.push(item);
  }
  return { refeicao, itens };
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
  let m = new RegExp(`^${NUM}\\s*(?:x\\s*)?(?:(${UNIDADE_RE})\\b${TAM}${PREP}${TAM})?\\s*(.*)$`).exec(plano);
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
  n = n.replace(/[\s.!?]+$/, '').trim();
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
