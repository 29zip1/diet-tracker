import { useState } from 'react';
import type { DataLocal, Refeicao } from '../types';
import { NOME_REFEICAO, REFEICOES } from '../types';
import { adicionarRegistros } from '../database/operacoes';
import { lerNumero } from '../services/numeros';
import { Botao, CampoNumero, CampoTexto, Folha, Segmentos } from './ui';

/** Refeição fora de casa: só calorias e proteína, sem procurar alimento. */
export function AdicionarRapido({
  data,
  refeicaoInicial,
  aoFechar,
  aoSalvo,
}: {
  data: DataLocal;
  refeicaoInicial: Refeicao;
  aoFechar: () => void;
  aoSalvo: (ids: string[], refeicao: Refeicao) => void;
}) {
  const [nome, setNome] = useState('');
  const [kcal, setKcal] = useState('');
  const [prot, setProt] = useState('');
  const [carb, setCarb] = useState('');
  const [gord, setGord] = useState('');
  const [refeicao, setRefeicao] = useState(refeicaoInicial);
  const k = lerNumero(kcal);

  async function salvar() {
    if (k === null || k <= 0) return;
    const p = lerNumero(prot) ?? 0;
    const c = lerNumero(carb) ?? 0;
    const g = lerNumero(gord) ?? 0;
    const ids = await adicionarRegistros(data, refeicao, [
      {
        nome: nome.trim() || 'Adicionado rápido',
        detalhe: 'Rápido',
        quantidadeTexto: '1 porção',
        gramas: null,
        macros: { kcal: k, prot: p, carb: c, gord: g },
        ref: { tipo: 'rapido' },
      },
    ]);
    aoSalvo(ids, refeicao);
  }

  return (
    <Folha
      titulo="Adicionar rápido"
      aoFechar={aoFechar}
      rodape={
        <Botao variante="principal" className="w-full" disabled={!(k !== null && k > 0)} onClick={() => void salvar()}>
          Adicionar
        </Botao>
      }
    >
      <p className="mb-3 text-[14px] text-texto2">Para quando não dá para pesar, como uma refeição fora de casa. Só as calorias são obrigatórias.</p>
      <div className="flex flex-col gap-3">
        <CampoTexto rotulo="Nome (opcional)" valor={nome} aoMudar={setNome} placeholder="Ex.: Almoço no restaurante" />
        <div className="grid grid-cols-2 gap-3">
          <CampoNumero rotulo="Calorias" valor={kcal} aoMudar={setKcal} sufixo="kcal" autoFocus />
          <CampoNumero rotulo="Proteína" valor={prot} aoMudar={setProt} sufixo="g" />
          <CampoNumero rotulo="Carboidrato" valor={carb} aoMudar={setCarb} sufixo="g" />
          <CampoNumero rotulo="Gordura" valor={gord} aoMudar={setGord} sufixo="g" />
        </div>
        <Segmentos rotulo="Refeição" valor={refeicao} aoMudar={setRefeicao} opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))} />
      </div>
    </Folha>
  );
}
