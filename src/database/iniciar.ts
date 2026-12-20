// Abertura do banco com proteção. Se o banco não abrir, o app NÃO começa do zero
// em silêncio: devolve o erro (e os dados legíveis, se houver) para a tela de falha.
import Dexie from 'dexie';
import type { DataLocal } from '../types';
import { montarBackup, type ArquivoBackup, type DadosBackup } from '../services/backup';
import { guardarCopia, limparCopias } from './copias';
import type { BancoDieta } from './db';

export type ResultadoAbertura = { ok: true } | { ok: false; erro: string; dadosLegados: ArquivoBackup | null };

async function lerLegado(nome: string, versaoApp: string): Promise<{ arquivo: ArquivoBackup; versao: number; temDados: boolean } | null> {
  if (!(await Dexie.exists(nome))) return null;
  const legado = new Dexie(nome);
  try {
    await legado.open();
    const tabelas = new Set(legado.tables.map((t) => t.name));
    const ler = async <T,>(n: string): Promise<T[]> => (tabelas.has(n) ? ((await legado.table(n).toArray()) as T[]) : []);
    const dados: DadosBackup = {
      alimentos: await ler('alimentos'),
      registros: await ler('registros'),
      agua: await ler('agua'),
      metas: await ler('metas'),
      salvas: await ler('salvas'),
      pesos: await ler('pesos'),
      aprendizado: await ler('aprendizado'),
      medidasAprendidas: await ler('medidasAprendidas'),
      config: tabelas.has('config') ? ((await legado.table('config').get('config')) ?? null) : null,
    };
    return {
      arquivo: await montarBackup(dados, versaoApp),
      versao: legado.verno,
      temDados: dados.registros.length > 0 || dados.alimentos.length > 0,
    };
  } finally {
    legado.close();
  }
}

export async function abrirBancoComSeguranca(db: BancoDieta, versaoApp: string, hoje: DataLocal): Promise<ResultadoAbertura> {
  let legado: Awaited<ReturnType<typeof lerLegado>> = null;
  try {
    legado = await lerLegado(db.name, versaoApp);
  } catch {
    legado = null;
  }
  if (legado && legado.versao > db.verno) {
    return { ok: false, erro: 'Seus dados são de uma versão mais nova do app. Atualize o app e abra de novo.', dadosLegados: legado.arquivo };
  }
  try {
    await db.open();
  } catch (e) {
    const versaoNova = e instanceof Error && /version/i.test(`${e.name} ${e.message}`);
    return {
      ok: false,
      erro: versaoNova ? 'Seus dados são de uma versão mais nova do app. Atualize o app e abra de novo.' : 'Não consegui abrir o banco de dados deste app.',
      dadosLegados: legado?.arquivo ?? null,
    };
  }
  try {
    if (legado && legado.versao < db.verno && legado.temDados) await guardarCopia(db, legado.arquivo, 'antes-migrar', hoje);
    if (!(await db.meta.get('criadoEm'))) await db.meta.put({ chave: 'criadoEm', valor: new Date().toISOString() });
    await limparCopias(db);
  } catch {
    /* os dados já estão abertos e seguros */
  }
  return { ok: true };
}
