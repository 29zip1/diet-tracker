import { useCallback, useState } from 'react';
import type { DataLocal, Refeicao } from '../types';
import { alimentoPorCodigoDeBarras } from '../database/operacoes';
import { deMeuAlimento, type AlimentoBusca } from '../services/busca';
import { buscarCodigoDeBarras, type ProdutoOff } from '../services/off';
import { AdicionarAlimento } from './AdicionarAlimento';
import { FormAlimento } from './FormAlimento';
import { LeitorCodigo } from './LeitorCodigo';
import { Botao, Folha } from './ui';

type Etapa =
  | { tipo: 'ler' }
  | { tipo: 'buscando'; codigo: string }
  | { tipo: 'sem-resultado'; codigo: string; motivo: 'sem-internet' | 'nao-encontrado' | 'erro' }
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

  const aoLer = useCallback(
    async (codigo: string) => {
      setEtapa({ tipo: 'buscando', codigo });
      const meu = await alimentoPorCodigoDeBarras(codigo);
      if (meu) {
        const a = deMeuAlimento(meu);
        if (aoEscolherSemAdicionar) return aoEscolherSemAdicionar(a);
        return setEtapa({ tipo: 'quantidade', alimento: a });
      }
      const r = await buscarCodigoDeBarras(codigo);
      if (r.ok) setEtapa({ tipo: 'cadastro', codigo, produto: r.produto });
      else setEtapa({ tipo: 'sem-resultado', codigo, motivo: r.motivo });
    },
    [aoEscolherSemAdicionar],
  );

  if (etapa.tipo === 'ler') return <LeitorCodigo aoFechar={aoFechar} aoLer={(c) => void aoLer(c)} />;

  if (etapa.tipo === 'buscando')
    return (
      <Folha titulo="Código de barras" aoFechar={aoFechar}>
        <p className="py-8 text-center text-[16px]">Procurando o código {etapa.codigo}…</p>
      </Folha>
    );

  if (etapa.tipo === 'sem-resultado')
    return (
      <Folha titulo="Código de barras" aoFechar={aoFechar}>
        <p className="text-[16px]">
          {etapa.motivo === 'sem-internet'
            ? 'Sem internet agora. Você pode cadastrar o produto pelo rótulo; o código fica guardado e funciona sem internet nas próximas vezes.'
            : etapa.motivo === 'nao-encontrado'
              ? `O código ${etapa.codigo} não está no Open Food Facts. Cadastre pelo rótulo; nas próximas vezes o app reconhece sozinho.`
              : 'Não consegui consultar agora. Tente de novo ou cadastre pelo rótulo.'}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Botao variante="principal" onClick={() => setEtapa({ tipo: 'cadastro', codigo: etapa.codigo })}>
            Cadastrar pelo rótulo
          </Botao>
          <Botao variante="cinza" onClick={() => setEtapa({ tipo: 'ler' })}>
            Ler outro código
          </Botao>
        </div>
      </Folha>
    );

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
