import { useRef, useState } from 'react';
import Dexie from 'dexie';
import { db } from '../database/db';
import { abrirBancoComSeguranca } from '../database/iniciar';
import { aplicarBackup, nomeArquivoBackup, serializarBackup, validarBackup, type ArquivoBackup, type ResumoBackup } from '../services/backup';
import { baixarArquivo, compartilharArquivo } from '../services/compartilhar';
import { dataLogica } from '../services/datas';
import { Botao } from './ui';

/** Se o banco não abrir, o app NÃO começa do zero em silêncio. */
export function TelaFalhaBanco({ erro, dadosLegados, aoTentarDeNovo }: { erro: string; dadosLegados: ArquivoBackup | null; aoTentarDeNovo: () => void }) {
  const seletor = useRef<HTMLInputElement>(null);
  const [mensagem, setMensagem] = useState('');
  const [previa, setPrevia] = useState<{ texto: string; resumo: ResumoBackup } | null>(null);
  const versaoNova = erro.includes('mais nova');
  const temLegado = !!dadosLegados && (dadosLegados.contagens.registros > 0 || dadosLegados.contagens.alimentos > 0);

  async function salvarLegado() {
    if (!dadosLegados) return;
    const arquivo = new File([serializarBackup(dadosLegados)], nomeArquivoBackup(new Date(), 'json', 'diet-tracker-dados-lidos'), { type: 'application/json' });
    const r = await compartilharArquivo(arquivo, 'Dados lidos do Diet Tracker');
    if (r === 'indisponivel') baixarArquivo(arquivo);
  }

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    const texto = await arquivo.text();
    const v = await validarBackup(texto);
    if (!v.ok) return setMensagem(v.erro);
    setMensagem('');
    setPrevia({ texto, resumo: v.resumo });
  }

  async function restaurar() {
    if (!previa) return;
    const v = await validarBackup(previa.texto);
    if (!v.ok) return;
    try {
      db.close();
      await Dexie.delete(db.name);
      const r = await abrirBancoComSeguranca(db, __APP_VERSION__, dataLogica(new Date(), 0));
      if (!r.ok) throw new Error(r.erro);
      await aplicarBackup(db, v.arquivo);
      aoTentarDeNovo();
    } catch {
      setMensagem('Não consegui restaurar. Seus dados não foram alterados além do que já estava com problema.');
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-[520px] flex-col gap-4 overflow-y-auto px-5" style={{ paddingTop: 'calc(var(--topo-seguro) + 16px)', paddingBottom: 32 }}>
      <h1 className="text-[24px] font-bold leading-tight">Não consegui abrir seus dados</h1>
      <p className="text-[15px]">{erro}</p>
      <p className="text-[14px] text-texto2">
        O app <strong>não vai começar do zero</strong> sem você saber. Nada foi apagado por isso.
      </p>
      <Botao variante="principal" onClick={aoTentarDeNovo}>
        Tentar de novo
      </Botao>
      {temLegado && (
        <Botao variante="contorno" onClick={() => void salvarLegado()}>
          Salvar os dados que consegui ler
        </Botao>
      )}
      {!versaoNova && (
        <Botao variante="contorno" onClick={() => seletor.current?.click()}>
          Já tenho backup? Restaurar
        </Botao>
      )}
      <input
        ref={seletor}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          void escolher(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {mensagem && <p className="rounded-xl bg-laranja-claro p-3 text-[14px] text-laranja-texto">{mensagem}</p>}
      {previa && (
        <div className="rounded-2xl border border-borda p-4 text-[14px]">
          <div className="text-[16px] font-bold">Restaurar este backup?</div>
          <p className="mt-2">
            {previa.resumo.registros} registros · {previa.resumo.alimentos} alimentos. O banco que não abre será substituído por este backup.
          </p>
          <div className="mt-3 flex gap-2">
            <Botao variante="cinza" className="flex-1" onClick={() => setPrevia(null)}>
              Cancelar
            </Botao>
            <Botao variante="principal" className="flex-1" onClick={() => void restaurar()}>
              Restaurar
            </Botao>
          </div>
        </div>
      )}
    </div>
  );
}
