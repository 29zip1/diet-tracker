import { useState } from 'react';
import type { DataLocal, Refeicao } from '../types';
import { NA_REFEICAO, NOME_REFEICAO, REFEICOES } from '../types';
import { adicionarRegistros, aprender } from '../database/operacoes';
import type { AlimentoBusca } from '../services/busca';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { Botao, Folha, Segmentos } from './ui';
import { EtiquetaFonte, TabelaNutricional } from './Detalhes';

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
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-[18px] font-semibold leading-snug">{alimento.curto}</p>
        <EtiquetaFonte fonte={alimento.fonte} />
      </div>
      <SeletorQuantidade por100={alimento.por100} base={alimento.base} medidas={alimento.medidas} gramasIniciais={gramasIniciais} aoMudar={setQ} />
      <div className="mt-4">
        <Segmentos rotulo="Refeição" valor={refeicao} aoMudar={setRefeicao} opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))} />
      </div>
      <TabelaNutricional
        info={{
          nomeCompleto: alimento.nome,
          fonte: alimento.fonte,
          marca: alimento.marca,
          por100: alimento.por100,
          base: alimento.base,
          codigoTabela: alimento.ref.tipo === 'tbca' ? alimento.ref.codigo : undefined,
          fibra: alimento.fibra,
          extras: alimento.extras,
        }}
        gramas={q?.gramas ?? null}
      />
    </Folha>
  );
}
