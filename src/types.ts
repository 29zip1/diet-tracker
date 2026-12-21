// Tipos do Diet Tracker. Datas do dia são texto "AAAA-MM-DD" no fuso do aparelho.
export type DataLocal = string;

export type Refeicao = 'cafe' | 'almoco' | 'jantar' | 'lanches';
export const REFEICOES: Refeicao[] = ['cafe', 'almoco', 'jantar', 'lanches'];
export const NOME_REFEICAO: Record<Refeicao, string> = {
  cafe: 'Café da manhã',
  almoco: 'Almoço',
  jantar: 'Jantar',
  lanches: 'Lanches/Outros',
};

export interface Macros {
  kcal: number;
  prot: number;
  carb: number;
  gord: number;
}

export const MACROS_ZERO: Macros = { kcal: 0, prot: 0, carb: 0, gord: 0 };

/** "no café da manhã", "no almoço", "em lanches/outros". */
export const NA_REFEICAO: Record<Refeicao, string> = {
  cafe: 'no café da manhã',
  almoco: 'no almoço',
  jantar: 'no jantar',
  lanches: 'em lanches/outros',
};

/** Medida caseira: "1 colher de sopa" = 15 g. */
export interface Medida {
  nome: string;
  gramas: number;
  /** Volume da medida, quando ela é de líquido (ex.: copo de 200 ml). */
  ml?: number;
}

/** De onde vem um alimento usado num registro. */
export type RefAlimento =
  | { tipo: 'tbca'; codigo: string }
  | { tipo: 'meu'; id: string }
  | { tipo: 'rapido' };

export type FonteAlimento = 'rotulo' | 'tbca' | 'taco' | 'off' | 'manual' | 'receita';

export const NOME_FONTE: Record<FonteAlimento, string> = {
  rotulo: 'Rótulo',
  tbca: 'TBCA',
  taco: 'TACO',
  off: 'Open Food Facts',
  manual: 'Digitado',
  receita: 'Receita',
};

export interface Ingrediente {
  ref: RefAlimento;
  nome: string;
  gramas: number;
  /** Valores por 100 g do ingrediente no momento em que a receita foi salva. */
  por100: Macros;
}

/** "Meus alimentos": alimentos cadastrados por você e receitas caseiras. */
export interface Alimento {
  id: string;
  tipo: 'alimento' | 'receita';
  nome: string;
  marca?: string;
  fonte: FonteAlimento;
  /** Os valores são por 100 g ou por 100 ml. */
  base: 'g' | 'ml';
  por100: Macros;
  fibra?: number;
  /** Outros valores do rótulo por 100 g/ml: açúcares, saturada, trans, sódio (mg). */
  extras?: {
    acucares?: number;
    acucaresAdic?: number;
    saturada?: number;
    trans?: number;
    fibra?: number;
    sodio?: number;
  };
  /** Porção indicada na embalagem, em gramas (vira a medida "1 porção"). */
  porcaoGramas?: number;
  apelidos: string[];
  medidas: Medida[];
  favorito: boolean;
  codigoBarras?: string;
  /** Para receitas: ingredientes crus e peso final da panela pronta. */
  ingredientes?: Ingrediente[];
  pesoFinal?: number;
  criadoEm: string;
  editadoEm: string;
}

export interface Registro {
  id: string;
  data: DataLocal;
  refeicao: Refeicao;
  ordem: number;
  nome: string;
  /** Marca ou fonte, em letras pequenas. */
  detalhe?: string;
  /** Como a quantidade aparece: "120 g", "2 colheres de sopa cheias (50 g)". */
  quantidadeTexto: string;
  /** Peso em gramas (ou ml), quando se sabe. Adicionar rápido não tem peso. */
  gramas: number | null;
  macros: Macros;
  /** Valores por 100 g do alimento, para recalcular quando a quantidade muda. */
  por100?: Macros;
  ref: RefAlimento;
  criadoEm: string;
  editadoEm: string;
}

export interface Agua {
  id: string;
  data: DataLocal;
  ml: number;
  criadoEm: string;
}

/** Meta da nutricionista. Vale a partir de `vigenteDesde` até a próxima meta. */
export interface Meta {
  id: string;
  vigenteDesde: DataLocal;
  kcal: number;
  /** Como os macros foram digitados: em porcentagem das calorias ou em gramas. */
  modo: 'pct' | 'g';
  protPct: number;
  carbPct: number;
  gordPct: number;
  protG: number;
  carbG: number;
  gordG: number;
  aguaMl: number;
  criadoEm: string;
  editadoEm: string;
}

export interface ItemSalvo {
  nome: string;
  detalhe?: string;
  quantidadeTexto: string;
  gramas: number | null;
  macros: Macros;
  por100?: Macros;
  ref: RefAlimento;
}

export interface RefeicaoSalva {
  id: string;
  nome: string;
  itens: ItemSalvo[];
  criadoEm: string;
  editadoEm: string;
}

export interface Peso {
  id: string;
  data: DataLocal;
  kg: number;
  local: 'casa' | 'consulta';
  criadoEm: string;
  editadoEm: string;
}

/** O que o app aprendeu com suas escolhas: "leite da camponesa" → este alimento. */
export interface Aprendizado {
  chave: string;
  ref: RefAlimento;
  nome: string;
  usos: number;
  ultimaGramas?: number;
  atualizadoEm: string;
}

/** Peso que você informou para uma medida de um alimento que não a tinha. */
export interface MedidaAprendida {
  /** "tbca:BRC0002A|fatia" */
  chave: string;
  gramas: number;
  atualizadoEm: string;
}

export interface Lembrete {
  id: string;
  rotulo: string;
  hora: string; // "HH:MM"
}

export interface ConfigApp {
  id: 'config';
  ultimoBackup?: string;
  avisoBackupDias: number;
  avisoBackupFixo: boolean;
  /** Hora em que o dia começa (0 a 5). Uma ceia à 0h30 conta no dia anterior. */
  inicioDoDiaHora: number;
  /** Verde até X% acima ou abaixo da meta; amarelo até Y%; vermelho além. */
  margemVerde: number;
  margemAmarela: number;
  aguaBotoes: number[];
  lembretes: Lembrete[];
  primeiroUsoFeito: boolean;
  /** Nomes que você deu aos alimentos da tabela (código → nome). */
  nomes?: Record<string, string>;
  /** Código de barras sem cadastro → alimento genérico que você usou no lugar. */
  codigosGenericos?: Record<string, { codigo: string; nome: string }>;
}

export const CONFIG_PADRAO: ConfigApp = {
  id: 'config',
  avisoBackupDias: 7,
  avisoBackupFixo: false,
  inicioDoDiaHora: 0,
  margemVerde: 5,
  margemAmarela: 10,
  aguaBotoes: [200, 250, 500],
  lembretes: [
    { id: 'l-cafe', rotulo: 'Registrar o café da manhã', hora: '09:00' },
    { id: 'l-almoco', rotulo: 'Registrar o almoço', hora: '13:30' },
    { id: 'l-lanche', rotulo: 'Registrar os lanches', hora: '17:00' },
    { id: 'l-jantar', rotulo: 'Registrar o jantar', hora: '21:00' },
  ],
  primeiroUsoFeito: false,
};

export interface MetaBanco {
  chave: string;
  valor: unknown;
}

export type MotivoCopia = 'diaria' | 'antes-restaurar' | 'antes-atualizar' | 'antes-migrar';

export interface Copia {
  id: string;
  criadaEm: string;
  data: DataLocal;
  motivo: MotivoCopia;
  registros: number;
  alimentos: number;
  integridade: string;
  conteudo: string;
  protegidaAte?: string;
}
