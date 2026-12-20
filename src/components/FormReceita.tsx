import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Alimento, Ingrediente, Medida } from '../types';
import { db } from '../database/db';
import { salvarAlimento } from '../database/operacoes';
import type { AlimentoBusca } from '../services/busca';
import { calcularMacros, somarMacros } from '../services/quantidade';
import { lerNumero } from '../services/numeros';
import { decimal, gramas as fmtG, inteiro } from '../services/formato';
import { BuscarAlimento } from './BuscarAlimento';
import { SeletorQuantidade, type QuantidadeEscolhida } from './SeletorQuantidade';
import { Botao, CampoNumero, CampoTexto, Folha } from './ui';

/**
 * Receita ou prato caseiro: ingredientes crus + peso da panela pronta. O app
 * calcula quanto tem em 100 g do prato pronto (o prato perde água no fogo).
 */
export function FormReceita({ existente, hoje, aoFechar, aoSalvo }: { existente?: Alimento; hoje: string; aoFechar: () => void; aoSalvo: (a: Alimento) => void }) {
  const [nome, setNome] = useState(existente?.nome ?? '');
  const [ingredientes, setIngredientes] = useState<Ingrediente[]>(existente?.ingredientes ?? []);
  const [pesoFinal, setPesoFinal] = useState(existente?.pesoFinal ? decimal(existente.pesoFinal, 0) : '');
  const [apelidos, setApelidos] = useState((existente?.apelidos ?? []).join(', '));
  const [porcaoNome, setPorcaoNome] = useState(existente?.medidas[0]?.nome ?? '');
  const [porcaoGramas, setPorcaoGramas] = useState(existente?.medidas[0] ? decimal(existente.medidas[0].gramas, 0) : '');
  const [buscando, setBuscando] = useState(false);
  const [escolhido, setEscolhido] = useState<AlimentoBusca | null>(null);
  const [q, setQ] = useState<QuantidadeEscolhida | null>(null);
  const [erro, setErro] = useState('');

  const pesoCru = ingredientes.reduce((s, i) => s + i.gramas, 0);
  const total = somarMacros(ingredientes.map((i) => calcularMacros(i.por100, i.gramas)));
  const final = lerNumero(pesoFinal) ?? 0;
  const por100 = final > 0 ? calcularMacros(total, 10000 / final) : null;

  async function salvar() {
    if (!nome.trim()) return setErro('Dê um nome à receita.');
    if (ingredientes.length === 0) return setErro('Adicione pelo menos um ingrediente.');
    if (!(final > 0)) return setErro('Informe o peso da panela pronta (sem a panela).');
    const medidas: Medida[] = [];
    const pg = lerNumero(porcaoGramas);
    if (porcaoNome.trim() && pg && pg > 0) medidas.push({ nome: porcaoNome.trim(), gramas: pg });
    const r = (n: number) => Math.round(n * 10) / 10;
    const id = await salvarAlimento({
      id: existente?.id,
      tipo: 'receita',
      nome: nome.trim(),
      fonte: 'receita',
      base: 'g',
      por100: { kcal: Math.round(por100!.kcal), prot: r(por100!.prot), carb: r(por100!.carb), gord: r(por100!.gord) },
      apelidos: apelidos.split(',').map((x) => x.trim()).filter(Boolean),
      medidas,
      favorito: existente?.favorito ?? false,
      ingredientes,
      pesoFinal: final,
    });
    const salvo = await db.alimentos.get(id);
    if (salvo) aoSalvo(salvo);
  }

  if (buscando) {
    return (
      <BuscarAlimento
        titulo="Ingrediente"
        hoje={hoje}
        aoFechar={() => setBuscando(false)}
        aoEscolher={(a) => {
          setEscolhido(a);
          setQ(null);
          setBuscando(false);
        }}
      />
    );
  }

  if (escolhido) {
    return (
      <Folha
        titulo="Quanto vai na receita?"
        aoFechar={() => setEscolhido(null)}
        rodape={
          <Botao
            variante="principal"
            className="w-full"
            disabled={!q}
            onClick={() => {
              if (!q) return;
              setIngredientes((l) => [...l, { ref: escolhido.ref, nome: escolhido.nome, gramas: q.gramas, por100: escolhido.por100 }]);
              setEscolhido(null);
            }}
          >
            Adicionar ingrediente
          </Botao>
        }
      >
        <p className="mb-1 text-[17px] font-semibold">{escolhido.nome}</p>
        <p className="mb-3 text-[13px] text-texto2">Use o peso cru, como foi para a panela.</p>
        <SeletorQuantidade por100={escolhido.por100} base={escolhido.base} medidas={escolhido.medidas} aoMudar={setQ} />
      </Folha>
    );
  }

  return (
    <Folha
      titulo={existente ? 'Editar receita' : 'Nova receita'}
      aoFechar={aoFechar}
      cheia
      rodape={
        <Botao variante="principal" className="w-full" onClick={() => void salvar()}>
          Salvar receita
        </Botao>
      }
    >
      <div className="flex flex-col gap-4">
        <CampoTexto rotulo="Nome" valor={nome} aoMudar={setNome} placeholder="Ex.: Frango com legumes" />
        <div>
          <span className="mb-1 block text-[14px] font-medium text-texto2">Ingredientes (peso cru)</span>
          <ul>
            {ingredientes.map((i, k) => (
              <li key={`${i.nome}${k}`} className="flex items-center gap-2 border-b border-linha py-2">
                <span className="min-w-0 flex-1 text-[15px] leading-snug">
                  {i.nome}
                  <span className="numeros block text-[13px] text-texto2">
                    {fmtG(i.gramas)} g · {inteiro(calcularMacros(i.por100, i.gramas).kcal)} kcal
                  </span>
                </span>
                <button type="button" aria-label={`Remover ${i.nome}`} onClick={() => setIngredientes((l) => l.filter((_, x) => x !== k))} className="flex size-9 items-center justify-center text-texto2">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setBuscando(true)} className="mt-2 flex h-11 items-center gap-1.5 text-[15px] font-semibold text-verde-escuro">
            <Plus size={18} aria-hidden="true" /> Adicionar ingrediente
          </button>
          {ingredientes.length > 0 && (
            <p className="numeros text-[14px] text-texto2">
              Total: {fmtG(pesoCru)} g crus · {inteiro(total.kcal)} kcal · P {fmtG(total.prot)} g
            </p>
          )}
        </div>
        <CampoNumero
          rotulo="Peso do prato pronto (sem a panela)"
          valor={pesoFinal}
          aoMudar={setPesoFinal}
          sufixo="g"
          ajuda="Pese a panela vazia antes e desconte. O app usa esse peso para calcular cada 100 g."
        />
        {por100 && (
          <p className="numeros rounded-2xl bg-verde-claro p-3 text-[15px]">
            Cada 100 g do prato pronto: <strong>{inteiro(por100.kcal)} kcal</strong> · P {fmtG(por100.prot)} g · C {fmtG(por100.carb)} g · G{' '}
            {fmtG(por100.gord)} g
          </p>
        )}
        <div className="grid grid-cols-[1fr_96px] gap-2">
          <CampoTexto rotulo="Porção (opcional)" valor={porcaoNome} aoMudar={setPorcaoNome} placeholder="Ex.: concha, pote" />
          <CampoNumero rotulo="Gramas" valor={porcaoGramas} aoMudar={setPorcaoGramas} />
        </div>
        <CampoTexto rotulo="Apelidos (separe com vírgula)" valor={apelidos} aoMudar={setApelidos} placeholder="Ex.: frango da semana" />
        {erro && <p className="text-[14px] text-vermelho">{erro}</p>}
      </div>
    </Folha>
  );
}
