import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, Globe2, Plus, ScanBarcode, Search, Star, Zap } from 'lucide-react';
import { db } from '../database/db';
import { useIndice } from '../hooks/useIndice';
import { useLive } from '../hooks/useLive';
import { chaveRef, type AlimentoBusca } from '../services/busca';
import { buscarPorNome, type ProdutoOff } from '../services/off';
import { salvarProdutoDeMarca } from '../database/operacoes';
import { deMeuAlimento } from '../services/busca';
import { FormAlimento } from './FormAlimento';
import { inteiro, gramas as fmtG } from '../services/formato';
import { somarDias } from '../services/datas';
import { Folha, Vazio } from './ui';

interface Props {
  titulo: string;
  aoFechar: () => void;
  aoEscolher: (a: AlimentoBusca, gramasSugeridas?: number | null) => void;
  textoInicial?: string;
  hoje: string;
  aoCodigo?: () => void;
  aoNovo?: (nome: string) => void;
  aoRapido?: () => void;
  aoProdutoOff?: (p: ProdutoOff) => void;
  /** Já abre buscando produtos de marca na internet (quando a frase tinha uma marca). */
  buscarInternetAoAbrir?: boolean;
}

interface Recente {
  alimento: AlimentoBusca;
  gramas: number | null;
  quantidadeTexto: string;
}

export function LinhaAlimento({ a, extra, aoTocar }: { a: AlimentoBusca; extra?: string; aoTocar: () => void }) {
  return (
    <li>
      <button type="button" onClick={aoTocar} className="flex w-full items-start gap-3 border-b border-linha py-3 text-left active:bg-cinza">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-snug">
            {a.favorito && <Star size={14} className="mr-1 inline fill-amarelo text-amarelo" aria-label="Favorito" />}
            {a.curto}
          </span>
          {extra && <span className="numeros mt-0.5 block text-[14px] font-medium text-verde-escuro">{extra}</span>}
          <span className="numeros mt-0.5 block text-[13px] text-texto2">
            {inteiro(a.por100.kcal)} kcal · P {fmtG(a.por100.prot)} g · C {fmtG(a.por100.carb)} g · G {fmtG(a.por100.gord)} g / 100 {a.base} · {a.fonte}
          </span>
        </span>
        <Plus size={20} className="mt-1 shrink-0 text-verde" aria-hidden="true" />
      </button>
    </li>
  );
}

export function BuscarAlimento({ titulo, aoFechar, aoEscolher, textoInicial = '', hoje, aoCodigo, aoNovo, aoRapido, aoProdutoOff, buscarInternetAoAbrir }: Props) {
  const { indice, pronto, versao, usos, erro } = useIndice();
  const [texto, setTexto] = useState(textoInicial);
  const [internet, setInternet] = useState<
    | { estado: 'buscando'; termo: string }
    | { estado: 'ok'; termo: string; lista: ProdutoOff[]; deFora: number }
    | { estado: 'sem-internet' | 'servico'; termo: string }
    | null
  >(null);
  const [conferindo, setConferindo] = useState<ProdutoOff | null>(null);

  const resultados = useMemo(
    () => (texto.trim().length >= 2 ? indice.buscar(texto, { limite: 40, usos }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texto, versao, pronto, usos],
  );

  const recentes = useLive(
    async (): Promise<Recente[]> => {
      const lista = await db.registros.where('data').between(somarDias(hoje, -60), hoje, true, true).toArray();
      lista.sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1));
      const vistos = new Set<string>();
      const r: Recente[] = [];
      for (const reg of lista) {
        if (reg.ref.tipo === 'rapido') continue;
        const k = chaveRef(reg.ref);
        if (vistos.has(k)) continue;
        vistos.add(k);
        const a = indice.obter(reg.ref);
        if (a) r.push({ alimento: a, gramas: reg.gramas, quantidadeTexto: reg.quantidadeTexto });
        if (r.length >= 15) break;
      }
      return r;
    },
    [hoje, versao],
    [],
  );

  const favoritos = useLive(
    async () => (await db.alimentos.toArray()).filter((a) => a.favorito).map((a) => indice.obter({ tipo: 'meu', id: a.id })).filter((a): a is AlimentoBusca => !!a),
    [versao],
    [] as AlimentoBusca[],
  );

  async function buscarNaInternet(termo = texto) {
    const t = termo.trim();
    if (t.length < 2) return;
    setInternet({ estado: 'buscando', termo: t });
    const r = await buscarPorNome(t);
    setInternet(r.ok ? { estado: 'ok', termo: t, lista: r.produtos, deFora: r.deFora } : { estado: r.motivo, termo: t });
  }

  // Busca de marcas automática: quando a frase tinha uma marca, ou quando nada foi achado na tabela.
  const semNadaLocal = pronto && texto.trim().length >= 3 && resultados.length === 0;
  useEffect(() => {
    if (!(buscarInternetAoAbrir || semNadaLocal)) return;
    if (internet && internet.termo === texto.trim()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const t = window.setTimeout(() => void buscarNaInternet(texto), buscarInternetAoAbrir && texto === textoInicial ? 0 : 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto, semNadaLocal, buscarInternetAoAbrir]);

  async function escolherProduto(p: ProdutoOff) {
    if (aoProdutoOff) return aoProdutoOff(p);
    // Produto sem aviso vai direto para Meus alimentos; com aviso, você confere antes.
    if (p.avisos.length > 0) return setConferindo(p);
    const a = await salvarProdutoDeMarca(p);
    aoEscolher(deMeuAlimento(a));
  }

  if (conferindo)
    return (
      <FormAlimento
        produtoOff={conferindo}
        aoFechar={() => setConferindo(null)}
        aoSalvo={(a) => {
          setConferindo(null);
          aoEscolher(deMeuAlimento(a));
        }}
      />
    );

  const vazio = texto.trim().length < 2;

  return (
    <Folha titulo={titulo} aoFechar={aoFechar} cheia>
      <div className="sticky top-0 z-10 -mx-5 bg-white px-5 pb-2">
        <label className="flex h-12 items-center gap-2 rounded-2xl bg-cinza px-4">
          <Search size={18} className="text-texto2" aria-hidden="true" />
          <input
            value={texto}
            autoFocus
            onChange={(e) => {
              setTexto(e.target.value);
              setInternet(null);
            }}
            placeholder="Ex.: arroz, whey, pão de forma"
            className="min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-texto3"
            aria-label="Buscar alimento"
            enterKeyHint="search"
          />
        </label>
        {(aoCodigo || aoNovo || aoRapido) && (
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {aoCodigo && (
              <button type="button" onClick={aoCodigo} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-cinza px-3 text-[14px] font-semibold">
                <ScanBarcode size={17} aria-hidden="true" /> Código de barras
              </button>
            )}
            {aoNovo && (
              <button type="button" onClick={() => aoNovo(texto.trim())} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-cinza px-3 text-[14px] font-semibold">
                <Plus size={17} aria-hidden="true" /> Novo alimento
              </button>
            )}
            {aoRapido && (
              <button type="button" onClick={aoRapido} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-cinza px-3 text-[14px] font-semibold">
                <Zap size={17} aria-hidden="true" /> Adicionar rápido
              </button>
            )}
          </div>
        )}
      </div>

      {erro && !pronto && <p className="py-2 text-[14px] text-vermelho">Não consegui carregar a tabela TBCA. Feche e abra o app de novo.</p>}

      {vazio ? (
        <>
          {favoritos.length > 0 && (
            <>
              <h3 className="mt-3 text-[14px] font-semibold uppercase tracking-wide text-texto2">Favoritos</h3>
              <ul>
                {favoritos.map((a) => (
                  <LinhaAlimento key={a.chave} a={a} aoTocar={() => aoEscolher(a)} />
                ))}
              </ul>
            </>
          )}
          <h3 className="mt-3 text-[14px] font-semibold uppercase tracking-wide text-texto2">Do histórico</h3>
          {recentes.length === 0 ? (
            <Vazio>Os alimentos que você registrar aparecem aqui, já com a quantidade de costume.</Vazio>
          ) : (
            <ul>
              {recentes.map((r) => (
                <LinhaAlimento key={r.alimento.chave} a={r.alimento} extra={`de costume: ${r.quantidadeTexto}`} aoTocar={() => aoEscolher(r.alimento, r.gramas)} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          {!pronto && !erro && <p className="py-3 text-[14px] text-texto2">Carregando a tabela de alimentos…</p>}
          {resultados.length === 0 && pronto && <Vazio>Nada na tabela do app com “{texto}”.</Vazio>}
          <ul>
            {resultados.map((r) => (
              <LinhaAlimento key={r.alimento.chave} a={r.alimento} aoTocar={() => aoEscolher(r.alimento)} />
            ))}
          </ul>
          <div className="mt-4">
            {(!internet || internet.termo !== texto.trim()) && (
              <button type="button" onClick={() => void buscarNaInternet()} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-cinza text-[15px] font-semibold">
                <Globe2 size={18} aria-hidden="true" /> Buscar produtos de marca na internet
              </button>
            )}
            {internet?.estado === 'buscando' && <p className="py-3 text-center text-[14px] text-texto2">Buscando produtos de marca (Open Food Facts)…</p>}
            {internet?.estado === 'sem-internet' && (
              <p className="py-3 text-center text-[14px] text-texto2">O iPhone está sem internet agora. A busca de marcas volta a funcionar com internet.</p>
            )}
            {internet?.estado === 'servico' && (
              <div className="py-2 text-center">
                <p className="text-[14px] text-texto2">O serviço de marcas não respondeu. Tente de novo em 1 minuto.</p>
                <button type="button" onClick={() => void buscarNaInternet()} className="mt-1 h-10 text-[14px] font-semibold text-verde-escuro">
                  Tentar de novo
                </button>
              </div>
            )}
            {internet?.estado === 'ok' && (
              <>
                <h3 className="mt-2 text-[14px] font-semibold uppercase tracking-wide text-texto2">Produtos de marca (internet)</h3>
                {internet.lista.length === 0 && (
                  <Vazio>
                    Nenhum produto com tabela completa para “{internet.termo}”.{internet.deFora > 0 ? ` ${internet.deFora} sem tabela ficaram de fora.` : ''} Você pode cadastrar pelo rótulo em “Novo alimento”.
                  </Vazio>
                )}
                {internet.lista.length > 0 && (
                  <p className="text-[13px] text-texto2">Base feita por voluntários. O produto que você escolher fica guardado nos seus alimentos e funciona sem internet.</p>
                )}
                <ul>
                  {internet.lista.map((p) => (
                    <li key={p.codigo + p.nome}>
                      <button type="button" onClick={() => void escolherProduto(p)} className="flex w-full flex-col border-b border-linha py-3 text-left active:bg-cinza">
                        <span className="text-[16px] font-semibold">
                          {p.nome}
                          {p.marca ? ` (${p.marca})` : ''}
                        </span>
                        <span className="numeros text-[13px] text-texto2">
                          {inteiro(p.por100.kcal)} kcal · P {fmtG(p.por100.prot)} g · C {fmtG(p.por100.carb)} g · G {fmtG(p.por100.gord)} g / 100 {p.base}
                        </span>
                        {p.avisos.length > 0 && (
                          <span className="mt-0.5 flex items-start gap-1 text-[13px] font-medium text-laranja-texto">
                            <CircleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> Confira com o rótulo: {p.avisos[0]}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}
    </Folha>
  );
}
