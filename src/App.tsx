import { useCallback, useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { NavInferior, type Aba } from './components/NavInferior';
import { PrimeiroUso } from './components/PrimeiroUso';
import { TelaFalhaBanco } from './components/TelaFalhaBanco';
import { Aviso } from './components/ui';
import { criarCopiaDiariaSegura } from './database/copias';
import { db } from './database/db';
import { abrirBancoComSeguranca } from './database/iniciar';
import { lerConfig } from './database/operacoes';
import { useAtualizacao } from './hooks/useAtualizacao';
import { useAviso } from './hooks/useAviso';
import { IndiceProvider } from './hooks/useIndice';
import { useDataHoje, useLive } from './hooks/useLive';
import { estaInstalado } from './services/ambiente';
import type { ArquivoBackup } from './services/backup';
import { dataLogica } from './services/datas';
import { CONFIG_PADRAO } from './types';
import Hoje from './screens/Hoje';
import Metas from './screens/Metas';
import Semana from './screens/Semana';

function AppPronto() {
  const config = useLive(() => lerConfig(), [], null);
  const temMeta = useLive(async () => (await db.metas.count()) > 0, [], null as boolean | null);
  const hoje = useDataHoje(config?.inicioDoDiaHora ?? 0);
  const [aba, setAba] = useState<Aba>('hoje');
  const [dia, setDia] = useState(hoje);
  const [hojeAnterior, setHojeAnterior] = useState(hoje);
  const atualizacao = useAtualizacao();
  const { aviso, mostrar, fechar } = useAviso();

  // Na virada do dia, se você estava olhando "hoje", passa para o novo hoje.
  if (hoje !== hojeAnterior) {
    setHojeAnterior(hoje);
    if (dia === hojeAnterior) setDia(hoje);
  }

  useEffect(() => {
    void criarCopiaDiariaSegura(db, __APP_VERSION__, hoje);
  }, [hoje]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [aba]);

  if (!config || temMeta === null) {
    return <div className="flex h-full items-center justify-center text-[15px] text-texto2">Abrindo…</div>;
  }
  if (!temMeta && !config.primeiroUsoFeito) return <PrimeiroUso hoje={hoje} />;

  return (
    <IndiceProvider>
      <div className="flex min-h-full flex-col">
        {!estaInstalado() && (
          <div role="alert" className="mx-4 mt-2 flex gap-2 rounded-2xl bg-laranja-claro p-3 text-[14px] text-laranja-texto" style={{ marginTop: 'var(--topo-seguro)' }}>
            <TriangleAlert className="mt-0.5 shrink-0" size={18} aria-hidden="true" />
            <div>
              <strong>Você está no Safari.</strong> Para instalar, toque em Compartilhar e depois em “Adicionar à Tela de Início”. Os dados daqui não são os do app instalado.
            </div>
          </div>
        )}
        {atualizacao.novaVersao && (
          <div className="mx-4 mt-2 flex items-center justify-between gap-3 rounded-2xl bg-aviso p-3 pl-4 text-white" style={{ marginTop: estaInstalado() ? 'var(--topo-seguro)' : undefined }}>
            <span className="text-[14px]">
              Nova versão disponível
              <span className="block text-[12px] opacity-80">Uma cópia dos seus dados é guardada antes.</span>
            </span>
            <button type="button" className="h-11 shrink-0 rounded-full px-4 text-[15px] font-bold text-[#9fe29c]" onClick={() => void atualizacao.atualizar()}>
              Atualizar
            </button>
          </div>
        )}
        <main className="flex-1 pb-[calc(env(safe-area-inset-bottom)+72px)]">
          {aba === 'hoje' && <Hoje data={dia} hoje={hoje} aoMudarData={setDia} config={config} mostrarAviso={mostrar} />}
          {aba === 'semana' && (
            <Semana
              hoje={hoje}
              config={config}
              aoAbrirDia={(d) => {
                setDia(d);
                setAba('hoje');
              }}
            />
          )}
          {aba === 'metas' && <Metas hoje={hoje} config={config} atualizacao={atualizacao} mostrarAviso={mostrar} />}
        </main>
        <div className="fixed inset-x-0 bottom-0 z-20">
          <NavInferior
            ativa={aba}
            aoEscolher={(a) => {
              if (a === 'hoje' && aba === 'hoje') setDia(hoje);
              fechar();
              setAba(a);
            }}
          />
        </div>
        {aviso && (
          <Aviso
            texto={aviso.texto}
            acao={aviso.acao}
            aoAcao={() => {
              aviso.aoAcao?.();
              fechar();
            }}
          />
        )}
      </div>
    </IndiceProvider>
  );
}

type Abertura = { estado: 'abrindo' } | { estado: 'ok' } | { estado: 'falha'; erro: string; dadosLegados: ArquivoBackup | null };

/** Abre o banco com proteção antes de mostrar qualquer tela. */
export default function App() {
  const [abertura, setAbertura] = useState<Abertura>({ estado: 'abrindo' });
  const abrir = useCallback(async () => {
    setAbertura({ estado: 'abrindo' });
    const r = await abrirBancoComSeguranca(db, __APP_VERSION__, dataLogica(new Date(), CONFIG_PADRAO.inicioDoDiaHora));
    if (r.ok) {
      try {
        if (navigator.storage?.persist) await navigator.storage.persist();
      } catch {
        /* o iPhone pode recusar; o backup em arquivo continua sendo a proteção */
      }
    }
    setAbertura(r.ok ? { estado: 'ok' } : { estado: 'falha', erro: r.erro, dadosLegados: r.dadosLegados });
  }, []);
  useEffect(() => {
    void abrir();
  }, [abrir]);

  if (abertura.estado === 'abrindo') {
    return (
      <div className="flex h-full items-center justify-center text-[15px] text-texto2" role="status">
        Abrindo seus dados…
      </div>
    );
  }
  if (abertura.estado === 'falha') return <TelaFalhaBanco erro={abertura.erro} dadosLegados={abertura.dadosLegados} aoTentarDeNovo={() => void abrir()} />;
  return <AppPronto />;
}
