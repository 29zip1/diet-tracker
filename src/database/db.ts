import Dexie, { type EntityTable } from 'dexie';
import type {
  Agua,
  Alimento,
  Aprendizado,
  ConfigApp,
  Copia,
  MedidaAprendida,
  Meta,
  MetaBanco,
  Peso,
  RefeicaoSalva,
  Registro,
} from '../types';

/**
 * Banco do Diet Tracker, com nome próprio ("diet-tracker"), separado do app de
 * hábitos. Regra: versões novas só ACRESCENTAM tabelas ou campos; nunca apagam.
 */
export class BancoDieta extends Dexie {
  alimentos!: EntityTable<Alimento, 'id'>;
  registros!: EntityTable<Registro, 'id'>;
  agua!: EntityTable<Agua, 'id'>;
  metas!: EntityTable<Meta, 'id'>;
  salvas!: EntityTable<RefeicaoSalva, 'id'>;
  pesos!: EntityTable<Peso, 'id'>;
  aprendizado!: EntityTable<Aprendizado, 'chave'>;
  medidasAprendidas!: EntityTable<MedidaAprendida, 'chave'>;
  config!: EntityTable<ConfigApp, 'id'>;
  meta!: EntityTable<MetaBanco, 'chave'>;
  copias!: EntityTable<Copia, 'id'>;

  constructor(nome = 'diet-tracker') {
    super(nome);
    this.version(1).stores({
      alimentos: 'id, tipo, nome, codigoBarras, editadoEm',
      registros: 'id, data, [data+refeicao], criadoEm',
      agua: 'id, data',
      metas: 'id, vigenteDesde',
      salvas: 'id, nome',
      pesos: 'id, data',
      aprendizado: 'chave, atualizadoEm',
      medidasAprendidas: 'chave',
      config: 'id',
      meta: 'chave',
      copias: 'id, criadaEm, motivo',
    });
  }
}

export const db = new BancoDieta();
