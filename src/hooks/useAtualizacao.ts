import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { criarCopiaDeSeguranca } from '../database/copias';
import { db } from '../database/db';
import { lerConfig } from '../database/operacoes';
import { dataLogica } from '../services/datas';

/** Nova versão do app: avisa, e só aplica quando você toca em Atualizar. */
export function useAtualizacao() {
  const [novaVersao, setNovaVersao] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const atualizarRef = useRef<((recarregar?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    atualizarRef.current = registerSW({ onNeedRefresh: () => setNovaVersao(true) });
  }, []);

  async function atualizar() {
    try {
      const config = await lerConfig();
      await criarCopiaDeSeguranca(db, 'antes-atualizar', __APP_VERSION__, dataLogica(new Date(), config.inicioDoDiaHora));
    } catch {
      /* a atualização continua: ela nunca apaga o banco */
    }
    await atualizarRef.current?.(true);
  }

  async function verificar() {
    setMensagem('Verificando…');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) {
        setMensagem('Sem internet ou o app ainda não está pronto para atualizar.');
        return;
      }
      await reg.update();
      setMensagem(reg.waiting || reg.installing ? 'Nova versão encontrada.' : 'Você já está na versão mais recente.');
    } catch {
      setMensagem('Não foi possível verificar agora (sem internet?).');
    }
  }

  return { novaVersao, mensagem, atualizar, verificar };
}

export type Atualizacao = ReturnType<typeof useAtualizacao>;
