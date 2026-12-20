// Open Food Facts: base aberta e gratuita de produtos de marca. Só é consultada
// quando você lê um código de barras ou pede para buscar na internet.
import type { Macros } from '../types';

const BASE = 'https://world.openfoodfacts.org';
const CAMPOS = 'code,product_name,product_name_pt,generic_name_pt,brands,nutriments,serving_size,quantity';

export interface ProdutoOff {
  codigo: string;
  nome: string;
  marca?: string;
  por100: Macros;
  fibra?: number;
  base: 'g' | 'ml';
  porcao?: string;
  /** Faltam números importantes; o cadastro precisa de conferência. */
  incompleto: boolean;
}

interface Nutrientes {
  [k: string]: number | string | undefined;
}

interface ProdutoBruto {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  generic_name_pt?: string;
  brands?: string;
  nutriments?: Nutrientes;
  serving_size?: string;
  quantity?: string;
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
}

export function converterProduto(p: ProdutoBruto, codigo?: string): ProdutoOff | null {
  const n = p.nutriments ?? {};
  const nome = (p.product_name_pt || p.product_name || p.generic_name_pt || '').trim();
  if (!nome && !n) return null;
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === undefined) {
    const kj = num(n['energy_100g']) ?? num(n['energy-kj_100g']);
    if (kj !== undefined) kcal = kj / 4.184;
  }
  const prot = num(n['proteins_100g']);
  const carb = num(n['carbohydrates_100g']);
  const gord = num(n['fat_100g']);
  const fibra = num(n['fiber_100g']);
  const liquido = /\bml\b|\bl\b|litro/i.test(`${p.quantity ?? ''} ${p.serving_size ?? ''}`);
  const marca = (p.brands ?? '').split(',')[0]?.trim() || undefined;
  return {
    codigo: (p.code ?? codigo ?? '').trim(),
    nome: nome || 'Produto sem nome',
    marca,
    por100: {
      kcal: Math.round(kcal ?? 0),
      prot: Math.round((prot ?? 0) * 10) / 10,
      carb: Math.round((carb ?? 0) * 10) / 10,
      gord: Math.round((gord ?? 0) * 10) / 10,
    },
    fibra: fibra !== undefined ? Math.round(fibra * 10) / 10 : undefined,
    base: liquido ? 'ml' : 'g',
    porcao: p.serving_size,
    incompleto: kcal === undefined || prot === undefined || carb === undefined || gord === undefined,
  };
}

export type ResultadoOff =
  | { ok: true; produto: ProdutoOff }
  | { ok: false; motivo: 'sem-internet' | 'nao-encontrado' | 'erro' };

export async function buscarCodigoDeBarras(codigo: string, f: typeof fetch = fetch): Promise<ResultadoOff> {
  const limpo = codigo.replace(/\D/g, '');
  if (limpo.length < 6) return { ok: false, motivo: 'nao-encontrado' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, motivo: 'sem-internet' };
  try {
    const r = await f(`${BASE}/api/v2/product/${limpo}.json?fields=${CAMPOS}`);
    if (r.status === 404) return { ok: false, motivo: 'nao-encontrado' };
    if (!r.ok) return { ok: false, motivo: 'erro' };
    const j = (await r.json()) as { status?: number; product?: ProdutoBruto };
    if (!j.product || j.status === 0) return { ok: false, motivo: 'nao-encontrado' };
    const p = converterProduto(j.product, limpo);
    return p ? { ok: true, produto: p } : { ok: false, motivo: 'nao-encontrado' };
  } catch {
    return { ok: false, motivo: navigator.onLine === false ? 'sem-internet' : 'erro' };
  }
}

export async function buscarPorNome(texto: string, f: typeof fetch = fetch): Promise<ProdutoOff[] | null> {
  const termos = texto.trim();
  if (!termos) return [];
  try {
    const url =
      `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(termos)}` +
      `&search_simple=1&action=process&json=1&page_size=20&fields=${CAMPOS}` +
      `&tagtype_0=countries&tag_contains_0=contains&tag_0=brazil`;
    const r = await f(url);
    if (!r.ok) return null;
    const j = (await r.json()) as { products?: ProdutoBruto[] };
    return (j.products ?? [])
      .map((p) => converterProduto(p))
      .filter((p): p is ProdutoOff => !!p && !p.incompleto && p.por100.kcal > 0);
  } catch {
    return null;
  }
}
