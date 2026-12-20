// Junta a frase lida com a busca: para cada item, escolhe o alimento, calcula o
// peso e as calorias, e marca o que precisa da sua confirmação.
import type { Macros, Refeicao } from '../types';
import { opcoesParaPerguntar, type AlimentoBusca, type IndiceAlimentos, type Resultado } from './busca';
import { lerFrase, type ItemFalado, type Unidade } from './parser';
import { chaveDeTexto } from './texto';
import { calcularMacros, resolverQuantidade, UNIDADES_PESO } from './quantidade';

export interface ItemConfirmacao {
  id: string;
  falado: ItemFalado;
  /** Alimento escolhido (null = não encontrado). */
  alimento: AlimentoBusca | null;
  /** Opções para você escolher quando o app ficou em dúvida. */
  opcoes: { alimento: AlimentoBusca; rotulo?: string }[];
  /** O app está em dúvida e espera você escolher. */
  pendente: boolean;
  quantidade: number | null;
  unidade: Unidade | null;
  tamanho: string | null;
  gramas: number | null;
  quantidadeTexto: string;
  macros: Macros | null;
  /** Aviso curto para mostrar no item. */
  aviso?: string;
  /** A quantidade veio da última vez, porque você não disse. */
  quantidadeDaUltimaVez?: boolean;
  /** Palavras que sobraram do nome e podem ser a marca ("ce pe", "camponesa"). */
  marcaPossivel?: string;
}

export interface Confirmacao {
  refeicao: Refeicao | null;
  itens: ItemConfirmacao[];
}

let contador = 0;
const novoId = () => `i${Date.now().toString(36)}${(contador++).toString(36)}`;

export function prepararConfirmacao(
  frase: string,
  indice: IndiceAlimentos,
  opcoes: { usos?: Map<string, number>; medidasAprendidas?: Map<string, number> } = {},
): Confirmacao {
  const lida = lerFrase(frase, (nome) => indice.ehConhecido(nome));
  return {
    refeicao: lida.refeicao,
    itens: lida.itens.map((f) => montarItem(f, indice, opcoes)),
  };
}

export function montarItem(
  falado: ItemFalado,
  indice: IndiceAlimentos,
  opcoes: { usos?: Map<string, number>; medidasAprendidas?: Map<string, number> } = {},
): ItemConfirmacao {
  let nomeBusca = falado.nome;
  let resultados: Resultado[] = indice.buscar(nomeBusca, { limite: 12, usos: opcoes.usos });
  let marcaPossivel: string | undefined;
  if (resultados.length === 0) {
    // "ketchup ce pe": tira palavras do fim até achar; o que sobrou pode ser a marca
    const ps = falado.nome.split(/\s+/);
    for (let k = ps.length - 1; k >= 1 && resultados.length === 0; k--) {
      const tentativa = ps.slice(0, k).join(' ');
      if (/^(?:de|do|da|com|sem|e)$/i.test(ps[k - 1]) || chaveDeTexto(ps[k - 1]).length <= 2) continue;
      resultados = indice.buscar(tentativa, { limite: 12, usos: opcoes.usos });
      if (resultados.length > 0) {
        nomeBusca = tentativa;
        marcaPossivel = ps.slice(k).join(' ');
      }
    }
  } else {
    // "leite em pó desnatado camponesa", "ketchup cepêra": palavras que não existem na tabela são marca
    const fora = new Set(indice.foraDaTabela(falado.nome));
    if (fora.size > 0) {
      // pega do fim para trás as palavras fora da tabela e as sílabas soltas do ditado ("ce pe")
      const ws = falado.nome.split(/\s+/);
      let k = ws.length;
      while (k > 1) {
        const c = chaveDeTexto(ws[k - 1]);
        if (c && (fora.has(c) || c.length <= 2)) k--;
        else break;
      }
      const sobra = ws.slice(k).filter((w) => chaveDeTexto(w));
      if (sobra.some((w) => fora.has(chaveDeTexto(w)))) marcaPossivel = sobra.join(' ');
      else marcaPossivel = ws.filter((w) => fora.has(chaveDeTexto(w))).join(' ') || undefined;
    }
  }
  const duvida = opcoesParaPerguntar(nomeBusca, resultados);
  const item: ItemConfirmacao = {
    id: novoId(),
    falado,
    alimento: null,
    opcoes: [],
    pendente: false,
    quantidade: falado.quantidade,
    unidade: falado.unidade,
    tamanho: falado.tamanho,
    gramas: null,
    quantidadeTexto: '',
    macros: null,
    marcaPossivel,
  };
  if (resultados.length === 0) {
    item.aviso = 'Não encontrei este alimento. Toque para buscar ou cadastrar.';
    item.quantidadeTexto = textoSemAlimento(falado);
    return item;
  }
  if (duvida) {
    item.opcoes = duvida.opcoes.map((r, i) => ({ alimento: r.alimento, rotulo: duvida.rotulos?.[i] }));
    item.pendente = true;
    item.aviso = 'Qual destes?';
    item.quantidadeTexto = textoSemAlimento(falado);
    // mostra uma estimativa com a primeira opção, mas só salva depois da escolha
    item.alimento = null;
    return item;
  }
  return escolherAlimento(item, resultados[0].alimento, indice, opcoes.medidasAprendidas);
}

function textoSemAlimento(f: ItemFalado): string {
  if (f.quantidade === null || !f.unidade) return '';
  const r = resolverQuantidade(
    { quantidade: f.quantidade, unidade: f.unidade, tamanho: f.tamanho },
    { medidas: [], base: 'g', chave: '' },
  );
  return r.texto;
}

/** Aplica um alimento ao item e recalcula peso e calorias. */
export function escolherAlimento(
  item: ItemConfirmacao,
  alimento: AlimentoBusca,
  indice: IndiceAlimentos | null,
  medidasAprendidas?: Map<string, number>,
): ItemConfirmacao {
  const novo: ItemConfirmacao = { ...item, alimento, pendente: false, aviso: undefined, quantidadeDaUltimaVez: false };
  if (novo.quantidade === null || novo.unidade === null) {
    // Sem quantidade: usa a da última vez, se o app já aprendeu
    const ap = indice?.aprendizadoDe(item.falado.nome);
    if (ap?.ultimaGramas && ap.ref && JSON.stringify(ap.ref) === JSON.stringify(alimento.ref)) {
      novo.quantidade = ap.ultimaGramas;
      novo.unidade = 'g';
      novo.quantidadeDaUltimaVez = true;
    } else {
      novo.gramas = null;
      novo.macros = null;
      novo.quantidadeTexto = '';
      novo.aviso = 'Quanto? Toque para informar a quantidade.';
      return novo;
    }
  }
  const r = resolverQuantidade(
    { quantidade: novo.quantidade!, unidade: novo.unidade!, tamanho: novo.tamanho },
    alimento,
    medidasAprendidas,
  );
  novo.gramas = r.gramas;
  novo.quantidadeTexto = r.texto + (novo.quantidadeDaUltimaVez ? ' (como da última vez)' : '');
  if (r.gramas === null) {
    novo.macros = null;
    novo.aviso = r.falta;
  } else {
    novo.macros = calcularMacros(alimento.por100, r.gramas);
  }
  return novo;
}

/** Muda a quantidade de um item já com alimento. */
export function mudarQuantidade(
  item: ItemConfirmacao,
  quantidade: number,
  unidade: Unidade,
  tamanho: string | null,
  medidasAprendidas?: Map<string, number>,
): ItemConfirmacao {
  const base = { ...item, quantidade, unidade, tamanho, quantidadeDaUltimaVez: false };
  if (!item.alimento) return { ...base, quantidadeTexto: textoSemAlimento({ ...item.falado, quantidade, unidade, tamanho }) };
  return escolherAlimento(base, item.alimento, null, medidasAprendidas);
}

export function itemPronto(i: ItemConfirmacao): boolean {
  return !!i.alimento && !i.pendente && i.gramas !== null && i.macros !== null;
}

export function ehUnidadeDePeso(u: Unidade | null): boolean {
  return !!u && UNIDADES_PESO.includes(u);
}
