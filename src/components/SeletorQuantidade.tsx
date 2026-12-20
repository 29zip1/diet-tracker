import { useEffect, useMemo, useState } from 'react';
import type { Macros, Medida } from '../types';
import { calcularMacros } from '../services/quantidade';
import { decimal, gramas as fmtG, inteiro } from '../services/formato';
import { lerNumero } from '../services/numeros';

export interface QuantidadeEscolhida {
  gramas: number;
  quantidadeTexto: string;
  macros: Macros;
}

interface Props {
  por100: Macros;
  base: 'g' | 'ml';
  medidas: Medida[];
  /** Quantidade inicial em gramas. */
  gramasIniciais?: number | null;
  aoMudar: (q: QuantidadeEscolhida | null) => void;
  /** Avisa a quantidade inicial logo ao abrir (padrão: sim). */
  avisarNoInicio?: boolean;
}

type Opcao = { chave: string; texto: string; gramasPorUnidade: number; nomeQuantidade: (q: number) => string };

export function opcoesDeUnidade(base: 'g' | 'ml', medidas: Medida[]): Opcao[] {
  const r: Opcao[] = [
    base === 'ml'
      ? { chave: 'ml', texto: 'ml', gramasPorUnidade: 1, nomeQuantidade: (q) => `${decimal(q, 1)} ml` }
      : { chave: 'g', texto: 'gramas', gramasPorUnidade: 1, nomeQuantidade: (q) => `${decimal(q, 1)} g` },
  ];
  const comMl = medidas.find((m) => m.ml && m.ml > 0);
  if (base === 'g' && comMl?.ml) {
    const f = comMl.gramas / comMl.ml;
    r.push({ chave: 'ml', texto: 'ml', gramasPorUnidade: f, nomeQuantidade: (q) => `${decimal(q, 1)} ml` });
  }
  medidas.forEach((m, i) => {
    const desc = m.ml ? `${inteiro(m.ml)} ml` : `${fmtG(m.gramas)} g`;
    r.push({
      chave: `m${i}`,
      texto: `${m.nome} (${desc})`,
      gramasPorUnidade: m.gramas,
      nomeQuantidade: (q) => `${decimal(q, 2)} × ${m.nome.toLowerCase()} (${fmtG(q * m.gramas)} g)`,
    });
  });
  return r;
}

/** Quantidade em gramas ou numa medida caseira do alimento. */
export function SeletorQuantidade({ por100, base, medidas, gramasIniciais, aoMudar, avisarNoInicio = true }: Props) {
  const opcoes = useMemo(() => opcoesDeUnidade(base, medidas), [base, medidas]);
  const [chave, setChave] = useState(opcoes[0].chave);
  const [texto, setTexto] = useState(gramasIniciais ? decimal(gramasIniciais, 1) : '');
  const opcao = opcoes.find((o) => o.chave === chave) ?? opcoes[0];
  const q = lerNumero(texto);
  const g = q !== null && q > 0 ? q * opcao.gramasPorUnidade : null;
  const macros = g !== null ? calcularMacros(por100, g) : null;

  function avisar(novoTexto: string, novaChave: string) {
    const o = opcoes.find((x) => x.chave === novaChave) ?? opcoes[0];
    const n = lerNumero(novoTexto);
    if (n === null || n <= 0) return aoMudar(null);
    const gg = n * o.gramasPorUnidade;
    aoMudar({ gramas: gg, quantidadeTexto: o.nomeQuantidade(n), macros: calcularMacros(por100, gg) });
  }

  useEffect(() => {
    if (avisarNoInicio && texto) avisar(texto, chave);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <label className="flex w-[38%] flex-col gap-1">
          <span className="text-[14px] font-medium text-texto2">Quantidade</span>
          <input
            inputMode="decimal"
            autoFocus
            value={texto}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d.,]/g, '');
              setTexto(v);
              avisar(v, chave);
            }}
            className="h-12 rounded-2xl bg-cinza px-4 text-[17px] outline-none"
            aria-label="Quantidade"
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[14px] font-medium text-texto2">Medida</span>
          <select
            value={chave}
            onChange={(e) => {
              setChave(e.target.value);
              if (e.target.value !== 'g' && e.target.value !== 'ml' && (lerNumero(texto) ?? 0) > 20) {
                setTexto('1');
                avisar('1', e.target.value);
              } else avisar(texto, e.target.value);
            }}
            className="h-12 w-full rounded-2xl bg-cinza px-3 text-[16px] outline-none"
            aria-label="Medida"
          >
            {opcoes.map((o) => (
              <option key={o.chave} value={o.chave}>
                {o.texto}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="numeros rounded-2xl bg-verde-claro px-4 py-3 text-[15px]">
        {macros ? (
          <>
            <strong className="text-[17px]">{inteiro(macros.kcal)} kcal</strong>
            {g !== null && opcao.chave !== 'g' && <span className="text-texto2"> · {fmtG(g)} g</span>}
            <div className="mt-0.5 text-texto2">
              P {fmtG(macros.prot)} g · C {fmtG(macros.carb)} g · G {fmtG(macros.gord)} g
            </div>
          </>
        ) : (
          <span className="text-texto2">Digite a quantidade.</span>
        )}
      </div>
    </div>
  );
}
