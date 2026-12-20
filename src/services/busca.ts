// Busca de alimentos: junta seus alimentos, suas receitas e a tabela TBCA, e
// ordena pelo que mais se parece com o que você falou ou digitou.
import type { Alimento, Aprendizado, Macros, Medida, RefAlimento } from '../types';
import { BASICOS } from './basicos';
import { chaveDeTexto, palavras, parecido, normalizar } from './texto';

/** Linha da TBCA como vem do arquivo public/dados/tbca.json. */
export type LinhaTbca = [
  codigo: string,
  descricao: string,
  grupo: string,
  kcal: number,
  prot: number,
  carb: number,
  gord: number,
  fibra: number,
  medidas: [string, number, number][],
  marca: string,
];

export interface AlimentoBusca {
  chave: string;
  ref: RefAlimento;
  nome: string;
  detalhe?: string;
  por100: Macros;
  base: 'g' | 'ml';
  medidas: Medida[];
  origem: 'tbca' | 'meu' | 'receita';
  favorito: boolean;
  nucleo: string[];
  extra: string[];
  apelidos: string[][];
}

export interface Resultado {
  alimento: AlimentoBusca;
  pontos: number;
  /** Por que veio: aprendeu com você, é seu, é o básico do dia a dia ou só parece. */
  motivo: 'aprendido' | 'seu' | 'basico' | 'parecido';
}

export function chaveRef(ref: RefAlimento): string {
  return ref.tipo === 'tbca' ? `tbca:${ref.codigo}` : ref.tipo === 'meu' ? `meu:${ref.id}` : 'rapido';
}

function separarDescricao(desc: string): { nucleo: string; extra: string } {
  const i = desc.search(/[([]/);
  if (i < 0) return { nucleo: desc, extra: '' };
  return { nucleo: desc.slice(0, i), extra: desc.slice(i) };
}

export function deTbca(l: LinhaTbca): AlimentoBusca {
  const { nucleo, extra } = separarDescricao(l[1]);
  return {
    chave: `tbca:${l[0]}`,
    ref: { tipo: 'tbca', codigo: l[0] },
    nome: l[1],
    detalhe: l[9] ? `${l[9]} · TBCA` : 'TBCA',
    por100: { kcal: l[3], prot: l[4], carb: l[5], gord: l[6] },
    base: 'g',
    medidas: l[8].map(([nome, gramas, ml]) => (ml ? { nome, gramas, ml } : { nome, gramas })),
    origem: 'tbca',
    favorito: false,
    nucleo: palavras(nucleo + ' ' + (l[9] ?? '')),
    extra: palavras(extra),
    apelidos: [],
  };
}

export function deMeuAlimento(a: Alimento): AlimentoBusca {
  return {
    chave: `meu:${a.id}`,
    ref: { tipo: 'meu', id: a.id },
    nome: a.nome,
    detalhe: [a.marca, a.tipo === 'receita' ? 'Receita' : 'Meu alimento'].filter(Boolean).join(' · '),
    por100: a.por100,
    base: a.base,
    medidas: a.medidas,
    origem: a.tipo === 'receita' ? 'receita' : 'meu',
    favorito: a.favorito,
    nucleo: palavras(`${a.nome} ${a.marca ?? ''}`),
    extra: [],
    apelidos: a.apelidos.map((x) => palavras(x)).filter((x) => x.length > 0),
  };
}

function casa(q: string, t: string): number {
  if (q === t) return 1;
  if (q.length >= 3 && t.startsWith(q)) return 0.85;
  if (t.length >= 4 && q.startsWith(t)) return 0.75;
  if (parecido(q, t)) return 0.7;
  return 0;
}

function melhor(q: string, lista: string[]): number {
  let m = 0;
  for (const t of lista) {
    const v = casa(q, t);
    if (v > m) m = v;
    if (m === 1) break;
  }
  return m;
}

/** Pontua o quanto um alimento combina com as palavras procuradas (0 a ~2). */
export function pontuar(q: string[], a: AlimentoBusca): number {
  if (q.length === 0) return 0;
  let melhorPontos = pontuarLista(q, a.nucleo, a.extra);
  for (const ap of a.apelidos) {
    const p = pontuarLista(q, ap, []) + (ap.join(' ') === q.join(' ') ? 0.6 : 0.1);
    if (p > melhorPontos) melhorPontos = p;
  }
  return melhorPontos;
}

function pontuarLista(q: string[], nucleo: string[], extra: string[]): number {
  let soma = 0;
  let noNucleo = 0;
  const usados = new Set<string>();
  for (const p of q) {
    const n = melhor(p, nucleo);
    if (n > 0) {
      soma += n;
      noNucleo++;
      for (const t of nucleo) if (casa(p, t) > 0) usados.add(t);
    } else {
      soma += melhor(p, extra) * 0.4;
    }
  }
  const cobertura = soma / q.length;
  if (cobertura < 0.5 || noNucleo === 0) return 0;
  let pontos = cobertura;
  // a primeira palavra do alimento é a mais importante ("Arroz, polido" para "arroz")
  if (nucleo.length > 0 && casa(q[0], nucleo[0]) >= 0.85) pontos += 0.2;
  else if (nucleo.length > 0 && q.some((p) => casa(p, nucleo[0]) >= 0.85)) pontos += 0.1;
  // palavras do alimento que você não falou: quanto menos, mais exato
  const sobra = nucleo.filter((t) => !usados.has(t)).length;
  pontos -= Math.min(0.35, sobra * 0.035);
  if (nucleo.length > 0 && sobra === 0) pontos += 0.15;
  return pontos;
}

export interface OpcoesBusca {
  limite?: number;
  /** Quantas vezes você já usou cada alimento (chave → usos). */
  usos?: Map<string, number>;
}

export class IndiceAlimentos {
  private tbca: AlimentoBusca[] = [];
  private porChave = new Map<string, AlimentoBusca>();
  private meus: AlimentoBusca[] = [];
  private aprendido = new Map<string, Aprendizado>();

  constructor(linhasTbca: LinhaTbca[] = []) {
    this.definirTbca(linhasTbca);
  }

  definirTbca(linhas: LinhaTbca[]) {
    this.tbca = linhas.map(deTbca);
    for (const a of this.tbca) this.porChave.set(a.chave, a);
  }

  get temTbca(): boolean {
    return this.tbca.length > 0;
  }

  definirMeus(alimentos: Alimento[]) {
    for (const a of this.meus) this.porChave.delete(a.chave);
    this.meus = alimentos.map(deMeuAlimento);
    for (const a of this.meus) this.porChave.set(a.chave, a);
  }

  definirAprendizado(lista: Aprendizado[]) {
    this.aprendido = new Map(lista.map((x) => [x.chave, x]));
  }

  obter(ref: RefAlimento): AlimentoBusca | undefined {
    return this.porChave.get(chaveRef(ref));
  }

  aprendizadoDe(texto: string): Aprendizado | undefined {
    return this.aprendido.get(chaveDeTexto(texto));
  }

  buscar(texto: string, opcoes: OpcoesBusca = {}): Resultado[] {
    const limite = opcoes.limite ?? 30;
    const q = palavras(texto);
    if (q.length === 0) return [];
    const chave = q.join(' ');
    const resultados = new Map<string, Resultado>();
    const por = (r: Resultado) => {
      const atual = resultados.get(r.alimento.chave);
      if (!atual || r.pontos > atual.pontos) resultados.set(r.alimento.chave, r);
    };

    const ap = this.aprendido.get(chave);
    if (ap) {
      const a = this.obter(ap.ref);
      if (a) por({ alimento: a, pontos: 10 + Math.min(ap.usos, 20) * 0.01, motivo: 'aprendido' });
    }

    for (const a of this.meus) {
      const p = pontuar(q, a);
      if (p > 0) {
        const exato = normalizar(a.nome) === normalizar(texto) || a.apelidos.some((x) => x.join(' ') === chave);
        por({ alimento: a, pontos: p + 0.45 + (exato ? 3 : 0) + (a.favorito ? 0.05 : 0), motivo: 'seu' });
      }
    }

    const basico = BASICOS[chave];
    if (basico) {
      basico.codigos.forEach((c, i) => {
        const a = this.porChave.get(`tbca:${c}`);
        if (a) por({ alimento: a, pontos: 2.5 - i * 0.01, motivo: 'basico' });
      });
    }

    for (const a of this.tbca) {
      const p = pontuar(q, a);
      if (p > 0) {
        const usos = opcoes.usos?.get(a.chave) ?? 0;
        por({ alimento: a, pontos: p + Math.min(0.25, usos * 0.03), motivo: 'parecido' });
      }
    }

    return [...resultados.values()]
      .sort((x, y) => y.pontos - x.pontos || x.alimento.nome.length - y.alimento.nome.length)
      .slice(0, limite);
  }
}

/** Opções que o app deve perguntar, quando a escolha não é clara. */
export function opcoesParaPerguntar(texto: string, resultados: Resultado[]): { opcoes: Resultado[]; rotulos?: string[] } | null {
  if (resultados.length === 0) return null;
  const top = resultados[0];
  if (top.motivo === 'aprendido') return null;
  if (top.motivo === 'seu' && top.pontos >= 3) return null;
  const basico = BASICOS[chaveDeTexto(texto)];
  if (basico && top.motivo === 'basico') {
    if (basico.codigos.length < 2) return null;
    const opcoes = resultados.filter((r) => r.motivo === 'basico').slice(0, basico.codigos.length);
    return { opcoes, rotulos: basico.rotulos };
  }
  // Várias opções quase empatadas e com calorias bem diferentes: perguntar.
  const proximos = resultados.filter((r) => r.pontos >= top.pontos - 0.12).slice(0, 4);
  if (proximos.length < 2) return null;
  const kcal = proximos.map((r) => r.alimento.por100.kcal);
  const min = Math.min(...kcal);
  const max = Math.max(...kcal);
  if (max === 0) return null;
  if ((max - min) / Math.max(max, 1) > 0.2) return { opcoes: proximos };
  return null;
}
