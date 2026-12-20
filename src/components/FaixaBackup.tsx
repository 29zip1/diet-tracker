import { useState } from 'react';
import { db } from '../database/db';
import { lerConfig, salvarConfig } from '../database/operacoes';
import { useArquivosBackup } from '../hooks/useArquivosBackup';
import { useLive } from '../hooks/useLive';
import { precisaAvisarBackup, textoAvisoBackup } from '../services/avisoBackup';
import { baixarArquivo, compartilharArquivo } from '../services/compartilhar';
import { CONFIG_PADRAO } from '../types';

/** Faixa discreta na tela Hoje quando o último backup está velho. */
export function FaixaBackup() {
  const config = useLive(() => lerConfig(), [], CONFIG_PADRAO);
  const situacao = useLive(
    async () => ({
      temRegistros: (await db.registros.count()) > 0,
      criadoEm: (await db.meta.get('criadoEm'))?.valor as string | undefined,
    }),
    [],
    { temRegistros: false, criadoEm: undefined as string | undefined },
  );
  const fixo = config.avisoBackupFixo;
  const [dispensada, setDispensada] = useState(false);
  const agora = new Date();
  const precisa = precisaAvisarBackup({
    agora,
    ultimoBackup: config.ultimoBackup,
    criadoEm: situacao.criadoEm,
    limiteDias: config.avisoBackupDias,
    temRegistros: situacao.temRegistros,
  });
  const arquivos = useArquivosBackup(precisa && !(dispensada && !fixo));
  if (!precisa || (dispensada && !fixo)) return null;

  async function salvar() {
    if (!arquivos) return;
    const r = await compartilharArquivo(arquivos.backup, 'Backup do Diet Tracker');
    if (r === 'indisponivel') baixarArquivo(arquivos.backup);
    if (r === 'compartilhado' || r === 'indisponivel') await salvarConfig({ ultimoBackup: new Date().toISOString() });
  }

  return (
    <div role="status" className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-laranja bg-laranja-claro py-1 pl-4 pr-1.5 text-[14px] text-laranja-texto">
      <span className="py-2">{textoAvisoBackup({ agora, ultimoBackup: config.ultimoBackup })}</span>
      <div className="flex shrink-0 items-center">
        <button type="button" onClick={() => void salvar()} disabled={!arquivos} className="h-11 rounded-full px-3 font-bold underline">
          Salvar backup
        </button>
        {!fixo && (
          <button type="button" onClick={() => setDispensada(true)} className="h-11 rounded-full px-3">
            Depois
          </button>
        )}
      </div>
    </div>
  );
}
