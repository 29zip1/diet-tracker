import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { db } from '../database/db';
import { gerarBackup, gerarCsv, nomeArquivoBackup, serializarBackup } from '../services/backup';

export interface ArquivosBackup {
  backup: File;
  csv: File;
  temDados: boolean;
}

/**
 * Mantém os arquivos de backup JÁ PRONTOS: no iPhone o compartilhamento só abre
 * se for chamado logo depois do toque.
 */
export function useArquivosBackup(ativo = true): ArquivosBackup | null {
  const [arquivos, setArquivos] = useState<ArquivosBackup | null>(null);
  useEffect(() => {
    if (!ativo) return;
    const sub = liveQuery(async () => {
      const agora = new Date();
      const arquivo = await gerarBackup(db, __APP_VERSION__, agora);
      return {
        backup: new File([serializarBackup(arquivo)], nomeArquivoBackup(agora), { type: 'application/json' }),
        csv: new File([gerarCsv(arquivo.dados.registros)], nomeArquivoBackup(agora, 'csv', 'diet-tracker-registros'), { type: 'text/csv' }),
        temDados: arquivo.dados.registros.length > 0 || arquivo.dados.alimentos.length > 0,
      };
    }).subscribe({ next: setArquivos, error: (e) => console.error('Erro ao preparar o backup', e) });
    return () => sub.unsubscribe();
  }, [ativo]);
  return arquivos;
}
