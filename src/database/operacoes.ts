// Todas as gravações do app passam por aqui.
import type {
  Agua,
  Alimento,
  ConfigApp,
  DataLocal,
  ItemSalvo,
  Macros,
  Meta,
  Peso,
  RefAlimento,
  Refeicao,
  RefeicaoSalva,
  Registro,
} from '../types';
import { CONFIG_PADRAO } from '../types';
import { chaveDeTexto } from '../services/texto';
import type { ProdutoOff } from '../services/off';
import { db } from './db';

export const novoId = () => crypto.randomUUID();
const agora = () => new Date().toISOString();

// ---------- configurações ----------

export async function lerConfig(): Promise<ConfigApp> {
  const c = await db.config.get('config');
  return { ...CONFIG_PADRAO, ...(c ?? {}), id: 'config' };
}

export async function salvarConfig(parcial: Partial<ConfigApp>): Promise<void> {
  const atual = await lerConfig();
  await db.config.put({ ...atual, ...parcial, id: 'config' });
}

// ---------- metas ----------

export async function listarMetas(): Promise<Meta[]> {
  return (await db.metas.toArray()).sort((a, b) => (a.vigenteDesde < b.vigenteDesde ? 1 : -1));
}

export async function salvarMeta(m: Omit<Meta, 'id' | 'criadoEm' | 'editadoEm'> & { id?: string }): Promise<string> {
  const id = m.id ?? novoId();
  const existente = m.id ? await db.metas.get(m.id) : undefined;
  // Duas metas na mesma data: a nova substitui a antiga daquele dia.
  const mesmaData = await db.metas.where('vigenteDesde').equals(m.vigenteDesde).toArray();
  await db.transaction('rw', db.metas, async () => {
    for (const x of mesmaData) if (x.id !== id) await db.metas.delete(x.id);
    await db.metas.put({ ...m, id, criadoEm: existente?.criadoEm ?? agora(), editadoEm: agora() } as Meta);
  });
  return id;
}

export async function excluirMeta(id: string): Promise<boolean> {
  if ((await db.metas.count()) <= 1) return false;
  await db.metas.delete(id);
  return true;
}

// ---------- registros ----------

export interface NovoRegistro {
  nome: string;
  detalhe?: string;
  quantidadeTexto: string;
  gramas: number | null;
  macros: Macros;
  por100?: Macros;
  ref: RefAlimento;
}

export async function adicionarRegistros(data: DataLocal, refeicao: Refeicao, itens: NovoRegistro[]): Promise<string[]> {
  const ultimos = await db.registros.where('[data+refeicao]').equals([data, refeicao]).toArray();
  let ordem = ultimos.reduce((m, r) => Math.max(m, r.ordem), 0);
  const ids: string[] = [];
  const registros: Registro[] = itens.map((i) => {
    const id = novoId();
    ids.push(id);
    ordem += 1;
    return { ...i, id, data, refeicao, ordem, criadoEm: agora(), editadoEm: agora() };
  });
  await db.registros.bulkAdd(registros);
  return ids;
}

export async function editarRegistro(id: string, parcial: Partial<Registro>): Promise<void> {
  await db.registros.update(id, { ...parcial, editadoEm: agora() });
}

export async function excluirRegistro(id: string): Promise<Registro | undefined> {
  const r = await db.registros.get(id);
  if (r) await db.registros.delete(id);
  return r;
}

export async function restaurarRegistros(lista: Registro[]): Promise<void> {
  await db.registros.bulkPut(lista);
}

export async function registrosDoDia(data: DataLocal): Promise<Registro[]> {
  return (await db.registros.where('data').equals(data).toArray()).sort((a, b) => a.ordem - b.ordem);
}

export async function registrosEntre(de: DataLocal, ate: DataLocal): Promise<Registro[]> {
  return db.registros.where('data').between(de, ate, true, true).toArray();
}

export function paraItemSalvo(r: Registro | ItemSalvo): ItemSalvo {
  return {
    nome: r.nome,
    detalhe: r.detalhe,
    quantidadeTexto: r.quantidadeTexto,
    gramas: r.gramas,
    macros: r.macros,
    por100: r.por100,
    ref: r.ref,
  };
}

// ---------- água ----------

export async function aguaDoDia(data: DataLocal): Promise<number> {
  const lista = await db.agua.where('data').equals(data).toArray();
  return Math.max(0, lista.reduce((s, a) => s + a.ml, 0));
}

export async function adicionarAgua(data: DataLocal, ml: number): Promise<void> {
  let valor = ml;
  if (ml < 0) {
    const total = await aguaDoDia(data);
    valor = -Math.min(total, -ml);
    if (valor === 0) return;
  }
  const a: Agua = { id: novoId(), data, ml: valor, criadoEm: agora() };
  await db.agua.add(a);
}

// ---------- meus alimentos e receitas ----------

export async function salvarAlimento(a: Omit<Alimento, 'id' | 'criadoEm' | 'editadoEm'> & { id?: string }): Promise<string> {
  const id = a.id ?? novoId();
  const existente = a.id ? await db.alimentos.get(a.id) : undefined;
  await db.alimentos.put({ ...a, id, criadoEm: existente?.criadoEm ?? agora(), editadoEm: agora() } as Alimento);
  return id;
}

export async function excluirAlimento(id: string): Promise<Alimento | undefined> {
  const a = await db.alimentos.get(id);
  if (a) await db.alimentos.delete(id);
  return a;
}

/** Dá outro nome a um alimento: da tabela (guardado nos ajustes) ou seu (muda o cadastro). */
export async function renomearAlimento(ref: RefAlimento, nome: string): Promise<void> {
  if (ref.tipo === 'tbca') {
    const c = await lerConfig();
    await salvarConfig({ nomes: { ...(c.nomes ?? {}), [ref.codigo]: nome } });
  } else if (ref.tipo === 'meu') {
    await db.alimentos.update(ref.id, { nome, editadoEm: agora() });
  }
}

/** Guarda um produto de marca escolhido na internet em Meus alimentos (ou devolve o que já existe). */
export async function salvarProdutoDeMarca(p: ProdutoOff): Promise<Alimento> {
  if (p.codigo) {
    const ja = await alimentoPorCodigoDeBarras(p.codigo);
    if (ja) return ja;
  }
  const medidas = p.porcaoGramas ? [{ nome: '1 porção da embalagem', gramas: p.porcaoGramas }] : [];
  const id = await salvarAlimento({
    tipo: 'alimento',
    nome: p.nome,
    marca: p.marca,
    fonte: 'off',
    base: p.base,
    por100: p.por100,
    fibra: p.fibra,
    extras: p.extras,
    porcaoGramas: p.porcaoGramas,
    apelidos: [],
    medidas,
    favorito: false,
    codigoBarras: p.codigo || undefined,
  });
  return (await db.alimentos.get(id))!;
}

export async function alimentoPorCodigoDeBarras(codigo: string): Promise<Alimento | undefined> {
  const limpo = codigo.replace(/\D/g, '');
  if (!limpo) return undefined;
  return db.alimentos.where('codigoBarras').equals(limpo).first();
}

// ---------- refeições salvas ----------

export async function salvarRefeicao(nome: string, itens: ItemSalvo[], id?: string): Promise<string> {
  const novo = id ?? novoId();
  const existente = id ? await db.salvas.get(id) : undefined;
  const r: RefeicaoSalva = { id: novo, nome: nome.trim(), itens, criadoEm: existente?.criadoEm ?? agora(), editadoEm: agora() };
  await db.salvas.put(r);
  return novo;
}

export async function excluirRefeicaoSalva(id: string): Promise<void> {
  await db.salvas.delete(id);
}

// ---------- peso ----------

export async function salvarPeso(p: Omit<Peso, 'id' | 'criadoEm' | 'editadoEm'> & { id?: string }): Promise<string> {
  const id = p.id ?? novoId();
  const existente = p.id ? await db.pesos.get(p.id) : undefined;
  await db.pesos.put({ ...p, id, criadoEm: existente?.criadoEm ?? agora(), editadoEm: agora() } as Peso);
  return id;
}

export async function excluirPeso(id: string): Promise<void> {
  await db.pesos.delete(id);
}

// ---------- aprendizado ----------

/** Guarda que, quando você fala `texto`, quer dizer este alimento. */
export async function aprender(texto: string, ref: RefAlimento, nome: string, gramas: number | null): Promise<void> {
  if (ref.tipo === 'rapido') return;
  const chave = chaveDeTexto(texto);
  if (!chave) return;
  const atual = await db.aprendizado.get(chave);
  await db.aprendizado.put({
    chave,
    ref,
    nome,
    usos: (atual && JSON.stringify(atual.ref) === JSON.stringify(ref) ? atual.usos : 0) + 1,
    ultimaGramas: gramas ?? atual?.ultimaGramas,
    atualizadoEm: agora(),
  });
}

export async function esquecerAprendizado(chave: string): Promise<void> {
  await db.aprendizado.delete(chave);
}

export async function guardarMedidaAprendida(chave: string, gramas: number): Promise<void> {
  await db.medidasAprendidas.put({ chave, gramas, atualizadoEm: agora() });
}
