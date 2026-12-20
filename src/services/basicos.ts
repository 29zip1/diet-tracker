import { chaveDeTexto } from './texto';

// Alimentos do dia a dia e o item da TBCA que o app escolhe para cada um quando
// você fala só o nome comum. Quando há duas formas muito diferentes (soja seca ou
// hidratada), o app pergunta qual foi.
//
// A chave é o nome falado já normalizado (sem acento, singular, sem "de/da/com").

export interface Basico {
  codigos: string[];
  /** Rótulos curtos das opções, na mesma ordem dos códigos, quando o app precisa perguntar. */
  rotulos?: string[];
}

const B = (...codigos: string[]): Basico => ({ codigos });
const PERGUNTA = (pares: [string, string][]): Basico => ({
  codigos: pares.map((p) => p[0]),
  rotulos: pares.map((p) => p[1]),
});

const LISTA: Record<string, Basico> = {
  // bebidas
  cafe: B('BRC0007H'),
  'cafe preto': B('BRC0007H'),
  'cafe sem_acucar': B('BRC0007H'),
  'cafe coado': B('BRC0007H'),
  cafezinho: B('BRC0007H'),
  'cafe acucar': B('BRC0042H'),
  'cafe adocado': B('BRC0042H'),
  // pães
  pao: B('BRC0002A'),
  'pao frances': B('BRC0002A'),
  'pao sal': B('BRC0002A'),
  cacetinho: B('BRC0002A'),
  'pao carioquinha': B('BRC0002A'),
  carioquinha: B('BRC0002A'),
  'pao integral': B('BRC0149A'),
  'pao forma': B('BRC0153A', 'BRC0033N'),
  torrada: B('BRC0173A'),
  tapioca: B('BRC0906B'),
  cuscuz: B('BRC0409A'),
  'cuscuz milho': B('BRC0409A'),
  'pao queijo': B('BRC0123B'),
  // leite e derivados
  leite: B('BRC0044G'),
  'leite integral': B('BRC0044G'),
  'leite desnatado': B('BRC0036G'),
  'leite semidesnatado': B('BRC0046G'),
  'leite po': PERGUNTA([
    ['BRC0038G', 'Desnatado'],
    ['BRC0039G', 'Integral'],
  ]),
  'leite po desnatado': B('BRC0038G'),
  'leite po integral': B('BRC0039G'),
  'iogurte natural': B('BRC0020G'),
  iogurte: B('BRC0020G'),
  'iogurte natural desnatado': B('BRC0022G'),
  requeijao: B('BRC0067G'),
  'requeijao light': B('BRC0040N'),
  queijo: B('BRC0052G'),
  'queijo minas': B('BRC0052G'),
  'queijo minas frescal': B('BRC0052G'),
  'queijo branco': B('BRC0052G'),
  ricota: B('BRC0051G'),
  cottage: B('BRC0158G'),
  'queijo cottage': B('BRC0158G'),
  manteiga: B('BRC0007D'),
  margarina: B('BRC0009D'),
  // cereais e massas
  arroz: B('BRC0018A'),
  'arroz branco': B('BRC0018A'),
  'arroz cozido': B('BRC0018A'),
  'arroz integral': B('BRC0016A'),
  macarrao: B('BRC0195A'),
  'macarrao cozido': B('BRC0195A'),
  'macarrao integral': B('BRC0229A'),
  aveia: B('BRC0021A'),
  'aveia flocos': B('BRC0021A'),
  granola: B('BRC0898A'),
  // feijões e soja
  feijao: B('BRC0001T'),
  'feijao carioca': B('BRC0001T'),
  'feijao preto': B('BRC0008T'),
  'soja texturizada': PERGUNTA([
    ['BRC0170T', 'Hidratada'],
    ['BRC0055T', 'Seca'],
  ]),
  'proteina texturizada soja': PERGUNTA([
    ['BRC0170T', 'Hidratada'],
    ['BRC0055T', 'Seca'],
  ]),
  'carne soja': PERGUNTA([
    ['BRC0170T', 'Hidratada'],
    ['BRC0055T', 'Seca'],
  ]),
  pts: PERGUNTA([
    ['BRC0170T', 'Hidratada'],
    ['BRC0055T', 'Seca'],
  ]),
  // carnes, ovos e peixes
  frango: B('BRC0114F'),
  'frango grelhado': B('BRC0114F'),
  'peito frango': PERGUNTA([
    ['BRC0114F', 'Grelhado'],
    ['BRC0194F', 'Cozido'],
    ['BRC0133F', 'Cru'],
  ]),
  'file frango': PERGUNTA([
    ['BRC0114F', 'Grelhado'],
    ['BRC0194F', 'Cozido'],
    ['BRC0133F', 'Cru'],
  ]),
  'peito frango grelhado': B('BRC0114F'),
  'peito frango cozido': B('BRC0194F'),
  'frango cozido': B('BRC0194F'),
  'frango desfiado': B('BRC0194F'),
  ovo: PERGUNTA([
    ['BRC0010J', 'Cozido'],
    ['BRC0015J', 'Frito'],
    ['BRC0065J', 'Mexido'],
  ]),
  'ovo cozido': B('BRC0010J'),
  'ovo frito': B('BRC0015J'),
  'ovo mexido': B('BRC0065J'),
  clara: B('BRC0005J'),
  'clara ovo': B('BRC0005J'),
  patinho: B('BRC0045F'),
  'patinho grelhado': B('BRC0045F'),
  'carne moida': B('BRC0025F'),
  'patinho moido': B('BRC0025F'),
  atum: B('BRC0053N'),
  'atum lata': B('BRC0053N'),
  tilapia: B('BRC0486E'),
  'file tilapia': B('BRC0486E'),
  salmao: B('BRC0067E'),
  presunto: B('BRC0203F'),
  'peito peru': B('BRC0196F'),
  // frutas
  banana: B('BRC0275C'),
  'banana prata': B('BRC0011C'),
  'banana nanica': B('BRC0007C'),
  maca: B('BRC0023C'),
  mamao: B('BRC0044C'),
  'mamao papaia': B('BRC0044C'),
  'mamao formosa': B('BRC0045C'),
  laranja: B('BRC0020C'),
  melancia: B('BRC0027C'),
  abacaxi: B('BRC0002C'),
  uva: B('BRC0033C'),
  abacate: B('BRC0001C'),
  // legumes e verduras
  'batata doce': B('BRC0042B'),
  'batata doce cozida': B('BRC0042B'),
  batata: B('BRC0041B'),
  'batata inglesa': B('BRC0041B'),
  alface: B('BRC0009B'),
  tomate: B('BRC0035B'),
  cenoura: B('BRC0020B'),
  brocolis: B('BRC0045B'),
  pepino: B('BRC0030B'),
  // gorduras, açúcar e outros
  azeite: B('BRC0002D'),
  'azeite oliva': B('BRC0002D'),
  oleo: B('BRC0030D'),
  'oleo soja': B('BRC0030D'),
  acucar: B('BRC0005K'),
  mel: B('BRC0028K'),
  chia: B('BRC0402A'),
  'pasta amendoim': B('BRC0290T'),
  amendoim: B('BRC0021T'),
};

/** Mesma lista, com as chaves normalizadas do mesmo jeito que o texto falado. */
export const BASICOS: Record<string, Basico> = Object.fromEntries(
  Object.entries(LISTA).map(([k, v]) => [chaveDeTexto(k), v]),
);
