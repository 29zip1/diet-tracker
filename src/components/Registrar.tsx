import { useMemo, useState } from 'react';
import { ChevronDown, CircleAlert, Globe2, Mic, Plus, X } from 'lucide-react';
import type { Alimento, DataLocal, ItemSalvo, Refeicao } from '../types';
import { NA_REFEICAO, NOME_REFEICAO, REFEICOES } from '../types';
import { adicionarRegistros, aprender, guardarMedidaAprendida } from '../database/operacoes';
import { useIndice } from '../hooks/useIndice';
import { deMeuAlimento, type AlimentoBusca } from '../services/busca';
import {
  escolherAlimento,
  itemPronto,
  prepararConfirmacao,
  type ItemConfirmacao,
} from '../services/confirmacao';
import { lerItem } from '../services/parser';
import { refeicaoPorHorario } from '../services/parser';
import { somarMacros } from '../services/quantidade';
import { decimal, gramas as fmtG, inteiro } from '../services/formato';
import { lerNumero } from '../services/numeros';
import { BuscarAlimento } from './BuscarAlimento';
import { FormAlimento } from './FormAlimento';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { Botao, Folha, Segmentos } from './ui';
import { EtiquetaFonte, TabelaNutricional } from './Detalhes';

interface Props {
  data: DataLocal;
  hoje: DataLocal;
  refeicaoInicial?: Refeicao;
  aoFechar: () => void;
  aoSalvo: (ids: string[], refeicao: Refeicao, quantos: number) => void;
  /** Em vez de registrar no dia, devolve os itens (usado para montar uma refeição salva). */
  aoConfirmarItens?: (itens: ItemSalvo[]) => void;
}

const EXEMPLO = 'café da manhã, 150 ml de café com 15 g de leite em pó, 50 g de pão francês e 120 g de soja texturizada';

export function Registrar({ data, hoje, refeicaoInicial, aoFechar, aoSalvo, aoConfirmarItens }: Props) {
  const { indice, pronto, usos, medidasAprendidas } = useIndice();
  const [etapa, setEtapa] = useState<'texto' | 'confirmar'>('texto');
  const [texto, setTexto] = useState('');
  const [refeicao, setRefeicao] = useState<Refeicao>(refeicaoInicial ?? refeicaoPorHorario());
  const [refeicaoEscolhida, setRefeicaoEscolhida] = useState(!!refeicaoInicial);
  const [itens, setItens] = useState<ItemConfirmacao[]>([]);
  const [editando, setEditando] = useState<string | null>(null);
  const [buscandoPara, setBuscandoPara] = useState<string | null>(null);
  const [buscarMarca, setBuscarMarca] = useState(false);
  const [cadastrando, setCadastrando] = useState<{ itemId: string; nome: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [medidasLocais, setMedidasLocais] = useState(new Map<string, number>());

  const medidas = useMemo(() => new Map([...medidasAprendidas, ...medidasLocais]), [medidasAprendidas, medidasLocais]);

  function ler() {
    const c = prepararConfirmacao(texto, indice, { usos, medidasAprendidas: medidas });
    if (c.refeicao && !refeicaoEscolhida) setRefeicao(c.refeicao);
    else if (c.refeicao) setRefeicao(c.refeicao);
    setItens(c.itens);
    setEtapa('confirmar');
  }

  function trocar(id: string, novo: ItemConfirmacao) {
    setItens((l) => l.map((i) => (i.id === id ? novo : i)));
  }

  function escolher(item: ItemConfirmacao, a: AlimentoBusca) {
    trocar(item.id, escolherAlimento(item, a, indice, medidas));
  }

  const prontos = itens.filter(itemPronto);
  const faltam = itens.length - prontos.length;
  const total = somarMacros(prontos.map((i) => i.macros!));

  async function salvar() {
    if (faltam > 0 || prontos.length === 0) return;
    setSalvando(true);
    try {
      if (aoConfirmarItens) {
        aoConfirmarItens(
          prontos.map((i) => ({
            nome: i.alimento!.nome,
            detalhe: i.alimento!.detalhe,
            quantidadeTexto: i.quantidadeTexto.replace(' (como da última vez)', ''),
            gramas: i.gramas,
            macros: i.macros!,
            por100: i.alimento!.por100,
            ref: i.alimento!.ref,
          })),
        );
        for (const i of prontos) await aprender(i.falado.nome, i.alimento!.ref, i.alimento!.nome, i.gramas);
        return;
      }
      const ids = await adicionarRegistros(
        data,
        refeicao,
        prontos.map((i) => ({
          nome: i.alimento!.nome,
          detalhe: i.alimento!.detalhe,
          quantidadeTexto: i.quantidadeTexto.replace(' (como da última vez)', ''),
          gramas: i.gramas,
          macros: i.macros!,
          por100: i.alimento!.por100,
          ref: i.alimento!.ref,
        })),
      );
      for (const i of prontos) await aprender(i.falado.nome, i.alimento!.ref, i.alimento!.nome, i.gramas);
      aoSalvo(ids, refeicao, ids.length);
    } finally {
      setSalvando(false);
    }
  }

  const itemEditando = itens.find((i) => i.id === editando) ?? null;
  const itemBuscando = buscandoPara && buscandoPara !== 'novo' ? itens.find((i) => i.id === buscandoPara) : null;

  if (cadastrando) {
    return (
      <FormAlimento
        nomeInicial={cadastrando.nome}
        aoFechar={() => setCadastrando(null)}
        aoSalvo={(a: Alimento) => {
          const busca = deMeuAlimento(a);
          const item = itens.find((i) => i.id === cadastrando.itemId);
          if (item) escolher(item, busca);
          setCadastrando(null);
        }}
      />
    );
  }

  if (buscandoPara) {
    return (
      <BuscarAlimento
        titulo={itemBuscando ? `Trocar “${itemBuscando.falado.nome}”` : 'Adicionar item'}
        textoInicial={itemBuscando?.falado.nome ?? ''}
        hoje={hoje}
        buscarInternetAoAbrir={buscarMarca}
        aoFechar={() => {
          setBuscandoPara(null);
          setBuscarMarca(false);
        }}
        aoNovo={(nome) => {
          if (itemBuscando) setCadastrando({ itemId: itemBuscando.id, nome });
          setBuscandoPara(null);
        }}
        aoEscolher={(a, gramasSugeridas) => {
          if (itemBuscando) {
            escolher(itemBuscando, a);
          } else {
            const falado = lerItem(a.nome) ?? { texto: a.nome, nome: a.nome, quantidade: null, unidade: null, tamanho: null };
            const novo: ItemConfirmacao = {
              id: `n${Date.now()}`,
              falado: { ...falado, quantidade: gramasSugeridas ?? null, unidade: gramasSugeridas ? 'g' : null, tamanho: null },
              alimento: null,
              opcoes: [],
              pendente: false,
              quantidade: gramasSugeridas ?? null,
              unidade: gramasSugeridas ? 'g' : null,
              tamanho: null,
              gramas: null,
              quantidadeTexto: '',
              macros: null,
            };
            const pronto = escolherAlimento(novo, a, null, medidas);
            setItens((l) => [...l, pronto]);
            if (!itemPronto(pronto)) setEditando(pronto.id);
          }
          setBuscandoPara(null);
          setBuscarMarca(false);
        }}
      />
    );
  }

  if (etapa === 'texto') {
    return (
      <Folha
        titulo="Falar ou escrever"
        aoFechar={aoFechar}
        rodape={
          <Botao variante="principal" className="w-full" disabled={!texto.trim() || !pronto} onClick={ler}>
            {pronto ? 'Continuar' : 'Carregando alimentos…'}
          </Botao>
        }
      >
        <p className="flex items-start gap-2 rounded-2xl bg-verde-claro p-3 text-[15px] leading-snug">
          <Mic size={20} className="mt-0.5 shrink-0 text-verde-escuro" aria-hidden="true" />
          <span>
            Toque no <strong>microfone do teclado</strong> e fale a refeição inteira. Exemplo: “{EXEMPLO}”.
          </span>
        </p>
        <textarea
          value={texto}
          autoFocus
          onChange={(e) => setTexto(e.target.value)}
          rows={5}
          placeholder="O que você comeu?"
          className="mt-3 w-full resize-none rounded-2xl bg-cinza p-4 text-[17px] leading-snug outline-none placeholder:text-texto3"
          aria-label="O que você comeu"
        />
        <div className={`mt-3 ${aoConfirmarItens ? 'hidden' : ''}`}>
          <span className="mb-2 block text-[14px] font-medium text-texto2">Refeição (se você não disser qual)</span>
          <Segmentos
            rotulo="Refeição"
            valor={refeicao}
            aoMudar={(r) => {
              setRefeicao(r);
              setRefeicaoEscolhida(true);
            }}
            opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))}
          />
        </div>
      </Folha>
    );
  }

  return (
    <>
      <Folha
        titulo="Confira antes de salvar"
        aoFechar={aoFechar}
        cheia
        rodape={
          <div className="flex flex-col gap-2">
            {faltam > 0 && (
              <p className="text-center text-[14px] text-laranja-texto">
                {faltam === 1 ? 'Falta resolver 1 item (marcado em laranja).' : `Faltam resolver ${faltam} itens (marcados em laranja).`}
              </p>
            )}
            <div className="flex gap-2">
              <Botao variante="cinza" onClick={() => setEtapa('texto')}>
                Editar texto
              </Botao>
              <Botao variante="principal" className="flex-1" disabled={faltam > 0 || prontos.length === 0 || salvando} onClick={() => void salvar()}>
                {aoConfirmarItens ? 'Adicionar à refeição' : `Salvar ${NA_REFEICAO[refeicao]}`}
              </Botao>
            </div>
          </div>
        }
      >
        <div className="numeros rounded-2xl bg-verde-claro p-3">
          <div className="text-[22px] font-bold">{inteiro(total.kcal)} kcal</div>
          <div className="text-[14px] text-texto2">
            Proteína {fmtG(total.prot)} g · Carbo {fmtG(total.carb)} g · Gordura {fmtG(total.gord)} g
          </div>
        </div>
        {!aoConfirmarItens && (
          <div className="mt-3">
            <Segmentos
              rotulo="Refeição"
              valor={refeicao}
              aoMudar={setRefeicao}
              opcoes={REFEICOES.map((r) => ({ valor: r, texto: NOME_REFEICAO[r] }))}
            />
          </div>
        )}
        {itens.length === 0 && <p className="mt-4 text-[15px] text-texto2">Não entendi nenhum alimento. Toque em “Editar texto” e tente de novo.</p>}
        {itens.length > 0 && (
          <p className="mt-3 text-[15px] font-semibold">
            Entendi {itens.length === 1 ? '1 item' : `${itens.length} itens`}. Confira se bate com o que você falou.
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {itens.map((i) => (
            <CartaoItem
              key={i.id}
              item={i}
              aoTocar={() => (i.pendente ? undefined : i.alimento ? setEditando(i.id) : setBuscandoPara(i.id))}
              aoEscolherOpcao={(a) => escolher(i, a)}
              aoOutro={() => setBuscandoPara(i.id)}
              aoMarca={() => {
                setBuscarMarca(true);
                setBuscandoPara(i.id);
              }}
              aoCadastrar={() => setCadastrando({ itemId: i.id, nome: i.falado.nome })}
              aoRemover={() => setItens((l) => l.filter((x) => x.id !== i.id))}
            />
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setBuscandoPara('novo')}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-borda text-[15px] font-semibold text-verde-escuro"
        >
          <Plus size={18} aria-hidden="true" /> Adicionar item
        </button>
      </Folha>

      {itemEditando && itemEditando.alimento && (
        <EditorItem
          item={itemEditando}
          aoFechar={() => setEditando(null)}
          aoTrocarAlimento={() => {
            setEditando(null);
            setBuscandoPara(itemEditando.id);
          }}
          aoPesoDaMedida={async (gramas) => {
            const chave = `${itemEditando.alimento!.chave}|${itemEditando.unidade}`;
            await guardarMedidaAprendida(chave, gramas);
            const novas = new Map(medidasLocais);
            novas.set(chave, gramas);
            setMedidasLocais(novas);
            trocar(itemEditando.id, escolherAlimento(itemEditando, itemEditando.alimento!, null, new Map([...medidas, ...novas])));
            setEditando(null);
          }}
          aoConfirmar={(q) => {
            trocar(itemEditando.id, {
              ...itemEditando,
              quantidade: q.gramas,
              unidade: 'g',
              tamanho: null,
              gramas: q.gramas,
              quantidadeTexto: q.quantidadeTexto,
              macros: q.macros,
              aviso: undefined,
              quantidadeDaUltimaVez: false,
            });
            setEditando(null);
          }}
        />
      )}
    </>
  );
}

function CartaoItem({
  item,
  aoTocar,
  aoEscolherOpcao,
  aoOutro,
  aoMarca,
  aoCadastrar,
  aoRemover,
}: {
  item: ItemConfirmacao;
  aoTocar: () => void;
  aoEscolherOpcao: (a: AlimentoBusca) => void;
  aoOutro: () => void;
  aoMarca: () => void;
  aoCadastrar: () => void;
  aoRemover: () => void;
}) {
  const ok = itemPronto(item);
  const [aberto, setAberto] = useState(false);
  const a = item.alimento && !item.pendente ? item.alimento : null;
  return (
    <li className={`rounded-2xl border p-3 ${ok ? 'border-borda' : 'border-laranja bg-laranja-claro'}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {a ? (
            <>
              <button type="button" onClick={() => setAberto((x) => !x)} className="block w-full text-left" aria-expanded={aberto}>
                <span className="block text-[17px] font-semibold leading-snug">{a.curto}</span>
              </button>
              <button type="button" onClick={aoTocar} className="numeros mt-0.5 block text-left text-[14px]">
                <span className="font-semibold text-verde-escuro underline decoration-verde/40 underline-offset-2">{item.quantidadeTexto || 'Informar quantidade'}</span>
                {item.macros && (
                  <span className="text-texto2">
                    {' '}
                    · {inteiro(item.macros.kcal)} kcal · P {fmtG(item.macros.prot)} g · C {fmtG(item.macros.carb)} g · G {fmtG(item.macros.gord)} g
                  </span>
                )}
              </button>
            </>
          ) : (
            <span className="block text-[16px] font-semibold leading-snug">“{item.falado.nome}”</span>
          )}
          {item.aviso && (
            <button type="button" onClick={aoTocar} className="mt-1 flex items-center gap-1 text-left text-[14px] font-semibold text-laranja-texto">
              <CircleAlert size={15} aria-hidden="true" /> {item.aviso}
            </button>
          )}
          {item.marcaPossivel && (
            <button type="button" onClick={aoMarca} className="mt-1.5 flex items-center gap-1.5 rounded-full bg-cinza px-3 py-1.5 text-left text-[13px] font-semibold text-verde-escuro">
              <Globe2 size={14} aria-hidden="true" /> “{item.marcaPossivel}” parece marca: ver produtos de marca
            </button>
          )}
        </div>
        {a && (
          <button type="button" aria-label={aberto ? 'Esconder detalhes' : 'Ver detalhes'} onClick={() => setAberto((x) => !x)} className="flex size-9 shrink-0 items-center justify-center rounded-full text-texto2">
            <ChevronDown size={18} className={aberto ? 'rotate-180' : ''} aria-hidden="true" />
          </button>
        )}
        <button type="button" aria-label={`Remover ${item.falado.nome}`} onClick={aoRemover} className="flex size-9 shrink-0 items-center justify-center rounded-full text-texto2">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {a && aberto && (
        <div className="mt-2 rounded-xl bg-white p-2 text-[13px] text-texto2">
          <div className="flex flex-wrap items-center gap-1.5">
            <EtiquetaFonte fonte={a.fonte} />
            {a.marca && <span>{a.marca}</span>}
          </div>
          <p className="mt-1 leading-snug">{a.nome}</p>
          <p className="numeros mt-1">
            Por 100 {a.base}: {inteiro(a.por100.kcal)} kcal · P {fmtG(a.por100.prot)} g · C {fmtG(a.por100.carb)} g · G {fmtG(a.por100.gord)} g
          </p>
          <p className="mt-1">Você disse: “{item.falado.texto}”</p>
          <div className="mt-2 flex gap-2">
            <Botao variante="contorno" className="flex-1 !min-h-10 !text-[14px]" onClick={aoOutro}>
              Trocar alimento
            </Botao>
            <Botao variante="contorno" className="flex-1 !min-h-10 !text-[14px]" onClick={aoTocar}>
              Quantidade
            </Botao>
          </div>
        </div>
      )}
      {item.pendente && (
        <div className="mt-2 flex flex-col gap-1.5">
          {item.opcoes.map((o) => (
            <button
              key={o.alimento.chave}
              type="button"
              onClick={() => aoEscolherOpcao(o.alimento)}
              className="flex flex-col rounded-xl bg-white px-3 py-2 text-left active:bg-verde-claro"
            >
              <span className="text-[15px] font-semibold">{o.rotulo ?? o.alimento.curto}</span>
              <span className="numeros text-[13px] text-texto2">
                {o.rotulo ? `${o.alimento.curto} · ` : ''}
                {inteiro(o.alimento.por100.kcal)} kcal · P {fmtG(o.alimento.por100.prot)} g / 100 g · {o.alimento.fonte}
              </span>
            </button>
          ))}
          <button type="button" onClick={aoOutro} className="h-10 rounded-xl text-[14px] font-semibold text-verde-escuro">
            Outro alimento…
          </button>
        </div>
      )}
      {!item.alimento && !item.pendente && (
        <div className="mt-2 flex gap-2">
          <Botao variante="contorno" className="flex-1 !min-h-10 !text-[14px]" onClick={aoOutro}>
            Buscar
          </Botao>
          <Botao variante="contorno" className="flex-1 !min-h-10 !text-[14px]" onClick={aoCadastrar}>
            Cadastrar
          </Botao>
        </div>
      )}
    </li>
  );
}

function EditorItem({
  item,
  aoFechar,
  aoConfirmar,
  aoTrocarAlimento,
  aoPesoDaMedida,
}: {
  item: ItemConfirmacao;
  aoFechar: () => void;
  aoConfirmar: (q: QuantidadeEscolhida) => void;
  aoTrocarAlimento: () => void;
  aoPesoDaMedida: (gramas: number) => void;
}) {
  const a = item.alimento!;
  const [q, setQ] = useState<QuantidadeEscolhida | null>(null);
  const [pesoMedida, setPesoMedida] = useState('');
  const faltaPeso = item.gramas === null && item.aviso?.startsWith('Quantos gramas');
  return (
    <Folha
      titulo="Ajustar item"
      aoFechar={aoFechar}
      rodape={
        <Botao variante="principal" className="w-full" disabled={!q} onClick={() => q && aoConfirmar(q)}>
          Usar esta quantidade
        </Botao>
      }
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[18px] font-semibold leading-snug">{a.curto}</p>
        <EtiquetaFonte fonte={a.fonte} />
      </div>
      <button type="button" onClick={aoTrocarAlimento} className="h-9 text-[15px] font-semibold text-verde-escuro">
        Trocar alimento
      </button>
      {faltaPeso && (
        <div className="mb-4 rounded-2xl bg-laranja-claro p-3">
          <p className="text-[15px] font-semibold text-laranja-texto">{item.aviso}</p>
          <p className="text-[13px] text-texto2">O app lembra este peso nas próximas vezes.</p>
          <div className="mt-2 flex gap-2">
            <input
              inputMode="decimal"
              value={pesoMedida}
              onChange={(e) => setPesoMedida(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="gramas"
              className="h-11 min-w-0 flex-1 rounded-xl bg-white px-3 outline-none"
              aria-label="Gramas da medida"
            />
            <Botao
              variante="principal"
              className="!min-h-11"
              disabled={!((lerNumero(pesoMedida) ?? 0) > 0)}
              onClick={() => aoPesoDaMedida(lerNumero(pesoMedida)!)}
            >
              Usar
            </Botao>
          </div>
          <p className="mt-2 text-[13px] text-texto2">Ou digite a quantidade em gramas abaixo.</p>
        </div>
      )}
      <SeletorQuantidade por100={a.por100} base={a.base} medidas={a.medidas} gramasIniciais={item.gramas} aoMudar={setQ} />
      {item.gramas !== null && <p className="mt-2 text-[13px] text-texto2">Antes: {item.quantidadeTexto} ({decimal(item.gramas, 0)} g)</p>}
      <TabelaNutricional
        info={{ nomeCompleto: a.nome, fonte: a.fonte, marca: a.marca, por100: a.por100, base: a.base, codigoTabela: a.ref.tipo === 'tbca' ? a.ref.codigo : undefined, fibra: a.fibra, extras: a.extras }}
        gramas={q?.gramas ?? item.gramas}
      />
      <p className="mt-2 text-[12px] text-texto3">Você disse: “{item.falado.texto}”</p>
    </Folha>
  );
}
