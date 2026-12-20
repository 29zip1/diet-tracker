import { useCallback, useEffect, useRef, useState } from 'react';

export interface AvisoAtual {
  texto: string;
  acao?: string;
  aoAcao?: () => void;
}

/** Mensagem curta embaixo da tela, com botão (ex.: Desfazer). Some sozinha. */
export function useAviso(duracao = 5000) {
  const [aviso, setAviso] = useState<AvisoAtual | null>(null);
  const timer = useRef<number | null>(null);
  const mostrar = useCallback(
    (a: AvisoAtual) => {
      if (timer.current) window.clearTimeout(timer.current);
      setAviso(a);
      timer.current = window.setTimeout(() => setAviso(null), duracao);
    },
    [duracao],
  );
  const fechar = useCallback(() => setAviso(null), []);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  return { aviso, mostrar, fechar };
}
