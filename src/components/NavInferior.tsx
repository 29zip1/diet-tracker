import { ChartNoAxesColumn, House, Target } from 'lucide-react';

export type Aba = 'hoje' | 'semana' | 'metas';

const ABAS: { aba: Aba; texto: string; Icone: typeof House }[] = [
  { aba: 'hoje', texto: 'Hoje', Icone: House },
  { aba: 'semana', texto: 'Semana', Icone: ChartNoAxesColumn },
  { aba: 'metas', texto: 'Metas', Icone: Target },
];

export function NavInferior({ ativa, aoEscolher }: { ativa: Aba; aoEscolher: (a: Aba) => void }) {
  return (
    <nav className="shrink-0 border-t border-linha bg-white" style={{ paddingBottom: 'var(--base-segura)' }} aria-label="Telas">
      <div className="mx-auto flex max-w-[520px]">
        {ABAS.map(({ aba, texto, Icone }) => (
          <button
            key={aba}
            type="button"
            onClick={() => aoEscolher(aba)}
            aria-current={ativa === aba ? 'page' : undefined}
            className={`flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-medium ${ativa === aba ? 'text-verde' : 'text-texto2'}`}
          >
            <Icone size={26} strokeWidth={ativa === aba ? 2.2 : 1.8} aria-hidden="true" />
            {texto}
          </button>
        ))}
      </div>
    </nav>
  );
}
