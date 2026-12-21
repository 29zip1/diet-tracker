import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ChevronLeft, X } from 'lucide-react';

type Variante = 'principal' | 'cinza' | 'contorno' | 'perigo' | 'texto';

const VARIANTES: Record<Variante, string> = {
  principal: 'bg-verde text-white active:bg-verde-escuro',
  cinza: 'bg-cinza text-texto active:bg-cinza2',
  contorno: 'border-[1.5px] border-verde bg-white text-verde-escuro active:bg-verde-claro',
  perigo: 'bg-vermelho-claro text-vermelho active:opacity-80',
  texto: 'bg-transparent text-verde-escuro active:opacity-70',
};

export function Botao({
  variante = 'cinza',
  className = '',
  children,
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      type="button"
      {...resto}
      className={`min-h-12 rounded-2xl px-4 text-[16px] font-semibold disabled:opacity-40 ${VARIANTES[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Parte da tela que está visível acima do teclado. No iPhone, o teclado cobre a tela
 * sem diminuir a área das janelas fixas; por isso medimos a área visível e
 * encaixamos a janela nela.
 */
function useAreaVisivel(): { topo: number; altura: number } | null {
  const ler = () => {
    const v = typeof window !== 'undefined' ? window.visualViewport : null;
    return v ? { topo: v.offsetTop, altura: v.height } : null;
  };
  const [area, setArea] = useState(ler);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const f = () => setArea(ler());
    v.addEventListener('resize', f);
    v.addEventListener('scroll', f);
    return () => {
      v.removeEventListener('resize', f);
      v.removeEventListener('scroll', f);
    };
  }, []);
  return area;
}

/** Ao tocar num campo, leva o campo para o meio da parte visível da janela. */
function aoFocarCampo(e: React.FocusEvent<HTMLElement>) {
  const alvo = e.target as HTMLElement;
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName)) return;
  window.setTimeout(() => alvo.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
}

/** Janela que sobe de baixo (como as do iPhone). */
export function Folha({
  titulo,
  aoFechar,
  children,
  rodape,
  cheia = false,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  rodape?: ReactNode;
  cheia?: boolean;
}) {
  useTravaRolagem();
  const area = useAreaVisivel();
  const tecladoAberto = !!area && typeof window !== 'undefined' && window.innerHeight - area.altura > 120;
  return (
    <div
      className="fixed inset-x-0 top-0 z-40 flex h-dvh flex-col justify-end bg-black/35"
      style={area ? { top: area.topo, height: area.altura } : undefined}
      onClick={aoFechar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        onFocus={aoFocarCampo}
        data-teclado={tecladoAberto ? 'aberto' : 'fechado'}
        className={`folha-entrar mx-auto flex w-full max-w-[520px] flex-col rounded-t-[28px] bg-white ${cheia ? 'h-[94%]' : 'max-h-[94%]'}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h2 className="text-[20px] font-bold leading-tight">{titulo}</h2>
          <button type="button" aria-label="Fechar" onClick={aoFechar} className="flex size-10 items-center justify-center rounded-full bg-cinza">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {rodape && (
          <div className="shrink-0 border-t border-linha px-5 pt-3" style={{ paddingBottom: tecladoAberto ? 10 : 'max(var(--base-segura), 16px)' }}>
            {rodape}
          </div>
        )}
        {!rodape && <div style={{ height: tecladoAberto ? 8 : 'max(var(--base-segura), 12px)' }} />}
      </div>
    </div>
  );
}

/** Página inteira por cima do app, com botão Voltar. */
export function Pagina({ titulo, aoVoltar, children, acao }: { titulo: string; aoVoltar: () => void; children: ReactNode; acao?: ReactNode }) {
  useTravaRolagem();
  const area = useAreaVisivel();
  return (
    <div className="fixed inset-x-0 top-0 z-30 flex h-dvh flex-col bg-white" style={area ? { top: area.topo, height: area.altura } : undefined} onFocus={aoFocarCampo}>
      <div className="mx-auto flex w-full max-w-[520px] shrink-0 items-center gap-1 px-2 pb-2" style={{ paddingTop: 'var(--topo-seguro)' }}>
        <button type="button" onClick={aoVoltar} className="flex h-11 items-center gap-0.5 rounded-full px-2 text-[17px] text-verde-escuro">
          <ChevronLeft size={24} aria-hidden="true" />
          Voltar
        </button>
        <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold">{titulo}</h1>
        <div className="flex min-w-[84px] justify-end">{acao}</div>
      </div>
      <div className="mx-auto min-h-0 w-full max-w-[520px] flex-1 overflow-y-auto px-4 pb-10">{children}</div>
    </div>
  );
}

let travas = 0;
function useTravaRolagem() {
  useEffect(() => {
    travas++;
    document.body.style.overflow = 'hidden';
    return () => {
      travas--;
      if (travas === 0) document.body.style.overflow = '';
    };
  }, []);
}

export function Barra({ valor, meta, cor = 'bg-verde', alta = false }: { valor: number; meta: number; cor?: string; alta?: boolean }) {
  const pct = meta > 0 ? Math.min(100, (valor / meta) * 100) : 0;
  return (
    <div className={`w-full overflow-hidden rounded-full bg-trilho ${alta ? 'h-3' : 'h-2'}`}>
      <div className={`barra h-full rounded-full ${cor}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Cartao({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-borda bg-cartao p-4 ${className}`}>{children}</section>;
}

/** Campo de número com teclado numérico do iPhone. */
export function CampoNumero({
  rotulo,
  valor,
  aoMudar,
  sufixo,
  autoFocus,
  ajuda,
  id,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  sufixo?: string;
  autoFocus?: boolean;
  ajuda?: string;
  id?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[14px] font-medium text-texto2">{rotulo}</span>
      <span className="flex h-12 items-center gap-2 rounded-2xl bg-cinza px-4">
        <input
          ref={ref}
          id={id}
          inputMode="decimal"
          autoFocus={autoFocus}
          value={valor}
          onChange={(e) => aoMudar(e.target.value.replace(/[^\d.,]/g, ''))}
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 bg-transparent text-[17px] outline-none"
          aria-label={rotulo}
        />
        {sufixo && <span className="text-[15px] text-texto2">{sufixo}</span>}
      </span>
      {ajuda && <span className="text-[13px] text-texto3">{ajuda}</span>}
    </label>
  );
}

export function CampoTexto({
  rotulo,
  valor,
  aoMudar,
  placeholder,
  autoFocus,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[14px] font-medium text-texto2">{rotulo}</span>
      <input
        value={valor}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => aoMudar(e.target.value)}
        className="h-12 rounded-2xl bg-cinza px-4 text-[17px] outline-none placeholder:text-texto3"
        aria-label={rotulo}
      />
    </label>
  );
}

/** Botões lado a lado para escolher uma opção. */
export function Segmentos<T extends string>({
  opcoes,
  valor,
  aoMudar,
  rotulo,
}: {
  opcoes: { valor: T; texto: string }[];
  valor: T;
  aoMudar: (v: T) => void;
  rotulo: string;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="flex flex-wrap gap-2">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          onClick={() => aoMudar(o.valor)}
          className={`min-h-10 rounded-full px-4 text-[15px] font-semibold ${valor === o.valor ? 'bg-verde text-white' : 'bg-cinza text-texto'}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

export function Aviso({ texto, acao, aoAcao }: { texto: string; acao?: string; aoAcao?: () => void }) {
  return (
    <div
      role="status"
      className="fixed inset-x-0 z-50 mx-auto flex w-[calc(100%-32px)] max-w-[488px] items-center justify-between gap-3 rounded-2xl bg-aviso py-2 pl-4 pr-2 text-[15px] text-white shadow-lg"
      style={{ bottom: 'calc(var(--base-segura) + 84px)' }}
    >
      <span className="py-1.5">{texto}</span>
      {acao && (
        <button type="button" onClick={aoAcao} className="h-10 shrink-0 rounded-full px-3 font-bold text-[#9fe29c]">
          {acao}
        </button>
      )}
    </div>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-[15px] text-texto2">{children}</p>;
}
