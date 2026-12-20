import { useState } from 'react';
import type { Refeicao, Registro } from '../types';
import { NOME_REFEICAO, REFEICOES } from '../types';
import { editarRegistro } from '../database/operacoes';
import { useIndice } from '../hooks/useIndice';
import { inteiro, gramas as fmtG } from '../services/formato';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { Botao, Folha, Segmentos } from './ui';

/** Tocar num alimento registrado: mudar quantidade, trocar de refeição ou apagar. */
export function EditarRegistro({ registro, aoFechar, aoApagar }: { registro: Registro; aoFechar: () => void; aoApagar: () => void }) {
  const { indice } = useIndice();
  const alimento = indice.obter(registro.ref);
  const por100 = registro.por100 ?? alimento?.por100;
  const [refeicao, setRefeicao] = useState<Refeicao>(registro.refeicao);
  const [q, setQ] = useState<QuantidadeEscolhida | null>(null);

  async function salvar() {
    await editarRegistro(registro.id, {
      refeicao,
      ...(q ? { gramas: q.gramas, quantidadeTexto: q.quantidadeTexto, macros: q.macros } : {}),
    });
    aoFechar();
  }

  return (
    <Folha
      titulo="Editar"
      aoFechar={aoFechar}
      rodape={
        <div className="flex gap-2">
          <Botao variante="perigo" onClick={aoApagar}>
            Apagar
          </Botao>
          <Botao variante="principal" className="flex-1" onClick={() => void salvar()}>
            Salvar
          </Botao>
        </div>
      }
    >
      <p className="text-[17px] font-semibold leading-snug">{registro.nome}</p>
      <p className="numeros text-[14px] text-texto2">
        Agora: {registro.quantidadeTexto} · {inteiro(registro.macros.kcal)} kcal · P {fmtG(registro.macros.prot)} g
      </p>
      {por100 && registro.gramas !== null ? (
        <div className="mt-4">
          <SeletorQuantidade
            por100={por100}
            base={alimento?.base ?? 'g'}
            medidas={alimento?.medidas ?? []}
            gramasIniciais={registro.gramas}
            aoMudar={setQ}
            avisarNoInicio={false}
          />
        </div>
      ) : (
        <p className="mt-3 rounded-2xl bg-cinza p-3 text-[14px] text-texto2">Item adicionado rápido: para mudar os números, apague e adicione de novo.</p>
      )}
      <div className="mt-4">
        <span className="mb-2 block text-[14px] font-medium text-texto2">Refeição</span>
        <Segmentos rotulo="Refeição" valor={refeicao} aoMudar={setRefeicao} opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))} />
      </div>
    </Folha>
  );
}
