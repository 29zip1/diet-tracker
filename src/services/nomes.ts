// Nome curto e claro de um alimento, como uma pessoa diria ("Peito de frango
// grelhado"), montado a partir do nome técnico da tabela. O nome completo
// continua guardado e aparece nos detalhes.

/** Nomes fixos para os alimentos mais comuns (código da tabela → nome curto). */
const FIXOS: Record<string, string> = {
  BRC0001C: 'Abacate',
  BRC0001T: 'Feijão carioca',
  BRC0002A: 'Pão francês',
  BRC0002C: 'Abacaxi',
  BRC0002D: 'Azeite de oliva',
  BRC0005J: 'Clara de ovo',
  BRC0005K: 'Açúcar cristal',
  BRC0007C: 'Banana nanica',
  BRC0007D: 'Manteiga com sal',
  BRC0007H: 'Café sem açúcar',
  BRC0008T: 'Feijão preto',
  BRC0009B: 'Alface',
  BRC0009D: 'Margarina com sal',
  BRC0010J: 'Ovo cozido',
  BRC0011C: 'Banana prata',
  BRC0015J: 'Ovo frito',
  BRC0016A: 'Arroz integral',
  BRC0018A: 'Arroz branco',
  BRC0020B: 'Cenoura crua',
  BRC0020C: 'Laranja pera',
  BRC0020G: 'Iogurte natural',
  BRC0021A: 'Aveia',
  BRC0021T: 'Amendoim torrado',
  BRC0022G: 'Iogurte natural desnatado',
  BRC0023C: 'Maçã',
  BRC0025F: 'Carne moída',
  BRC0027C: 'Melancia',
  BRC0028K: 'Mel',
  BRC0030B: 'Pepino',
  BRC0030D: 'Óleo de soja',
  BRC0033C: 'Uva',
  BRC0033N: 'Pão de forma light',
  BRC0035B: 'Tomate',
  BRC0036G: 'Leite desnatado',
  BRC0038G: 'Leite em pó desnatado',
  BRC0039G: 'Leite em pó integral',
  BRC0040N: 'Requeijão light',
  BRC0041B: 'Batata cozida',
  BRC0042B: 'Batata doce cozida',
  BRC0042H: 'Café com açúcar',
  BRC0044C: 'Mamão papaia',
  BRC0044G: 'Leite integral',
  BRC0045B: 'Brócolis cozido',
  BRC0045C: 'Mamão formosa',
  BRC0045F: 'Patinho grelhado',
  BRC0046G: 'Leite semidesnatado',
  BRC0051G: 'Ricota',
  BRC0052G: 'Queijo minas frescal',
  BRC0053N: 'Atum em lata light',
  BRC0055T: 'Proteína de soja seca',
  BRC0065J: 'Ovo mexido',
  BRC0067E: 'Salmão grelhado',
  BRC0067G: 'Requeijão',
  BRC0114F: 'Peito de frango grelhado',
  BRC0123B: 'Pão de queijo',
  BRC0133F: 'Peito de frango cru',
  BRC0149A: 'Pão integral',
  BRC0153A: 'Pão de forma integral',
  BRC0158G: 'Queijo cottage',
  BRC0170T: 'Proteína de soja hidratada',
  BRC0173A: 'Torrada',
  BRC0194F: 'Peito de frango cozido',
  BRC0195A: 'Macarrão cozido',
  BRC0196F: 'Peito de peru',
  BRC0203F: 'Presunto',
  BRC0229A: 'Macarrão integral cozido',
  BRC0275C: 'Banana',
  BRC0290T: 'Pasta de amendoim',
  BRC0402A: 'Chia',
  BRC0409A: 'Cuscuz de milho',
  BRC0486E: 'Tilápia grelhada',
  BRC0898A: 'Granola',
  BRC0906B: 'Tapioca',
  BRC0030L: 'Ketchup (catchup)',
  BRC0189T: 'Shoyu',
  BRC0059G: 'Muçarela',
  BRC0048G: 'Queijo coalho',
  BRC0064G: 'Queijo prato',
  BRC0004J: 'Clara de ovo cozida',
  BRC0008J: 'Gema de ovo',
  BRC0043T: 'Leite de soja',
  BRC0003A: 'Pão de forma',
  BRC0170A: 'Torrada integral',
  BRC0014C: 'Goiaba',
  BRC0005C: 'Ameixa',
  BRC0032C: 'Tangerina (mexerica)',
  BRC0025C: 'Manga',
  BRC0030C: 'Pera',
  BRC0583B: 'Salada de alface',
  BRC0561B: 'Salada de tomate',
  BRC0492E: 'Peixe cru (média)',
  BRC0053B: 'Mandioca cozida',
  BRC0045H: 'Cappuccino sem açúcar',
  BRC0044H: 'Café com leite sem açúcar',
  BRC0043H: 'Café com leite com açúcar',
  BRC0015H: 'Chá sem açúcar',
  BRC0028H: 'Refrigerante',
  BRC0030H: 'Refrigerante cola',
  BRC0049N: 'Refrigerante cola zero',
  BRC0727F: 'Carne bovina (de primeira)',
  BRC0023F: 'Bife de contrafilé grelhado',
  BRC0613F: 'Alcatra grelhada',
  BRC0089B: 'Farofa',
  BRC0876B: 'Mandioquinha cozida',
  BRC0010K: 'Brigadeiro',
  BRC0225A: 'Pizza de muçarela',
  BRC0165A: 'Pastel frito',
  BRC0439A: 'Esfirra',
  BRC0407A: 'Macarrão instantâneo (miojo)',
};

export function definirNomeFixo(codigo: string, nome: string) {
  FIXOS[codigo] = nome;
}

/** Tira grupos entre parênteses e colchetes, mesmo aninhados. */
export function semParenteses(t: string): string {
  let r = '';
  let nivel = 0;
  for (const ch of t) {
    if (ch === '(' || ch === '[') nivel++;
    else if (ch === ')' || ch === ']') nivel = Math.max(0, nivel - 1);
    else if (nivel === 0) r += ch;
  }
  return r.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim();
}

const DESCARTAR = new RegExp(
  '^(?:brasil|in natura|dado importado|m[eé]dias?\\b.*|var\\.?|polpa|flu[ií]do|uht|s/ ?sal|c/ ?sal|s/ ?[óo]leo|' +
    'drenad[oa]s?|s/ ?casca|c/ ?casca|vaca|galinha|bebida|artesanal|industrializad[oa]|de padaria|' +
    'c/ farinha de trigo refinada|fresc[oa]|inteiro|s/ ?pele|s/ ?gordura|filé s/ pele|cultivares?.*|' +
    'infus[aã]o(?: \\d+%)?|\\d+%|planta|folha|semente|seca|flor|sólido|conserva|fatiad[oa]|' +
    'de diferentes .*|diferentes .*|s/ ?sementes|cru, s/ casca|tipo \\d)$',
  'i',
);

const MASCULINOS = /^(peito|fil[eé]|bife|patinho|lombo|pernil|cupim|m[uú]sculo|ac[eé]m|lagarto|cox[aã]o|contra-?fil[eé]|f[ií]gado|cora[cç][aã]o|miolo|cora[cç][oõ]es|lombinho|fraldinha|maminha|bisteca|picanha|filezinho)/i;

function masculino(p: string): string {
  return p
    .replace(/\bcrua\b/g, 'cru')
    .replace(/\b(cozid|grelhad|assad|frit|drenad|refogad|moíd|defumad|empanad|temperad)a\b/g, '$1o');
}

/** Nome curto montado a partir do nome da tabela. */
export function nomeCurto(descricao: string, opcoes: { codigo?: string; marca?: string } = {}): string {
  if (opcoes.codigo && FIXOS[opcoes.codigo]) return FIXOS[opcoes.codigo] + (opcoes.marca ? ` (${opcoes.marca})` : '');
  let segs = semParenteses(descricao)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let ajustarGenero = false;
  // cabeças técnicas da tabela
  const c0 = (segs[0] ?? '').toLowerCase();
  if (c0 === 'carne' && segs.length > 2) {
    const animal = segs[1].toLowerCase();
    const resto = segs.slice(2).filter((s, i) => i > 0 || !DESCARTAR.test(s));
    if (resto.length === 0) {
      segs = [animal];
      ajustarGenero = true;
    } else if (/^(crua?|cozid[oa]|assad[oa]|grelhad[oa]|frit[oa]|refogad[oa]|c\/|s\/|inteir[oa])/i.test(resto[0])) {
      segs = [animal === 'bovina' || animal === 'boi' ? 'carne' : animal, ...resto.filter((s) => !/^inteir[oa]$/i.test(s))];
      ajustarGenero = animal !== 'boi' && animal !== 'bovina';
    } else if (/^de /.test(resto[0])) segs = [`Carne ${resto[0]}`, ...resto.slice(1)];
    else if (/^(boi|bovina|bovino)$/.test(animal)) segs = resto;
    else if (/^(frango|porco|suína|suino|peru|cordeiro|carneiro|cabrito|pato|vitela|búfalo|caça.*)$/.test(animal)) {
      const de = animal === 'suína' || animal === 'suino' ? 'porco' : animal;
      segs = [`${resto[0]} de ${de}`, ...resto.slice(1)];
    } else segs = [segs[1], ...resto];
    ajustarGenero = ajustarGenero || MASCULINOS.test(segs[0]);
  } else if (c0 === 'peixe' || c0 === 'crustáceo' || c0 === 'molusco') {
    segs = segs.slice(1).filter((s) => !/^água (salgada|doce)$/i.test(s));
    ajustarGenero = /^(atum|salmão|bacalhau|peixe|cação|linguado|robalo|pintado|tucunaré|dourado|badejo|abadejo|filé|camarão|polvo|siri|caranguejo|marisco|mexilhão)/i.test(segs[0] ?? '');
  } else if (c0 === 'bebida' && segs.length > 1) {
    segs = segs.slice(1);
  } else if (c0 === 'ovo' && segs.length > 1) {
    segs = segs.filter((s, i) => i === 0 || !/^(galinha|inteiro)$/i.test(s));
  }
  const ficam = segs.filter((s, i) => i === 0 || !DESCARTAR.test(s));
  let nome = ficam
    .slice(0, 5)
    .join(' ')
    .replace(/\bc\/\s*/gi, 'com ')
    .replace(/\bs\/\s*/gi, 'sem ')
    .replace(/\s+/g, ' ')
    .trim();
  if (ajustarGenero) nome = masculino(nome);
  nome = nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase();
  // nomes próprios e siglas que a tabela escreve com maiúscula
  nome = nome.replace(/\b(minas|parma|brasil|tahiti|pera|park|williams)\b/g, (m) => (m === 'pera' || m === 'park' || m === 'williams' || m === 'tahiti' ? m : m.charAt(0).toUpperCase() + m.slice(1)));
  if (opcoes.marca) nome += ` (${opcoes.marca})`;
  return nome || descricao;
}

/** Nome para mostrar de um alimento usado num registro ou numa refeição salva. */
export function nomeParaMostrar(
  ref: { tipo: string; codigo?: string; id?: string },
  nomeCompleto: string,
  nomes?: Record<string, string>,
  marca?: string,
): string {
  if (ref.tipo === 'tbca' && ref.codigo) return nomes?.[ref.codigo] ?? nomeCurto(nomeCompleto, { codigo: ref.codigo, marca });
  return nomeCompleto;
}
