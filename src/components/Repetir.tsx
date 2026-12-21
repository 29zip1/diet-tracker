import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { DataLocal, ItemSalvo, Refeicao, Registro } from '../types';
import { NOME_REFEICAO, REFEICOES } from '../types';
import { db } from '../database/db';
import { adicionarRegistros, excluirRefeicaoSalva, paraItemSalvo } from '../database/operacoes';
import { useLive } from '../hooks/useLive';
import { somarMacros } from '../services/quantidade';
import { somarDias } from '../services/datas';
import { diaMes, inteiro, gramas as fmtG } from '../services/formato';
import { Botao, Folha, Segmentos, Vazio } from './ui';
import { useNomes } from '../hooks/useNomes';
import { nomeParaMostrar } from '../services/nomes';

interface Grupo {
  chave: string;
  titulo: string;
  itens: ItemSalvo[];
  salvaId?: string;
}

function resumo(itens: ItemSalvo[]): string {
  const t = somarMacros(itens.map((i) => i.macros));
  return `${inteiro(t.kcal)} kcal · P ${fmtG(t.prot)} g · C ${fmtG(t.carb)} g · G ${fmtG(t.gord)} g`;
}

function porRefeicao(lista: Registro[], prefixo: string): Grupo[] {
  return REFEICOES.map((r) => {
    const itens = lista.filter((x) => x.refeicao === r).sort((a, b) => a.ordem - b.ordem);
    return { chave: `${prefixo}-${r}`, titulo: NOME_REFEICAO[r], itens: itens.map(paraItemSalvo) };
  }).filter((g) => g.itens.length > 0);
}

/** Repetir: copia uma refeição de ontem, de outro dia ou uma refeição salva. */
export function Repetir({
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
  const [destino, setDestino] = useState<Refeicao>(refeicaoInicial);
  const nomes = useNomes();
  const [outroDia, setOutroDia] = useState(somarDias(data, -2));
  const ontem = somarDias(data, -1);
  const gruposOntem = useLive(async () => porRefeicao(await db.registros.where('data').equals(ontem).toArray(), 'ontem'), [ontem], [] as Grupo[]);
  const gruposOutro = useLive(async () => porRefeicao(await db.registros.where('data').equals(outroDia).toArray(), 'outro'), [outroDia], [] as Grupo[]);
  const salvas = useLive(
    async () =>
      (await db.salvas.toArray())
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        .map((s): Grupo => ({ chave: s.id, titulo: s.nome, itens: s.itens, salvaId: s.id })),
    [],
    [] as Grupo[],
  );

  async function copiar(g: Grupo) {
    const ids = await adicionarRegistros(data, destino, g.itens.map((i) => ({ ...i })));
    aoSalvo(ids, destino);
  }

  const Lista = ({ grupos, vazio }: { grupos: Grupo[]; vazio: string }) =>
    grupos.length === 0 ? (
      <Vazio>{vazio}</Vazio>
    ) : (
      <ul className="flex flex-col gap-2">
        {grupos.map((g) => (
          <li key={g.chave} className="rounded-2xl border border-borda p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[16px] font-semibold">{g.titulo}</div>
                <div className="numeros text-[13px] text-texto2">{resumo(g.itens)}</div>
                <div className="mt-1 text-[13px] leading-snug text-texto2">{g.itens.map((i) => nomeParaMostrar(i.ref, i.nome, nomes)).join(' · ')}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {g.salvaId && (
                  <button type="button" aria-label={`Apagar ${g.titulo}`} onClick={() => void excluirRefeicaoSalva(g.salvaId!)} className="flex size-10 items-center justify-center text-texto2">
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                )}
                <Botao variante="principal" className="!min-h-10 !px-3 !text-[14px]" onClick={() => void copiar(g)}>
                  Usar
                </Botao>
              </div>
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <Folha titulo="Repetir" aoFechar={aoFechar} cheia>
      <span className="mb-2 block text-[14px] font-medium text-texto2">Colocar em</span>
      <Segmentos rotulo="Refeição de destino" valor={destino} aoMudar={setDestino} opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))} />

      <h3 className="mb-2 mt-5 text-[14px] font-semibold uppercase tracking-wide text-texto2">Refeições salvas</h3>
      <Lista grupos={salvas} vazio="Monte refeições em Metas > Refeições salvas, ou abra uma refeição na tela Hoje e toque em “Salvar refeição”." />

      <h3 className="mb-2 mt-5 text-[14px] font-semibold uppercase tracking-wide text-texto2">Ontem ({diaMes(ontem)})</h3>
      <Lista grupos={gruposOntem} vazio="Nada registrado ontem." />

      <h3 className="mb-2 mt-5 text-[14px] font-semibold uppercase tracking-wide text-texto2">Outro dia</h3>
      <input
        type="date"
        value={outroDia}
        max={data}
        onChange={(e) => e.target.value && setOutroDia(e.target.value)}
        className="mb-2 h-12 w-full rounded-2xl bg-cinza px-4 text-[17px]"
        aria-label="Escolher dia"
      />
      <Lista grupos={gruposOutro} vazio="Nada registrado neste dia." />
    </Folha>
  );
}
