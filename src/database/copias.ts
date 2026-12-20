// Cópias automáticas internas. Ficam no iPhone, junto com os dados: protegem de
// erros seus e do app, NÃO de o iPhone apagar tudo (para isso existe o backup em
// arquivo). Só CÓPIAS são descartadas aqui; registros e alimentos nunca.
import type { Copia, DataLocal, MotivoCopia } from '../types';
import { lerDadosDoBanco, montarBackup, serializarBackup, type ArquivoBackup } from '../services/backup';
import type { BancoDieta } from './db';

export const MAXIMO_DE_COPIAS_DIARIAS = 14;
export const DIAS_DE_PROTECAO = 30;

export const ROTULO_MOTIVO: Record<MotivoCopia, string> = {
  diaria: 'Cópia diária',
  'antes-restaurar': 'Antes de restaurar',
  'antes-atualizar': 'Antes de atualizar o app',
  'antes-migrar': 'Antes de migrar o banco',
};

export async function bancoTemDados(db: BancoDieta): Promise<boolean> {
  return (await db.registros.count()) > 0 || (await db.alimentos.count()) > 0 || (await db.pesos.count()) > 0;
}

export async function guardarCopia(db: BancoDieta, arquivo: ArquivoBackup, motivo: MotivoCopia, hoje: DataLocal, agora = new Date()): Promise<Copia> {
  const copia: Copia = {
    id: crypto.randomUUID(),
    criadaEm: agora.toISOString(),
    data: hoje,
    motivo,
    registros: arquivo.contagens.registros,
    alimentos: arquivo.contagens.alimentos,
    integridade: arquivo.integridade,
    conteudo: serializarBackup(arquivo),
    protegidaAte: motivo === 'diaria' ? undefined : new Date(agora.getTime() + DIAS_DE_PROTECAO * 86400000).toISOString(),
  };
  await db.copias.add(copia);
  return copia;
}

export async function criarCopiaDeSeguranca(
  db: BancoDieta,
  motivo: Exclude<MotivoCopia, 'diaria'>,
  versaoApp: string,
  hoje: DataLocal,
  agora = new Date(),
): Promise<Copia | null> {
  if (!(await bancoTemDados(db))) return null;
  const arquivo = await montarBackup(await lerDadosDoBanco(db), versaoApp, agora);
  return guardarCopia(db, arquivo, motivo, hoje, agora);
}

/** Na primeira abertura do dia, se os dados mudaram desde a última cópia. Mantém as 14 últimas. */
export async function criarCopiaDiaria(db: BancoDieta, versaoApp: string, hoje: DataLocal, agora = new Date()): Promise<Copia | null> {
  if (!(await bancoTemDados(db))) return null;
  const jaTemHoje = await db.copias.where('motivo').equals('diaria').filter((c) => c.data === hoje).count();
  if (jaTemHoje > 0) return null;
  const arquivo = await montarBackup(await lerDadosDoBanco(db), versaoApp, agora);
  const ultima = (await db.copias.orderBy('criadaEm').reverse().first()) ?? null;
  if (ultima && ultima.integridade === arquivo.integridade) return null;
  const copia = await guardarCopia(db, arquivo, 'diaria', hoje, agora);
  await limparCopias(db, agora);
  return copia;
}

export async function criarCopiaDiariaSegura(db: BancoDieta, versaoApp: string, hoje: DataLocal): Promise<void> {
  try {
    await criarCopiaDiaria(db, versaoApp, hoje);
  } catch {
    /* falha de cópia nunca atrapalha o uso */
  }
}

export async function limparCopias(db: BancoDieta, agora = new Date()): Promise<number> {
  const diarias = await db.copias.where('motivo').equals('diaria').toArray();
  diarias.sort((a, b) => (a.criadaEm < b.criadaEm ? 1 : -1));
  const sobra = diarias.slice(MAXIMO_DE_COPIAS_DIARIAS).map((c) => c.id);
  const iso = agora.toISOString();
  const vencidas = (await db.copias.filter((c) => c.motivo !== 'diaria' && !!c.protegidaAte && c.protegidaAte < iso).toArray()).map((c) => c.id);
  const apagar = [...sobra, ...vencidas];
  await db.copias.bulkDelete(apagar);
  return apagar.length;
}

export async function listarCopias(db: BancoDieta): Promise<Copia[]> {
  const todas = await db.copias.toArray();
  return todas.sort((a, b) => (a.criadaEm < b.criadaEm ? 1 : -1));
}
