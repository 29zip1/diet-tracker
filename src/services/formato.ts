// Números e datas do jeito brasileiro.
import type { DataLocal } from '../types';
import { paraDate } from './datas';

export function inteiro(n: number): string {
  return Math.round(n).toLocaleString('pt-BR');
}

export function decimal(n: number, casas = 1): string {
  const f = 10 ** casas;
  return (Math.round(n * f) / f).toLocaleString('pt-BR', { maximumFractionDigits: casas });
}

/** Gramas: inteiro acima de 10, uma casa abaixo. */
export function gramas(n: number): string {
  return Math.abs(n) >= 10 ? inteiro(n) : decimal(n, 1);
}

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const DIAS_CURTOS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];

export function diaPorExtenso(data: DataLocal): string {
  const d = paraDate(data);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

export function nomeDoDia(data: DataLocal): string {
  return DIAS[paraDate(data).getDay()];
}

export function letraDoDia(data: DataLocal): string {
  return DIAS_CURTOS[paraDate(data).getDay()];
}

export function diaMes(data: DataLocal): string {
  const d = paraDate(data);
  return `${d.getDate()} de ${MESES_CURTOS[d.getMonth()]}`;
}

export function dataCurta(data: DataLocal): string {
  const [a, m, d] = data.split('-');
  return `${d}/${m}/${a}`;
}

export function nomeDoMes(data: DataLocal): string {
  const d = paraDate(data);
  return `${MESES[d.getMonth()][0].toUpperCase()}${MESES[d.getMonth()].slice(1)} de ${d.getFullYear()}`;
}

export function dataHora(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
