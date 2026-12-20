import { useState } from 'react';
import type { DataLocal, Refeicao } from '../types';
import { NA_REFEICAO, NOME_REFEICAO, REFEICOES } from '../types';
import { adicionarRegistros, aprender } from '../database/operacoes';
import type { AlimentoBusca } from '../services/busca';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { Botao, Folha, Segmentos } from './ui';

/** Depois de escolher um alimento na busca: quantidade e refeição. */
export function AdicionarAlimento({
  alimento,
  data,
  refeicaoInicial,
  gramasIniciais,
  aoFechar,
  aoSalvo,
}: {
  alimento: AlimentoBusca;
  data: DataLocal;
  refeicaoInicial: Refeicao;
  gramasIniciais?: number | null;
  aoFechar: () => void;
  aoSalvo: (ids: string[], refeicao: Refeicao) => void;
}) {
  const [q, setQ] = useState<QuantidadeEscolhida | null>(null);
  const [refeicao, setRefeicao] = useState(refeicaoInicial);

  async function salvar() {
    if (!q) return;
    const ids = await adicionarRegistros(data, refeicao, [
      {
        nome: alimento.nome,
        detalhe: alimento.detalhe,
        quantidadeTexto: q.quantidadeTexto,
        gramas: q.gramas,
        macros: q.macros,
        por100: alimento.por100,
        ref: alimento.ref,
      },
    ]);
    await aprender(alimento.nome, alimento.ref, alimento.nome, q.gramas);
    aoSalvo(ids, refeicao);
  }

  return (
    <Folha
      titulo="Quanto?"
      aoFechar={aoFechar}
      rodape={
        <Botao variante="principal" className="w-full" disabled={!q} onClick={() => void salvar()}>
          Adicionar {NA_REFEICAO[refeicao]}
        </Botao>
      }
    >
      <p className="text-[17px] font-semibold leading-snug">{alimento.nome}</p>
      <p className="mb-3 text-[13px] text-texto2">{alimento.detalhe}</p>
      <SeletorQuantidade por100={alimento.por100} base={alimento.base} medidas={alimento.medidas} gramasIniciais={gramasIniciais} aoMudar={setQ} />
      <div className="mt-4">
        <Segmentos rotulo="Refeição" valor={refeicao} aoMudar={setRefeicao} opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))} />
      </div>
    </Folha>
  );
}
