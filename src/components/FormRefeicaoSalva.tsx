import { useState } from 'react';
import { Mic, Search, Trash2 } from 'lucide-react';
import type { DataLocal, ItemSalvo, RefeicaoSalva } from '../types';
import { salvarRefeicao } from '../database/operacoes';
import { useIndice } from '../hooks/useIndice';
import { useNomes } from '../hooks/useNomes';
import { nomeParaMostrar } from '../services/nomes';
import { somarMacros } from '../services/quantidade';
import { gramas as fmtG, inteiro } from '../services/formato';
import type { AlimentoBusca } from '../services/busca';
import { BuscarAlimento } from './BuscarAlimento';
import { Registrar } from './Registrar';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { Botao, CampoTexto, Folha, Pagina, Vazio } from './ui';

/**
 * Monta (ou edita) uma refeição salva, sem lançar nada no dia. Para usar depois,
 * toque em Repetir na tela Hoje.
 */
export function FormRefeicaoSalva({ existente, hoje, aoFechar }: { existente?: RefeicaoSalva; hoje: DataLocal; aoFechar: () => void }) {
  const { indice } = useIndice();
  const nomes = useNomes();
  const [nome, setNome] = useState(existente?.nome ?? '');
  const [itens, setItens] = useState<ItemSalvo[]>(existente?.itens ?? []);
  const [janela, setJanela] = useState<
    | { tipo: 'falar' }
    | { tipo: 'buscar' }
    | { tipo: 'quantidade'; alimento: AlimentoBusca; gramas?: number | null; indiceItem?: number }
    | null
  >(null);
  const [salvando, setSalvando] = useState(false);
  const total = somarMacros(itens.map((i) => i.macros));

  async function salvar() {
    if (!nome.trim() || itens.length === 0) return;
    setSalvando(true);
    try {
      await salvarRefeicao(nome.trim(), itens, existente?.id);
      aoFechar();
    } finally {
      setSalvando(false);
    }
  }

  if (janela?.tipo === 'falar')
    return (
      <Registrar
        data={hoje}
        hoje={hoje}
        aoFechar={() => setJanela(null)}
        aoSalvo={() => setJanela(null)}
        aoConfirmarItens={(novos) => {
          setItens((l) => [...l, ...novos]);
          setJanela(null);
        }}
      />
    );
  if (janela?.tipo === 'buscar')
    return (
      <BuscarAlimento
        titulo="Adicionar à refeição"
        hoje={hoje}
        aoFechar={() => setJanela(null)}
        aoEscolher={(a, g) => setJanela({ tipo: 'quantidade', alimento: a, gramas: g })}
      />
    );

  return (
    <Pagina
      titulo={existente ? 'Editar refeição' : 'Nova refeição'}
      aoVoltar={aoFechar}
      acao={
        <button type="button" disabled={!nome.trim() || itens.length === 0 || salvando} onClick={() => void salvar()} className="h-11 px-2 text-[17px] font-semibold text-verde-escuro disabled:opacity-40">
          Salvar
        </button>
      }
    >
      <CampoTexto rotulo="Nome" valor={nome} aoMudar={setNome} placeholder="Ex.: Café da manhã padrão" autoFocus={!existente} />
      <div className="numeros mt-3 rounded-2xl bg-verde-claro p-3">
        <div className="text-[20px] font-bold">{inteiro(total.kcal)} kcal</div>
        <div className="text-[14px] text-texto2">
          P {fmtG(total.prot)} g · C {fmtG(total.carb)} g · G {fmtG(total.gord)} g
        </div>
      </div>
      <h2 className="mt-4 text-[14px] font-semibold uppercase tracking-wide text-texto2">Itens</h2>
      {itens.length === 0 && <Vazio>Fale, escreva ou busque os alimentos desta refeição.</Vazio>}
      <ul>
        {itens.map((i, k) => (
          <li key={k} className="flex items-center gap-2 border-b border-linha py-2">
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                const a = indice.obter(i.ref);
                if (a) setJanela({ tipo: 'quantidade', alimento: a, gramas: i.gramas, indiceItem: k });
              }}
            >
              <span className="block text-[16px] font-medium">{nomeParaMostrar(i.ref, i.nome, nomes)}</span>
              <span className="numeros block text-[14px]">
                <span className="font-medium text-verde-escuro">{i.quantidadeTexto}</span>
                <span className="text-texto2">
                  {' '}
                  · {inteiro(i.macros.kcal)} kcal · P {fmtG(i.macros.prot)} g · C {fmtG(i.macros.carb)} g · G {fmtG(i.macros.gord)} g
                </span>
              </span>
            </button>
            <button type="button" aria-label={`Tirar ${i.nome}`} onClick={() => setItens((l) => l.filter((_, j) => j !== k))} className="flex size-10 items-center justify-center text-texto2">
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Botao variante="contorno" onClick={() => setJanela({ tipo: 'falar' })}>
          <Mic size={18} className="mr-1 inline" aria-hidden="true" /> Falar ou escrever
        </Botao>
        <Botao variante="contorno" onClick={() => setJanela({ tipo: 'buscar' })}>
          <Search size={18} className="mr-1 inline" aria-hidden="true" /> Buscar
        </Botao>
      </div>
      <Botao variante="principal" className="mt-4 w-full" disabled={!nome.trim() || itens.length === 0 || salvando} onClick={() => void salvar()}>
        Salvar refeição
      </Botao>
      {janela?.tipo === 'quantidade' && (
        <QuantidadeItem
          alimento={janela.alimento}
          gramas={janela.gramas}
          aoFechar={() => setJanela(null)}
          aoConfirmar={(q) => {
            const a = janela.alimento;
            const novo: ItemSalvo = { nome: a.nome, detalhe: a.detalhe, quantidadeTexto: q.quantidadeTexto, gramas: q.gramas, macros: q.macros, por100: a.por100, ref: a.ref };
            setItens((l) => (janela.indiceItem !== undefined ? l.map((x, j) => (j === janela.indiceItem ? novo : x)) : [...l, novo]));
            setJanela(null);
          }}
        />
      )}
    </Pagina>
  );
}

function QuantidadeItem({
  alimento,
  gramas,
  aoFechar,
  aoConfirmar,
}: {
  alimento: AlimentoBusca;
  gramas?: number | null;
  aoFechar: () => void;
  aoConfirmar: (q: QuantidadeEscolhida) => void;
}) {
  const [q, setQ] = useState<QuantidadeEscolhida | null>(null);
  return (
    <Folha
      titulo="Quanto?"
      aoFechar={aoFechar}
      rodape={
        <Botao variante="principal" className="w-full" disabled={!q} onClick={() => q && aoConfirmar(q)}>
          Usar esta quantidade
        </Botao>
      }
    >
      <p className="mb-3 text-[18px] font-semibold leading-snug">{alimento.curto}</p>
      <SeletorQuantidade por100={alimento.por100} base={alimento.base} medidas={alimento.medidas} gramasIniciais={gramas} aoMudar={setQ} />
    </Folha>
  );
}
