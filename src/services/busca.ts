// Busca de alimentos: junta seus alimentos, suas receitas e a tabela TBCA, e
// ordena pelo que mais se parece com o que você falou ou digitou.
import type { Alimento, Aprendizado, Macros, Medida, RefAlimento } from '../types';
import { BASICOS } from './basicos';
import { chaveDeTexto, palavras, parecido, normalizar } from './texto';
import { nomeCurto } from './nomes';

/** Linha da TBCA como vem do arquivo public/dados/tbca.json. */
export type LinhaTbca = [
  codigo: string,
  descricao: string,
  grupo: string,
  kcal: number,
  prot: number,
  carb: number,
  gord: number,
  fibra: number,
  medidas: [string, number, number][],
  marca: string,
  fonte?: string,
];

/** Fonte mostrada em letras pequenas ao lado do alimento. */
export type FonteBusca = 'TBCA' | 'TACO' | 'Calculado (TBCA)' | 'Seu alimento' | 'Receita' | 'Rótulo' | 'Open Food Facts';

export interface AlimentoBusca {
  chave: string;
  ref: RefAlimento;
  /** Nome completo (da tabela ou como você cadastrou). */
  nome: string;
  /** Nome curto e claro, para mostrar em destaque. */
  curto: string;
  marca?: string;
  fonte: FonteBusca;
  detalhe?: string;
  por100: Macros;
  fibra?: number;
  /** Outros valores do rótulo (só nos seus alimentos e produtos de marca). */
  extras?: Alimento['extras'];
  base: 'g' | 'ml';
  medidas: Medida[];
  origem: 'tbca' | 'meu' | 'receita';
  favorito: boolean;
  nucleo: string[];
  extra: string[];
  apelidos: string[][];
  /** Posição da palavra principal do nome ("sardinha" em "Peixe, água salgada, sardinha"). */
  cabeca: number;
  /** Quanto o nome tem de prato pronto, molho, recheio etc. (0 = simples). */
  complexo: string[];
}

export interface Resultado {
  alimento: AlimentoBusca;
  pontos: number;
  /** Por que veio: aprendeu com você, é seu, é o básico do dia a dia ou só parece. */
  motivo: 'aprendido' | 'seu' | 'basico' | 'parecido';
}

export function chaveRef(ref: RefAlimento): string {
  return ref.tipo === 'tbca' ? `tbca:${ref.codigo}` : ref.tipo === 'meu' ? `meu:${ref.id}` : 'rapido';
}

/** Grupos entre parênteses e colchetes do primeiro nível, com o texto que vem antes de cada um. */
function grupos(desc: string): { ini: number; fim: number; conteudo: string }[] {
  const r: { ini: number; fim: number; conteudo: string }[] = [];
  let nivel = 0;
  let ini = -1;
  for (let i = 0; i < desc.length; i++) {
    const ch = desc[i];
    if (ch === '(' || ch === '[') {
      if (nivel === 0) ini = i;
      nivel++;
    } else if ((ch === ')' || ch === ']') && nivel > 0) {
      nivel--;
      if (nivel === 0) r.push({ ini, fim: i + 1, conteudo: desc.slice(ini + 1, i) });
    }
  }
  return r;
}

/** "(mussarela, muzarela)" e "(aipim, macaxeira)" são outros nomes; "(farinha, ovo, c/ sal)" é receita. */
function ehSinonimo(conteudo: string): boolean {
  if (/[\d/:*%]|\bc\/|\bs\/| - |\(|média|dado importado|varia|amostra|preparad/i.test(conteudo)) return false;
  const partes = conteudo.split(/,| ou /).map((x) => x.trim()).filter(Boolean);
  if (partes.length === 0 || partes.length > 5) return false;
  return partes.every((x) => x.split(/\s+/).length <= 3);
}

const PESADAS = new Set([
  'molho', 'recheio', 'recheado', 'recheada', 'torta', 'pasta', 'cobertura', 'calda', 'caramelizado', 'caramelizada',
  'milanesa', 'empanado', 'empanada', 'amarula', 'granulado', 'nata', 'chimichurri', 'farofa', 'pure', 'sopa',
  'creme', 'mousse', 'pudim', 'bolo', 'sanduiche', 'salada', 'suco', 'nectar', 'refresco', 'oleo', 'adocante',
  'diet', 'light', 'zero', 'farinha', 'fecula', 'sagu', 'polvilho', 'casca', 'flor', 'broto', 'semente', 'folha',
  'mistura', 'po', 'desidratado', 'desidratada', 'liofilizado', 'enlatado', 'enlatada', 'cristalizado',
  'cristalizada', 'gelatina', 'achocolatado', 'chantily', 'chantilly', 'matcha',
  'baroa', 'paulista', 'marroquino', 'camarao', 'palha', 'cavalo', 'role', 'parmegiana', 'doce', 'goiabada', 'geleia',
]);
const GENERICAS = new Set(['carne', 'peixe', 'agua', 'salgada', 'boi', 'bovina', 'bovino', 'crustaceo', 'molusco', 'bebida', 'var']);

function cabecaDe(nucleo: string[]): number {
  for (let i = 0; i < nucleo.length; i++) {
    const t = nucleo[i];
    if (GENERICAS.has(t)) continue;
    if (t === 'doce' && nucleo[i - 1] === 'agua') continue;
    return i;
  }
  return 0;
}

export function deTbca(l: LinhaTbca): AlimentoBusca {
  const desc = l[1];
  const gs = grupos(desc);
  let semGrupos = '';
  let pos = 0;
  const extraTxt: string[] = [];
  const apelidos: string[][] = [];
  for (const g of gs) {
    semGrupos += desc.slice(pos, g.ini) + ' ';
    pos = g.fim;
    if (ehSinonimo(g.conteudo)) {
      // monta o nome trocando o que vem antes do parêntese por cada sinônimo
      const antesTodo = desc.slice(0, g.ini);
      const corte = antesTodo.lastIndexOf(',');
      const segmento = antesTodo.slice(corte + 1).trim();
      const depois = desc.slice(g.fim).replace(/[([].*$/, '');
      for (const sin of g.conteudo.split(/,| ou /).map((x) => x.trim()).filter(Boolean)) {
        const so = sin.replace(/^(de|do|da)\s+/i, '');
        // só a palavra do segmento ("muçarela" → "mussarela") e o nome inteiro ("Batata, baroa" → "mandioquinha")
        const v1 = antesTodo.slice(0, corte + 1) + ' ' + segmento.replace(/\S+$/, so) + depois;
        const v2 = so + ' ' + depois;
        for (const v of [v1, v2]) {
          const ps = palavras(v);
          if (ps.length > 0) apelidos.push(ps);
        }
      }
    } else extraTxt.push(g.conteudo);
  }
  semGrupos += desc.slice(pos);
  const nucleo = palavras(semGrupos + ' ' + (l[9] ?? ''));
  const fonte: FonteBusca = l[10] === 'TACO' ? 'TACO' : l[10] === 'CALC' ? 'Calculado (TBCA)' : 'TBCA';
  const marca = l[9] || undefined;
  return {
    chave: `tbca:${l[0]}`,
    ref: { tipo: 'tbca', codigo: l[0] },
    nome: desc,
    curto: nomeCurto(desc, { codigo: l[0], marca }),
    marca,
    fonte,
    detalhe: marca ? `${marca} · ${fonte}` : fonte,
    por100: { kcal: l[3], prot: l[4], carb: l[5], gord: l[6] },
    fibra: l[7],
    base: 'g',
    medidas: l[8].map(([nome, gramas, ml]) => (ml ? { nome, gramas, ml } : { nome, gramas })),
    origem: 'tbca',
    favorito: false,
    nucleo,
    extra: palavras(extraTxt.join(' ')),
    apelidos,
    cabeca: cabecaDe(nucleo),
    complexo: [
      ...nucleo.filter((t) => PESADAS.has(t)),
      ...(extraTxt.join(' ').length > 40 ? ['receita'] : []),
      ...(/dado importado/i.test(desc) ? ['importado'] : []),
    ],
  };
}

const NOME_FONTE_MEU: Record<string, FonteBusca> = {
  rotulo: 'Rótulo',
  off: 'Open Food Facts',
  tbca: 'TBCA',
  taco: 'TACO',
  manual: 'Seu alimento',
  receita: 'Receita',
};

export function deMeuAlimento(a: Alimento): AlimentoBusca {
  const nucleo = palavras(`${a.nome} ${a.marca ?? ''}`);
  const fonte: FonteBusca = a.tipo === 'receita' ? 'Receita' : (NOME_FONTE_MEU[a.fonte] ?? 'Seu alimento');
  return {
    chave: `meu:${a.id}`,
    ref: { tipo: 'meu', id: a.id },
    nome: a.nome,
    curto: a.nome + (a.marca && !normalizar(a.nome).includes(normalizar(a.marca)) ? ` (${a.marca})` : ''),
    marca: a.marca,
    fonte,
    detalhe: [a.marca, a.tipo === 'receita' ? 'Receita' : 'Meu alimento'].filter(Boolean).join(' · '),
    por100: a.por100,
    fibra: a.fibra,
    extras: a.extras,
    base: a.base,
    medidas: a.medidas,
    origem: a.tipo === 'receita' ? 'receita' : 'meu',
    favorito: a.favorito,
    nucleo,
    extra: [],
    apelidos: a.apelidos.map((x) => palavras(x)).filter((x) => x.length > 0),
    cabeca: 0,
    complexo: [],
  };
}

function casa(q: string, t: string): number {
  if (q === t) return 1;
  if ((q.length >= 4 || t.length <= q.length + 1) && q.length >= 3 && t.startsWith(q)) return 0.85;
  if (t.length >= 4 && q.startsWith(t)) return 0.75;
  if (parecido(q, t)) return 0.7;
  return 0;
}

function melhor(q: string, lista: string[]): number {
  let m = 0;
  for (const t of lista) {
    const v = casa(q, t);
    if (v > m) m = v;
    if (m === 1) break;
  }
  return m;
}

/** Pontua o quanto um alimento combina com as palavras procuradas (0 a ~2). */
export function pontuar(q: string[], a: AlimentoBusca): number {
  if (q.length === 0) return 0;
  let melhorPontos = pontuarLista(q, a.nucleo, a.extra, a.cabeca);
  for (const ap of a.apelidos) {
    const exato = ap.join(' ') === q.join(' ');
    const p = pontuarLista(q, ap, [], cabecaDe(ap)) + (exato ? 0.3 : 0);
    if (p > melhorPontos) melhorPontos = p;
  }
  if (melhorPontos <= 0) return 0;
  // prato pronto, molho, recheio, versão diet etc. só quando você falou
  let pesado = 0;
  for (const c of a.complexo) {
    if (c === 'receita') pesado += 0.12;
    else if (c === 'importado') pesado += 0.05;
    else if (!q.includes(c)) pesado += 0.3;
  }
  melhorPontos -= Math.min(0.75, pesado);
  if (a.fonte === 'TACO') melhorPontos -= 0.02;
  return melhorPontos;
}

function pontuarLista(q: string[], nucleo: string[], extra: string[], cabeca: number): number {
  let soma = 0;
  let noNucleo = 0;
  const usados = new Set<string>();
  for (const p of q) {
    const n = melhor(p, nucleo);
    if (n > 0) {
      soma += n;
      noNucleo++;
      for (const t of nucleo) if (casa(p, t) > 0) usados.add(t);
    } else {
      soma += melhor(p, extra) * 0.4;
    }
  }
  const cobertura = soma / q.length;
  if (cobertura < 0.5 || noNucleo === 0) return 0;
  let pontos = cobertura;
  // a palavra principal do alimento é a mais importante ("Arroz, polido" para "arroz")
  const principal = nucleo[cabeca];
  if (principal && casa(q[0], principal) >= 0.85) pontos += 0.25;
  else if (principal && q.some((p) => casa(p, principal) >= 0.85)) pontos += 0.1;
  // palavras do alimento que você não falou: quanto menos, mais exato
  const sobra = nucleo.filter((t, i) => !usados.has(t) && !(i < cabeca && GENERICAS.has(t))).length;
  pontos -= Math.min(0.35, sobra * 0.035);
  if (nucleo.length > 0 && sobra === 0) pontos += 0.15;
  return pontos;
}

/** Palavras que não mudam o alimento escolhido ("café preto da padaria" = café coado). */
const NEUTRAS = new Set([
  'padaria', 'caseiro', 'caseira', 'tradicional', 'comum', 'normal', 'simples', 'puro', 'pura', 'fresco', 'fresca',
  'sem_sal', 'sem_oleo', 'natural', 'bem', 'feito', 'feita', 'hoje', 'pequeno', 'pequena', 'grande', 'medio',
  'media', 'gelado', 'gelada', 'quente', 'morno', 'casa', 'mae', 'restaurante', 'marmita', 'brasileiro', 'normalzinho',
  'basico', 'sem_pele', 'congelado', 'congelada', 'temperado', 'temperada', 'pedaco', 'inteiro', 'inteira', 'filezinho',
]);

/** "grelhada" e "grelhado" valem igual; "assado" no forno é como grelhado para peixe e carne magra. */
function raiz(p: string): string {
  return p.replace(/(?:a|o|as|os)$/, '');
}
const EQUIV: Record<string, string> = { assad: 'grelhad', 'na chapa': 'grelhad', chapa: 'grelhad' };

/** Procura o básico do dia a dia pelo começo da frase ("café preto sem açúcar" → café preto). */
export function basicoPorPrefixo(
  q: string[],
  obter: (codigo: string) => AlimentoBusca | undefined,
  ehMarca?: (p: string) => boolean,
): { chave: string; resto: string[]; marca?: string[] } | null {
  for (let k = q.length; k >= 1; k--) {
    const chave = q.slice(0, k).join(' ');
    const b = BASICOS[chave];
    if (!b) continue;
    const resto = q.slice(k);
    if (resto.length === 0) return { chave, resto };
    const a = obter(b.codigos[0]);
    const tokens = new Set([...(a?.nucleo ?? []), ...(a?.extra ?? []), ...(a?.apelidos.flat() ?? [])]);
    const raizes = new Set([...tokens].map(raiz));
    const compativel = (p: string) =>
      NEUTRAS.has(p) || tokens.has(p) || raizes.has(raiz(p)) || raizes.has(EQUIV[raiz(p)] ?? '') || [...tokens].some((t) => casa(p, t) >= 0.85);
    if (resto.every((p) => /^\d/.test(p) || compativel(p))) return { chave, resto };
    // "leite em pó desnatado camponesa": o que sobra não é palavra de alimento, é marca
    if (ehMarca && resto.every((p) => /^\d/.test(p) || compativel(p) || ehMarca(p))) return { chave, resto, marca: resto.filter((p) => ehMarca(p) && !compativel(p)) };
    return null;
  }
  return null;
}

export interface OpcoesBusca {
  limite?: number;
  /** Quantas vezes você já usou cada alimento (chave → usos). */
  usos?: Map<string, number>;
}

export class IndiceAlimentos {
  private tbca: AlimentoBusca[] = [];
  private porChave = new Map<string, AlimentoBusca>();
  private meus: AlimentoBusca[] = [];
  private aprendido = new Map<string, Aprendizado>();
  /** Todas as palavras que aparecem nos nomes da tabela (para saber o que pode ser marca). */
  private vocabulario = new Set<string>();

  constructor(linhasTbca: LinhaTbca[] = []) {
    this.definirTbca(linhasTbca);
  }

  definirTbca(linhas: LinhaTbca[]) {
    this.tbca = linhas.map(deTbca);
    this.vocabulario = new Set();
    for (const a of this.tbca) {
      this.porChave.set(a.chave, a);
      for (const t of a.nucleo) this.vocabulario.add(t);
      for (const t of a.extra) this.vocabulario.add(t);
      for (const ap of a.apelidos) for (const t of ap) this.vocabulario.add(t);
    }
  }

  get temTbca(): boolean {
    return this.tbca.length > 0;
  }

  definirMeus(alimentos: Alimento[]) {
    for (const a of this.meus) this.porChave.delete(a.chave);
    this.meus = alimentos.map(deMeuAlimento);
    for (const a of this.meus) this.porChave.set(a.chave, a);
  }

  definirAprendizado(lista: Aprendizado[]) {
    // a chave é recalculada para valer com os sinônimos novos ("mussarela" = "muçarela")
    this.aprendido = new Map(lista.map((x) => [chaveDeTexto(x.chave) || x.chave, x]));
  }

  /** O nome inteiro é um alimento conhecido ("café com leite"), e não dois itens. */
  ehConhecido(nome: string): boolean {
    const b = this.basicoDe(nome);
    if (b && b.resto.length === 0) return true;
    const chave = chaveDeTexto(nome);
    if (this.aprendido.has(chave)) return true;
    return this.meus.some((a) => chaveDeTexto(a.nome) === chave || a.apelidos.some((x) => x.join(' ') === chave));
  }

  /** O básico do dia a dia que vale para o que foi falado, se houver. */
  basicoDe(texto: string): { chave: string; resto: string[]; marca?: string[] } | null {
    let q = palavras(texto);
    const obter = (c: string) => this.porChave.get(`tbca:${c}`);
    const ehMarca = (p: string) => !this.vocabulario.has(p) && !/^\d/.test(p) && p.length >= 3;
    const r = basicoPorPrefixo(q, obter, ehMarca);
    if (r) return r;
    // "carne do peito de frango" = "peito de frango"
    if (q[0] === 'carne' && q.length > 1) {
      q = q.slice(1);
      return basicoPorPrefixo(q, obter, ehMarca);
    }
    return null;
  }

  /** Palavras do que foi falado que não aparecem em nenhum alimento da tabela (prováveis marcas). */
  foraDaTabela(texto: string): string[] {
    return palavras(texto).filter((p) => !this.vocabulario.has(p) && !/^\d/.test(p) && p.length >= 2);
  }

  obter(ref: RefAlimento): AlimentoBusca | undefined {
    return this.porChave.get(chaveRef(ref));
  }

  aprendizadoDe(texto: string): Aprendizado | undefined {
    return this.aprendido.get(chaveDeTexto(texto));
  }

  buscar(texto: string, opcoes: OpcoesBusca = {}): Resultado[] {
    const limite = opcoes.limite ?? 30;
    const q = palavras(texto);
    if (q.length === 0) return [];
    const chave = q.join(' ');
    const resultados = new Map<string, Resultado>();
    const por = (r: Resultado) => {
      const atual = resultados.get(r.alimento.chave);
      if (!atual || r.pontos > atual.pontos) resultados.set(r.alimento.chave, r);
    };

    const ap = this.aprendido.get(chave);
    if (ap) {
      const a = this.obter(ap.ref);
      if (a) por({ alimento: a, pontos: 10 + Math.min(ap.usos, 20) * 0.01, motivo: 'aprendido' });
    }

    for (const a of this.meus) {
      const p = pontuar(q, a);
      if (p > 0) {
        const exato = normalizar(a.nome) === normalizar(texto) || a.apelidos.some((x) => x.join(' ') === chave);
        por({ alimento: a, pontos: p + 0.45 + (exato ? 3 : 0) + (a.favorito ? 0.05 : 0), motivo: 'seu' });
      }
    }

    const pref = this.basicoDe(texto);
    const basico = pref ? BASICOS[pref.chave] : undefined;
    if (basico) {
      basico.codigos.forEach((c, i) => {
        const a = this.porChave.get(`tbca:${c}`);
        if (a) por({ alimento: a, pontos: 2.5 - i * 0.01, motivo: 'basico' });
      });
    }

    for (const a of this.tbca) {
      const p = pontuar(q, a);
      if (p > 0) {
        const usos = opcoes.usos?.get(a.chave) ?? 0;
        por({ alimento: a, pontos: p + Math.min(0.25, usos * 0.03), motivo: 'parecido' });
      }
    }

    return [...resultados.values()]
      .sort((x, y) => y.pontos - x.pontos || x.alimento.nome.length - y.alimento.nome.length)
      .slice(0, limite);
  }
}

/** Opções que o app deve perguntar, quando a escolha não é clara. */
export function opcoesParaPerguntar(texto: string, resultados: Resultado[]): { opcoes: Resultado[]; rotulos?: string[] } | null {
  if (resultados.length === 0) return null;
  const top = resultados[0];
  if (top.motivo === 'aprendido') return null;
  if (top.motivo === 'seu' && top.pontos >= 3) return null;
  const pref = basicoPorPrefixo(palavras(texto), (c) => resultados.find((r) => r.alimento.chave === `tbca:${c}`)?.alimento);
  const basico = pref ? BASICOS[pref.chave] : resultados.some((r) => r.motivo === 'basico') ? BASICOS[chaveDeTexto(texto)] : undefined;
  if (top.motivo === 'basico' && !basico) {
    const iguais = resultados.filter((r) => r.motivo === 'basico');
    return iguais.length > 1 ? { opcoes: iguais } : null;
  }
  if (basico && top.motivo === 'basico') {
    if (basico.codigos.length < 2 || !basico.rotulos) return null;
    const opcoes = resultados.filter((r) => r.motivo === 'basico').slice(0, basico.codigos.length);
    return { opcoes, rotulos: basico.rotulos };
  }
  // Várias opções quase empatadas e com calorias bem diferentes: perguntar.
  const proximos = resultados.filter((r) => r.pontos >= top.pontos - 0.12).slice(0, 4);
  if (proximos.length < 2) return null;
  const kcal = proximos.map((r) => r.alimento.por100.kcal);
  const min = Math.min(...kcal);
  const max = Math.max(...kcal);
  if (max === 0) return null;
  if ((max - min) / Math.max(max, 1) > 0.2) return { opcoes: proximos };
  return null;
}
