// Lê o texto da tabela nutricional copiado com o Texto ao Vivo do iPhone e
// devolve os valores por 100 g (ou 100 ml). Você sempre confere antes de salvar.
import type { Macros } from '../types';
import { semAcento } from './texto';

export interface ExtrasLidos {
  acucares?: number;
  acucaresAdic?: number;
  saturada?: number;
  trans?: number;
  /** mg */
  sodio?: number;
}

export interface RotuloLido {
  por100: Partial<Macros> & { fibra?: number } & ExtrasLidos;
  porcaoGramas?: number;
  base: 'g' | 'ml';
  /** Como os números foram lidos, para mostrar a você. */
  observacao: string;
}

const NUMERO = /(\d+(?:[.,]\d+)?)/g;

function numeros(linha: string): number[] {
  // tira %VD ("6%"), kJ e números de referência entre parênteses ("(g)", "(kcal)")
  const limpa = linha
    .replace(/\(\s*(?:kcal|g|mg|ml)\s*\)/gi, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*%/g, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*kj/gi, ' ')
    .replace(/(\d)\.(\d{3})\b/g, '$1$2');
  const r: number[] = [];
  let m: RegExpExecArray | null;
  NUMERO.lastIndex = 0;
  while ((m = NUMERO.exec(limpa))) r.push(Number(m[1].replace(',', '.')));
  return r;
}

type Campo = keyof Macros | 'fibra' | keyof ExtrasLidos;

const CAMPOS: [Campo, RegExp][] = [
  ['kcal', /valor\s+energ|energia|calorias/],
  ['carb', /carboidrato/],
  ['acucaresAdic', /acucares?\s+adicionad/],
  ['acucares', /acucares?(\s+totais)?/],
  ['prot', /proteina/],
  ['saturada', /saturad/],
  ['trans', /\btrans\b/],
  ['gord', /gorduras?\s+totais|gordura\s+total|lipidios|gorduras?\s*(?:\(g\))?\s*[\d]/],
  ['fibra', /fibra/],
  ['sodio', /sodio/],
];

/** "Não contém quantidades significativas de carboidratos, açúcares, gorduras trans e fibras" → esses valem 0. */
const NAO_CONTEM: [Campo, RegExp][] = [
  ['carb', /carboidrato/],
  ['acucares', /acucares?\s+totais|acucares?(?!\s+adicionad)/],
  ['acucaresAdic', /acucares?\s+adicionad/],
  ['prot', /proteina/],
  ['gord', /gorduras?\s+totais|gordura\s+total/],
  ['saturada', /saturad/],
  ['trans', /\btrans\b/],
  ['fibra', /fibra/],
  ['sodio', /sodio/],
];

export function lerRotulo(texto: string): RotuloLido {
  const linhas = texto.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const plano = semAcento(texto);
  const porcao = /porcao[^0-9\n]{0,20}(\d+(?:[.,]\d+)?)\s*(g|ml)\b/.exec(plano);
  const porcaoGramas = porcao ? Number(porcao[1].replace(',', '.')) : undefined;
  const base: 'g' | 'ml' = porcao?.[2] === 'ml' || /100\s*ml/.test(plano) ? 'ml' : 'g';
  // Tabelas novas (desde 2022) têm a coluna "100 g" e depois a da porção.
  const temColuna100 = /100\s*(g|ml)\b/.test(plano);

  const lidos: Record<string, number[]> = {};
  for (const linha of linhas) {
    const p = semAcento(linha);
    if (/nao contem quantidade/.test(p)) continue;
    for (const [campo, re] of CAMPOS) {
      if (lidos[campo]) continue;
      if (campo === 'gord' && /saturad|trans|monoinsat|poliinsat/.test(p)) continue;
      if (campo === 'carb' && /acucar/.test(p) && !/carboidrato/.test(p)) continue;
      if (campo === 'acucares' && /adicionad|carboidrato/.test(p)) continue;
      if (re.test(p)) {
        const ns = numeros(linha);
        if (campo === 'kcal') {
          const k = /(\d+(?:[.,]\d+)?)\s*kcal/i.exec(linha.replace(/\(\s*kcal\s*\)/i, ''));
          if (k) {
            lidos.kcal = [Number(k[1].replace(',', '.')), ...ns.filter((n) => n !== Number(k[1].replace(',', '.')))];
            continue;
          }
        }
        if (ns.length > 0) lidos[campo] = ns;
      }
    }
  }

  // "Não contém quantidades significativas de ..." (pode quebrar em várias linhas)
  const nc = /nao contem quantidades? significativas? de ([^.]*)/.exec(plano.replace(/\n/g, ' '));
  const zerados: Campo[] = [];
  if (nc) for (const [campo, re] of NAO_CONTEM) if (!lidos[campo] && re.test(nc[1])) zerados.push(campo);

  const por100: RotuloLido['por100'] = {};
  let observacao: string;
  const valores = Object.values(lidos);
  const duasColunas = temColuna100 && valores.length > 0 && valores.every((v) => v.length >= 2);
  if (duasColunas) {
    for (const [c, v] of Object.entries(lidos)) (por100 as Record<string, number>)[c] = v[0];
    observacao = 'Li a coluna de 100 g da tabela.';
  } else if (porcaoGramas && porcaoGramas > 0) {
    const f = 100 / porcaoGramas;
    for (const [c, v] of Object.entries(lidos)) (por100 as Record<string, number>)[c] = Math.round(v[0] * f * 10) / 10;
    observacao = `Li os valores da porção de ${porcaoGramas} ${base} e converti para 100 ${base}.`;
  } else {
    for (const [c, v] of Object.entries(lidos)) (por100 as Record<string, number>)[c] = v[0];
    observacao = 'Não achei o tamanho da porção. Confira se os números são por 100 g.';
  }
  for (const c of zerados) (por100 as Record<string, number>)[c] = 0;
  if (por100.kcal !== undefined) por100.kcal = Math.round(por100.kcal);
  if (zerados.length > 0) observacao += ' O que o rótulo diz que “não contém quantidades significativas” ficou 0.';
  return { por100, porcaoGramas, base, observacao };
}

/** Confere calorias × macros: 4 kcal por grama de proteína e carboidrato, 9 de gordura. */
export function conferirCalorias(m: Macros): { calculado: number; diferencaPct: number; ok: boolean } {
  const calculado = Math.round(m.prot * 4 + m.carb * 4 + m.gord * 9);
  if (m.kcal <= 0) return { calculado, diferencaPct: calculado > 0 ? 100 : 0, ok: calculado === 0 };
  const diferencaPct = Math.round((Math.abs(calculado - m.kcal) / m.kcal) * 100);
  return { calculado, diferencaPct, ok: diferencaPct <= 15 || Math.abs(calculado - m.kcal) <= 10 };
}
