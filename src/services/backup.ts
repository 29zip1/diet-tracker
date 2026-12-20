// Backup em arquivo, validação e restauração (mesmo modelo do app de hábitos).
// Regras: validar TUDO antes de mexer em qualquer coisa; restaurar numa única
// transação (ou tudo, ou nada).
import type { BancoDieta } from '../database/db';
import type {
  Agua,
  Alimento,
  Aprendizado,
  ConfigApp,
  MedidaAprendida,
  Meta,
  Peso,
  RefeicaoSalva,
  Registro,
} from '../types';
import { CONFIG_PADRAO } from '../types';
import { ehDataValida, formatarData, formatarHorario } from './datas';

export const FORMATO_BACKUP = 'diet-tracker-backup';
export const VERSAO_BACKUP = 1;

export interface DadosBackup {
  alimentos: Alimento[];
  registros: Registro[];
  agua: Agua[];
  metas: Meta[];
  salvas: RefeicaoSalva[];
  pesos: Peso[];
  aprendizado: Aprendizado[];
  medidasAprendidas: MedidaAprendida[];
  config: ConfigApp | null;
}

type Contagens = Record<Exclude<keyof DadosBackup, 'config'>, number>;

export interface ArquivoBackup {
  formato: typeof FORMATO_BACKUP;
  versaoBackup: number;
  versaoApp: string;
  criadoEm: string;
  contagens: Contagens;
  /** "sha256:..." do texto compacto de `dados`. Recusa arquivo cortado ou alterado. */
  integridade: string;
  dados: DadosBackup;
}

export interface ResumoBackup {
  criadoEm: string;
  versaoApp: string;
  registros: number;
  alimentos: number;
  metas: number;
  pesos: number;
  periodo: { de: string; ate: string } | null;
}

export type ResultadoValidacao = { ok: true; arquivo: ArquivoBackup; resumo: ResumoBackup } | { ok: false; erro: string };

const LISTAS = ['alimentos', 'registros', 'agua', 'metas', 'salvas', 'pesos', 'aprendizado', 'medidasAprendidas'] as const;

export async function calcularIntegridade(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
    return 'sha256:' + Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'fnv1a:' + h.toString(16).padStart(8, '0');
}

export async function lerDadosDoBanco(db: BancoDieta): Promise<DadosBackup> {
  const [alimentos, registros, agua, metas, salvas, pesos, aprendizado, medidasAprendidas, config] = await Promise.all([
    db.alimentos.toArray(),
    db.registros.toArray(),
    db.agua.toArray(),
    db.metas.toArray(),
    db.salvas.toArray(),
    db.pesos.toArray(),
    db.aprendizado.toArray(),
    db.medidasAprendidas.toArray(),
    db.config.get('config'),
  ]);
  return { alimentos, registros, agua, metas, salvas, pesos, aprendizado, medidasAprendidas, config: config ?? null };
}

export async function montarBackup(dados: DadosBackup, versaoApp: string, agora: Date = new Date()): Promise<ArquivoBackup> {
  const contagens = Object.fromEntries(LISTAS.map((k) => [k, dados[k].length])) as Contagens;
  return {
    formato: FORMATO_BACKUP,
    versaoBackup: VERSAO_BACKUP,
    versaoApp,
    criadoEm: agora.toISOString(),
    contagens,
    integridade: await calcularIntegridade(JSON.stringify(dados)),
    dados,
  };
}

export async function gerarBackup(db: BancoDieta, versaoApp: string, agora = new Date()) {
  return montarBackup(await lerDadosDoBanco(db), versaoApp, agora);
}

export function serializarBackup(arquivo: ArquivoBackup): string {
  return JSON.stringify(arquivo, null, 1);
}

/** diet-tracker-backup-2026-12-20-1925.json */
export function nomeArquivoBackup(agora: Date = new Date(), extensao = 'json', prefixo = 'diet-tracker-backup'): string {
  return `${prefixo}-${formatarData(agora)}-${formatarHorario(agora).replace(':', '')}.${extensao}`;
}

// ---------- validar ----------

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const ehTexto = (v: unknown): v is string => typeof v === 'string';
const ehNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const ehData = (v: unknown): v is string => ehTexto(v) && ehDataValida(v);
const ehIso = (v: unknown): v is string => ehTexto(v) && !Number.isNaN(Date.parse(v));

function macrosOk(m: unknown): boolean {
  return ehObjeto(m) && ehNumero(m.kcal) && ehNumero(m.prot) && ehNumero(m.carb) && ehNumero(m.gord);
}

function refOk(r: unknown): boolean {
  if (!ehObjeto(r)) return false;
  if (r.tipo === 'tbca') return ehTexto(r.codigo);
  if (r.tipo === 'meu') return ehTexto(r.id);
  return r.tipo === 'rapido';
}

const VALIDADORES: Record<(typeof LISTAS)[number], (x: unknown) => string | null> = {
  alimentos: (a) => {
    if (!ehObjeto(a) || !ehTexto(a.id) || !a.id) return 'sem id';
    if (!ehTexto(a.nome) || !a.nome.trim()) return 'sem nome';
    if (a.tipo !== 'alimento' && a.tipo !== 'receita') return 'tipo inválido';
    if (!macrosOk(a.por100)) return 'valores inválidos';
    if (!Array.isArray(a.apelidos) || !Array.isArray(a.medidas)) return 'apelidos ou medidas inválidos';
    return null;
  },
  registros: (r) => {
    if (!ehObjeto(r) || !ehTexto(r.id) || !r.id) return 'sem id';
    if (!ehData(r.data)) return 'data inválida';
    if (!['cafe', 'almoco', 'jantar', 'lanches'].includes(r.refeicao as string)) return 'refeição inválida';
    if (!ehTexto(r.nome)) return 'sem nome';
    if (!macrosOk(r.macros)) return 'valores inválidos';
    if (!refOk(r.ref)) return 'origem inválida';
    return null;
  },
  agua: (a) => (!ehObjeto(a) || !ehTexto(a.id) || !ehData(a.data) || !ehNumero(a.ml) ? 'registro de água inválido' : null),
  metas: (m) => {
    if (!ehObjeto(m) || !ehTexto(m.id) || !ehData(m.vigenteDesde)) return 'meta sem data';
    if (!ehNumero(m.kcal) || m.kcal <= 0) return 'calorias inválidas';
    if (m.modo !== 'pct' && m.modo !== 'g') return 'modo inválido';
    return null;
  },
  salvas: (s) => (!ehObjeto(s) || !ehTexto(s.id) || !ehTexto(s.nome) || !Array.isArray(s.itens) ? 'refeição salva inválida' : null),
  pesos: (p) => (!ehObjeto(p) || !ehTexto(p.id) || !ehData(p.data) || !ehNumero(p.kg) ? 'peso inválido' : null),
  aprendizado: (a) => (!ehObjeto(a) || !ehTexto(a.chave) || !refOk(a.ref) ? 'aprendizado inválido' : null),
  medidasAprendidas: (m) => (!ehObjeto(m) || !ehTexto(m.chave) || !ehNumero(m.gramas) ? 'medida inválida' : null),
};

export async function validarBackup(texto: string): Promise<ResultadoValidacao> {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { ok: false, erro: 'Este arquivo não é um backup do Diet Tracker (não foi possível ler o conteúdo).' };
  }
  if (!ehObjeto(bruto) || bruto.formato !== FORMATO_BACKUP) return { ok: false, erro: 'Este arquivo não é um backup do Diet Tracker.' };
  if (!ehNumero(bruto.versaoBackup)) return { ok: false, erro: 'O arquivo não informa a versão do backup.' };
  if (bruto.versaoBackup > VERSAO_BACKUP) {
    return { ok: false, erro: 'Este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.' };
  }
  if (!ehObjeto(bruto.dados) || !ehObjeto(bruto.contagens) || !ehTexto(bruto.integridade) || !ehIso(bruto.criadoEm)) {
    return { ok: false, erro: 'O arquivo está incompleto ou danificado.' };
  }
  const d = bruto.dados;
  for (const nome of LISTAS) {
    const lista = d[nome];
    if (!Array.isArray(lista)) return { ok: false, erro: `O arquivo está danificado: falta a lista de ${nome}.` };
    for (let i = 0; i < lista.length; i++) {
      const erro = VALIDADORES[nome](lista[i]);
      if (erro) return { ok: false, erro: `O arquivo está danificado: ${nome}, item ${i + 1}: ${erro}.` };
    }
    if (bruto.contagens[nome] !== lista.length) {
      return { ok: false, erro: 'O arquivo parece incompleto: as quantidades não batem com o conteúdo.' };
    }
  }
  const dados: DadosBackup = {
    alimentos: d.alimentos as Alimento[],
    registros: d.registros as Registro[],
    agua: d.agua as Agua[],
    metas: d.metas as Meta[],
    salvas: d.salvas as RefeicaoSalva[],
    pesos: d.pesos as Peso[],
    aprendizado: d.aprendizado as Aprendizado[],
    medidasAprendidas: d.medidasAprendidas as MedidaAprendida[],
    config: (d.config ?? null) as ConfigApp | null,
  };
  if (bruto.integridade.startsWith('sha256:') && !globalThis.crypto?.subtle) {
    return { ok: false, erro: 'Este aparelho não consegue verificar o arquivo agora. Tente abrir o app pelo ícone.' };
  }
  if (!bruto.integridade.startsWith('sha256:') && !bruto.integridade.startsWith('fnv1a:')) {
    return { ok: false, erro: 'O arquivo não tem a verificação de integridade esperada.' };
  }
  const esperado = await calcularIntegridade(JSON.stringify(dados));
  if (esperado !== bruto.integridade) {
    return { ok: false, erro: 'O arquivo foi alterado ou está danificado (a verificação de integridade falhou).' };
  }
  for (const nome of LISTAS) {
    const chaves = (dados[nome] as { id?: string; chave?: string }[]).map((x) => x.id ?? x.chave);
    if (new Set(chaves).size !== chaves.length) return { ok: false, erro: 'O arquivo tem itens repetidos.' };
  }
  const arquivo: ArquivoBackup = {
    formato: FORMATO_BACKUP,
    versaoBackup: bruto.versaoBackup,
    versaoApp: ehTexto(bruto.versaoApp) ? bruto.versaoApp : 'desconhecida',
    criadoEm: bruto.criadoEm,
    contagens: bruto.contagens as unknown as Contagens,
    integridade: bruto.integridade,
    dados,
  };
  return { ok: true, arquivo, resumo: resumirBackup(arquivo) };
}

export function resumirBackup(arquivo: ArquivoBackup): ResumoBackup {
  const datas = [...arquivo.dados.registros.map((r) => r.data), ...arquivo.dados.pesos.map((p) => p.data)].sort();
  return {
    criadoEm: arquivo.criadoEm,
    versaoApp: arquivo.versaoApp,
    registros: arquivo.dados.registros.length,
    alimentos: arquivo.dados.alimentos.length,
    metas: arquivo.dados.metas.length,
    pesos: arquivo.dados.pesos.length,
    periodo: datas.length > 0 ? { de: datas[0], ate: datas[datas.length - 1] } : null,
  };
}

/** Substitui TUDO pelo conteúdo do backup, numa transação só. */
export async function aplicarBackup(db: BancoDieta, arquivo: ArquivoBackup): Promise<void> {
  const { dados } = arquivo;
  const tabelas = [db.alimentos, db.registros, db.agua, db.metas, db.salvas, db.pesos, db.aprendizado, db.medidasAprendidas, db.config];
  await db.transaction('rw', tabelas, async () => {
    await Promise.all(tabelas.map((t) => t.clear()));
    await db.alimentos.bulkAdd(dados.alimentos);
    await db.registros.bulkAdd(dados.registros);
    await db.agua.bulkAdd(dados.agua);
    await db.metas.bulkAdd(dados.metas);
    await db.salvas.bulkAdd(dados.salvas);
    await db.pesos.bulkAdd(dados.pesos);
    await db.aprendizado.bulkAdd(dados.aprendizado);
    await db.medidasAprendidas.bulkAdd(dados.medidasAprendidas);
    await db.config.put({ ...CONFIG_PADRAO, ...(dados.config ?? {}), id: 'config', ultimoBackup: arquivo.criadoEm, primeiroUsoFeito: true });
  });
}

/** Planilha simples dos registros, para levar à nutricionista. */
export function gerarCsv(registros: Registro[]): string {
  const nomesRef: Record<string, string> = { cafe: 'Café da manhã', almoco: 'Almoço', jantar: 'Jantar', lanches: 'Lanches/Outros' };
  const linhas = [['Data', 'Refeição', 'Alimento', 'Quantidade', 'Gramas', 'kcal', 'Proteína (g)', 'Carboidrato (g)', 'Gordura (g)']];
  const f = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
  const ordem = { cafe: 0, almoco: 1, lanches: 2, jantar: 3 } as Record<string, number>;
  for (const r of [...registros].sort((a, b) => (a.data === b.data ? ordem[a.refeicao] - ordem[b.refeicao] || a.ordem - b.ordem : a.data < b.data ? -1 : 1))) {
    linhas.push([
      r.data.split('-').reverse().join('/'),
      nomesRef[r.refeicao],
      r.nome,
      r.quantidadeTexto,
      r.gramas === null ? '' : f(r.gramas),
      f(r.macros.kcal),
      f(r.macros.prot),
      f(r.macros.carb),
      f(r.macros.gord),
    ]);
  }
  return '\uFEFF' + linhas.map((l) => l.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\n');
}
