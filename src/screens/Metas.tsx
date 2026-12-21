import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bell, BookOpen, ChevronRight, CookingPot, Plus, Settings, Star, Trash2, Utensils } from 'lucide-react';
import type { Alimento, ConfigApp, DataLocal, Lembrete, Meta, RefeicaoSalva } from '../types';
import { NOME_FONTE } from '../types';
import { db } from '../database/db';
import { excluirAlimento, excluirMeta, excluirRefeicaoSalva, salvarAlimento, salvarConfig } from '../database/operacoes';
import { useLive } from '../hooks/useLive';
import type { Atualizacao } from '../hooks/useAtualizacao';
import type { AvisoAtual } from '../hooks/useAviso';
import { estaInstalado, lerArmazenamento, type StatusArmazenamento } from '../services/ambiente';
import { baixarArquivo, compartilharArquivo } from '../services/compartilhar';
import { dataCurta, gramas as fmtG, inteiro } from '../services/formato';
import { gerarCalendario, horaValida } from '../services/lembretes';
import { gramasDaMeta, metaVigente } from '../services/metas';
import { lerNumero } from '../services/numeros';
import { normalizar } from '../services/texto';
import { somarMacros } from '../services/quantidade';
import { FormAlimento } from '../components/FormAlimento';
import { FormMeta } from '../components/FormMeta';
import { FormReceita } from '../components/FormReceita';
import { SecaoBackup } from '../components/SecaoBackup';
import { Botao, Cartao, Pagina, Vazio } from '../components/ui';
import { FormRefeicaoSalva } from '../components/FormRefeicaoSalva';
import { useNomes } from '../hooks/useNomes';
import { nomeParaMostrar } from '../services/nomes';

type Subpagina = 'alimentos' | 'receitas' | 'salvas' | 'lembretes' | 'ajustes' | null;

interface Props {
  hoje: DataLocal;
  config: ConfigApp;
  atualizacao: Atualizacao;
  mostrarAviso: (a: AvisoAtual) => void;
}

export default function Metas({ hoje, config, atualizacao, mostrarAviso }: Props) {
  const metas = useLive(async () => (await db.metas.toArray()).sort((a, b) => (a.vigenteDesde < b.vigenteDesde ? 1 : -1)), [], [] as Meta[]);
  const contagens = useLive(
    async () => {
      const alimentos = await db.alimentos.toArray();
      return {
        alimentos: alimentos.filter((a) => a.tipo === 'alimento').length,
        receitas: alimentos.filter((a) => a.tipo === 'receita').length,
        salvas: await db.salvas.count(),
      };
    },
    [],
    { alimentos: 0, receitas: 0, salvas: 0 },
  );
  const [form, setForm] = useState<{ base?: Meta | null; editar?: boolean } | null>(null);
  const [pagina, setPagina] = useState<Subpagina>(null);
  const atual = metaVigente(metas, hoje);
  const g = atual ? gramasDaMeta(atual) : null;
  const futuras = metas.filter((m) => m.vigenteDesde > hoje);

  return (
    <div className="mx-auto max-w-[520px] px-4 pb-6" style={{ paddingTop: 'var(--topo-seguro)' }}>
      <h1 className="py-3 text-[30px] font-bold">Metas</h1>

      <Cartao className="numeros !bg-cinza !border-0">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[19px] font-semibold">Meta diária</h2>
          {atual && <span className="text-[14px] text-texto2">desde {dataCurta(atual.vigenteDesde)}</span>}
        </div>
        {atual && g ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Numero rotulo="Calorias" valor={`${inteiro(atual.kcal)} kcal`} />
              <Numero rotulo="Água" valor={`${inteiro(atual.aguaMl)} ml`} />
              <Numero rotulo="Proteína" valor={`${g.prot} g`} detalhe={`${atual.protPct}%`} />
              <Numero rotulo="Carboidratos" valor={`${g.carb} g`} detalhe={`${atual.carbPct}%`} />
              <Numero rotulo="Gorduras" valor={`${g.gord} g`} detalhe={`${atual.gordPct}%`} />
            </div>
            <div className="mt-4 flex gap-2">
              <Botao variante="principal" className="flex-1" onClick={() => setForm({ base: atual })}>
                Nova meta
              </Botao>
              <Botao variante="contorno" onClick={() => setForm({ base: atual, editar: true })}>
                Corrigir esta
              </Botao>
            </div>
            <p className="mt-2 text-[13px] text-texto2">
              Quando a nutricionista mudar a meta, use “Nova meta” e escolha a data em que ela começa. Os dias anteriores continuam com a meta antiga.
            </p>
          </>
        ) : (
          <Botao variante="principal" className="mt-3 w-full" onClick={() => setForm({})}>
            Cadastrar meta
          </Botao>
        )}
        {futuras.length > 0 && <p className="mt-2 text-[14px] text-verde-escuro">Meta nova agendada a partir de {dataCurta(futuras[futuras.length - 1].vigenteDesde)}.</p>}
      </Cartao>

      {metas.length > 1 && (
        <Cartao className="mt-3">
          <h2 className="text-[17px] font-semibold">Histórico de metas</h2>
          <ul className="mt-1">
            {metas.map((m, i) => {
              const gm = gramasDaMeta(m);
              const ate = i > 0 ? metas[i - 1].vigenteDesde : null;
              return (
                <li key={m.id} className="numeros flex items-center justify-between gap-2 border-t border-linha py-2.5 text-[15px] first:border-t-0">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setForm({ base: m, editar: true })}>
                    <span className="block font-semibold">
                      {ate ? `De ${dataCurta(m.vigenteDesde)} até a meta de ${dataCurta(ate)}` : `Desde ${dataCurta(m.vigenteDesde)}`}
                    </span>
                    <span className="text-texto2">
                      {inteiro(m.kcal)} kcal · P {gm.prot} g · C {gm.carb} g · G {gm.gord} g
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Apagar meta"
                    onClick={async () => {
                      if (window.confirm(`Apagar a meta de ${dataCurta(m.vigenteDesde)}? Os dias dela passam a usar a meta anterior.`)) await excluirMeta(m.id);
                    }}
                    className="flex size-10 items-center justify-center text-texto2"
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}

      <Cartao className="mt-3 !p-0">
        <Item Icone={Utensils} titulo="Meus alimentos" detalhe={`${contagens.alimentos} cadastrados`} aoTocar={() => setPagina('alimentos')} />
        <Item Icone={CookingPot} titulo="Receitas e pratos caseiros" detalhe={`${contagens.receitas} receitas`} aoTocar={() => setPagina('receitas')} />
        <Item Icone={BookOpen} titulo="Refeições salvas" detalhe={`${contagens.salvas} salvas`} aoTocar={() => setPagina('salvas')} />
        <Item Icone={Bell} titulo="Lembretes" detalhe={`${config.lembretes.length} horários`} aoTocar={() => setPagina('lembretes')} />
        <Item Icone={Settings} titulo="Ajustes" detalhe="Cores da semana, água, início do dia, versão" aoTocar={() => setPagina('ajustes')} ultimo />
      </Cartao>

      <div className="mt-3 flex flex-col gap-3">
        <SecaoBackup />
      </div>

      <p className="mt-4 text-center text-[12px] leading-snug text-texto3">
        Diet Tracker {__APP_VERSION__} · Alimentos: TBCA (USP/FoRC) e TACO (Unicamp). Produtos de marca: Open Food Facts.
      </p>

      {form && <FormMeta base={form.base} editar={form.editar} hoje={hoje} aoFechar={() => setForm(null)} aoSalvo={() => setForm(null)} />}
      {pagina === 'alimentos' && <MeusAlimentos hoje={hoje} tipo="alimento" aoVoltar={() => setPagina(null)} mostrarAviso={mostrarAviso} />}
      {pagina === 'receitas' && <MeusAlimentos hoje={hoje} tipo="receita" aoVoltar={() => setPagina(null)} mostrarAviso={mostrarAviso} />}
      {pagina === 'salvas' && <RefeicoesSalvas hoje={hoje} aoVoltar={() => setPagina(null)} />}
      {pagina === 'lembretes' && <Lembretes config={config} aoVoltar={() => setPagina(null)} />}
      {pagina === 'ajustes' && <Ajustes config={config} atualizacao={atualizacao} metaKcal={atual?.kcal ?? null} aoVoltar={() => setPagina(null)} />}
    </div>
  );
}

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-2xl bg-white p-3">
      <div className="text-[13px] text-texto2">{rotulo}</div>
      <div className="text-[20px] font-bold">
        {valor} {detalhe && <span className="text-[14px] font-normal text-texto2">· {detalhe}</span>}
      </div>
    </div>
  );
}

function Item({ Icone, titulo, detalhe, aoTocar, ultimo }: { Icone: typeof Bell; titulo: string; detalhe: string; aoTocar: () => void; ultimo?: boolean }) {
  return (
    <button type="button" onClick={aoTocar} className={`flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-cinza ${ultimo ? '' : 'border-b border-linha'}`}>
      <Icone size={22} className="shrink-0 text-verde-escuro" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-medium">{titulo}</span>
        <span className="block text-[14px] text-texto2">{detalhe}</span>
      </span>
      <ChevronRight size={20} className="text-texto3" aria-hidden="true" />
    </button>
  );
}

function MeusAlimentos({ hoje, tipo, aoVoltar, mostrarAviso }: { hoje: string; tipo: 'alimento' | 'receita'; aoVoltar: () => void; mostrarAviso: (a: AvisoAtual) => void }) {
  const todos = useLive(async () => (await db.alimentos.where('tipo').equals(tipo).toArray()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [tipo], [] as Alimento[]);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<Alimento | 'novo' | null>(null);
  const lista = useMemo(() => {
    const q = normalizar(busca);
    return q ? todos.filter((a) => normalizar(`${a.nome} ${a.marca ?? ''} ${a.apelidos.join(' ')}`).includes(q)) : todos;
  }, [todos, busca]);

  async function apagar(a: Alimento) {
    const removido = await excluirAlimento(a.id);
    if (removido) mostrarAviso({ texto: `“${a.nome}” apagado.`, acao: 'Desfazer', aoAcao: () => void db.alimentos.put(removido) });
  }

  return (
    <Pagina
      titulo={tipo === 'receita' ? 'Receitas' : 'Meus alimentos'}
      aoVoltar={aoVoltar}
      acao={
        <button type="button" onClick={() => setEditando('novo')} className="flex h-10 items-center gap-1 rounded-full bg-verde px-3 text-[15px] font-semibold text-white">
          <Plus size={17} aria-hidden="true" /> Novo
        </button>
      }
    >
      <p className="mb-3 text-[14px] text-texto2">
        {tipo === 'receita'
          ? 'Pratos feitos em casa: ingredientes crus e o peso da panela pronta. Depois, registre “200 g de frango com legumes” como qualquer alimento.'
          : 'Alimentos cadastrados por você. Os apelidos ajudam a voz a acertar. Toque para editar.'}
      </p>
      {todos.length > 6 && (
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Procurar"
          className="mb-2 h-11 w-full rounded-2xl bg-cinza px-4 outline-none"
          aria-label="Procurar"
        />
      )}
      {lista.length === 0 && <Vazio>{tipo === 'receita' ? 'Nenhuma receita ainda.' : 'Nenhum alimento cadastrado ainda. O app começa limpo e aprende com o seu uso.'}</Vazio>}
      <ul>
        {lista.map((a) => (
          <li key={a.id} className="flex items-center gap-2 border-b border-linha">
            <button type="button" onClick={() => setEditando(a)} className="min-w-0 flex-1 py-3 text-left">
              <span className="block text-[16px] leading-snug">
                {a.favorito && <Star size={14} className="mr-1 inline fill-amarelo text-amarelo" aria-label="Favorito" />}
                {a.nome}
              </span>
              <span className="numeros block text-[13px] text-texto2">
                {[a.marca, NOME_FONTE[a.fonte]].filter(Boolean).join(' · ')} · {inteiro(a.por100.kcal)} kcal · P {fmtG(a.por100.prot)} · C {fmtG(a.por100.carb)} · G{' '}
                {fmtG(a.por100.gord)} / 100 {a.base}
              </span>
              {a.apelidos.length > 0 && <span className="block text-[13px] text-texto3">Apelidos: {a.apelidos.join(', ')}</span>}
            </button>
            <button
              type="button"
              aria-label={a.favorito ? 'Tirar dos favoritos' : 'Favoritar'}
              onClick={() => void salvarAlimento({ ...a, favorito: !a.favorito })}
              className="flex size-10 items-center justify-center"
            >
              <Star size={18} className={a.favorito ? 'fill-amarelo text-amarelo' : 'text-texto3'} aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Apagar ${a.nome}`} onClick={() => void apagar(a)} className="flex size-10 items-center justify-center text-texto2">
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {editando &&
        (tipo === 'receita' ? (
          <FormReceita existente={editando === 'novo' ? undefined : editando} hoje={hoje} aoFechar={() => setEditando(null)} aoSalvo={() => setEditando(null)} />
        ) : (
          <FormAlimento existente={editando === 'novo' ? undefined : editando} aoFechar={() => setEditando(null)} aoSalvo={() => setEditando(null)} />
        ))}
    </Pagina>
  );
}

function RefeicoesSalvas({ aoVoltar, hoje }: { aoVoltar: () => void; hoje: DataLocal }) {
  const salvas = useLive(async () => (await db.salvas.toArray()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [], [] as RefeicaoSalva[]);
  const [aberta, setAberta] = useState<string | null>(null);
  const [editando, setEditando] = useState<RefeicaoSalva | 'nova' | null>(null);
  const nomes = useNomes();
  if (editando) return <FormRefeicaoSalva existente={editando === 'nova' ? undefined : editando} hoje={hoje} aoFechar={() => setEditando(null)} />;
  return (
    <Pagina
      titulo="Refeições salvas"
      aoVoltar={aoVoltar}
      acao={
        <button type="button" onClick={() => setEditando('nova')} className="flex h-11 items-center gap-1 px-2 text-[16px] font-semibold text-verde-escuro">
          <Plus size={18} aria-hidden="true" /> Nova
        </button>
      }
    >
      <p className="mb-3 text-[14px] text-texto2">Monte aqui as refeições que você repete. Para usar, toque em Repetir na tela Hoje.</p>
      <Botao variante="contorno" className="mb-3 w-full" onClick={() => setEditando('nova')}>
        Nova refeição
      </Botao>
      {salvas.length === 0 && <Vazio>Nenhuma refeição salva.</Vazio>}
      <ul>
        {salvas.map((s) => {
          const t = somarMacros(s.itens.map((i) => i.macros));
          return (
            <li key={s.id} className="border-b border-linha py-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAberta(aberta === s.id ? null : s.id)} className="min-w-0 flex-1 text-left">
                  <span className="block text-[16px] font-semibold">{s.nome}</span>
                  <span className="numeros block text-[13px] text-texto2">
                    {s.itens.length} itens · {inteiro(t.kcal)} kcal · P {fmtG(t.prot)} g · C {fmtG(t.carb)} g · G {fmtG(t.gord)} g
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Apagar ${s.nome}`}
                  onClick={() => window.confirm(`Apagar “${s.nome}”?`) && void excluirRefeicaoSalva(s.id)}
                  className="flex size-10 items-center justify-center text-texto2"
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
              {aberta === s.id && (
                <div className="mt-2 rounded-2xl bg-cinza p-3 text-[14px]">
                  <ul>
                    {s.itens.map((i, k) => (
                      <li key={k} className="py-1">
                        {nomeParaMostrar(i.ref, i.nome, nomes)} · {i.quantidadeTexto} · {inteiro(i.macros.kcal)} kcal
                      </li>
                    ))}
                  </ul>
                  <Botao variante="contorno" className="mt-2 !min-h-10 w-full !text-[14px]" onClick={() => setEditando(s)}>
                    Editar
                  </Botao>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Pagina>
  );
}

function Lembretes({ config, aoVoltar }: { config: ConfigApp; aoVoltar: () => void }) {
  const [lista, setLista] = useState<Lembrete[]>(config.lembretes);
  const [mensagem, setMensagem] = useState('');
  const valida = lista.every((l) => horaValida(l.hora) && l.rotulo.trim());

  async function guardar(nova: Lembrete[]) {
    setLista(nova);
    if (nova.every((l) => horaValida(l.hora) && l.rotulo.trim())) await salvarConfig({ lembretes: nova });
  }

  async function calendario() {
    const texto = gerarCalendario(lista, new Date(), location.origin + import.meta.env.BASE_URL);
    const arquivo = new File([texto], 'diet-tracker-lembretes.ics', { type: 'text/calendar' });
    const r = await compartilharArquivo(arquivo, 'Lembretes do Diet Tracker');
    if (r === 'indisponivel' || r === 'erro') baixarArquivo(arquivo);
    setMensagem(
      r === 'cancelado'
        ? 'Você cancelou.'
        : 'Se o iPhone mostrar os eventos, toque em “Adicionar todos”. Se aparecer só a opção de salvar o arquivo, use o passo a passo do app Atalhos abaixo.',
    );
  }

  return (
    <Pagina titulo="Lembretes" aoVoltar={aoVoltar}>
      <p className="mb-3 text-[15px] leading-snug">
        Um app da Tela de Início não consegue mandar avisos sozinho. Escolha os horários aqui e use uma das duas formas abaixo para o iPhone avisar você.
      </p>
      <Cartao>
        <h2 className="text-[17px] font-semibold">Seus horários</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {lista.map((l, i) => (
            <li key={l.id} className="flex items-center gap-2">
              <input
                type="time"
                value={l.hora}
                onChange={(e) => void guardar(lista.map((x, k) => (k === i ? { ...x, hora: e.target.value } : x)))}
                className="h-11 w-[118px] shrink-0 rounded-xl bg-cinza px-2 text-[17px]"
                aria-label={`Horário de ${l.rotulo}`}
              />
              <input
                value={l.rotulo}
                onChange={(e) => void guardar(lista.map((x, k) => (k === i ? { ...x, rotulo: e.target.value } : x)))}
                className="h-11 min-w-0 flex-1 rounded-xl bg-cinza px-3 text-[16px]"
                aria-label="Texto do lembrete"
              />
              <button type="button" aria-label="Remover horário" onClick={() => void guardar(lista.filter((_, k) => k !== i))} className="flex size-10 items-center justify-center text-texto2">
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => void guardar([...lista, { id: `l-${Date.now()}`, rotulo: 'Registrar a refeição', hora: '16:00' }])}
          className="mt-2 flex h-10 items-center gap-1 text-[15px] font-semibold text-verde-escuro"
        >
          <Plus size={17} aria-hidden="true" /> Adicionar horário
        </button>
      </Cartao>

      <Cartao className="mt-3">
        <h2 className="text-[17px] font-semibold">Forma 1: Calendário (mais rápida)</h2>
        <p className="mt-1 text-[14px] text-texto2">Cria um evento que se repete todo dia, com aviso na hora, para cada horário acima.</p>
        <Botao variante="principal" className="mt-3 w-full" disabled={!valida || lista.length === 0} onClick={() => void calendario()}>
          Adicionar ao Calendário
        </Botao>
        {mensagem && <p className="mt-2 text-[14px]">{mensagem}</p>}
        <p className="mt-2 text-[13px] text-texto3">Se mudar os horários depois, apague os eventos antigos no Calendário e adicione de novo.</p>
      </Cartao>

      <Cartao className="mt-3">
        <h2 className="text-[17px] font-semibold">Forma 2: app Atalhos</h2>
        <p className="mt-1 text-[14px] text-texto2">Faça uma vez para cada horário:</p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-snug">
          <li>Abra o app <strong>Atalhos</strong> e toque em <strong>Automação</strong>, embaixo.</li>
          <li>
            Toque em <strong>+</strong> (ou “Nova Automação”) e escolha <strong>Hora do Dia</strong>.
          </li>
          <li>
            Escolha o horário, marque <strong>Diariamente</strong> e <strong>Executar Imediatamente</strong>. Toque em Seguinte.
          </li>
          <li>
            Escolha <strong>Nova Automação em Branco</strong>, toque em Adicionar Ação e procure <strong>Mostrar Notificação</strong>.
          </li>
          <li>Escreva o texto do lembrete e toque em OK.</li>
        </ol>
        <div className="mt-3 rounded-2xl bg-cinza p-3 text-[14px]">
          <strong>Seus horários:</strong>
          <ul className="mt-1">
            {lista.map((l) => (
              <li key={l.id}>
                {l.hora} · {l.rotulo}
              </li>
            ))}
          </ul>
        </div>
      </Cartao>
    </Pagina>
  );
}

function Ajustes({ config, atualizacao, aoVoltar, metaKcal }: { config: ConfigApp; atualizacao: Atualizacao; aoVoltar: () => void; metaKcal: number | null }) {
  const [agua, setAgua] = useState(config.aguaBotoes.map(String));
  const [armazenamento, setArmazenamento] = useState<StatusArmazenamento | null>(null);
  useEffect(() => {
    void lerArmazenamento().then(setArmazenamento);
  }, []);
  const linha = (t: string, filho: ReactNode, ajuda?: string) => (
    <div className="border-b border-linha py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[16px]">{t}</span>
        {filho}
      </div>
      {ajuda && <p className="mt-1 text-[13px] text-texto2">{ajuda}</p>}
    </div>
  );
  const sel = 'h-11 rounded-xl bg-cinza px-3 text-[16px]';
  return (
    <Pagina titulo="Ajustes" aoVoltar={aoVoltar}>
      <Cartao>
        <h2 className="text-[17px] font-semibold">Cores da tela Semana</h2>
        <SeletorMargem
          titulo="Verde até"
          valor={config.margemVerde}
          minimo={1}
          maximo={20}
          metaKcal={metaKcal}
          ajuda="Acima ou abaixo da meta de calorias."
          aoMudar={(v) => void salvarConfig({ margemVerde: v, margemAmarela: Math.max(config.margemAmarela, v + 1) })}
        />
        <SeletorMargem
          titulo="Amarelo até"
          valor={config.margemAmarela}
          minimo={2}
          maximo={30}
          metaKcal={metaKcal}
          ajuda="Além disso, o dia fica vermelho. O amarelo fica sempre acima do verde."
          aoMudar={(v) => void salvarConfig({ margemAmarela: v, margemVerde: Math.min(config.margemVerde, v - 1) })}
        />
      </Cartao>

      <Cartao className="mt-3">
        <h2 className="text-[17px] font-semibold">Botões da água</h2>
        <div className="mt-2 flex gap-2">
          {agua.map((v, i) => (
            <input
              key={i}
              inputMode="numeric"
              value={v}
              onChange={(e) => {
                const n = [...agua];
                n[i] = e.target.value.replace(/\D/g, '');
                setAgua(n);
                const nums = n.map((x) => lerNumero(x) ?? 0);
                if (nums.every((x) => x > 0 && x <= 2000)) void salvarConfig({ aguaBotoes: nums });
              }}
              className="h-11 w-full rounded-xl bg-cinza px-3 text-center text-[16px]"
              aria-label={`Botão de água ${i + 1} em ml`}
            />
          ))}
        </div>
        <p className="mt-1 text-[13px] text-texto2">Em ml. O botão de tirar usa o valor do meio.</p>
      </Cartao>

      <Cartao className="mt-3">
        {linha(
          'O dia começa às',
          <select value={config.inicioDoDiaHora} onChange={(e) => void salvarConfig({ inicioDoDiaHora: Number(e.target.value) })} className={sel} aria-label="Hora em que o dia começa">
            {[0, 1, 2, 3, 4, 5].map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>,
          'Uma ceia depois da meia-noite pode contar no dia anterior.',
        )}
      </Cartao>

      <Cartao className="mt-3">
        <h2 className="text-[17px] font-semibold">App</h2>
        <p className="mt-1 text-[15px]">Versão {__APP_VERSION__}</p>
        <p className="mt-1 text-[14px] text-texto2">
          {estaInstalado() ? 'Aberto pelo ícone da Tela de Início.' : 'Aberto no Safari. Instale na Tela de Início para os dados ficarem no app.'}
        </p>
        {armazenamento && (
          <p className="mt-1 text-[14px] text-texto2">
            {armazenamento.persistente === true
              ? 'O iPhone garantiu o espaço dos seus dados.'
              : 'O iPhone não garantiu o espaço dos dados. Mantenha o backup em dia.'}
            {armazenamento.usadoKB !== null && ` Usando ${inteiro(armazenamento.usadoKB)} KB.`}
          </p>
        )}
        <Botao variante="cinza" className="mt-3 w-full" onClick={() => void atualizacao.verificar()}>
          Procurar atualização
        </Botao>
        {atualizacao.mensagem && <p className="mt-2 text-[14px]">{atualizacao.mensagem}</p>}
      </Cartao>

      <Cartao className="mt-3">
        <h2 className="text-[17px] font-semibold">Fontes dos dados</h2>
        <p className="mt-1 text-[14px] leading-snug text-texto2">
          Tabela Brasileira de Composição de Alimentos (TBCA). Universidade de São Paulo (USP). Food Research Center (FoRC). Versão 7, coletada do site em
          25/10/2026. Carboidrato = carboidrato total.
        </p>
        <p className="mt-2 text-[14px] leading-snug text-texto2">
          Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada. NEPA/UNICAMP, Campinas, 2011. O app usa só os 78 alimentos da TACO
          que a TBCA não tem (variedades de frutas, cortes de carne, peixes e alguns industrializados); cada um mostra “TACO” ao lado.
        </p>
        <p className="mt-2 text-[14px] leading-snug text-texto2">
          Três itens que nenhuma das duas tabelas tem são calculados pelo app com valores da TBCA, e o nome diz de onde vêm: crepioca (ovo e tapioca), nectarina
          (valores do pêssego) e batata palha (valores da batata chips).
        </p>
        <p className="mt-2 text-[14px] leading-snug text-texto2">
          Produtos de marca e código de barras: Open Food Facts, base aberta feita por voluntários (licença ODbL). É consultada quando você lê um código, busca
          marcas na internet, ou quando um alimento não está nas tabelas. Os números passam por uma conferência (calorias × macros, kJ × kcal, sal possível) e o
          que não passa aparece em laranja para você conferir com o rótulo. Nenhum dado seu é enviado além do código ou do texto buscado.
        </p>
      </Cartao>
    </Pagina>
  );
}

function SeletorMargem({
  titulo,
  valor,
  minimo,
  maximo,
  metaKcal,
  ajuda,
  aoMudar,
}: {
  titulo: string;
  valor: number;
  minimo: number;
  maximo: number;
  metaKcal: number | null;
  ajuda: string;
  aoMudar: (v: number) => void;
}) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);
  const mudar = (v: number) => aoMudar(Math.max(minimo, Math.min(maximo, Math.round(v))));
  const botao = 'flex size-11 items-center justify-center rounded-full bg-cinza text-[22px] font-semibold active:bg-cinza2 disabled:opacity-30';
  return (
    <div className="border-b border-linha py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[16px]">{titulo}</span>
        <div className="flex items-center gap-2">
          <button type="button" className={botao} aria-label={`Diminuir ${titulo}`} disabled={valor <= minimo} onClick={() => mudar(valor - 1)}>
            −
          </button>
          <label className="flex h-11 w-[64px] items-center justify-center rounded-xl bg-cinza">
            <input
              inputMode="numeric"
              value={texto}
              onChange={(e) => setTexto(e.target.value.replace(/\D/g, ''))}
              onBlur={() => {
                const n = Number(texto);
                if (n > 0) mudar(n);
                else setTexto(String(valor));
              }}
              className="w-8 bg-transparent text-right text-[17px] outline-none"
              aria-label={`${titulo} em porcentagem`}
            />
            <span className="text-[16px]">%</span>
          </label>
          <button type="button" className={botao} aria-label={`Aumentar ${titulo}`} disabled={valor >= maximo} onClick={() => mudar(valor + 1)}>
            +
          </button>
        </div>
      </div>
      <p className="numeros mt-1 text-[13px] text-texto2">
        {metaKcal ? `${valor}% · ±${inteiro((metaKcal * valor) / 100)} kcal com a meta de ${inteiro(metaKcal)} kcal. ` : ''}
        {ajuda}
      </p>
    </div>
  );
}
