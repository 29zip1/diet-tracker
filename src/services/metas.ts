// Metas da nutricionista: conta de % para gramas, meta que vale em cada dia
// e cores da Semana com margem.
import type { DataLocal, Meta } from '../types';

export const KCAL_POR_GRAMA = { prot: 4, carb: 4, gord: 9 } as const;

export interface MetaDoDia {
  kcal: number;
  prot: number;
  carb: number;
  gord: number;
  aguaMl: number;
}

/** Gramas de cada macro. Em %, a conta é: 41% de 1.650 kcal = 676 kcal ÷ 4 = 169 g. */
export function gramasDaMeta(m: Pick<Meta, 'kcal' | 'modo' | 'protPct' | 'carbPct' | 'gordPct' | 'protG' | 'carbG' | 'gordG'>) {
  if (m.modo === 'g') return { prot: m.protG, carb: m.carbG, gord: m.gordG };
  return {
    prot: Math.round((m.kcal * m.protPct) / 100 / KCAL_POR_GRAMA.prot),
    carb: Math.round((m.kcal * m.carbPct) / 100 / KCAL_POR_GRAMA.carb),
    gord: Math.round((m.kcal * m.gordPct) / 100 / KCAL_POR_GRAMA.gord),
  };
}

/** Porcentagens a partir de gramas (para mostrar quando a meta foi digitada em gramas). */
export function porcentagensDaMeta(kcal: number, prot: number, carb: number, gord: number) {
  if (kcal <= 0) return { prot: 0, carb: 0, gord: 0 };
  return {
    prot: Math.round(((prot * 4) / kcal) * 100),
    carb: Math.round(((carb * 4) / kcal) * 100),
    gord: Math.round(((gord * 9) / kcal) * 100),
  };
}

/** A meta que vale numa data: a mais recente que começou até aquele dia. */
export function metaVigente(metas: Meta[], data: DataLocal): Meta | null {
  if (metas.length === 0) return null;
  const ordenadas = [...metas].sort((a, b) => (a.vigenteDesde < b.vigenteDesde ? -1 : a.vigenteDesde > b.vigenteDesde ? 1 : 0));
  let escolhida: Meta | null = null;
  for (const m of ordenadas) if (m.vigenteDesde <= data) escolhida = m;
  // dias antes da primeira meta usam a primeira (para não ficarem sem comparação)
  return escolhida ?? ordenadas[0];
}

export function metaDoDia(metas: Meta[], data: DataLocal): MetaDoDia | null {
  const m = metaVigente(metas, data);
  if (!m) return null;
  const g = gramasDaMeta(m);
  return { kcal: m.kcal, ...g, aguaMl: m.aguaMl };
}

export type CorDia = 'verde' | 'amarelo' | 'vermelho' | 'neutro';

/** Verde até X% acima ou abaixo da meta, amarelo até Y%, vermelho além. */
export function corDoDia(kcal: number, meta: number, margemVerde: number, margemAmarela: number): CorDia {
  if (meta <= 0 || kcal <= 0) return 'neutro';
  const dif = (Math.abs(kcal - meta) / meta) * 100;
  if (dif <= margemVerde) return 'verde';
  if (dif <= margemAmarela) return 'amarelo';
  return 'vermelho';
}

/** Proteína atingida: chegou à meta, com a mesma folga da margem verde. */
export function proteinaAtingida(prot: number, meta: number, margemVerde: number): boolean {
  if (meta <= 0) return false;
  return prot >= meta * (1 - margemVerde / 100);
}

export function somaPorcentagens(m: Pick<Meta, 'protPct' | 'carbPct' | 'gordPct'>): number {
  return Math.round((m.protPct + m.carbPct + m.gordPct) * 10) / 10;
}
