import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Scale } from 'lucide-react';
import type { ConfigApp, DataLocal, Meta, Peso, Registro } from '../types';
import { db } from '../database/db';
import { useLive } from '../hooks/useLive';
import { diasDaSemana, intervaloDeDatas, paraDate, somarDias, formatarData } from '../services/datas';
import { dataCurta, decimal, diaMes, inteiro, nomeDoDia, nomeDoMes } from '../services/formato';
import { corDoDia, metaDoDia, proteinaAtingida, type CorDia } from '../services/metas';
import { somarMacros } from '../services/quantidade';
import { FormPeso } from '../components/FormPeso';
import { Botao, Cartao, Segmentos, Vazio } from '../components/ui';

const COR_BARRA: Record<CorDia, string> = { verde: 'bg-verde', amarelo: 'bg-amarelo', vermelho: 'bg-vermelho', neutro: 'bg-texto3' };
const COR_TEXTO: Record<CorDia, string> = { verde: 'text-texto', amarelo: 'text-amarelo', vermelho: 'text-vermelho', neutro: 'text-texto' };

interface Dia {
  data: DataLocal;
  kcal: number;
  prot: number;
  carb: number;
  gord: number;
  tem: boolean;
  metaKcal: number;
  metaProt: number;
}

function primeiroDoMes(d: DataLocal) {
  return d.slice(0, 8) + '01';
}
function ultimoDoMes(d: DataLocal) {
  const x = paraDate(primeiroDoMes(d));
  x.setMonth(x.getMonth() + 1);
  x.setDate(0);
  return formatarData(x);
}

export default function Semana({ hoje, config, aoAbrirDia }: { hoje: DataLocal; config: ConfigApp; aoAbrirDia: (d: DataLocal) => void }) {
  const [modo, setModo] = useState<'semana' | 'mes'>('semana');
  const [ref, setRef] = useState(hoje);
  const [peso, setPeso] = useState<{ existente?: Peso } | null>(null);

  const dias = modo === 'semana' ? diasDaSemana(ref, 1) : intervaloDeDatas(primeiroDoMes(ref), ultimoDoMes(ref));
  const de = dias[0];
  const ate = dias[dias.length - 1];
  const registros = useLive(() => db.registros.where('data').between(de, ate, true, true).toArray(), [de, ate], [] as Registro[]);
  const metas = useLive(() => db.metas.toArray(), [], [] as Meta[]);
  const pesos = useLive(async () => (await db.pesos.toArray()).sort((a, b) => (a.data < b.data ? -1 : 1)), [], [] as Peso[]);

  const lista: Dia[] = dias.map((d) => {
    const rs = registros.filter((r) => r.data === d);
    const t = somarMacros(rs.map((r) => r.macros));
    const m = metaDoDia(metas, d);
    return { data: d, ...t, tem: rs.length > 0, metaKcal: m?.kcal ?? 0, metaProt: m?.prot ?? 0 };
  });
  const comRegistro = lista.filter((d) => d.tem);
  const media = (f: (d: Dia) => number) => (comRegistro.length ? comRegistro.reduce((s, d) => s + f(d), 0) / comRegistro.length : 0);
  const metaAtual = metaDoDia(metas, ate > hoje ? hoje : ate);

  const passo = (n: number) => {
    if (modo === 'semana') setRef(somarDias(ref, 7 * n));
    else {
      const x = paraDate(primeiroDoMes(ref));
      x.setMonth(x.getMonth() + n);
      setRef(formatarData(x));
    }
  };
  const ehAtual = modo === 'semana' ? dias.includes(hoje) : primeiroDoMes(ref) === primeiroDoMes(hoje);
  const titulo = modo === 'semana' ? (ehAtual ? 'Esta semana' : `Semana de ${diaMes(de)}`) : nomeDoMes(ref);
  const pesosPeriodo = pesos.filter((p) => p.data >= de && p.data <= ate);

  return (
    <div className="mx-auto max-w-[520px] px-4 pb-6" style={{ paddingTop: 'var(--topo-seguro)' }}>
      <header className="flex items-center justify-between py-2">
        <button type="button" aria-label="Anterior" onClick={() => passo(-1)} className="flex size-11 items-center justify-center rounded-full bg-cinza">
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <div className="text-center">
          <h1 className="text-[24px] font-bold leading-tight">{titulo}</h1>
          <p className="text-[15px] text-texto2">
            {diaMes(de)} – {diaMes(ate)}
          </p>
        </div>
        <button type="button" aria-label="Próximo" disabled={ehAtual} onClick={() => passo(1)} className="flex size-11 items-center justify-center rounded-full bg-cinza disabled:opacity-30">
          <ChevronRight size={22} aria-hidden="true" />
        </button>
      </header>
      <div className="my-2 flex justify-center">
        <Segmentos
          rotulo="Período"
          valor={modo}
          aoMudar={(m) => {
            setModo(m);
            setRef(hoje);
          }}
          opcoes={[
            { valor: 'semana', texto: 'Semana' },
            { valor: 'mes', texto: 'Mês' },
          ]}
        />
      </div>

      <div className="numeros mt-2 grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-cinza p-4">
          <div className="text-[15px] text-texto2">Média de calorias</div>
          <div className="text-[32px] font-bold leading-tight">{comRegistro.length ? inteiro(media((d) => d.kcal)) : '—'}</div>
          <div className="text-[13px] leading-snug text-texto2">
            kcal/dia em {comRegistro.length} {comRegistro.length === 1 ? 'dia registrado' : 'dias registrados'}
            {metaAtual && ` · meta ${inteiro(metaAtual.kcal)}`}
          </div>
        </div>
        <div className="rounded-3xl bg-cinza p-4">
          <div className="text-[15px] text-texto2">Média de proteína</div>
          <div className="text-[32px] font-bold leading-tight">{comRegistro.length ? `${inteiro(media((d) => d.prot))} g` : '—'}</div>
          <div className="text-[13px] leading-snug text-texto2">por dia registrado{metaAtual && ` · meta ${inteiro(metaAtual.prot)} g`}</div>
        </div>
      </div>
      {modo === 'mes' && comRegistro.length > 0 && (
        <p className="numeros mt-2 rounded-2xl bg-cinza p-3 text-[14px] text-texto2">
          Médias do mês: carboidrato {inteiro(media((d) => d.carb))} g · gordura {inteiro(media((d) => d.gord))} g por dia.
          {pesosPeriodo.length > 0 &&
            ` Peso: ${decimal(pesosPeriodo[0].kg)} kg em ${dataCurta(pesosPeriodo[0].data)}` +
              (pesosPeriodo.length > 1 ? ` → ${decimal(pesosPeriodo[pesosPeriodo.length - 1].kg)} kg em ${dataCurta(pesosPeriodo[pesosPeriodo.length - 1].data)}.` : '.')}
        </p>
      )}

      <Cartao className="mt-3 !p-0">
        <ul>
          {(modo === 'semana' ? lista : lista.filter((d) => d.data <= hoje).reverse()).map((d) => {
            const futuro = d.data > hoje;
            const cor: CorDia = d.tem && d.data !== hoje ? corDoDia(d.kcal, d.metaKcal, config.margemVerde, config.margemAmarela) : 'neutro';
            const protOk = d.tem && proteinaAtingida(d.prot, d.metaProt, config.margemVerde);
            return (
              <li key={d.data} className="border-b border-linha last:border-b-0">
                <button type="button" disabled={futuro} onClick={() => aoAbrirDia(d.data)} className="flex w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-50">
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-full text-[16px] font-semibold ${d.data === hoje ? 'bg-verde text-white' : 'bg-cinza'}`}
                  >
                    {Number(d.data.slice(8))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px]">
                      {nomeDoDia(d.data)}
                      {d.data === hoje ? ' · Hoje' : ''}
                    </span>
                    <span className="mt-1.5 block h-2 w-full overflow-hidden rounded-full bg-trilho">
                      <span
                        className={`barra block h-full rounded-full ${d.data === hoje ? 'bg-verde' : COR_BARRA[cor]}`}
                        style={{ width: `${d.metaKcal > 0 ? Math.min(100, (d.kcal / d.metaKcal) * 100) : 0}%` }}
                      />
                    </span>
                  </span>
                  <span className="numeros w-[104px] shrink-0 text-right">
                    {d.tem ? (
                      <>
                        <span className={`block text-[17px] font-semibold ${COR_TEXTO[cor]}`}>{inteiro(d.kcal)} kcal</span>
                        <span className="flex items-center justify-end gap-1 text-[13px] text-texto2">
                          {protOk && <span className="inline-block size-2.5 rounded-full bg-verde" aria-label="Proteína atingida" />}P {inteiro(d.prot)} / {inteiro(d.metaProt)} g
                        </span>
                      </>
                    ) : (
                      <span className="block text-[14px] text-texto2">{futuro ? '' : 'sem registro'}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Cartao>
      <p className="mt-2 text-[13px] leading-snug text-texto2">
        Toque num dia para abrir o registro. Verde: até {config.margemVerde}% acima ou abaixo da meta; amarelo: até {config.margemAmarela}%; vermelho: além disso.
        O ponto verde mostra que a proteína foi atingida. Cada dia é comparado com a meta que valia nele.
      </p>

      <GraficoPeso pesos={pesos} aoRegistrar={() => setPeso({})} aoEditar={(p) => setPeso({ existente: p })} metas={metas} />

      {peso && <FormPeso existente={peso.existente} hoje={hoje} aoFechar={() => setPeso(null)} />}
    </div>
  );
}

function GraficoPeso({ pesos, metas, aoRegistrar, aoEditar }: { pesos: Peso[]; metas: Meta[]; aoRegistrar: () => void; aoEditar: (p: Peso) => void }) {
  const [verTodos, setVerTodos] = useState(false);
  const ultimo = pesos[pesos.length - 1];
  const W = 340;
  const H = 150;
  const pad = { l: 34, r: 10, t: 12, b: 22 };
  let grafico = null;
  if (pesos.length >= 2) {
    const t0 = paraDate(pesos[0].data).getTime();
    const t1 = paraDate(pesos[pesos.length - 1].data).getTime();
    const min = Math.min(...pesos.map((p) => p.kg)) - 0.5;
    const max = Math.max(...pesos.map((p) => p.kg)) + 0.5;
    const x = (d: string) => pad.l + ((paraDate(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r);
    const y = (kg: number) => pad.t + (1 - (kg - min) / (max - min)) * (H - pad.t - pad.b);
    const linha = (local: 'casa' | 'consulta') =>
      pesos
        .filter((p) => p.local === local)
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.data).toFixed(1)},${y(p.kg).toFixed(1)}`)
        .join(' ');
    const mudancas = metas.map((m) => m.vigenteDesde).filter((d) => paraDate(d).getTime() > t0 && paraDate(d).getTime() <= t1);
    grafico = (
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label="Gráfico do peso ao longo do tempo">
        {[min + 0.5, (min + max) / 2, max - 0.5].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#ececea" />
            <text x={pad.l - 4} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#6b6b6f">
              {decimal(v, 1)}
            </text>
          </g>
        ))}
        {mudancas.map((d) => (
          <line key={d} x1={x(d)} x2={x(d)} y1={pad.t} y2={H - pad.b} stroke="#5cb058" strokeDasharray="3 3" opacity="0.7" />
        ))}
        <path d={linha('casa')} fill="none" stroke="#3b7bd9" strokeWidth="2" />
        <path d={linha('consulta')} fill="none" stroke="#d9902f" strokeWidth="2" />
        {pesos.map((p) =>
          p.local === 'casa' ? (
            <circle key={p.id} cx={x(p.data)} cy={y(p.kg)} r="3.5" fill="#3b7bd9" />
          ) : (
            <rect key={p.id} x={x(p.data) - 4} y={y(p.kg) - 4} width="8" height="8" fill="#d9902f" />
          ),
        )}
        <text x={pad.l} y={H - 6} fontSize="10" fill="#6b6b6f">
          {dataCurta(pesos[0].data).slice(0, 5)}
        </text>
        <text x={W - pad.r} y={H - 6} fontSize="10" fill="#6b6b6f" textAnchor="end">
          {dataCurta(pesos[pesos.length - 1].data).slice(0, 5)}
        </text>
      </svg>
    );
  }
  const lista = [...pesos].reverse();
  return (
    <Cartao className="mt-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-[19px] font-semibold">
          <Scale size={22} className="text-verde-escuro" aria-hidden="true" /> Peso
        </h2>
        <Botao variante="principal" className="!min-h-10 !px-3 !text-[15px]" onClick={aoRegistrar}>
          <Plus size={17} className="mr-0.5 inline" aria-hidden="true" /> Peso
        </Botao>
      </div>
      {ultimo ? (
        <p className="numeros mt-2 text-[15px] text-texto2">
          Último: <strong className="text-texto">{decimal(ultimo.kg, 1)} kg</strong> em {dataCurta(ultimo.data)} ({ultimo.local === 'casa' ? 'em casa' : 'na consulta'})
        </p>
      ) : (
        <Vazio>Registre o peso uma vez por semana e no dia da consulta para ver a evolução.</Vazio>
      )}
      {grafico}
      {pesos.length >= 2 && (
        <p className="mt-1 text-[12px] text-texto2">
          <span className="text-azul">●</span> em casa · <span className="text-[#d9902f]">■</span> na consulta · linha tracejada: mudança de meta
        </p>
      )}
      {lista.length > 0 && (
        <ul className="mt-2">
          {(verTodos ? lista : lista.slice(0, 4)).map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => aoEditar(p)} className="numeros flex w-full justify-between border-t border-linha py-2.5 text-[15px]">
                <span>
                  {dataCurta(p.data)} · {p.local === 'casa' ? 'em casa' : 'na consulta'}
                </span>
                <strong>{decimal(p.kg, 1)} kg</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista.length > 4 && (
        <button type="button" onClick={() => setVerTodos((v) => !v)} className="h-10 text-[15px] font-semibold text-verde-escuro">
          {verTodos ? 'Mostrar menos' : `Ver todos (${lista.length})`}
        </button>
      )}
    </Cartao>
  );
}
