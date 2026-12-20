// Normalização de texto para comparar alimentos: minúsculas, sem acento,
// "c/" vira "com" e "s/" vira "sem", plural vira singular.

const ACENTOS: Record<string, string> = {
  á: 'a', à: 'a', â: 'a', ã: 'a', ä: 'a',
  é: 'e', è: 'e', ê: 'e', ë: 'e',
  í: 'i', ì: 'i', î: 'i', ï: 'i',
  ó: 'o', ò: 'o', ô: 'o', õ: 'o', ö: 'o',
  ú: 'u', ù: 'u', û: 'u', ü: 'u',
  ç: 'c', ñ: 'n',
};

/** Minúsculas e sem acento, mantendo o mesmo tamanho do texto (posição a posição). */
export function semAcento(texto: string): string {
  let r = '';
  for (const ch of texto.toLowerCase()) {
    const troca = ACENTOS[ch];
    r += troca ?? (ch.length === 1 ? ch : ' '.repeat(ch.length));
  }
  return r;
}

/** Minúsculas, sem acento, só letras, números e espaços. */
export function normalizar(texto: string): string {
  return semAcento(texto)
    .replace(/\bc\/\s*/g, ' com ')
    .replace(/\bs\/\s*/g, ' sem ')
    .replace(/[^a-z0-9%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const IRREGULARES: Record<string, string> = {
  paes: 'pao',
  graos: 'grao',
  limoes: 'limao',
  mamoes: 'mamao',
  meloes: 'melao',
  feijoes: 'feijao',
  camaroes: 'camarao',
  ovos: 'ovo',
  files: 'file',
  cafes: 'cafe',
  maes: 'mae',
  ps: 'p',
  arrozes: 'arroz',
};

/** Singular simples do português, suficiente para casar "ovos" com "ovo". */
export function singular(p: string): string {
  if (IRREGULARES[p]) return IRREGULARES[p];
  if (p.length <= 3) return p;
  if (p.endsWith('oes')) return p.slice(0, -3) + 'ao';
  if (p.endsWith('aes')) return p.slice(0, -3) + 'ao';
  if (p.endsWith('ais')) return p.slice(0, -2) + 'l';
  if (p.endsWith('eis') && p.length > 5) return p.slice(0, -2) + 'l';
  if (p.endsWith('ns')) return p.slice(0, -2) + 'm';
  if (p.endsWith('res') || p.endsWith('zes') || p.endsWith('ses')) return p.slice(0, -2);
  if (p.endsWith('s') && !p.endsWith('ss') && !p.endsWith('us') && !p.endsWith('is')) return p.slice(0, -1);
  return p;
}

const IGNORAR = new Set([
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'o', 'a', 'os', 'as', 'e',
  'um', 'uma', 'p', 'para', 'ao', 'aos', 'tipo', 'ou', 'com', 'por', 'pelo', 'pela', 'que',
]);

/**
 * Palavras que importam para a busca. "sem X" vira uma palavra só ("sem_x"),
 * para "sem açúcar" não casar com "com açúcar".
 */
export function palavras(texto: string): string[] {
  const lista = normalizar(texto).split(' ').filter(Boolean);
  const r: string[] = [];
  for (let i = 0; i < lista.length; i++) {
    const p = lista[i];
    if (p === 'sem' && i + 1 < lista.length) {
      r.push('sem_' + singular(lista[i + 1]));
      i++;
      continue;
    }
    if (IGNORAR.has(p)) continue;
    r.push(singular(p));
  }
  return r;
}

/** Chave estável de um texto falado ("Leite da Camponesa" → "leite camponesa"). */
export function chaveDeTexto(texto: string): string {
  return palavras(texto).join(' ');
}

/** Distância de edição curta, para tolerar um erro de digitação ou de ditado. */
export function parecido(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  // permite uma troca, inclusão ou remoção
  let i = 0;
  let j = 0;
  let erros = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    erros++;
    if (erros > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return erros + (a.length - i) + (b.length - j) <= 1;
}

export function primeiraMaiuscula(t: string): string {
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}
