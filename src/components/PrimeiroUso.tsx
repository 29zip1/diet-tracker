import { useState } from 'react';
import { salvarConfig, salvarMeta } from '../database/operacoes';
import { gramasDaMeta } from '../services/metas';
import { lerNumero } from '../services/numeros';
import { estaInstalado } from '../services/ambiente';
import { Botao, CampoNumero } from './ui';

/** Primeira abertura: confere a meta (já vem com a sua meta atual) e começa. */
export function PrimeiroUso({ hoje }: { hoje: string }) {
  const [kcal, setKcal] = useState('');
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [g, setG] = useState('');
  const [agua, setAgua] = useState('2000');
  const k = lerNumero(kcal) ?? 0;
  const pct = { protPct: lerNumero(p) ?? 0, carbPct: lerNumero(c) ?? 0, gordPct: lerNumero(g) ?? 0 };
  const gramas = gramasDaMeta({ kcal: k, modo: 'pct', ...pct, protG: 0, carbG: 0, gordG: 0 });
  const soma = pct.protPct + pct.carbPct + pct.gordPct;

  async function comecar() {
    await salvarMeta({ vigenteDesde: hoje, kcal: k, modo: 'pct', ...pct, protG: gramas.prot, carbG: gramas.carb, gordG: gramas.gord, aguaMl: lerNumero(agua) ?? 2000 });
    await salvarConfig({ primeiroUsoFeito: true });
  }

  return (
    <div className="mx-auto flex min-h-full max-w-[520px] flex-col gap-4 px-5 pb-10" style={{ paddingTop: 'calc(var(--topo-seguro) + 20px)' }}>
      <div>
        <h1 className="text-[30px] font-bold leading-tight">Diet Tracker</h1>
        <p className="mt-2 text-[16px] leading-snug text-texto2">
          Seus registros ficam só neste iPhone e funcionam sem internet. Digite a meta diária que a nutricionista passou para começar. Dá para mudar depois na tela Metas.
        </p>
      </div>
      {!estaInstalado() && (
        <p className="rounded-2xl bg-laranja-claro p-3 text-[14px] leading-snug text-laranja-texto">
          Você está no Safari. Para instalar: toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>. Use sempre pelo ícone:
          os dados do Safari e os do ícone ficam separados.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <CampoNumero rotulo="Calorias" valor={kcal} aoMudar={setKcal} sufixo="kcal" />
        <CampoNumero rotulo="Água" valor={agua} aoMudar={setAgua} sufixo="ml" />
        <CampoNumero rotulo="Proteína" valor={p} aoMudar={setP} sufixo="%" />
        <CampoNumero rotulo="Carboidratos" valor={c} aoMudar={setC} sufixo="%" />
        <CampoNumero rotulo="Gorduras" valor={g} aoMudar={setG} sufixo="%" />
      </div>
      <p className={`rounded-2xl p-3 text-[15px] ${soma === 100 ? 'bg-verde-claro' : 'bg-cinza text-texto2'}`}>
        Por dia: {gramas.prot} g de proteína · {gramas.carb} g de carboidratos · {gramas.gord} g de gorduras.
        {soma !== 100 && ` As porcentagens precisam somar 100% (agora: ${soma}%).`}
      </p>
      <p className="text-[14px] text-texto2">Se a nutricionista passou em gramas, comece assim e ajuste em Metas → Nova meta → Gramas.</p>
      <Botao variante="principal" className="mt-2 !min-h-14 text-[18px]" disabled={!(k > 0) || soma !== 100} onClick={() => void comecar()}>
        Começar
      </Botao>
    </div>
  );
}
