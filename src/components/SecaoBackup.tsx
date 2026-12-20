import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, History, Upload } from 'lucide-react';
import type { Copia } from '../types';
import { CONFIG_PADRAO } from '../types';
import { db } from '../database/db';
import { listarCopias, ROTULO_MOTIVO } from '../database/copias';
import { restaurarComSeguranca } from '../database/restauracao';
import { lerConfig, salvarConfig } from '../database/operacoes';
import { useArquivosBackup } from '../hooks/useArquivosBackup';
import { useLive } from '../hooks/useLive';
import { diasDesde } from '../services/avisoBackup';
import { validarBackup, type ResumoBackup } from '../services/backup';
import { baixarArquivo, compartilharArquivo } from '../services/compartilhar';
import { dataLogica } from '../services/datas';
import { dataCurta, dataHora } from '../services/formato';
import { Botao, Cartao } from './ui';

interface Previa {
  rotulo: string;
  texto: string;
  resumo: ResumoBackup;
}

/** Salvar backup, exportar planilha, restaurar e cópias automáticas. */
export function SecaoBackup() {
  const arquivos = useArquivosBackup();
  const config = useLive(() => lerConfig(), [], CONFIG_PADRAO);
  const copias = useLive(() => listarCopias(db), [], [] as Copia[]);
  const seletor = useRef<HTMLInputElement>(null);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [restaurando, setRestaurando] = useState(false);
  const [verCopias, setVerCopias] = useState(false);

  async function salvarBackup() {
    if (!arquivos) return;
    setErro('');
    const r = await compartilharArquivo(arquivos.backup, 'Backup do Diet Tracker');
    if (r === 'indisponivel') baixarArquivo(arquivos.backup);
    if (r === 'compartilhado' || r === 'indisponivel') {
      await salvarConfig({ ultimoBackup: new Date().toISOString() });
      setMensagem(r === 'compartilhado' ? 'Backup enviado. Confira no app Arquivos se ele foi salvo no iCloud Drive.' : 'Backup baixado.');
    } else if (r === 'cancelado') setMensagem('Você cancelou. O backup não foi salvo.');
    else setErro('Não foi possível abrir o compartilhamento. Tente de novo.');
  }

  async function exportarCsv() {
    if (!arquivos) return;
    const r = await compartilharArquivo(arquivos.csv, 'Registros do Diet Tracker');
    if (r === 'indisponivel') baixarArquivo(arquivos.csv);
    if (r === 'erro') setErro('Não foi possível abrir o compartilhamento. Tente de novo.');
  }

  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro('');
    setMensagem('');
    const texto = await arquivo.text();
    const v = await validarBackup(texto);
    if (!v.ok) return setErro(v.erro);
    setPrevia({ rotulo: arquivo.name, texto, resumo: v.resumo });
  }

  async function verCopia(c: Copia) {
    const v = await validarBackup(c.conteudo);
    if (!v.ok) return setErro(`Esta cópia não passou na verificação: ${v.erro}`);
    setPrevia({ rotulo: `${ROTULO_MOTIVO[c.motivo]} · ${dataHora(c.criadaEm)}`, texto: c.conteudo, resumo: v.resumo });
  }

  async function confirmar() {
    if (!previa) return;
    setRestaurando(true);
    const r = await restaurarComSeguranca(db, previa.texto, __APP_VERSION__, dataLogica(new Date(), (await lerConfig()).inicioDoDiaHora));
    setRestaurando(false);
    setPrevia(null);
    if (r.ok) {
      setMensagem(
        `Restaurado: ${r.resumo.registros} registros e ${r.resumo.alimentos} alimentos.${r.copiaDeSegurancaCriada ? ' Seus dados de antes ficaram em Cópias automáticas.' : ''}`,
      );
    } else setErro(r.erro);
  }

  const ultimo = config.ultimoBackup;
  return (
    <>
      <Cartao>
        <h2 className="text-[17px] font-semibold">Backup</h2>
        <p className="mt-1 text-[14px] text-texto2">
          Salve o arquivo no <strong>iCloud Drive</strong> (app Arquivos). É a única proteção se o iPhone apagar os dados do app ou se você apagar o ícone.
        </p>
        <p className="mt-2 text-[14px] font-semibold">
          {ultimo ? `Último backup: ${dataHora(ultimo)} (há ${diasDesde(ultimo, new Date())} dia(s))` : 'Você ainda não salvou nenhum backup.'}
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <Botao variante="principal" disabled={!arquivos} onClick={() => void salvarBackup()}>
            <Download size={17} className="mr-1 inline" aria-hidden="true" /> Salvar backup
          </Botao>
          <Botao variante="contorno" onClick={() => seletor.current?.click()}>
            <Upload size={17} className="mr-1 inline" aria-hidden="true" /> Restaurar de um arquivo
          </Botao>
          <Botao variante="cinza" disabled={!arquivos} onClick={() => void exportarCsv()}>
            <FileSpreadsheet size={17} className="mr-1 inline" aria-hidden="true" /> Exportar planilha dos registros
          </Botao>
          <input
            ref={seletor}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void escolherArquivo(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        <label className="mt-4 flex min-h-11 items-center justify-between gap-3 text-[15px]">
          <span>Avisar quando o backup passar de</span>
          <select
            value={config.avisoBackupDias}
            onChange={(e) => void salvarConfig({ avisoBackupDias: Number(e.target.value) })}
            className="h-11 rounded-xl bg-cinza px-3 text-[16px]"
            aria-label="Dias para o aviso de backup"
          >
            {[3, 7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {n} dias
              </option>
            ))}
          </select>
        </label>
        <label className="mt-1 flex min-h-11 items-center justify-between gap-3 text-[15px]">
          <span>Manter o aviso até eu salvar o backup</span>
          <input type="checkbox" checked={config.avisoBackupFixo} onChange={(e) => void salvarConfig({ avisoBackupFixo: e.target.checked })} className="size-6 accent-[#5cb058]" />
        </label>
        {mensagem && <p className="mt-3 text-[14px]">{mensagem}</p>}
        {erro && (
          <p role="alert" className="mt-3 rounded-xl bg-laranja-claro p-3 text-[14px] text-laranja-texto">
            {erro}
          </p>
        )}
      </Cartao>

      <Cartao>
        <h2 className="text-[17px] font-semibold">Cópias automáticas</h2>
        <p className="mt-1 text-[14px] text-texto2">
          Ficam <strong>neste iPhone, junto com seus dados</strong>, e não substituem o backup no iCloud. Servem para desfazer erros: uma por dia (as últimas 14)
          e uma antes de restaurar ou atualizar.
        </p>
        <Botao variante="cinza" className="mt-3" onClick={() => setVerCopias((v) => !v)}>
          <History size={17} className="mr-1 inline" aria-hidden="true" /> {verCopias ? 'Ocultar cópias' : `Ver cópias (${copias.length})`}
        </Botao>
        {verCopias && (
          <ul className="mt-2">
            {copias.length === 0 && <li className="py-2 text-[14px] text-texto2">Nenhuma cópia ainda.</li>}
            {copias.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 border-t border-linha py-3">
                <div>
                  <div className="text-[15px] font-semibold">{dataHora(c.criadaEm)}</div>
                  <div className="text-[13px] text-texto2">
                    {ROTULO_MOTIVO[c.motivo]} · {c.registros} registros
                  </div>
                </div>
                <Botao variante="contorno" className="!min-h-10 !text-[14px]" onClick={() => void verCopia(c)}>
                  Restaurar
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      {previa && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/35">
          <div role="alertdialog" aria-modal="true" aria-label="Confirmar restauração" className="mx-auto flex w-full max-w-[520px] flex-col gap-3 rounded-t-[28px] bg-white px-5 pt-5" style={{ paddingBottom: 'max(var(--base-segura), 24px)' }}>
            <div className="text-[19px] font-bold">Restaurar este backup?</div>
            <div className="rounded-2xl bg-verde-claro p-3 text-[14px]">
              <div className="font-semibold">{previa.rotulo}</div>
              <div>Feito em {dataHora(previa.resumo.criadoEm)} · app {previa.resumo.versaoApp}</div>
              <div>
                {previa.resumo.registros} registros · {previa.resumo.alimentos} alimentos · {previa.resumo.metas} metas · {previa.resumo.pesos} pesos
              </div>
              <div>Período: {previa.resumo.periodo ? `${dataCurta(previa.resumo.periodo.de)} a ${dataCurta(previa.resumo.periodo.ate)}` : 'sem registros'}</div>
            </div>
            <p className="text-[14px]">
              Isso <strong>substitui tudo</strong> que está no app agora. Antes, o app guarda uma cópia dos dados atuais em Cópias automáticas.
            </p>
            <div className="flex gap-2">
              <Botao variante="cinza" className="flex-1" disabled={restaurando} onClick={() => setPrevia(null)}>
                Cancelar
              </Botao>
              <Botao variante="principal" className="flex-1" disabled={restaurando} onClick={() => void confirmar()}>
                {restaurando ? 'Restaurando…' : 'Restaurar'}
              </Botao>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
