import { useState } from 'react';
import { Camera, ChevronDown, CircleAlert, ClipboardPaste, Plus, Star, Trash2, X } from 'lucide-react';
import { lerTextoDaFoto } from '../services/ocr';
import { lerRotuloDaFoto } from '../services/rotuloFoto';
import type { RotuloLido } from '../services/rotulo';
import type { Alimento, FonteAlimento, Medida } from '../types';
import { NOME_FONTE } from '../types';
import { db } from '../database/db';
import { salvarAlimento } from '../database/operacoes';
import { conferirCalorias, lerRotulo } from '../services/rotulo';
import { lerNumero } from '../services/numeros';
import { decimal } from '../services/formato';
import type { ProdutoOff } from '../services/off';
import { normalizar } from '../services/texto';
import { Botao, CampoNumero, CampoTexto, Folha, Segmentos } from './ui';

interface Props {
  existente?: Alimento;
  nomeInicial?: string;
  produtoOff?: ProdutoOff;
  codigoBarras?: string;
  aoFechar: () => void;
  aoSalvo: (a: Alimento) => void;
}

const n = (v: number | undefined) => (v === undefined ? '' : decimal(v, 2));

export function FormAlimento({ existente, nomeInicial, produtoOff, codigoBarras, aoFechar, aoSalvo }: Props) {
  const ini = existente;
  const [nome, setNome] = useState(ini?.nome ?? produtoOff?.nome ?? nomeInicial ?? '');
  const [marca, setMarca] = useState(ini?.marca ?? produtoOff?.marca ?? '');
  const [base, setBase] = useState<'g' | 'ml'>(ini?.base ?? produtoOff?.base ?? 'g');
  // Do Open Food Facts incompleto, nada de 0: o campo fica vazio para você preencher.
  const off = produtoOff && !produtoOff.incompleto ? produtoOff : undefined;
  const [kcal, setKcal] = useState(n(ini?.por100.kcal ?? off?.por100.kcal));
  const [prot, setProt] = useState(n(ini?.por100.prot ?? off?.por100.prot));
  const [carb, setCarb] = useState(n(ini?.por100.carb ?? off?.por100.carb));
  const [gord, setGord] = useState(n(ini?.por100.gord ?? off?.por100.gord));
  const ext = ini?.extras ?? off?.extras;
  const [acucares, setAcucares] = useState(n(ext?.acucares));
  const [acucaresAdic, setAcucaresAdic] = useState(n(ext?.acucaresAdic));
  const [saturada, setSaturada] = useState(n(ext?.saturada));
  const [trans, setTrans] = useState(n(ext?.trans));
  const [fibra, setFibra] = useState(n(ini?.fibra ?? ext?.fibra ?? off?.fibra));
  const [sodio, setSodio] = useState(n(ext?.sodio));
  const [porcao, setPorcao] = useState(n(ini?.porcaoGramas ?? off?.porcaoGramas));
  const [verMais, setVerMais] = useState(!!ext && Object.values(ext).some((v) => v !== undefined));
  /** Campos que o leitor da foto preencheu: ficam em laranja até você conferir. */
  const [lidosDaFoto, setLidosDaFoto] = useState<Set<string>>(new Set());
  const [foto, setFoto] = useState<string | null>(null);
  const [lendoFoto, setLendoFoto] = useState<number | null>(null);
  const [fonte, setFonte] = useState<FonteAlimento>(ini?.fonte ?? (produtoOff ? 'off' : 'rotulo'));
  const [apelidos, setApelidos] = useState<string[]>(ini?.apelidos ?? []);
  const [novoApelido, setNovoApelido] = useState('');
  const [medidas, setMedidas] = useState<Medida[]>(ini?.medidas ?? []);
  const [medidaNome, setMedidaNome] = useState('');
  const [medidaGramas, setMedidaGramas] = useState('');
  const [codigo, setCodigo] = useState(ini?.codigoBarras ?? produtoOff?.codigo ?? codigoBarras ?? '');
  const [favorito, setFavorito] = useState(ini?.favorito ?? false);
  const [rotulo, setRotulo] = useState('');
  const [verRotulo, setVerRotulo] = useState(!ini && !produtoOff);
  const [mensagemRotulo, setMensagemRotulo] = useState('');
  const [mensagemFoto, setMensagemFoto] = useState('');
  const [duplicado, setDuplicado] = useState<Alimento | null>(null);
  const [erro, setErro] = useState('');

  const valores = {
    kcal: lerNumero(kcal),
    prot: lerNumero(prot),
    carb: lerNumero(carb),
    gord: lerNumero(gord),
  };
  const completo = nome.trim() && Object.values(valores).every((v) => v !== null && v >= 0);
  const opcional = (t: string) => {
    const v = lerNumero(t);
    return v === null ? undefined : v;
  };
  const conferencia = completo ? conferirCalorias(valores as { kcal: number; prot: number; carb: number; gord: number }) : null;

  function aplicarRotulo(r: RotuloLido, daFoto: boolean) {
    const p = r.por100;
    const lidos = new Set<string>();
    const por = (v: number | undefined, set: (x: string) => void, chave: string) => {
      if (v === undefined) return;
      set(n(v));
      lidos.add(chave);
    };
    por(p.kcal, setKcal, 'kcal');
    por(p.prot, setProt, 'prot');
    por(p.carb, setCarb, 'carb');
    por(p.gord, setGord, 'gord');
    por(p.acucares, setAcucares, 'acucares');
    por(p.acucaresAdic, setAcucaresAdic, 'acucaresAdic');
    por(p.saturada, setSaturada, 'saturada');
    por(p.trans, setTrans, 'trans');
    por(p.fibra, setFibra, 'fibra');
    por(p.sodio, setSodio, 'sodio');
    if (r.porcaoGramas) {
      setPorcao(n(r.porcaoGramas));
      lidos.add('porcao');
    }
    if ([...lidos].some((k) => !['kcal', 'prot', 'carb', 'gord'].includes(k))) setVerMais(true);
    if (daFoto) setLidosDaFoto(lidos);
    setBase(r.base);
    setFonte('rotulo');
    return { r, lidos };
  }

  async function aoEscolherFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    setFoto(URL.createObjectURL(arquivo));
    setLendoFoto(0);
    setMensagemFoto('');
    try {
      const texto = await lerTextoDaFoto(arquivo, (p) => setLendoFoto(p));
      const lido = lerRotuloDaFoto(texto);
      if (!lido.seguro) {
        setLidosDaFoto(new Set());
        setMensagemFoto('Não consegui ler os números da foto com segurança, então não preenchi nada. Digite olhando a foto acima, ou tire outra mais de perto e reta.');
        return;
      }
      const { lidos } = aplicarRotulo(lido, true);
      // o que a foto não leu com segurança fica em branco (não fica valor antigo de outra fonte)
      if (!lidos.has('kcal')) setKcal('');
      if (!lidos.has('prot')) setProt('');
      if (!lidos.has('carb')) setCarb('');
      if (!lidos.has('gord')) setGord('');
      const quatro = ['kcal', 'prot', 'carb', 'gord'].filter((k) => lidos.has(k)).length;
      setMensagemFoto(
        quatro === 4
          ? 'Li os 4 valores principais. Os números em laranja vieram da foto: confira cada um olhando a imagem.'
          : `Li ${quatro} de 4 valores principais com segurança. Os em laranja vieram da foto; o que ficou em branco, digite olhando a imagem.`,
      );
    } catch {
      setMensagemFoto('Não consegui abrir o leitor da foto agora (na primeira vez ele precisa de internet). Digite os valores olhando a foto.');
    } finally {
      setLendoFoto(null);
    }
  }

  function lerTextoDoRotulo() {
    const { r, lidos: lidosSet } = aplicarRotulo(lerRotulo(rotulo), false);
    const p = r.por100;
    const lidos = ['kcal', 'prot', 'carb', 'gord'].filter((k) => lidosSet.has(k) && (p as Record<string, number | undefined>)[k] !== undefined).length;
    if (r.porcaoGramas && !medidas.some((m) => m.nome === 'Porção do rótulo')) {
      setMedidas((m) => [...m, { nome: 'Porção do rótulo', gramas: r.porcaoGramas! }]);
    }
    setMensagemRotulo(
      lidos === 0
        ? 'Não consegui ler números neste texto. Digite os valores nos campos abaixo.'
        : `${r.observacao} Li ${lidos} de 4 valores. Confira com a embalagem.`,
    );
  }

  async function colar() {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setRotulo(t);
    } catch {
      setMensagemRotulo('Toque e segure na caixa abaixo e escolha “Colar”.');
    }
  }

  async function salvar(ignorarDuplicado = false) {
    if (!completo) {
      setErro('Preencha o nome e os quatro valores (pode ser 0).');
      return;
    }
    if (!ignorarDuplicado && !ini) {
      const todos = await db.alimentos.toArray();
      const chave = normalizar(nome);
      const parecido = todos.find(
        (a) =>
          normalizar(a.nome) === chave ||
          (Math.abs(a.por100.kcal - valores.kcal!) < 1 &&
            Math.abs(a.por100.prot - valores.prot!) < 0.2 &&
            Math.abs(a.por100.carb - valores.carb!) < 0.2 &&
            Math.abs(a.por100.gord - valores.gord!) < 0.2),
      );
      if (parecido) {
        setDuplicado(parecido);
        return;
      }
    }
    const dados: Omit<Alimento, 'id' | 'criadoEm' | 'editadoEm'> & { id?: string } = {
      id: ini?.id,
      tipo: ini?.tipo ?? 'alimento',
      nome: nome.trim(),
      marca: marca.trim() || undefined,
      fonte,
      base,
      por100: { kcal: valores.kcal!, prot: valores.prot!, carb: valores.carb!, gord: valores.gord! },
      fibra: opcional(fibra),
      extras: {
        acucares: opcional(acucares),
        acucaresAdic: opcional(acucaresAdic),
        saturada: opcional(saturada),
        trans: opcional(trans),
        fibra: opcional(fibra),
        sodio: opcional(sodio),
      },
      porcaoGramas: opcional(porcao),
      apelidos,
      medidas:
        opcional(porcao) && !medidas.some((m) => /porç/i.test(m.nome)) ? [...medidas, { nome: '1 porção da embalagem', gramas: opcional(porcao)! }] : medidas,
      favorito,
      codigoBarras: codigo.replace(/\D/g, '') || undefined,
      ingredientes: ini?.ingredientes,
      pesoFinal: ini?.pesoFinal,
    };
    const id = await salvarAlimento(dados);
    const salvo = await db.alimentos.get(id);
    if (salvo) aoSalvo(salvo);
  }

  return (
    <Folha
      titulo={ini ? 'Editar alimento' : 'Novo alimento'}
      aoFechar={aoFechar}
      cheia
      rodape={
        duplicado ? (
          <div className="flex flex-col gap-2">
            <p className="text-[14px]">
              Já existe “{duplicado.nome}” com nome ou valores iguais. Quer cadastrar mesmo assim?
            </p>
            <div className="flex gap-2">
              <Botao variante="cinza" className="flex-1" onClick={() => setDuplicado(null)}>
                Voltar
              </Botao>
              <Botao variante="principal" className="flex-1" onClick={() => void salvar(true)}>
                Cadastrar assim mesmo
              </Botao>
            </div>
          </div>
        ) : (
          <Botao variante="principal" className="w-full" onClick={() => void salvar()}>
            Salvar alimento
          </Botao>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {produtoOff && (
          <div className="rounded-2xl bg-amarelo-claro p-3 text-[14px] leading-snug">
            {produtoOff.soPreparado ? (
              <p>
                A base de marcas (Open Food Facts) só tem os valores da bebida <strong>preparada</strong> deste produto, não do produto como vem na
                embalagem. Fotografe a tabela ou cole o texto do rótulo para cadastrar os valores certos.
              </p>
            ) : produtoOff.incompleto ? (
              <p>A base de marcas (Open Food Facts) não tem a tabela completa deste produto. Fotografe a tabela ou cole o texto do rótulo.</p>
            ) : (
              <p>Dados do Open Food Facts, uma base feita por voluntários. Confira com o rótulo da embalagem antes de salvar.</p>
            )}
            {produtoOff.avisos.map((a) => (
              <p key={a} className="mt-1 flex items-start gap-1 font-semibold text-laranja-texto">
                <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> {a}
              </p>
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-borda p-3">
          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-verde text-[16px] font-semibold text-white active:bg-verde-escuro">
            <Camera size={20} aria-hidden="true" /> Fotografar a tabela
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void aoEscolherFoto(e.target.files?.[0])} />
          </label>
          {foto && (
            <div className="mt-2 max-h-[45vh] overflow-auto rounded-xl bg-cinza" style={{ touchAction: 'pan-x pan-y pinch-zoom' }}>
              <img src={foto} alt="Foto da tabela nutricional" className="w-full" />
            </div>
          )}
          {lendoFoto !== null && (
            <p className="mt-2 text-[14px] text-texto2">
              Lendo a foto… {Math.round(lendoFoto * 100)}%{lendoFoto === 0 ? ' (na primeira vez o leitor é baixado, uns 5 MB)' : ''}
            </p>
          )}
          {mensagemFoto && lendoFoto === null && <p className="mt-2 text-[14px] font-semibold">{mensagemFoto}</p>}
          {!foto && <p className="mt-2 text-[13px] text-texto2">Aponte para a tabela nutricional, bem de perto e reta. O app preenche o que conseguir ler, e você confere olhando a foto.</p>}
        </div>

        {verRotulo ? (
          <div className="rounded-2xl bg-verde-claro p-3">
            <p className="text-[15px] font-semibold">Copiar do rótulo</p>
            <p className="mt-1 text-[14px] leading-snug text-texto2">
              Abra a Câmera, aponte para a tabela nutricional e toque no ícone de texto (Texto ao Vivo). Toque em “Copiar tudo”, volte aqui e cole
              abaixo.
            </p>
            <textarea
              value={rotulo}
              onChange={(e) => setRotulo(e.target.value)}
              rows={4}
              placeholder="Cole aqui o texto da tabela nutricional"
              className="mt-2 w-full rounded-xl bg-white p-3 text-[16px] outline-none"
              aria-label="Texto do rótulo"
            />
            <div className="mt-2 flex gap-2">
              <Botao variante="cinza" className="!min-h-10 !bg-white !text-[14px]" onClick={() => void colar()}>
                <ClipboardPaste size={16} className="mr-1 inline" aria-hidden="true" /> Colar
              </Botao>
              <Botao variante="principal" className="!min-h-10 flex-1 !text-[14px]" disabled={!rotulo.trim()} onClick={lerTextoDoRotulo}>
                Preencher com o rótulo
              </Botao>
            </div>
            {mensagemRotulo && <p className="mt-2 text-[14px]">{mensagemRotulo}</p>}
          </div>
        ) : (
          <button type="button" onClick={() => setVerRotulo(true)} className="h-10 self-start text-[15px] font-semibold text-verde-escuro">
            Preencher copiando o texto do rótulo
          </button>
        )}

        <CampoTexto rotulo="Nome" valor={nome} aoMudar={setNome} placeholder="Ex.: Whey Isolate" />
        <CampoTexto rotulo="Marca (opcional)" valor={marca} aoMudar={setMarca} />

        <div>
          <span className="mb-2 block text-[14px] font-medium text-texto2">Os valores são por</span>
          <Segmentos
            rotulo="Base dos valores"
            valor={base}
            aoMudar={setBase}
            opcoes={[
              { valor: 'g', texto: '100 g' },
              { valor: 'ml', texto: '100 ml' },
            ]}
          />
        </div>

        <p className="-mb-2 text-[13px] text-texto2">Na ordem do rótulo, por 100 {base}:</p>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['kcal', 'Valor energético', kcal, setKcal, 'kcal'],
              ['carb', 'Carboidratos', carb, setCarb, 'g'],
              ['prot', 'Proteínas', prot, setProt, 'g'],
              ['gord', 'Gorduras totais', gord, setGord, 'g'],
            ] as const
          ).map(([chave, rotuloCampo, v, set, suf]) => (
            <div key={chave} className={lidosDaFoto.has(chave) ? 'rounded-2xl ring-2 ring-laranja' : ''}>
              <CampoNumero
                rotulo={rotuloCampo}
                valor={v}
                aoMudar={(x) => {
                  set(x);
                  setLidosDaFoto((l) => {
                    const c = new Set(l);
                    c.delete(chave);
                    return c;
                  });
                }}
                sufixo={suf}
              />
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setVerMais((x) => !x)} className="-mt-1 flex h-10 items-center gap-1 self-start text-[15px] font-semibold text-verde-escuro">
          <ChevronDown size={17} className={verMais ? 'rotate-180' : ''} aria-hidden="true" /> Mais informações do rótulo
        </button>
        {verMais && (
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['acucares', 'Açúcares totais', acucares, setAcucares, 'g'],
                ['acucaresAdic', 'Açúcares adicionados', acucaresAdic, setAcucaresAdic, 'g'],
                ['saturada', 'Gorduras saturadas', saturada, setSaturada, 'g'],
                ['trans', 'Gorduras trans', trans, setTrans, 'g'],
                ['fibra', 'Fibras', fibra, setFibra, 'g'],
                ['sodio', 'Sódio', sodio, setSodio, 'mg'],
                ['porcao', 'Porção da embalagem', porcao, setPorcao, base],
              ] as const
            ).map(([chave, rotuloCampo, v, set, suf]) => (
              <div key={chave} className={lidosDaFoto.has(chave) ? 'rounded-2xl ring-2 ring-laranja' : ''}>
                <CampoNumero rotulo={rotuloCampo} valor={v} aoMudar={(x) => set(x)} sufixo={suf} />
              </div>
            ))}
            <p className="col-span-2 text-[13px] text-texto2">Opcional. Vazio quer dizer “não informado”; aparece como “—” na tabela do alimento.</p>
          </div>
        )}
        {conferencia && (
          <p className={`rounded-xl p-3 text-[14px] ${conferencia.ok ? 'bg-cinza text-texto2' : 'bg-amarelo-claro text-laranja-texto'}`}>
            {conferencia.ok
              ? `Conferido: os macros somam ${conferencia.calculado} kcal, perto das ${valores.kcal} kcal informadas.`
              : `Atenção: os macros somam ${conferencia.calculado} kcal, mas as calorias informadas são ${valores.kcal}. Confira se algum número foi lido errado.`}
          </p>
        )}

        <div>
          <span className="mb-1 block text-[14px] font-medium text-texto2">Apelidos (como você fala este alimento)</span>
          <div className="flex flex-wrap gap-2">
            {apelidos.map((a) => (
              <span key={a} className="flex h-9 items-center gap-1 rounded-full bg-cinza pl-3 pr-1 text-[15px]">
                {a}
                <button type="button" aria-label={`Remover apelido ${a}`} onClick={() => setApelidos((l) => l.filter((x) => x !== a))} className="flex size-7 items-center justify-center">
                  <X size={14} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={novoApelido}
              onChange={(e) => setNovoApelido(e.target.value)}
              placeholder="Ex.: whey, leite da Camponesa"
              className="h-11 min-w-0 flex-1 rounded-xl bg-cinza px-3 outline-none"
              aria-label="Novo apelido"
            />
            <Botao
              variante="cinza"
              className="!min-h-11"
              disabled={!novoApelido.trim()}
              onClick={() => {
                const v = novoApelido.trim();
                if (v && !apelidos.includes(v)) setApelidos((l) => [...l, v]);
                setNovoApelido('');
              }}
            >
              <Plus size={18} aria-label="Adicionar apelido" />
            </Botao>
          </div>
        </div>

        <div>
          <span className="mb-1 block text-[14px] font-medium text-texto2">Medidas caseiras</span>
          <ul className="flex flex-col">
            {medidas.map((m, i) => (
              <li key={`${m.nome}${i}`} className="flex items-center justify-between border-b border-linha py-2 text-[15px]">
                <span>
                  1 {m.nome} = {decimal(m.gramas, 1)} {base}
                </span>
                <button type="button" aria-label={`Remover ${m.nome}`} onClick={() => setMedidas((l) => l.filter((_, k) => k !== i))} className="flex size-9 items-center justify-center text-texto2">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <input
              value={medidaNome}
              onChange={(e) => setMedidaNome(e.target.value)}
              placeholder="scoop, fatia, colher de sopa"
              className="h-11 min-w-0 flex-1 rounded-xl bg-cinza px-3 outline-none"
              aria-label="Nome da medida"
            />
            <input
              value={medidaGramas}
              inputMode="decimal"
              onChange={(e) => setMedidaGramas(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder={base}
              className="h-11 w-20 rounded-xl bg-cinza px-3 outline-none"
              aria-label="Gramas da medida"
            />
            <Botao
              variante="cinza"
              className="!min-h-11"
              disabled={!medidaNome.trim() || !((lerNumero(medidaGramas) ?? 0) > 0)}
              onClick={() => {
                setMedidas((l) => [...l, { nome: medidaNome.trim(), gramas: lerNumero(medidaGramas)! }]);
                setMedidaNome('');
                setMedidaGramas('');
              }}
            >
              <Plus size={18} aria-label="Adicionar medida" />
            </Botao>
          </div>
        </div>

        <CampoTexto rotulo="Código de barras (opcional)" valor={codigo} aoMudar={setCodigo} />

        <div className="flex items-center justify-between">
          <span className="text-[15px]">Fonte: {NOME_FONTE[fonte]}</span>
          <button
            type="button"
            onClick={() => setFavorito((f) => !f)}
            aria-pressed={favorito}
            className="flex h-10 items-center gap-1.5 rounded-full bg-cinza px-3 text-[15px] font-semibold"
          >
            <Star size={17} className={favorito ? 'fill-amarelo text-amarelo' : ''} aria-hidden="true" />
            {favorito ? 'Favorito' : 'Favoritar'}
          </button>
        </div>
        {erro && <p className="text-[14px] text-vermelho">{erro}</p>}
      </div>
    </Folha>
  );
}
