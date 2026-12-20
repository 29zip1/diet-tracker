import { useState } from 'react';
import { ClipboardPaste, Plus, Star, Trash2, X } from 'lucide-react';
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
  const [kcal, setKcal] = useState(n(ini?.por100.kcal ?? produtoOff?.por100.kcal));
  const [prot, setProt] = useState(n(ini?.por100.prot ?? produtoOff?.por100.prot));
  const [carb, setCarb] = useState(n(ini?.por100.carb ?? produtoOff?.por100.carb));
  const [gord, setGord] = useState(n(ini?.por100.gord ?? produtoOff?.por100.gord));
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
  const [duplicado, setDuplicado] = useState<Alimento | null>(null);
  const [erro, setErro] = useState('');

  const valores = {
    kcal: lerNumero(kcal),
    prot: lerNumero(prot),
    carb: lerNumero(carb),
    gord: lerNumero(gord),
  };
  const completo = nome.trim() && Object.values(valores).every((v) => v !== null && v >= 0);
  const conferencia = completo ? conferirCalorias(valores as { kcal: number; prot: number; carb: number; gord: number }) : null;

  function lerTextoDoRotulo() {
    const r = lerRotulo(rotulo);
    const p = r.por100;
    if (p.kcal !== undefined) setKcal(n(p.kcal));
    if (p.prot !== undefined) setProt(n(p.prot));
    if (p.carb !== undefined) setCarb(n(p.carb));
    if (p.gord !== undefined) setGord(n(p.gord));
    setBase(r.base);
    setFonte('rotulo');
    const lidos = ['kcal', 'prot', 'carb', 'gord'].filter((k) => (p as Record<string, number | undefined>)[k] !== undefined).length;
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
      apelidos,
      medidas,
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
          <p className="rounded-2xl bg-amarelo-claro p-3 text-[14px]">
            Dados do Open Food Facts, uma base feita por voluntários. Confira com o rótulo da embalagem antes de salvar.
            {produtoOff.incompleto && ' Faltam alguns valores.'}
          </p>
        )}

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

        <div className="grid grid-cols-2 gap-3">
          <CampoNumero rotulo="Calorias" valor={kcal} aoMudar={setKcal} sufixo="kcal" />
          <CampoNumero rotulo="Proteína" valor={prot} aoMudar={setProt} sufixo="g" />
          <CampoNumero rotulo="Carboidrato" valor={carb} aoMudar={setCarb} sufixo="g" />
          <CampoNumero rotulo="Gordura" valor={gord} aoMudar={setGord} sufixo="g" />
        </div>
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
