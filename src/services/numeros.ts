// Números falados por extenso ("cento e vinte gramas") viram algarismos ("120 gramas").
import { semAcento } from './texto';

const VALORES: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
  oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15,
  dezesseis: 16, dezasseis: 16, dezessete: 17, dezassete: 17, dezoito: 18, dezenove: 19, dezanove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, cincoenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300,
  trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500,
  seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800,
  oitocentas: 800, novecentos: 900, novecentas: 900, mil: 1000,
};

interface Pedaco {
  texto: string;
  plano: string;
  ini: number;
  fim: number;
}

function pedacos(texto: string): Pedaco[] {
  const plano = semAcento(texto);
  const r: Pedaco[] = [];
  const re = /[a-z]+|\d+(?:[.,]\d+)?|\S/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(plano))) {
    r.push({ texto: texto.slice(m.index, m.index + m[0].length), plano: m[0], ini: m.index, fim: m.index + m[0].length });
  }
  return r;
}

function formatar(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** Troca números por extenso, "meio/meia" e frações como "1/2" por algarismos. */
export function numerosEmAlgarismos(original: string): string {
  const texto = original.toLowerCase();
  const ps = pedacos(texto);
  let saida = '';
  let cursor = 0;
  let i = 0;
  while (i < ps.length) {
    const p = ps[i];
    const valor = VALORES[p.plano];
    const meio = p.plano === 'meio' || p.plano === 'meia';
    // "meio a meio" (café com leite) não é número
    const meioAMeio = meio && ps[i + 1]?.plano === 'a' && (ps[i + 2]?.plano === 'meio' || ps[i + 2]?.plano === 'meia');
    if (meioAMeio) {
      i += 3;
      continue;
    }
    if (valor === undefined && !meio) {
      i++;
      continue;
    }
    let total = 0;
    let atual = 0;
    let j = i;
    if (meio) {
      atual = 0.5;
      j = i + 1;
    } else {
      while (j < ps.length) {
        const v = VALORES[ps[j].plano];
        if (v === undefined) break;
        if (v === 1000) {
          total += (atual || 1) * 1000;
          atual = 0;
        } else {
          atual += v;
        }
        j++;
        // "cento e vinte": o "e" só junta se vier outro número depois
        if (ps[j]?.plano === 'e' && VALORES[ps[j + 1]?.plano ?? ''] !== undefined && VALORES[ps[j + 1].plano] < 1000) {
          const anterior = VALORES[ps[j - 1].plano];
          const proximo = VALORES[ps[j + 1].plano];
          // "dois e três" não é um número; "vinte e cinco" é
          if (anterior >= 20 && proximo < anterior) {
            j++;
            continue;
          }
          break;
        }
      }
      // "um e meio", "duas e meia"
      if (ps[j]?.plano === 'e' && (ps[j + 1]?.plano === 'meio' || ps[j + 1]?.plano === 'meia')) {
        atual += 0.5;
        j += 2;
      }
    }
    total += atual;
    saida += texto.slice(cursor, p.ini) + formatar(total);
    cursor = ps[j - 1].fim;
    i = j;
  }
  saida += texto.slice(cursor);
  // algarismos seguidos de "e meio/meia": "1 e meia xícara"
  saida = saida.replace(/(\d+(?:[.,]\d+)?)\s+e\s+mei[ao]\b/g, (_, n: string) => formatar(Number(n.replace(',', '.')) + 0.5));
  // "2 colheres e meia", "3 colheres de sopa e meia" → 2.5 / 3.5
  saida = saida.replace(
    /(\d+(?:\.\d+)?)(\s+[a-zà-ú]+(?:\s+de\s+[a-zà-ú]+)?)\s+e\s+0\.5\b/g,
    (_, n: string, resto: string) => formatar(Number(n) + 0.5) + resto,
  );
  // frações simples
  saida = saida.replace(/\b(\d+)\s*\/\s*(\d+)\b/g, (t, a: string, b: string) => {
    const nb = Number(b);
    return nb > 0 && nb <= 10 ? formatar(Number(a) / nb) : t;
  });
  // "1,5" → "1.5" (a vírgula separa itens; o ponto fica para decimais)
  saida = saida.replace(/(\d),(\d)/g, '$1.$2');
  return saida;
}

/** Lê um número digitado em português: "1.650", "1650", "36,5". */
export function lerNumero(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, '');
  if (!t) return null;
  let n: string;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) n = t.replace(/\./g, '').replace(',', '.');
  else n = t.replace(',', '.');
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}
