// Lê o texto que o leitor de fotos tirou da tabela nutricional.
// O leitor erra bastante: perde vírgulas ("3,5" vira "35", "0,6" vira "06"), troca
// "20 g" por "209" e às vezes pula um número. Por isso só preenchemos um valor quando
// as contas fecham: calorias ≈ 4 × carboidrato + 4 × proteína + 9 × gordura.
// O que ficar em dúvida fica em branco, para você digitar olhando a foto.
import type { RotuloLido } from './rotulo';
import { semAcento } from './texto';

type Principal = 'kcal' | 'carb' | 'prot' | 'gord';

const LINHAS: [Principal, RegExp][] = [
  ['kcal', /valor\s*energ|energia|calorias/],
  ['carb', /carbo/],
  ['prot', /prote/],
  ['gord', /gorduras?\s*tota|gordura\s*total|lipidios/],
];

interface Opcao {
  valor: number;
  /** quantas vírgulas foram colocadas por conta própria (menos é melhor) */
  ajustes: number;
}

function leituras(t: string, ajustes: number): Opcao[] {
  if (/[.,]/.test(t)) return [{ valor: Number(t.replace(',', '.')), ajustes }];
  // "06" só pode ser 0,6
  if (t.length >= 2 && t.startsWith('0')) return [{ valor: Number(t) / 10 ** (t.length - 1), ajustes: ajustes + 1 }];
  if (t.length >= 2)
    return [
      { valor: Number(t), ajustes },
      { valor: Number(t) / 10, ajustes: ajustes + 1 },
    ];
  return [{ valor: Number(t), ajustes }];
}

/** Números de uma linha, depois do nome. Cada número vira as leituras possíveis. */
function numerosDaLinha(resto: string): Opcao[][] {
  const limpo = resto
    .replace(/\((?:[^)]{0,6})\)/g, ' ') // "(g)", "(kcal)", "(gq"
    .replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0')
    .replace(/\d+\s*%/g, ' ');
  const r: Opcao[][] = [];
  for (const m of limpo.matchAll(/\d+(?:[.,]\d+)?/g)) {
    const t = m[0];
    const opcoes = leituras(t, 0);
    // a grade da tabela às vezes vira um dígito a mais na frente ("| 0,6" → "206")
    if (!/[.,]/.test(t) && t.length >= 3) opcoes.push(...leituras(t.slice(1), 1));
    r.push(opcoes);
  }
  return r;
}

/** Leituras possíveis de uma coluna, para uma linha com menos números do que colunas. */
function naColuna(tokens: Opcao[][], coluna: number, colunas: number): Opcao[] {
  const r: Opcao[] = [];
  if (tokens.length === 0) return r;
  if (tokens.length >= colunas) return tokens[coluna] ?? [];
  // faltou número: pode ser qualquer um que caiba na ordem
  for (let j = 0; j < tokens.length; j++) {
    if (j <= coluna && tokens.length - j <= colunas - coluna) r.push(...tokens[j]);
  }
  return r;
}

function erro(k: number, c: number, p: number, g: number): number {
  if (k <= 0) return 1;
  return Math.abs(4 * c + 4 * p + 9 * g - k) / k;
}

export interface RotuloDaFoto extends RotuloLido {
  /** false quando não deu para ler nada com segurança */
  seguro: boolean;
}

export function lerRotuloDaFoto(texto: string): RotuloDaFoto {
  const linhas = texto.split(/\n+/).map((l) => semAcento(l.trim())).filter(Boolean);
  const plano = linhas.join('\n');

  // porção ("Porção: 20 g", que o leitor às vezes lê como "209")
  let porcaoGramas: number | undefined;
  let unidadePorcao: 'g' | 'ml' = 'g';
  const pm = /porcao\s*[:.]?\s*(\d+(?:[.,]\d+)?)\s*(g|ml)?\b/.exec(plano);
  if (pm) {
    let v = Number(pm[1].replace(',', '.'));
    if (!pm[2] && /^\d{2,3}9$/.test(pm[1])) v = Number(pm[1].slice(0, -1));
    if (pm[2] === 'ml') unidadePorcao = 'ml';
    if (v > 0 && v <= 1000) porcaoGramas = v;
  }

  // colunas: "100 g" ou "100 ml", porção e %VD
  const cabecalho = linhas.find((l) => /1[o0]{2}\s*(g|m)/.test(l) || /vd/.test(l)) ?? '';
  const tem100 = /1[o0]{2}\s*(g\b|m)/.test(cabecalho);
  const cem100ml = /1[o0]{2}\s*m/.test(cabecalho);
  const temVd = /vd/.test(cabecalho);
  const colunas = (tem100 ? 1 : 0) + 1 + (temVd ? 1 : 0);
  // coluna de 100 g só vale se for da mesma unidade da porção (Nescau: 100 ml é o preparado)
  const usar100 = tem100 && (!cem100ml || unidadePorcao === 'ml');
  const coluna = usar100 ? 0 : tem100 ? 1 : 0;
  const fator = usar100 ? 1 : porcaoGramas ? 100 / porcaoGramas : undefined;
  const base: 'g' | 'ml' = usar100 && cem100ml ? 'ml' : unidadePorcao;

  const vazio: RotuloDaFoto = {
    por100: {},
    porcaoGramas,
    base,
    observacao: '',
    seguro: false,
  };
  if (fator === undefined) return vazio;

  const opcoes: Partial<Record<Principal, Opcao[]>> = {};
  for (const l of linhas) {
    for (const [campo, re] of LINHAS) {
      if (opcoes[campo]) continue;
      if (campo === 'gord' && /saturad|trans/.test(l)) continue;
      const m = re.exec(l);
      if (!m) continue;
      const lista = naColuna(numerosDaLinha(l.slice(m.index + m[0].length)), coluna, colunas);
      if (lista.length) opcoes[campo] = lista;
    }
  }
  const { kcal, carb, prot, gord } = opcoes;
  if (!kcal || !carb || !prot || !gord) return vazio;

  // todas as combinações que fecham a conta
  type Comb = { k: number; c: number; p: number; g: number; e: number; a: number };
  const boas: Comb[] = [];
  for (const k of kcal)
    for (const c of carb)
      for (const p of prot)
        for (const g of gord) {
          const e = erro(k.valor, c.valor, p.valor, g.valor);
          if (e <= 0.1) boas.push({ k: k.valor, c: c.valor, p: p.valor, g: g.valor, e, a: k.ajustes + c.ajustes + p.ajustes + g.ajustes });
        }
  if (boas.length === 0) return vazio;
  boas.sort((x, y) => x.e - y.e || x.a - y.a);
  const melhor = boas[0];
  // fica só o que todas as combinações quase tão boas concordam
  const parecidas = boas.filter((b) => b.e - melhor.e <= 0.03);
  const por100: RotuloLido['por100'] = {};
  const arred = (v: number) => Math.round(v * fator * 10) / 10;
  const campos: [Principal, keyof Comb][] = [
    ['kcal', 'k'],
    ['carb', 'c'],
    ['prot', 'p'],
    ['gord', 'g'],
  ];
  for (const [campo, chave] of campos) {
    if (parecidas.every((b) => b[chave] === melhor[chave])) por100[campo] = arred(melhor[chave]);
  }
  if (por100.kcal !== undefined) por100.kcal = Math.round(por100.kcal);
  const observacao = usar100
    ? 'Li a coluna de 100 g da tabela.'
    : `Li a coluna da porção de ${porcaoGramas} ${unidadePorcao} e converti para 100 ${base}.`;
  return { por100, porcaoGramas, base, observacao, seguro: Object.keys(por100).length > 0 };
}
