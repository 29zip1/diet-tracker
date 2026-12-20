import { useState } from 'react';
import type { Peso } from '../types';
import { excluirPeso, salvarPeso } from '../database/operacoes';
import { lerNumero } from '../services/numeros';
import { decimal } from '../services/formato';
import { Botao, CampoNumero, Folha, Segmentos } from './ui';

export function FormPeso({ existente, hoje, aoFechar }: { existente?: Peso; hoje: string; aoFechar: () => void }) {
  const [kg, setKg] = useState(existente ? decimal(existente.kg, 1) : '');
  const [data, setData] = useState(existente?.data ?? hoje);
  const [local, setLocal] = useState<'casa' | 'consulta'>(existente?.local ?? 'casa');
  const v = lerNumero(kg);
  return (
    <Folha
      titulo={existente ? 'Editar peso' : 'Registrar peso'}
      aoFechar={aoFechar}
      rodape={
        <div className="flex gap-2">
          {existente && (
            <Botao
              variante="perigo"
              onClick={async () => {
                await excluirPeso(existente.id);
                aoFechar();
              }}
            >
              Apagar
            </Botao>
          )}
          <Botao
            variante="principal"
            className="flex-1"
            disabled={!(v && v > 20 && v < 400) || !data}
            onClick={async () => {
              await salvarPeso({ id: existente?.id, kg: v!, data, local });
              aoFechar();
            }}
          >
            Salvar
          </Botao>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <CampoNumero rotulo="Peso" valor={kg} aoMudar={setKg} sufixo="kg" autoFocus />
        <label className="flex flex-col gap-1">
          <span className="text-[14px] font-medium text-texto2">Data</span>
          <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} className="h-12 rounded-2xl bg-cinza px-4 text-[17px]" aria-label="Data" />
        </label>
        <div>
          <span className="mb-2 block text-[14px] font-medium text-texto2">Onde pesou</span>
          <Segmentos
            rotulo="Onde pesou"
            valor={local}
            aoMudar={setLocal}
            opcoes={[
              { valor: 'casa', texto: 'Em casa' },
              { valor: 'consulta', texto: 'Na consulta' },
            ]}
          />
          <p className="mt-2 text-[13px] text-texto3">Balanças diferentes mostram pesos diferentes. O gráfico separa casa e consulta.</p>
        </div>
      </div>
    </Folha>
  );
}
