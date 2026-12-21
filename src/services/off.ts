// Open Food Facts: base aberta e gratuita de produtos de marca, feita por voluntários.
// É consultada só quando você lê um código de barras ou quando o app busca marcas na
// internet. Como tem erros, cada produto passa por uma conferência antes de aparecer.
import type { Macros } from '../types';
import { conferirCalorias } from './rotulo';

const BASE = 'https://world.openfoodfacts.org';
/** Serviço novo de busca por texto do Open Food Facts (o endereço antigo passou a pedir login). */
const BUSCA = 'https://search.openfoodfacts.org/search';
const CAMPOS = 'code,product_name,product_name_pt,generic_name_pt,brands,nutriments,serving_size,quantity';

/** Valores do rótulo além dos quatro principais, por 100 g ou 100 ml. */
export interface ExtrasRotulo {
  acucares?: number;
  acucaresAdic?: number;
  saturada?: number;
  trans?: number;
  fibra?: number;
  /** mg */
  sodio?: number;
}

export interface ProdutoOff {
  codigo: string;
  nome: string;
  marca?: string;
  /** Valores por 100 g/ml. Quando `incompleto`, os que faltam ficam em 0 e não devem ser mostrados como 0. */
  por100: Macros;
  fibra?: number;
  extras: ExtrasRotulo;
  base: 'g' | 'ml';
  porcao?: string;
  porcaoGramas?: number;
  /** Faltam números importantes (kcal, proteína, carboidrato ou gordura). */
  incompleto: boolean;
  /** A base só tem os valores do produto preparado (ex.: achocolatado com leite). */
  soPreparado: boolean;
  /** Avisos da conferência (calorias que não batem, sal impossível etc.). */
  avisos: string[];
}

interface Nutrientes {
  [k: string]: number | string | undefined;
}

interface ProdutoBruto {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  generic_name_pt?: string;
  brands?: string | string[];
  nutriments?: Nutrientes;
  serving_size?: string;
  quantity?: string;
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
}

const r1 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 10) / 10);

function textoMarca(b: ProdutoBruto['brands']): string | undefined {
  const lista = Array.isArray(b) ? b : (b ?? '').split(',');
  const m = lista.map((x) => x.replace(/^[a-z]{2}:/, '').trim()).find(Boolean);
  return m || undefined;
}

/** Confere se os números do produto fazem sentido. Devolve a lista de problemas. */
export function conferirProduto(p: Pick<ProdutoOff, 'nome' | 'por100' | 'incompleto' | 'extras'> & { kj?: number; sal?: number }): string[] {
  const avisos: string[] = [];
  if (p.incompleto) return avisos;
  const { kcal, prot, carb, gord } = p.por100;
  if (p.kj !== undefined && p.kj > 0 && kcal > 0) {
    const pelaKj = p.kj / 4.184;
    if (Math.abs(pelaKj - kcal) / Math.max(pelaKj, kcal) > 0.2)
      avisos.push(`As calorias (${Math.round(kcal)} kcal) não batem com o valor em kJ (${Math.round(p.kj)} kJ ≈ ${Math.round(pelaKj)} kcal).`);
  }
  const c = conferirCalorias(p.por100);
  if (!c.ok) avisos.push(`As calorias (${Math.round(kcal)} kcal) não batem com os macros (o esperado seria cerca de ${c.calculado} kcal).`);
  if (prot + carb + gord > 105) avisos.push('Proteína, carboidrato e gordura somam mais de 100 g em 100 g.');
  if ((p.sal ?? 0) > 30 || (p.extras.sodio ?? 0) > 12000) avisos.push('A quantidade de sal está impossível (erro de cadastro).');
  const po = /(\bem p[oó]\b|\bp[oó]\b|achocolatad|farinha|amido|aveia|leite em p|whey|prote[ií]na|cereal)/i.test(p.nome);
  if (po && kcal > 0 && kcal < 200)
    avisos.push(`Produto em pó com só ${Math.round(kcal)} kcal por 100 g: parece o valor da porção ou do preparado, não do pó.`);
  return avisos;
}

function gramasDaPorcao(t?: string): number | undefined {
  const m = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(t ?? '');
  return m ? Number(m[1].replace(',', '.')) : undefined;
}

export function converterProduto(p: ProdutoBruto, codigo?: string): ProdutoOff | null {
  const n = p.nutriments ?? {};
  const nome = (p.product_name_pt || p.product_name || p.generic_name_pt || '').trim();
  if (!nome && Object.keys(n).length === 0) return null;
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === undefined && kj !== undefined) kcal = kj / 4.184;
  const prot = num(n['proteins_100g']);
  const carb = num(n['carbohydrates_100g']);
  const gord = num(n['fat_100g']);
  const fibra = num(n['fiber_100g']);
  const sal = num(n['salt_100g']);
  let sodio = num(n['sodium_100g']);
  if (sodio === undefined && sal !== undefined) sodio = sal / 2.5;
  const liquido = /\bml\b|\bl\b|litro/i.test(`${p.quantity ?? ''} ${p.serving_size ?? ''}`);
  const incompleto = kcal === undefined || prot === undefined || carb === undefined || gord === undefined;
  const soPreparado =
    incompleto && ['energy-kcal_prepared_100g', 'energy_prepared_100g', 'proteins_prepared_100g', 'carbohydrates_prepared_100g'].some((k) => num(n[k]) !== undefined);
  const prod: ProdutoOff = {
    codigo: (p.code ?? codigo ?? '').trim(),
    nome: nome || 'Produto sem nome',
    marca: textoMarca(p.brands),
    por100: {
      kcal: Math.round(kcal ?? 0),
      prot: r1(prot) ?? 0,
      carb: r1(carb) ?? 0,
      gord: r1(gord) ?? 0,
    },
    fibra: r1(fibra),
    extras: {
      acucares: r1(num(n['sugars_100g'])),
      acucaresAdic: r1(num(n['added-sugars_100g'])),
      saturada: r1(num(n['saturated-fat_100g'])),
      trans: r1(num(n['trans-fat_100g'])),
      fibra: r1(fibra),
      sodio: sodio === undefined ? undefined : Math.round(sodio * 1000),
    },
    base: liquido ? 'ml' : 'g',
    porcao: p.serving_size,
    porcaoGramas: gramasDaPorcao(p.serving_size),
    incompleto,
    soPreparado,
    avisos: [],
  };
  prod.avisos = conferirProduto({ ...prod, kj, sal });
  return prod;
}

export type ResultadoOff =
  | { ok: true; produto: ProdutoOff }
  | { ok: false; motivo: 'sem-internet' | 'nao-encontrado' | 'erro' };

const semRede = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export async function buscarCodigoDeBarras(codigo: string, f: typeof fetch = fetch): Promise<ResultadoOff> {
  const limpo = codigo.replace(/\D/g, '');
  if (limpo.length < 6) return { ok: false, motivo: 'nao-encontrado' };
  if (semRede()) return { ok: false, motivo: 'sem-internet' };
  try {
    const r = await f(`${BASE}/api/v2/product/${limpo}.json?fields=${CAMPOS}`);
    if (r.status === 404) return { ok: false, motivo: 'nao-encontrado' };
    if (!r.ok) return { ok: false, motivo: 'erro' };
    const j = (await r.json()) as { status?: number; product?: ProdutoBruto };
    if (!j.product || j.status === 0) return { ok: false, motivo: 'nao-encontrado' };
    const p = converterProduto(j.product, limpo);
    return p ? { ok: true, produto: p } : { ok: false, motivo: 'nao-encontrado' };
  } catch {
    return { ok: false, motivo: semRede() ? 'sem-internet' : 'erro' };
  }
}

export type ResultadoBusca =
  | { ok: true; produtos: ProdutoOff[]; deFora: number }
  | { ok: false; motivo: 'sem-internet' | 'servico' };

const cache = new Map<string, { quando: number; r: ResultadoBusca }>();

/**
 * Busca produtos de marca pelo nome. Só traz os que têm tabela completa; os que têm
 * números suspeitos vêm no fim, com aviso. `deFora` conta os que ficaram de fora.
 */
export async function buscarPorNome(texto: string, f: typeof fetch = fetch): Promise<ResultadoBusca> {
  const termos = texto.trim().replace(/\s+/g, ' ');
  if (!termos) return { ok: true, produtos: [], deFora: 0 };
  const guardado = cache.get(termos.toLowerCase());
  if (guardado && Date.now() - guardado.quando < 5 * 60_000) return guardado.r;
  if (semRede()) return { ok: false, motivo: 'sem-internet' };
  try {
    const url = `${BUSCA}?q=${encodeURIComponent(termos)}&page_size=30&langs=pt&fields=${CAMPOS}`;
    const r = await f(url);
    if (!r.ok) return { ok: false, motivo: 'servico' };
    const j = (await r.json()) as { hits?: ProdutoBruto[] };
    const todos = (j.hits ?? []).map((p) => converterProduto(p)).filter((p): p is ProdutoOff => !!p);
    const bons = todos.filter((p) => !p.incompleto && p.por100.kcal > 0);
    bons.sort((a, b) => a.avisos.length - b.avisos.length);
    const res: ResultadoBusca = { ok: true, produtos: bons, deFora: todos.length - bons.length };
    cache.set(termos.toLowerCase(), { quando: Date.now(), r: res });
    return res;
  } catch {
    return { ok: false, motivo: semRede() ? 'sem-internet' : 'servico' };
  }
}
