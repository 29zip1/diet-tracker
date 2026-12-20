// Restaurar com segurança: validar → cópia do estado atual → substituir tudo.
import type { DataLocal } from '../types';
import { aplicarBackup, validarBackup, type ResumoBackup } from '../services/backup';
import { criarCopiaDeSeguranca } from './copias';
import type { BancoDieta } from './db';

export type ResultadoRestauracao = { ok: true; resumo: ResumoBackup; copiaDeSegurancaCriada: boolean } | { ok: false; erro: string };

export async function restaurarComSeguranca(db: BancoDieta, texto: string, versaoApp: string, hoje: DataLocal): Promise<ResultadoRestauracao> {
  const v = await validarBackup(texto);
  if (!v.ok) return { ok: false, erro: v.erro };
  let copiaDeSegurancaCriada = false;
  try {
    copiaDeSegurancaCriada = (await criarCopiaDeSeguranca(db, 'antes-restaurar', versaoApp, hoje)) !== null;
  } catch {
    return { ok: false, erro: 'Não consegui guardar a cópia dos seus dados atuais, então não restaurei nada.' };
  }
  try {
    await aplicarBackup(db, v.arquivo);
  } catch {
    return { ok: false, erro: 'A restauração falhou e nada foi alterado. Seus dados atuais continuam como estavam.' };
  }
  return { ok: true, resumo: v.resumo, copiaDeSegurancaCriada };
}
