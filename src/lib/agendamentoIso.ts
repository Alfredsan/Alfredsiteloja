/* Agendamento do pedido em ISO 8601 com o fuso da loja (Onda 2).
   O contrato §3 do checkout exige `agendamento` como string ISO com fuso. O
   carrinho só conhece `{ quando: 'hoje'|'amanhã'|dia, horario: 'HH:MM' }`; aqui
   as duas formas conversam, sempre com a data civil do fuso da loja (loja.fuso),
   nunca do navegador. Sem fuso configurado, America/Sao_Paulo. */
import { NOMES_DIA, type Agendamento } from '@/lib/hours';

const DIAS_CURTOS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function offsetDoFuso(fuso: string, instante: Date): string {
  try {
    const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, timeZoneName: 'shortOffset' }).formatToParts(instante);
    const nome = partes.find((p) => p.type === 'timeZoneName')?.value || '';
    const m = nome.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!m) return '+00:00';
    const horas = Number(m[2]);
    const minutos = m[3] ? Number(m[3]) : 0;
    const total = m[1] === '-' ? -(horas * 60 + minutos) : horas * 60 + minutos;
    const sinal = total < 0 ? '-' : '+';
    const abs = Math.abs(total);
    return `${sinal}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  } catch {
    return '+00:00';
  }
}

/** ex.: { quando: 'amanhã', horario: '18:30' } -> '2026-12-16T18:30:00-03:00'. */
export function isoDoAgendamento(
  ag: Agendamento | null | undefined,
  fuso: string | undefined,
  agora: Date = new Date(),
): string | null {
  if (!ag || !ag.horario) return null;
  const f = fuso || 'America/Sao_Paulo';
  /* Data civil de hoje no fuso da loja (YYYY-MM-DD). */
  const base = new Intl.DateTimeFormat('en-CA', {
    timeZone: f, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(agora);
  const semana = new Intl.DateTimeFormat('en-US', { timeZone: f, weekday: 'short' })
    .format(agora).toLowerCase().slice(0, 3);
  const diaBase = DIAS_CURTOS.indexOf(semana as (typeof DIAS_CURTOS)[number]);

  let deslocamento = 0;
  if (ag.quando === 'hoje') deslocamento = 0;
  else if (ag.quando === 'amanhã' || ag.quando === 'amanha') deslocamento = 1;
  else {
    const indice = NOMES_DIA.indexOf(ag.quando);
    if (indice >= 0) deslocamento = diaBase >= 0 ? (indice - diaBase + 7) % 7 : 0;
  }

  const data = new Date(`${base}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + deslocamento);
  const [h, m] = String(ag.horario).split(':').map(Number);
  const sufixo = offsetDoFuso(f, data);
  return `${data.toISOString().slice(0, 10)}T${String(h || 0).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00${sufixo}`;
}
