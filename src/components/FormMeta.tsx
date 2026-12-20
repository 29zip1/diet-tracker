import { useState } from 'react';
import type { Meta } from '../types';
import { salvarMeta } from '../database/operacoes';
import { gramasDaMeta, porcentagensDaMeta } from '../services/metas';
import { lerNumero } from '../services/numeros';
import { dataCurta, decimal } from '../services/formato';
import { Botao, CampoNumero, Folha, Segmentos } from './ui';


/** Nova meta (a partir de uma data) ou edição de uma meta existente. */
export function FormMeta({
  base,
  editar,
  hoje,
  aoFechar,
  aoSalvo,
  titulo,
}: {
  base?: Meta | null;
  editar?: boolean;
  hoje: string;
  aoFechar: () => void;
  aoSalvo: () => void;
  titulo?: string;
}) {
  const [data, setData] = useState(editar && base ? base.vigenteDesde : hoje);
  const [modo, setModo] = useState<'pct' | 'g'>(base?.modo ?? 'pct');
  const [kcal, setKcal] = useState(base ? String(base.kcal) : '');
  const [protPct, setProtPct] = useState(base ? decimal(base.protPct) : '');
  const [carbPct, setCarbPct] = useState(base ? decimal(base.carbPct) : '');
  const [gordPct, setGordPct] = useState(base ? decimal(base.gordPct) : '');
  const gIni = base ? gramasDaMeta(base) : null;
  const [protG, setProtG] = useState(gIni ? decimal(gIni.prot, 0) : '');
  const [carbG, setCarbG] = useState(gIni ? decimal(gIni.carb, 0) : '');
  const [gordG, setGordG] = useState(gIni ? decimal(gIni.gord, 0) : '');
  const [agua, setAgua] = useState(String(base?.aguaMl ?? 2000));
  const [erro, setErro] = useState('');

  const k = lerNumero(kcal) ?? 0;
  const pct = { prot: lerNumero(protPct) ?? 0, carb: lerNumero(carbPct) ?? 0, gord: lerNumero(gordPct) ?? 0 };
  const g = { prot: lerNumero(protG) ?? 0, carb: lerNumero(carbG) ?? 0, gord: lerNumero(gordG) ?? 0 };
  const soma = Math.round((pct.prot + pct.carb + pct.gord) * 10) / 10;
  const gramasCalc = gramasDaMeta({ kcal: k, modo: 'pct', protPct: pct.prot, carbPct: pct.carb, gordPct: pct.gord, protG: 0, carbG: 0, gordG: 0 });
  const pctCalc = porcentagensDaMeta(k, g.prot, g.carb, g.gord);
  const kcalDosGramas = Math.round(g.prot * 4 + g.carb * 4 + g.gord * 9);

  async function salvar() {
    if (!(k > 0)) return setErro('Informe as calorias.');
    if (!data) return setErro('Escolha a data de início.');
    const final =
      modo === 'pct'
        ? { protPct: pct.prot, carbPct: pct.carb, gordPct: pct.gord, protG: gramasCalc.prot, carbG: gramasCalc.carb, gordG: gramasCalc.gord }
        : { protPct: pctCalc.prot, carbPct: pctCalc.carb, gordPct: pctCalc.gord, protG: g.prot, carbG: g.carb, gordG: g.gord };
    await salvarMeta({ id: editar ? base?.id : undefined, vigenteDesde: data, kcal: k, modo, ...final, aguaMl: lerNumero(agua) ?? 0 });
    aoSalvo();
  }

  return (
    <Folha
      titulo={titulo ?? (editar ? 'Editar meta' : 'Nova meta')}
      aoFechar={aoFechar}
      cheia
      rodape={
        <Botao variante="principal" className="w-full" onClick={() => void salvar()}>
          Salvar meta
        </Botao>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-[14px] font-medium text-texto2">Vale a partir de</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="h-12 rounded-2xl bg-cinza px-4 text-[17px]" aria-label="Vale a partir de" />
          <span className="text-[13px] text-texto3">Os dias antes de {data ? dataCurta(data) : 'esta data'} continuam comparados com a meta que valia na época.</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <CampoNumero rotulo="Calorias" valor={kcal} aoMudar={setKcal} sufixo="kcal" />
          <CampoNumero rotulo="Água" valor={agua} aoMudar={setAgua} sufixo="ml" />
        </div>
        <div>
          <span className="mb-2 block text-[14px] font-medium text-texto2">A nutricionista passou os macros em</span>
          <Segmentos
            rotulo="Como digitar os macros"
            valor={modo}
            aoMudar={setModo}
            opcoes={[
              { valor: 'pct', texto: 'Porcentagem' },
              { valor: 'g', texto: 'Gramas' },
            ]}
          />
        </div>
        {modo === 'pct' ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <CampoNumero rotulo="Proteína" valor={protPct} aoMudar={setProtPct} sufixo="%" />
              <CampoNumero rotulo="Carbo" valor={carbPct} aoMudar={setCarbPct} sufixo="%" />
              <CampoNumero rotulo="Gordura" valor={gordPct} aoMudar={setGordPct} sufixo="%" />
            </div>
            <p className={`rounded-xl p-3 text-[14px] ${soma === 100 ? 'bg-verde-claro' : 'bg-amarelo-claro text-laranja-texto'}`}>
              Por dia: {gramasCalc.prot} g de proteína · {gramasCalc.carb} g de carboidrato · {gramasCalc.gord} g de gordura.
              {soma !== 100 && ` As porcentagens somam ${decimal(soma)}%, e não 100%.`}
            </p>
          </>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              <CampoNumero rotulo="Proteína" valor={protG} aoMudar={setProtG} sufixo="g" />
              <CampoNumero rotulo="Carbo" valor={carbG} aoMudar={setCarbG} sufixo="g" />
              <CampoNumero rotulo="Gordura" valor={gordG} aoMudar={setGordG} sufixo="g" />
            </div>
            <p className={`rounded-xl p-3 text-[14px] ${Math.abs(kcalDosGramas - k) <= k * 0.05 ? 'bg-verde-claro' : 'bg-amarelo-claro text-laranja-texto'}`}>
              Em porcentagem: proteína {pctCalc.prot}% · carboidrato {pctCalc.carb}% · gordura {pctCalc.gord}%. Esses gramas somam {kcalDosGramas} kcal.
            </p>
          </>
        )}
        {erro && <p className="text-[14px] text-vermelho">{erro}</p>}
      </div>
    </Folha>
  );
}
