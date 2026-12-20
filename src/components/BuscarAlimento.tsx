import { useMemo, useState } from 'react';
import { Globe2, Plus, ScanBarcode, Search, Star, Zap } from 'lucide-react';
import { db } from '../database/db';
import { useIndice } from '../hooks/useIndice';
import { useLive } from '../hooks/useLive';
import { chaveRef, type AlimentoBusca } from '../services/busca';
import { buscarPorNome, type ProdutoOff } from '../services/off';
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
          <span className="block text-[16px] leading-snug">
            {a.favorito && <Star size={14} className="mr-1 inline fill-amarelo text-amarelo" aria-label="Favorito" />}
            {a.nome}
          </span>
          <span className="numeros mt-0.5 block text-[13px] text-texto2">
            {a.detalhe} · {inteiro(a.por100.kcal)} kcal · P {fmtG(a.por100.prot)} g / 100 {a.base}
            {extra ? ` · ${extra}` : ''}
          </span>
        </span>
        <Plus size={20} className="mt-1 shrink-0 text-verde" aria-hidden="true" />
      </button>
    </li>
  );
}

export function BuscarAlimento({ titulo, aoFechar, aoEscolher, textoInicial = '', hoje, aoCodigo, aoNovo, aoRapido, aoProdutoOff }: Props) {
  const { indice, pronto, versao, usos, erro } = useIndice();
  const [texto, setTexto] = useState(textoInicial);
  const [internet, setInternet] = useState<{ estado: 'buscando' | 'ok' | 'erro'; lista: ProdutoOff[] } | null>(null);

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

  async function buscarNaInternet() {
    setInternet({ estado: 'buscando', lista: [] });
    const r = await buscarPorNome(texto);
    setInternet(r === null ? { estado: 'erro', lista: [] } : { estado: 'ok', lista: r });
  }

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
          <h3 className="mt-3 text-[14px] font-semibold uppercase tracking-wide text-texto2">Recentes</h3>
          {recentes.length === 0 ? (
            <Vazio>Os alimentos que você registrar aparecem aqui, já com a quantidade de costume.</Vazio>
          ) : (
            <ul>
              {recentes.map((r) => (
                <LinhaAlimento key={r.alimento.chave} a={r.alimento} extra={`última: ${r.quantidadeTexto}`} aoTocar={() => aoEscolher(r.alimento, r.gramas)} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          {!pronto && !erro && <p className="py-3 text-[14px] text-texto2">Carregando a tabela de alimentos…</p>}
          {resultados.length === 0 && pronto && <Vazio>Nada encontrado com “{texto}”.</Vazio>}
          <ul>
            {resultados.map((r) => (
              <LinhaAlimento key={r.alimento.chave} a={r.alimento} aoTocar={() => aoEscolher(r.alimento)} />
            ))}
          </ul>
          {aoProdutoOff && (
            <div className="mt-4">
              {!internet && (
                <button type="button" onClick={() => void buscarNaInternet()} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-cinza text-[15px] font-semibold">
                  <Globe2 size={18} aria-hidden="true" /> Buscar “{texto.trim()}” na internet
                </button>
              )}
              {internet?.estado === 'buscando' && <p className="py-3 text-center text-[14px] text-texto2">Buscando no Open Food Facts…</p>}
              {internet?.estado === 'erro' && (
                <p className="py-3 text-center text-[14px] text-texto2">Não consegui buscar agora. Confira a internet e tente de novo.</p>
              )}
              {internet?.estado === 'ok' && (
                <>
                  <h3 className="mt-2 text-[14px] font-semibold uppercase tracking-wide text-texto2">Open Food Facts</h3>
                  {internet.lista.length === 0 && <Vazio>Nenhum produto com tabela completa.</Vazio>}
                  <p className="text-[13px] text-texto2">Base feita por voluntários: confira com o rótulo antes de salvar.</p>
                  <ul>
                    {internet.lista.map((p) => (
                      <li key={p.codigo + p.nome}>
                        <button type="button" onClick={() => aoProdutoOff(p)} className="flex w-full flex-col border-b border-linha py-3 text-left active:bg-cinza">
                          <span className="text-[16px]">{p.nome}</span>
                          <span className="numeros text-[13px] text-texto2">
                            {p.marca ?? 'Sem marca'} · {inteiro(p.por100.kcal)} kcal · P {fmtG(p.por100.prot)} g / 100 {p.base}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </>
      )}
    </Folha>
  );
}
