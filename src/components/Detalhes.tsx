import { useEffect, useState } from 'react';
import { ChevronDown, CircleAlert } from 'lucide-react';
import type { Macros } from '../types';
import { nutrientesDe, type Nutrientes } from '../services/nutrientes';
import { conferirCalorias } from '../services/rotulo';
import { decimal, gramas as fmtG, inteiro } from '../services/formato';

export interface InfoAlimento {
  nomeCompleto: string;
  fonte: string;
  marca?: string;
  por100: Macros;
  base: 'g' | 'ml';
  /** Código da TBCA/TACO, para buscar a tabela completa. */
  codigoTabela?: string;
  fibra?: number;
  extras?: { acucares?: number; acucaresAdic?: number; saturada?: number; trans?: number; fibra?: number; sodio?: number };
}

const NOME_FONTE_LONGO: Record<string, string> = {
  TBCA: 'Tabela Brasileira de Composição de Alimentos (TBCA, USP/FoRC), versão 7',
  TACO: 'Tabela Brasileira de Composição de Alimentos (TACO, NEPA/UNICAMP), 4ª edição',
  'Calculado (TBCA)': 'Calculado pelo app com valores da TBCA',
  'Open Food Facts': 'Open Food Facts (base de voluntários): confira com o rótulo',
  Rótulo: 'Rótulo do produto, cadastrado por você',
  'Seu alimento': 'Cadastrado por você',
  Receita: 'Receita sua, calculada pelos ingredientes',
};

/** Etiqueta pequena com a fonte do alimento. */
export function EtiquetaFonte({ fonte }: { fonte: string }) {
  const cor = fonte === 'Open Food Facts' ? 'bg-laranja-claro text-laranja-texto' : 'bg-verde-claro text-verde-escuro';
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold ${cor}`}>{fonte}</span>;
}

/** Os quatro números da porção, com a parte da meta do dia. */
export function NumerosPorcao({ macros, meta }: { macros: Macros; meta?: Macros | null }) {
  const pct = (v: number, m?: number) => (m && m > 0 ? `${Math.round((v / m) * 100)}%` : '');
  const itens: [string, string, string][] = [
    ['kcal', inteiro(macros.kcal), pct(macros.kcal, meta?.kcal)],
    ['Proteína', `${fmtG(macros.prot)} g`, pct(macros.prot, meta?.prot)],
    ['Carbo', `${fmtG(macros.carb)} g`, pct(macros.carb, meta?.carb)],
    ['Gordura', `${fmtG(macros.gord)} g`, pct(macros.gord, meta?.gord)],
  ];
  return (
    <div className="numeros grid grid-cols-4 gap-1 rounded-2xl bg-cinza p-2 text-center">
      {itens.map(([r, v, p]) => (
        <div key={r}>
          <div className="text-[17px] font-bold leading-tight">{v}</div>
          <div className="text-[12px] text-texto2">{r}</div>
          {p && <div className="text-[12px] text-texto3">{p} do dia</div>}
        </div>
      ))}
    </div>
  );
}

function fmt(v: number | null | undefined, casas = 1, unidade = 'g'): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${Math.abs(v) >= 10 ? inteiro(v) : decimal(v, casas)} ${unidade}`;
}

/**
 * Informação nutricional completa (nesta porção e por 100 g), limpa, no estilo do app.
 * Quando a fonte não traz um valor, mostra "—" e não "0".
 */
export function TabelaNutricional({ info, gramas }: { info: InfoAlimento; gramas: number | null }) {
  const [n, setN] = useState<Nutrientes | null>(null);
  const [carregando, setCarregando] = useState(!!info.codigoTabela);
  const [verMais, setVerMais] = useState(false);

  useEffect(() => {
    let vivo = true;
    if (!info.codigoTabela) return;
    nutrientesDe(info.codigoTabela)
      .then((x) => vivo && setN(x))
      .catch(() => vivo && setN(null))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [info.codigoTabela]);

  const e = info.extras ?? {};
  const v100 = {
    kcal: info.por100.kcal,
    kj: n?.kj ?? (info.codigoTabela ? null : Math.round(info.por100.kcal * 4.184)),
    carb: info.por100.carb,
    acucares: e.acucares ?? null,
    acucarAdic: n?.acucarAdic ?? e.acucaresAdic ?? null,
    prot: info.por100.prot,
    gord: info.por100.gord,
    saturada: n?.saturada ?? e.saturada ?? null,
    trans: n?.trans ?? e.trans ?? null,
    colesterol: n?.colesterol ?? null,
    fibra: n?.fibra ?? e.fibra ?? info.fibra ?? null,
    sodio: n?.sodio ?? e.sodio ?? null,
  };
  const f = gramas !== null && gramas > 0 ? gramas / 100 : null;
  const porcao = (v: number | null | undefined) => (v === null || v === undefined || f === null ? null : v * f);
  const conf = conferirCalorias(info.por100);

  const linhas: [string, number | null, string, boolean, number][] = [
    ['Valor energético', v100.kcal, 'kcal', false, 0],
    ['', v100.kj, 'kJ', true, 0],
    ['Carboidratos', v100.carb, 'g', false, 1],
    ['Açúcares totais', v100.acucares, 'g', true, 1],
    ['Açúcares adicionados', v100.acucarAdic, 'g', true, 1],
    ['Proteínas', v100.prot, 'g', false, 1],
    ['Gorduras totais', v100.gord, 'g', false, 1],
    ['Gorduras saturadas', v100.saturada, 'g', true, 1],
    ['Gorduras trans', v100.trans, 'g', true, 1],
    ['Colesterol', v100.colesterol, 'mg', false, 0],
    ['Fibras', v100.fibra, 'g', false, 1],
    ['Sódio', v100.sodio, 'mg', false, 0],
  ];
  const minerais: [string, number | null | undefined, string][] = n
    ? [
        ['Cálcio', n.calcio, 'mg'],
        ['Ferro', n.ferro, 'mg'],
        ['Potássio', n.potassio, 'mg'],
        ['Magnésio', n.magnesio, 'mg'],
        ['Zinco', n.zinco, 'mg'],
        ['Vitamina A', n.vitA, 'mcg'],
        ['Vitamina C', n.vitC, 'mg'],
        ['Vitamina D', n.vitD, 'mcg'],
        ['Vitamina B12', n.vitB12, 'mcg'],
        ['Folato', n.folato, 'mcg'],
      ]
    : [];

  return (
    <section className="mt-4" aria-label="Informação nutricional">
      <h3 className="text-[15px] font-bold">Informação nutricional</h3>
      {!conf.ok && info.por100.kcal > 0 && (
        <p className="mt-1 flex items-start gap-1 rounded-xl bg-laranja-claro p-2 text-[13px] text-laranja-texto">
          <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          As calorias não batem com os macros (o esperado seria cerca de {conf.calculado} kcal por 100 {info.base}). Confira o rótulo.
        </p>
      )}
      <table className="numeros mt-1 w-full text-[14px]">
        <thead>
          <tr className="border-b border-linha text-[12px] text-texto2">
            <th className="py-1 text-left font-medium" />
            {f !== null && <th className="py-1 text-right font-medium">Nesta porção ({fmtG(gramas!)} {info.base})</th>}
            <th className="py-1 text-right font-medium">Por 100 {info.base}</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(([rot, v, u, recuo, casas], i) => (
            <tr key={i} className="border-b border-linha/60">
              <td className={`py-1.5 ${recuo ? 'pl-4 text-texto2' : ''}`}>{rot}</td>
              {f !== null && <td className="py-1.5 text-right">{fmt(porcao(v), casas, u)}</td>}
              <td className="py-1.5 text-right text-texto2">{fmt(v, casas, u)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {carregando && <p className="mt-1 text-[12px] text-texto3">Carregando a tabela completa…</p>}
      {minerais.length > 0 && (
        <>
          <button type="button" onClick={() => setVerMais((x) => !x)} className="mt-2 flex h-10 items-center gap-1 text-[14px] font-semibold text-verde-escuro">
            <ChevronDown size={16} className={verMais ? 'rotate-180' : ''} aria-hidden="true" /> {verMais ? 'Esconder' : 'Ver'} vitaminas e minerais
          </button>
          {verMais && (
            <table className="numeros w-full text-[14px]">
              <tbody>
                {minerais.map(([rot, v, u]) => (
                  <tr key={rot} className="border-b border-linha/60">
                    <td className="py-1.5">{rot}</td>
                    {f !== null && <td className="py-1.5 text-right">{fmt(porcao(v ?? null), 1, u)}</td>}
                    <td className="py-1.5 text-right text-texto2">{fmt(v ?? null, 1, u)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      <p className="mt-3 text-[12px] leading-snug text-texto3">
        {info.nomeCompleto}
        {info.marca ? ` · ${info.marca}` : ''}
        <br />
        Fonte: {NOME_FONTE_LONGO[info.fonte] ?? info.fonte}. “—” quando a fonte não traz o valor.
      </p>
    </section>
  );
}
