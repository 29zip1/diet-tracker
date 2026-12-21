import { useRef, useState, type PointerEvent as PE } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Mic,
  Moon,
  Plus,
  Repeat,
  ScanBarcode,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Zap,
} from 'lucide-react';
import type { ConfigApp, DataLocal, Meta, Refeicao, Registro } from '../types';
import { NA_REFEICAO, NOME_REFEICAO, REFEICOES } from '../types';
import { db } from '../database/db';
import { adicionarAgua, adicionarRegistros, excluirRegistro, paraItemSalvo, restaurarRegistros, salvarRefeicao } from '../database/operacoes';
import { useLive } from '../hooks/useLive';
import type { AvisoAtual } from '../hooks/useAviso';
import { diasDaSemana, somarDias } from '../services/datas';
import { diaMes, diaPorExtenso, gramas as fmtG, inteiro, letraDoDia, nomeDoDia } from '../services/formato';
import { metaDoDia } from '../services/metas';
import { refeicaoPorHorario } from '../services/parser';
import { somarMacros } from '../services/quantidade';
import type { AlimentoBusca } from '../services/busca';
import type { ProdutoOff } from '../services/off';
import { AdicionarAlimento } from '../components/AdicionarAlimento';
import { AdicionarRapido } from '../components/AdicionarRapido';
import { BuscarAlimento } from '../components/BuscarAlimento';
import { EditarRegistro } from '../components/EditarRegistro';
import { FaixaBackup } from '../components/FaixaBackup';
import { FluxoCodigo } from '../components/FluxoCodigo';
import { FormAlimento } from '../components/FormAlimento';
import { Registrar } from '../components/Registrar';
import { Repetir } from '../components/Repetir';
import { Barra, Botao, Cartao, CampoTexto, Folha } from '../components/ui';
import { deMeuAlimento } from '../services/busca';
import { nomeParaMostrar } from '../services/nomes';
import { useNomes } from '../hooks/useNomes';

const ICONES: Record<Refeicao, { Icone: typeof Sun; cor: string }> = {
  cafe: { Icone: Sunrise, cor: 'text-[#d9902f]' },
  almoco: { Icone: Sun, cor: 'text-azul' },
  jantar: { Icone: Sunset, cor: 'text-[#d9902f]' },
  lanches: { Icone: Moon, cor: 'text-[#c0507a]' },
};

type Janela =
  | { tipo: 'registrar'; refeicao?: Refeicao }
  | { tipo: 'buscar'; refeicao: Refeicao }
  | { tipo: 'quantidade'; refeicao: Refeicao; alimento: AlimentoBusca; gramas?: number | null }
  | { tipo: 'repetir'; refeicao: Refeicao }
  | { tipo: 'rapido'; refeicao: Refeicao }
  | { tipo: 'codigo'; refeicao: Refeicao }
  | { tipo: 'novo'; refeicao: Refeicao; nome?: string; produto?: ProdutoOff }
  | { tipo: 'menu'; refeicao: Refeicao }
  | { tipo: 'editar'; registro: Registro }
  | { tipo: 'salvar-refeicao'; refeicao: Refeicao; itens: Registro[] };

interface Props {
  data: DataLocal;
  hoje: DataLocal;
  aoMudarData: (d: DataLocal) => void;
  config: ConfigApp;
  mostrarAviso: (a: AvisoAtual) => void;
}

export default function Hoje({ data, hoje, aoMudarData, config, mostrarAviso }: Props) {
  const [janela, setJanela] = useState<Janela | null>(null);
  const [abertas, setAbertas] = useState<Set<Refeicao>>(new Set());
  const nomes = useNomes();
  const registros = useLive(() => db.registros.where('data').equals(data).toArray(), [data], [] as Registro[]);
  const agua = useLive(async () => Math.max(0, (await db.agua.where('data').equals(data).toArray()).reduce((s, a) => s + a.ml, 0)), [data], 0);
  const metas = useLive(() => db.metas.toArray(), [], [] as Meta[]);
  const semana = diasDaSemana(data, 1);
  const diasComRegistro = useLive(
    async () => new Set((await db.registros.where('data').between(semana[0], semana[6], true, true).toArray()).map((r) => r.data)),
    [semana[0]],
    new Set<string>(),
  );

  const meta = metaDoDia(metas, data);
  const total = somarMacros(registros.map((r) => r.macros));
  const refeicaoPadrao = data === hoje ? refeicaoPorHorario() : 'almoco';

  function aoSalvo(ids: string[], refeicao: Refeicao) {
    setJanela(null);
    setAbertas((s) => new Set(s).add(refeicao));
    mostrarAviso({
      texto: `${ids.length === 1 ? 'Salvo' : `${ids.length} itens salvos`} ${NA_REFEICAO[refeicao]}.`,
      acao: 'Desfazer',
      aoAcao: () => void db.registros.bulkDelete(ids),
    });
  }

  async function apagar(r: Registro) {
    setJanela(null);
    const removido = await excluirRegistro(r.id);
    if (removido) mostrarAviso({ texto: `${nomeParaMostrar(r.ref, r.nome, nomes)} apagado.`, acao: 'Desfazer', aoAcao: () => void restaurarRegistros([removido]) });
  }

  async function copiarParaHoje(refeicao: Refeicao, itens: Registro[]) {
    const ids = await adicionarRegistros(hoje, refeicao, itens.map(paraItemSalvo));
    mostrarAviso({ texto: `${ids.length} ${ids.length === 1 ? 'item copiado' : 'itens copiados'} para hoje.`, acao: 'Desfazer', aoAcao: () => void db.registros.bulkDelete(ids) });
  }

  const titulo = data === hoje ? 'Hoje' : data === somarDias(hoje, -1) ? 'Ontem' : nomeDoDia(data);

  return (
    <div className="mx-auto max-w-[520px] px-4 pb-6" style={{ paddingTop: 'var(--topo-seguro)' }}>
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 py-2">
        <div className="flex items-center">
          <button type="button" aria-label="Dia anterior" onClick={() => aoMudarData(somarDias(data, -1))} className="flex size-11 items-center justify-center rounded-full bg-cinza">
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={() => aoMudarData(hoje)} className="text-center" aria-label="Voltar para hoje">
          <h1 className="text-[26px] font-bold leading-tight">{titulo}</h1>
          <p className="whitespace-nowrap text-[15px] text-texto2">{data === hoje ? diaPorExtenso(data) : `${nomeDoDia(data).replace('-feira', '')}, ${diaMes(data)}`}</p>
        </button>
        <div className="flex items-center justify-end gap-1.5">
          {data !== hoje && (
            <button type="button" aria-label="Ir para hoje" onClick={() => aoMudarData(hoje)} className="h-9 rounded-full bg-cinza px-3 text-[15px] font-semibold text-verde-escuro active:bg-cinza2">
              Hoje
            </button>
          )}
          <button
            type="button"
            aria-label="Próximo dia"
            disabled={data >= hoje}
            onClick={() => aoMudarData(somarDias(data, 1))}
            className="flex size-11 items-center justify-center rounded-full bg-cinza disabled:opacity-30"
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="mb-4 mt-2 flex justify-between" role="group" aria-label="Dias da semana">
        {semana.map((d) => {
          const sel = d === data;
          const tem = diasComRegistro.has(d);
          const futuro = d > hoje;
          const ehHoje = d === hoje;
          return (
            <button
              key={d}
              type="button"
              disabled={futuro}
              onClick={() => aoMudarData(d)}
              aria-label={`${diaPorExtenso(d)}${tem ? ', com registro' : ''}`}
              aria-current={sel ? 'date' : undefined}
              className="flex flex-col items-center gap-1 disabled:opacity-40"
            >
              <span
                className={`flex size-11 items-center justify-center rounded-full text-[16px] font-semibold ${sel ? 'bg-verde text-white' : tem ? 'bg-cinza2 text-verde-escuro' : 'bg-cinza text-texto2'} ${ehHoje && !sel ? 'ring-2 ring-verde ring-offset-2' : ''}`}
              >
                {tem && !sel ? <Check size={20} strokeWidth={2.4} aria-hidden="true" /> : Number(d.slice(8))}
              </span>
              <span className={`text-[13px] ${sel || ehHoje ? 'font-bold text-texto' : 'text-texto2'}`}>{ehHoje ? 'Hoje' : letraDoDia(d)}</span>
            </button>
          );
        })}
      </div>

      <FaixaBackup />

      <Cartao className="numeros">
        {meta ? (
          <ResumoCalorias consumidas={total.kcal} meta={meta.kcal} />
        ) : (
          <p className="text-[15px] text-texto2">Cadastre sua meta na tela Metas.</p>
        )}
        {meta && (
          <div className="mt-4 flex flex-col gap-3 border-t border-linha pt-4">
            <LinhaMacro nome="Proteína" valor={total.prot} meta={meta.prot} destaque />
            <LinhaMacro nome="Carboidratos" valor={total.carb} meta={meta.carb} />
            <LinhaMacro nome="Gorduras" valor={total.gord} meta={meta.gord} />
          </div>
        )}
      </Cartao>

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setJanela({ tipo: 'registrar' })}
          className="flex h-16 items-center justify-center gap-2 rounded-3xl bg-verde text-[18px] font-semibold text-white active:bg-verde-escuro"
        >
          <Mic size={24} aria-hidden="true" /> Falar ou escrever
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setJanela({ tipo: 'buscar', refeicao: refeicaoPadrao })}
            className="flex h-14 items-center justify-center gap-2 rounded-3xl bg-cinza text-[17px] font-semibold active:bg-cinza2"
          >
            <Search size={20} aria-hidden="true" /> Buscar
          </button>
          <button
            type="button"
            onClick={() => setJanela({ tipo: 'repetir', refeicao: refeicaoPadrao })}
            className="flex h-14 items-center justify-center gap-2 rounded-3xl bg-cinza text-[17px] font-semibold active:bg-cinza2"
          >
            <Repeat size={20} aria-hidden="true" /> Repetir
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {REFEICOES.map((r) => {
          const itens = registros.filter((x) => x.refeicao === r).sort((a, b) => a.ordem - b.ordem);
          const t = somarMacros(itens.map((i) => i.macros));
          const aberta = abertas.has(r) && itens.length > 0;
          const { Icone, cor } = ICONES[r];
          return (
            <Cartao key={r} className="!p-0">
              <div className="flex items-center gap-3 p-4">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  aria-expanded={aberta}
                  onClick={() =>
                    setAbertas((s) => {
                      const n = new Set(s);
                      if (n.has(r)) n.delete(r);
                      else n.add(r);
                      return n;
                    })
                  }
                >
                  <Icone size={26} className={`shrink-0 ${cor}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[19px] font-semibold">{NOME_REFEICAO[r]}</span>
                    <span className="numeros block text-[14px] text-texto2">
                      {itens.length === 0 ? 'Nenhum item' : `${inteiro(t.kcal)} kcal · P ${fmtG(t.prot)} g · C ${fmtG(t.carb)} g · G ${fmtG(t.gord)} g`}
                    </span>
                  </span>
                  {itens.length > 0 && <ChevronDown size={22} className={`shrink-0 text-texto2 transition-transform ${aberta ? 'rotate-180' : ''}`} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  aria-label={`Adicionar ${NA_REFEICAO[r]}`}
                  onClick={() => setJanela({ tipo: 'menu', refeicao: r })}
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-verde text-white active:bg-verde-escuro"
                >
                  <Plus size={26} aria-hidden="true" />
                </button>
              </div>
              {aberta && (
                <div className="border-t border-linha">
                  <ul>
                    {itens.map((i) => (
                      <ItemRegistro key={i.id} r={i} nomes={nomes} aoTocar={() => setJanela({ tipo: 'editar', registro: i })} aoApagar={() => void apagar(i)} />
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2 px-4 py-3">
                    <Botao variante="cinza" className="!min-h-10 !text-[14px]" onClick={() => setJanela({ tipo: 'salvar-refeicao', refeicao: r, itens })}>
                      Salvar refeição
                    </Botao>
                    {data !== hoje && (
                      <Botao variante="cinza" className="!min-h-10 !text-[14px]" onClick={() => void copiarParaHoje(r, itens)}>
                        Copiar para hoje
                      </Botao>
                    )}
                  </div>
                </div>
              )}
            </Cartao>
          );
        })}
      </div>

      <Cartao className="numeros mt-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[19px] font-semibold">
            <Droplet size={22} className="text-azul" aria-hidden="true" /> Água
          </span>
          <span className="text-[16px] text-texto2">
            {inteiro(agua)} / {inteiro(meta?.aguaMl ?? 2000)} ml
          </span>
        </div>
        <div className="mt-3">
          <Barra valor={agua} meta={meta?.aguaMl ?? 2000} cor="bg-azul" />
        </div>
        <div className="mt-3 flex gap-2">
          {config.aguaBotoes.map((ml) => (
            <button key={ml} type="button" onClick={() => void adicionarAgua(data, ml)} className="h-12 flex-1 rounded-2xl bg-cinza text-[16px] font-medium active:bg-cinza2">
              +{inteiro(ml)}
            </button>
          ))}
          <button
            type="button"
            aria-label="Tirar 250 ml"
            onClick={() => void adicionarAgua(data, -(config.aguaBotoes[1] ?? 250))}
            className="h-12 rounded-2xl bg-cinza px-3 text-[16px] font-medium active:bg-cinza2"
          >
            −{inteiro(config.aguaBotoes[1] ?? 250)}
          </button>
        </div>
      </Cartao>

      {janela?.tipo === 'registrar' && (
        <Registrar data={data} hoje={hoje} refeicaoInicial={janela.refeicao} aoFechar={() => setJanela(null)} aoSalvo={(ids, r) => aoSalvo(ids, r)} />
      )}
      {janela?.tipo === 'buscar' && (
        <BuscarAlimento
          titulo={`Buscar · ${NOME_REFEICAO[janela.refeicao]}`}
          hoje={hoje}
          aoFechar={() => setJanela(null)}
          aoEscolher={(a, g) => setJanela({ tipo: 'quantidade', refeicao: janela.refeicao, alimento: a, gramas: g })}
          aoCodigo={() => setJanela({ tipo: 'codigo', refeicao: janela.refeicao })}
          aoNovo={(nome) => setJanela({ tipo: 'novo', refeicao: janela.refeicao, nome })}
          aoRapido={() => setJanela({ tipo: 'rapido', refeicao: janela.refeicao })}
          aoProdutoOff={(p) => setJanela({ tipo: 'novo', refeicao: janela.refeicao, produto: p })}
        />
      )}
      {janela?.tipo === 'quantidade' && (
        <AdicionarAlimento
          alimento={janela.alimento}
          data={data}
          refeicaoInicial={janela.refeicao}
          gramasIniciais={janela.gramas}
          aoFechar={() => setJanela(null)}
          aoSalvo={aoSalvo}
        />
      )}
      {janela?.tipo === 'novo' && (
        <FormAlimento
          nomeInicial={janela.nome}
          produtoOff={janela.produto}
          aoFechar={() => setJanela(null)}
          aoSalvo={(a) => setJanela({ tipo: 'quantidade', refeicao: janela.refeicao, alimento: deMeuAlimento(a) })}
        />
      )}
      {janela?.tipo === 'repetir' && <Repetir data={data} refeicaoInicial={janela.refeicao} aoFechar={() => setJanela(null)} aoSalvo={aoSalvo} />}
      {janela?.tipo === 'rapido' && <AdicionarRapido data={data} refeicaoInicial={janela.refeicao} aoFechar={() => setJanela(null)} aoSalvo={aoSalvo} />}
      {janela?.tipo === 'codigo' && <FluxoCodigo data={data} refeicao={janela.refeicao} aoFechar={() => setJanela(null)} aoSalvo={aoSalvo} />}
      {janela?.tipo === 'editar' && <EditarRegistro registro={janela.registro} aoFechar={() => setJanela(null)} aoApagar={() => void apagar(janela.registro)} />}
      {janela?.tipo === 'menu' && (
        <Folha titulo={`Adicionar ${NA_REFEICAO[janela.refeicao]}`} aoFechar={() => setJanela(null)}>
          <div className="flex flex-col gap-2">
            {(
              [
                ['Falar ou escrever', Mic, () => setJanela({ tipo: 'registrar', refeicao: janela.refeicao })],
                ['Buscar alimento', Search, () => setJanela({ tipo: 'buscar', refeicao: janela.refeicao })],
                ['Repetir uma refeição', Repeat, () => setJanela({ tipo: 'repetir', refeicao: janela.refeicao })],
                ['Código de barras', ScanBarcode, () => setJanela({ tipo: 'codigo', refeicao: janela.refeicao })],
                ['Adicionar rápido (só calorias)', Zap, () => setJanela({ tipo: 'rapido', refeicao: janela.refeicao })],
              ] as const
            ).map(([texto, Icone, acao]) => (
              <button key={texto} type="button" onClick={acao} className="flex h-14 items-center gap-3 rounded-2xl bg-cinza px-4 text-[17px] font-medium active:bg-cinza2">
                <Icone size={22} className="text-verde-escuro" aria-hidden="true" /> {texto}
              </button>
            ))}
          </div>
        </Folha>
      )}
      {janela?.tipo === 'salvar-refeicao' && (
        <SalvarRefeicao
          sugestao={NOME_REFEICAO[janela.refeicao]}
          aoFechar={() => setJanela(null)}
          aoSalvar={async (nome) => {
            await salvarRefeicao(nome, janela.itens.map(paraItemSalvo));
            setJanela(null);
            mostrarAviso({ texto: `“${nome}” salva. Use em Repetir.` });
          }}
        />
      )}
    </div>
  );
}

function ResumoCalorias({ consumidas, meta }: { consumidas: number; meta: number }) {
  const restante = meta - consumidas;
  const passou = restante < 0;
  const pct = meta > 0 ? Math.round((consumidas / meta) * 100) : 0;
  return (
    <>
      <div className="flex justify-between text-[16px] text-texto2">
        <span>Consumidas</span>
        <span>{passou ? 'Passou' : 'Restantes'}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between">
        <div className="text-[40px] font-bold leading-none">
          {inteiro(consumidas)} <span className="text-[17px] font-normal text-texto2">kcal</span>
        </div>
        <div className={`text-[48px] font-bold leading-none ${passou ? 'text-vermelho' : 'text-verde'}`}>
          {inteiro(Math.abs(restante))} <span className="text-[17px] font-normal text-texto2">kcal</span>
        </div>
      </div>
      <div className="mt-4">
        <Barra valor={consumidas} meta={meta} cor={passou ? 'bg-vermelho' : 'bg-verde'} alta />
      </div>
      <p className="mt-3 text-[16px] text-texto2">
        {pct}% da meta de {inteiro(meta)} kcal
      </p>
    </>
  );
}

function LinhaMacro({ nome, valor, meta, destaque }: { nome: string; valor: number; meta: number; destaque?: boolean }) {
  const falta = meta - valor;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className={`text-[17px] ${destaque ? 'font-bold' : 'font-medium'}`}>{nome}</span>
        <span className="text-[15px] text-texto2">
          <strong className="text-texto">{fmtG(valor)}</strong> / {inteiro(meta)} g · {falta >= 0 ? `faltam ${fmtG(falta)} g` : `passou ${fmtG(-falta)} g`}
        </span>
      </div>
      <Barra valor={valor} meta={meta} cor={falta < 0 && !destaque ? 'bg-amarelo' : 'bg-verde'} />
    </div>
  );
}

/** Linha de um alimento registrado. Tocar edita; arrastar para a esquerda mostra Apagar. */
function ItemRegistro({ r, nomes, aoTocar, aoApagar }: { r: Registro; nomes: Record<string, string>; aoTocar: () => void; aoApagar: () => void }) {
  const [dx, setDx] = useState(0);
  const inicio = useRef<{ x: number; y: number; arrastando: boolean } | null>(null);
  const LIMITE = 88;

  function down(e: PE) {
    inicio.current = { x: e.clientX, y: e.clientY, arrastando: false };
  }
  function move(e: PE) {
    const i = inicio.current;
    if (!i) return;
    const mx = e.clientX - i.x;
    const my = e.clientY - i.y;
    if (!i.arrastando && Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my)) i.arrastando = true;
    if (i.arrastando) setDx(Math.max(-LIMITE - 20, Math.min(0, mx + (dx <= -LIMITE ? -LIMITE : 0))));
  }
  function up() {
    const i = inicio.current;
    inicio.current = null;
    if (!i?.arrastando) return;
    setDx((v) => (v < -LIMITE / 2 ? -LIMITE : 0));
  }

  return (
    <li className="relative overflow-hidden border-b border-linha last:border-b-0">
      <button
        type="button"
        onClick={aoApagar}
        tabIndex={dx === 0 ? -1 : 0}
        className="absolute inset-y-0 right-0 flex items-center justify-center bg-vermelho text-[15px] font-semibold text-white"
        style={{ width: LIMITE }}
        aria-label={`Apagar ${r.nome}`}
      >
        Apagar
      </button>
      <button
        type="button"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => {
          if (dx !== 0) setDx(0);
          else aoTocar();
        }}
        className="relative flex w-full items-center gap-3 bg-white px-4 py-3 text-left"
        style={{ transform: `translateX(${dx}px)`, transition: inicio.current ? 'none' : 'transform .2s', touchAction: 'pan-y' }}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium leading-snug">{nomeParaMostrar(r.ref, r.nome, nomes)}</span>
          <span className="block text-[14px] font-medium text-verde-escuro">{r.quantidadeTexto}</span>
          <span className="numeros block text-[13px] text-texto2">
            P {fmtG(r.macros.prot)} g · C {fmtG(r.macros.carb)} g · G {fmtG(r.macros.gord)} g
          </span>
        </span>
        <span className="numeros shrink-0 self-start text-right text-[16px] font-semibold">{inteiro(r.macros.kcal)} kcal</span>
      </button>
    </li>
  );
}

function SalvarRefeicao({ sugestao, aoFechar, aoSalvar }: { sugestao: string; aoFechar: () => void; aoSalvar: (nome: string) => void }) {
  const [nome, setNome] = useState(`${sugestao} padrão`);
  return (
    <Folha
      titulo="Salvar refeição"
      aoFechar={aoFechar}
      rodape={
        <Botao variante="principal" className="w-full" disabled={!nome.trim()} onClick={() => aoSalvar(nome.trim())}>
          Salvar
        </Botao>
      }
    >
      <p className="mb-3 text-[14px] text-texto2">Depois, em Repetir, um toque registra todos estes itens de novo.</p>
      <CampoTexto rotulo="Nome" valor={nome} aoMudar={setNome} autoFocus />
    </Folha>
  );
}
