import { useCallback, useState } from 'react';
import type { DataLocal, Refeicao } from '../types';
import { alimentoPorCodigoDeBarras, lerConfig, salvarConfig } from '../database/operacoes';
import { useIndice } from '../hooks/useIndice';
import { BuscarAlimento } from './BuscarAlimento';
import { deMeuAlimento, type AlimentoBusca } from '../services/busca';
import { buscarCodigoDeBarras, type ProdutoOff } from '../services/off';
import { AdicionarAlimento } from './AdicionarAlimento';
import { FormAlimento } from './FormAlimento';
import { LeitorCodigo } from './LeitorCodigo';
import { Botao, Folha } from './ui';

type Etapa =
  | { tipo: 'ler' }
  | { tipo: 'buscando'; codigo: string }
  | { tipo: 'sem-resultado'; codigo: string; motivo: 'sem-internet' | 'nao-encontrado' | 'erro' | 'so-preparado' | 'incompleto' | 'suspeito'; produto?: ProdutoOff }
  | { tipo: 'generico-salvo'; codigo: string; alimento: AlimentoBusca }
  | { tipo: 'escolher-generico'; codigo: string; nome: string }
  | { tipo: 'cadastro'; codigo: string; produto?: ProdutoOff }
  | { tipo: 'quantidade'; alimento: AlimentoBusca };

/**
 * Código de barras: primeiro procura nos seus alimentos (funciona sem internet);
 * se não achar, consulta o Open Food Facts e você confere antes de salvar.
 */
export function FluxoCodigo({
  data,
  refeicao,
  aoFechar,
  aoSalvo,
  aoEscolherSemAdicionar,
}: {
  data: DataLocal;
  refeicao: Refeicao;
  aoFechar: () => void;
  aoSalvo?: (ids: string[], refeicao: Refeicao) => void;
  /** Quando usado para escolher um alimento (sem registrar). */
  aoEscolherSemAdicionar?: (a: AlimentoBusca) => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'ler' });
  const { indice } = useIndice();

  const usar = useCallback(
    (a: AlimentoBusca) => {
      if (aoEscolherSemAdicionar) return aoEscolherSemAdicionar(a);
      setEtapa({ tipo: 'quantidade', alimento: a });
    },
    [aoEscolherSemAdicionar],
  );

  const aoLer = useCallback(
    async (codigo: string) => {
      setEtapa({ tipo: 'buscando', codigo });
      const meu = await alimentoPorCodigoDeBarras(codigo);
      if (meu) return usar(deMeuAlimento(meu));
      // genérico que você já usou para este código
      const g = (await lerConfig()).codigosGenericos?.[codigo.replace(/\D/g, '')];
      const ga = g ? indice.obter({ tipo: 'tbca', codigo: g.codigo }) : undefined;
      if (ga) return setEtapa({ tipo: 'generico-salvo', codigo, alimento: ga });
      const r = await buscarCodigoDeBarras(codigo);
      if (!r.ok) return setEtapa({ tipo: 'sem-resultado', codigo, motivo: r.motivo });
      const p = r.produto;
      if (p.soPreparado) return setEtapa({ tipo: 'sem-resultado', codigo, motivo: 'so-preparado', produto: p });
      if (p.incompleto) return setEtapa({ tipo: 'sem-resultado', codigo, motivo: 'incompleto', produto: p });
      if (p.avisos.length > 0) return setEtapa({ tipo: 'sem-resultado', codigo, motivo: 'suspeito', produto: p });
      setEtapa({ tipo: 'cadastro', codigo, produto: p });
    },
    [usar, indice],
  );

  async function guardarGenerico(codigo: string, a: AlimentoBusca) {
    if (a.ref.tipo !== 'tbca') return;
    const c = await lerConfig();
    await salvarConfig({ codigosGenericos: { ...(c.codigosGenericos ?? {}), [codigo.replace(/\D/g, '')]: { codigo: a.ref.codigo, nome: a.nome } } });
  }

  if (etapa.tipo === 'ler') return <LeitorCodigo aoFechar={aoFechar} aoLer={(c) => void aoLer(c)} />;

  if (etapa.tipo === 'buscando')
    return (
      <Folha titulo="Código de barras" aoFechar={aoFechar}>
        <p className="py-8 text-center text-[16px]">Procurando o código {etapa.codigo}…</p>
      </Folha>
    );

  if (etapa.tipo === 'generico-salvo')
    return (
      <Folha titulo="Código de barras" aoFechar={aoFechar}>
        <p className="text-[16px]">
          Da última vez você usou <strong>{etapa.alimento.curto}</strong> para este produto. Usar de novo?
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Botao variante="principal" onClick={() => usar(etapa.alimento)}>
            Usar {etapa.alimento.curto}
          </Botao>
          <Botao variante="contorno" onClick={() => setEtapa({ tipo: 'cadastro', codigo: etapa.codigo })}>
            Cadastrar pelo rótulo agora
          </Botao>
          <Botao variante="cinza" onClick={() => setEtapa({ tipo: 'ler' })}>
            Ler outro código
          </Botao>
        </div>
      </Folha>
    );

  if (etapa.tipo === 'escolher-generico')
    return (
      <BuscarAlimento
        titulo="Genérico para este produto"
        textoInicial={etapa.nome}
        hoje={data}
        aoFechar={() => setEtapa({ tipo: 'sem-resultado', codigo: etapa.codigo, motivo: 'nao-encontrado' })}
        aoEscolher={(a) => {
          void guardarGenerico(etapa.codigo, a);
          usar(a);
        }}
      />
    );

  if (etapa.tipo === 'sem-resultado') {
    const p = etapa.produto;
    const texto =
      etapa.motivo === 'sem-internet'
        ? 'Sem internet agora, então não deu para procurar este código.'
        : etapa.motivo === 'nao-encontrado'
          ? `O código ${etapa.codigo} não está na base de marcas (Open Food Facts).`
          : etapa.motivo === 'so-preparado'
            ? `A base de marcas tem “${p?.nome}”, mas só com os valores da bebida preparada (com leite ou água), não do produto como vem na embalagem.`
            : etapa.motivo === 'incompleto'
              ? `A base de marcas tem “${p?.nome}”, mas sem a tabela nutricional completa.`
              : etapa.motivo === 'suspeito'
                ? `A base de marcas tem “${p?.nome}”, mas os números parecem errados: ${p?.avisos[0] ?? ''}`
                : 'Não consegui consultar agora.';
    return (
      <Folha titulo="Código de barras" aoFechar={aoFechar}>
        <p className="text-[16px] leading-snug">{texto}</p>
        <p className="mt-2 text-[14px] text-texto2">
          Você pode registrar agora com o alimento parecido da tabela e cadastrar o rótulo depois, com calma. Ao cadastrar, o app passa a reconhecer este
          código sozinho, sem internet.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Botao variante="principal" onClick={() => setEtapa({ tipo: 'escolher-generico', codigo: etapa.codigo, nome: genericoDoNome(p?.nome) })}>
            Usar um alimento parecido agora
          </Botao>
          <Botao variante="contorno" onClick={() => setEtapa({ tipo: 'cadastro', codigo: etapa.codigo, produto: p })}>
            Cadastrar pelo rótulo (foto ou texto)
          </Botao>
          {etapa.motivo === 'suspeito' && p && (
            <Botao variante="cinza" onClick={() => setEtapa({ tipo: 'cadastro', codigo: etapa.codigo, produto: p })}>
              Ver os números e corrigir
            </Botao>
          )}
          <Botao variante="cinza" onClick={() => setEtapa({ tipo: 'ler' })}>
            Ler outro código
          </Botao>
        </div>
      </Folha>
    );
  }

  if (etapa.tipo === 'cadastro')
    return (
      <FormAlimento
        produtoOff={etapa.produto}
        codigoBarras={etapa.codigo}
        aoFechar={aoFechar}
        aoSalvo={(a) => {
          const busca = deMeuAlimento(a);
          if (aoEscolherSemAdicionar) aoEscolherSemAdicionar(busca);
          else setEtapa({ tipo: 'quantidade', alimento: busca });
        }}
      />
    );

  return (
    <AdicionarAlimento
      alimento={etapa.alimento}
      data={data}
      refeicaoInicial={refeicao}
      aoFechar={aoFechar}
      aoSalvo={(ids, r) => aoSalvo?.(ids, r)}
    />
  );
}

/** "Achocolatado em pó Nescau 550 g" → "achocolatado em pó" para procurar o genérico na tabela. */
function genericoDoNome(nome?: string): string {
  if (!nome) return '';
  return nome
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l)\b/gi, '')
    .replace(/\b(refil|pacote|lata|caixa|pote|sach[eê]|unidade)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
