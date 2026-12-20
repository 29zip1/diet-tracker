import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { db } from '../database/db';
import { chaveRef, IndiceAlimentos, type LinhaTbca } from '../services/busca';

interface EstadoIndice {
  indice: IndiceAlimentos;
  /** A tabela TBCA já foi carregada. */
  pronto: boolean;
  erro: boolean;
  /** Muda a cada alteração nos seus alimentos ou no que o app aprendeu. */
  versao: number;
  usos: Map<string, number>;
  medidasAprendidas: Map<string, number>;
}

const indiceGlobal = new IndiceAlimentos();
const Contexto = createContext<EstadoIndice | null>(null);

let carga: Promise<void> | null = null;
function carregarTbca(): Promise<void> {
  if (!carga) {
    carga = fetch(`${import.meta.env.BASE_URL}dados/tbca.json`)
      .then((r) => {
        if (!r.ok) throw new Error('tbca');
        return r.json() as Promise<{ itens: LinhaTbca[] }>;
      })
      .then((j) => indiceGlobal.definirTbca(j.itens))
      .catch((e) => {
        carga = null;
        throw e;
      });
  }
  return carga;
}

export function IndiceProvider({ children }: { children: ReactNode }) {
  const [pronto, setPronto] = useState(indiceGlobal.temTbca);
  const [erro, setErro] = useState(false);
  const [versao, setVersao] = useState(0);
  const [usos, setUsos] = useState(new Map<string, number>());
  const [medidas, setMedidas] = useState(new Map<string, number>());

  useEffect(() => {
    let vivo = true;
    carregarTbca()
      .then(() => vivo && (setPronto(true), setVersao((v) => v + 1)))
      .catch(() => vivo && setErro(true));
    const sub = liveQuery(async () => {
      const [alimentos, aprendizado, medidasAprendidas, registros] = await Promise.all([
        db.alimentos.toArray(),
        db.aprendizado.toArray(),
        db.medidasAprendidas.toArray(),
        db.registros.orderBy('criadoEm').reverse().limit(1500).toArray(),
      ]);
      return { alimentos, aprendizado, medidasAprendidas, registros };
    }).subscribe({
      next: ({ alimentos, aprendizado, medidasAprendidas, registros }) => {
        indiceGlobal.definirMeus(alimentos);
        indiceGlobal.definirAprendizado(aprendizado);
        const u = new Map<string, number>();
        for (const r of registros) {
          const k = chaveRef(r.ref);
          u.set(k, (u.get(k) ?? 0) + 1);
        }
        setUsos(u);
        setMedidas(new Map(medidasAprendidas.map((m) => [m.chave, m.gramas])));
        setVersao((v) => v + 1);
      },
      error: (e) => console.error('Erro ao ler alimentos', e),
    });
    return () => {
      vivo = false;
      sub.unsubscribe();
    };
  }, []);

  const valor = useMemo(
    () => ({ indice: indiceGlobal, pronto, erro, versao, usos, medidasAprendidas: medidas }),
    [pronto, erro, versao, usos, medidas],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useIndice(): EstadoIndice {
  const v = useContext(Contexto);
  if (!v) throw new Error('useIndice fora do IndiceProvider');
  return v;
}
