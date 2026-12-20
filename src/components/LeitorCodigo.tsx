import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { Botao, Folha } from './ui';

type Leitor = (entrada: Blob | ImageData) => Promise<string | null>;

let leitorPronto: Promise<Leitor> | null = null;

/** Carrega o leitor de código de barras (fica guardado no iPhone, funciona sem internet). */
function carregarLeitor(): Promise<Leitor> {
  if (!leitorPronto) {
    leitorPronto = (async () => {
      const [{ readBarcodes, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
        import('zxing-wasm/reader'),
        import('zxing-wasm/reader/zxing_reader.wasm?url'),
      ]);
      prepareZXingModule({
        overrides: {
          locateFile: (caminho: string, prefixo: string) => (caminho.endsWith('.wasm') ? wasmUrl : prefixo + caminho),
        },
        fireImmediately: true,
      });
      return async (entrada: Blob | ImageData) => {
        const r = await readBarcodes(entrada, {
          formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'],
          tryHarder: true,
          maxNumberOfSymbols: 1,
        });
        const ok = r.find((x) => x.isValid && x.text);
        return ok ? ok.text : null;
      };
    })().catch((e) => {
      leitorPronto = null;
      throw e;
    });
  }
  return leitorPronto;
}

export function LeitorCodigo({ aoFechar, aoLer }: { aoFechar: () => void; aoLer: (codigo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const foto = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<'abrindo' | 'lendo' | 'sem-camera'>('abrindo');
  const [digitado, setDigitado] = useState('');
  const [mensagem, setMensagem] = useState('');
  const lido = useRef(false);

  useEffect(() => {
    let parar = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    const canvas = document.createElement('canvas');
    (async () => {
      try {
        const ler = await carregarLeitor();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (parar || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        setEstado('lendo');
        const passo = async () => {
          if (parar || lido.current || !video.current) return;
          const v = video.current;
          if (v.videoWidth > 0) {
            // lê só a faixa do meio, onde fica o código
            const w = v.videoWidth;
            const h = Math.round(v.videoHeight * 0.5);
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, Math.round(v.videoHeight * 0.25), w, h, 0, 0, w, h);
              try {
                const codigo = await ler(ctx.getImageData(0, 0, w, h));
                if (codigo && !lido.current) {
                  lido.current = true;
                  navigator.vibrate?.(60);
                  aoLer(codigo);
                  return;
                }
              } catch {
                /* tenta de novo no próximo quadro */
              }
            }
          }
          timer = window.setTimeout(() => void passo(), 250);
        };
        void passo();
      } catch {
        if (!parar) setEstado('sem-camera');
      }
    })();
    return () => {
      parar = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [aoLer]);

  async function lerFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    setMensagem('Lendo a foto…');
    try {
      const ler = await carregarLeitor();
      const codigo = await ler(arquivo);
      if (codigo) {
        lido.current = true;
        aoLer(codigo);
      } else setMensagem('Não achei um código nesta foto. Tente mais perto e com boa luz, ou digite os números.');
    } catch {
      setMensagem('Não consegui ler a foto. Digite os números do código.');
    }
  }

  return (
    <Folha titulo="Código de barras" aoFechar={aoFechar}>
      <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: '4 / 3' }}>
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {estado === 'lendo' && <div className="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 bg-vermelho/80" />}
        {estado !== 'lendo' && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[15px] text-white">
            {estado === 'abrindo' ? 'Abrindo a câmera…' : 'Não consegui abrir a câmera. Use a foto ou digite os números.'}
          </div>
        )}
      </div>
      <p className="mt-2 text-[14px] text-texto2">Aponte para o código de barras, com a linha vermelha sobre ele.</p>
      <div className="mt-3 flex gap-2">
        <Botao variante="cinza" className="flex-1" onClick={() => foto.current?.click()}>
          <Camera size={18} className="mr-1 inline" aria-hidden="true" /> Tirar foto
        </Botao>
        <input
          ref={foto}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void lerFoto(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <div className="mt-3 flex gap-2">
        <input
          inputMode="numeric"
          value={digitado}
          onChange={(e) => setDigitado(e.target.value.replace(/\D/g, ''))}
          placeholder="Ou digite os números"
          className="h-12 min-w-0 flex-1 rounded-2xl bg-cinza px-4 outline-none"
          aria-label="Números do código de barras"
        />
        <Botao variante="principal" disabled={digitado.length < 8} onClick={() => aoLer(digitado)}>
          Buscar
        </Botao>
      </div>
      {mensagem && <p className="mt-2 text-[14px]">{mensagem}</p>}
    </Folha>
  );
}
