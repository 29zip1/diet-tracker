// Leitura do texto de uma foto da tabela nutricional, no próprio iPhone (sem internet
// e sem IA). O leitor é grande (cerca de 5 MB) e só é baixado na primeira vez que
// você usa "Fotografar a tabela"; depois fica guardado.
//
// Não é perfeito: por isso o app marca em laranja o que leu e você confere olhando a foto.

const BASE = import.meta.env.BASE_URL;

/** Prepara a foto: tons de cinza, contraste e tamanho bom para a leitura. */
async function prepararImagem(arquivo: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(arquivo);
  const largura = Math.min(2000, Math.max(1200, bmp.width));
  const escala = largura / bmp.width;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  // tons de cinza e limiar simples pela média (tabela preta em fundo claro)
  const n = c.width * c.height;
  const escuro = new Uint8Array(n);
  let soma = 0;
  for (let i = 0; i < d.length; i += 4) soma += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const media = soma / n;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    escuro[j] = y < media * 0.78 ? 1 : 0;
  }
  // tira as linhas da tabela (traços longos), que atrapalham muito a leitura
  const apagar = new Uint8Array(n);
  const minH = Math.round(c.width * 0.12);
  for (let y = 0; y < c.height; y++) {
    let x = 0;
    while (x < c.width) {
      if (!escuro[y * c.width + x]) { x++; continue; }
      let k = x;
      while (k < c.width && escuro[y * c.width + k]) k++;
      if (k - x >= minH) for (let t = x; t < k; t++) apagar[y * c.width + t] = 1;
      x = k;
    }
  }
  const minV = Math.round(c.height * 0.06);
  for (let x = 0; x < c.width; x++) {
    let y = 0;
    while (y < c.height) {
      if (!escuro[y * c.width + x]) { y++; continue; }
      let k = y;
      while (k < c.height && escuro[k * c.width + x]) k++;
      if (k - y >= minV) for (let t = y; t < k; t++) apagar[t * c.width + x] = 1;
      y = k;
    }
  }
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = escuro[j] && !apagar[j] ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export async function lerTextoDaFoto(arquivo: Blob, aoProgresso?: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('por', 1, {
    workerPath: `${BASE}ocr/worker.min.js`,
    corePath: `${BASE}ocr/tesseract-core-simd-lstm.wasm.js`,
    langPath: `${BASE}ocr`,
    cacheMethod: 'write',
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') aoProgresso?.(m.progress);
    },
  });
  try {
    // lê a tabela como um bloco de linhas (funciona melhor sem as grades)
    await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
    const imagem = await prepararImagem(arquivo);
    const r = await worker.recognize(imagem);
    return r.data.text;
  } finally {
    await worker.terminate();
  }
}
