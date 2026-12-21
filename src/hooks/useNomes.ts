import { CONFIG_PADRAO } from '../types';
import { lerConfig } from '../database/operacoes';
import { useLive } from './useLive';

/** Nomes que você deu aos alimentos da tabela. */
export function useNomes(): Record<string, string> {
  const config = useLive(() => lerConfig(), [], CONFIG_PADRAO);
  return config.nomes ?? {};
}
