// Tabela nutricional completa dos alimentos da TBCA e da TACO. Fica num arquivo
// separado, carregado só quando você abre os detalhes de um alimento.

export interface Nutrientes {
  kj?: number | null;
  carbDisp?: number | null;
  acucarAdic?: number | null;
  saturada?: number | null;
  mono?: number | null;
  poli?: number | null;
  trans?: number | null;
  colesterol?: number | null;
  sodio?: number | null;
  calcio?: number | null;
  ferro?: number | null;
  potassio?: number | null;
  magnesio?: number | null;
  zinco?: number | null;
  vitA?: number | null;
  vitC?: number | null;
  vitD?: number | null;
  vitB12?: number | null;
  folato?: number | null;
  alcool?: number | null;
  fibra?: number | null;
}

let carga: Promise<{ campos: string[]; valores: Record<string, (number | null)[]> }> | null = null;

export async function nutrientesDe(codigo: string): Promise<Nutrientes | null> {
  if (!carga) {
    carga = fetch(`${import.meta.env.BASE_URL}dados/nutrientes.json`)
      .then((r) => {
        if (!r.ok) throw new Error('nutrientes');
        return r.json();
      })
      .catch((e) => {
        carga = null;
        throw e;
      });
  }
  const t = await carga;
  const v = t.valores[codigo];
  if (!v) return null;
  const r: Record<string, number | null> = {};
  t.campos.forEach((c, i) => (r[c] = v[i]));
  return r as Nutrientes;
}
