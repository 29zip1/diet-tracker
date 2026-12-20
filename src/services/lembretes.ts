// Lembretes: um app da Tela de Início não consegue mandar notificação sozinho.
// O app gera um arquivo de calendário (repetindo todo dia, com alerta) e mostra o
// passo a passo para criar a automação no app Atalhos.
import type { Lembrete } from '../types';

const dois = (n: number) => String(n).padStart(2, '0');

function escapar(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Arquivo .ics com um evento diário de 5 minutos e alerta na hora, para cada lembrete. */
export function gerarCalendario(lembretes: Lembrete[], agora: Date = new Date(), url?: string): string {
  const carimbo = `${agora.getUTCFullYear()}${dois(agora.getUTCMonth() + 1)}${dois(agora.getUTCDate())}T${dois(agora.getUTCHours())}${dois(agora.getUTCMinutes())}00Z`;
  const dia = `${agora.getFullYear()}${dois(agora.getMonth() + 1)}${dois(agora.getDate())}`;
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Diet Tracker//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const l of lembretes) {
    const [h, m] = l.hora.split(':').map(Number);
    const fimMin = h * 60 + m + 5;
    const hf = Math.floor(fimMin / 60) % 24;
    const mf = fimMin % 60;
    linhas.push(
      'BEGIN:VEVENT',
      `UID:diet-tracker-${l.id}-${dia}@diet-tracker`,
      `DTSTAMP:${carimbo}`,
      `DTSTART:${dia}T${dois(h)}${dois(m)}00`,
      `DTEND:${dia}T${dois(hf)}${dois(mf)}00`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:${escapar(l.rotulo)}`,
      `DESCRIPTION:${escapar('Abra o Diet Tracker e registre.' + (url ? ' ' + url : ''))}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapar(l.rotulo)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  linhas.push('END:VCALENDAR');
  return linhas.join('\r\n') + '\r\n';
}

export function horaValida(h: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
}
