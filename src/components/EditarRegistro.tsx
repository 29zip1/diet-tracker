import { useState } from 'react';
import type { Refeicao, Registro } from '../types';
import { NOME_REFEICAO, REFEICOES } from '../types';
import { editarRegistro, renomearAlimento } from '../database/operacoes';
import { useIndice } from '../hooks/useIndice';
import { useNomes } from '../hooks/useNomes';
import { nomeParaMostrar } from '../services/nomes';
import { inteiro, gramas as fmtG } from '../services/formato';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { EtiquetaFonte, TabelaNutricional } from './Detalhes';
import { Botao, Folha, Segmentos } from './ui';

/** Tocar num alimento registrado: mudar quantidade, trocar de refeição ou apagar. */
export function EditarRegistro({ registro, aoFechar, aoApagar }: { registro: Registro; aoFechar: () => void; aoApagar: () => void }) {
  const { indice } = useIndice();
  const alimento = indice.obter(registro.ref);
  const por100 = registro.por100 ?? alimento?.por100;
  const [refeicao, setRefeicao] = useState<Refeicao>(registro.refeicao);
  const [q, setQ] = useState<QuantidadeEscolhida | null>(null);
  const nomes = useNomes();
  const nome = alimento?.origem === 'tbca' || registro.ref.tipo === 'tbca' ? nomeParaMostrar(registro.ref, registro.nome, nomes) : (alimento?.curto ?? registro.nome);

  async function renomear() {
    const novo = window.prompt('Como você quer chamar este alimento?', nome)?.trim();
    if (!novo || novo === nome) return;
    await renomearAlimento(registro.ref, novo);
  }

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
      <div className="flex items-start justify-between gap-2">
        <p className="text-[18px] font-semibold leading-snug">{nome}</p>
        {alimento && <EtiquetaFonte fonte={alimento.fonte} />}
      </div>
      <p className="numeros text-[14px] text-texto2">
        Agora: {registro.quantidadeTexto} · {inteiro(registro.macros.kcal)} kcal · P {fmtG(registro.macros.prot)} g · C {fmtG(registro.macros.carb)} g · G{' '}
        {fmtG(registro.macros.gord)} g
      </p>
      {registro.ref.tipo !== 'rapido' && (
        <button type="button" onClick={() => void renomear()} className="h-9 text-[14px] font-semibold text-verde-escuro">
          Renomear
        </button>
      )}
      {por100 && registro.gramas !== null ? (
        <div className="mt-2">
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
      {por100 && registro.gramas !== null && (
        <TabelaNutricional
          info={{
            nomeCompleto: alimento?.nome ?? registro.nome,
            fonte: alimento?.fonte ?? (registro.ref.tipo === 'tbca' ? (registro.ref.codigo.startsWith('TACO') ? 'TACO' : 'TBCA') : 'Seu alimento'),
            marca: alimento?.marca,
            por100,
            base: alimento?.base ?? 'g',
            codigoTabela: registro.ref.tipo === 'tbca' ? registro.ref.codigo : undefined,
            fibra: alimento?.fibra,
            extras: alimento?.extras,
          }}
          gramas={q?.gramas ?? registro.gramas}
        />
      )}
    </Folha>
  );
}
