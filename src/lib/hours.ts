/* Horário de funcionamento — portado do HTML original (horaLoja, toMin,
   hhmm, statusLoja). Única mudança: `agora` pode ser passado, para teste. */
import type { Loja } from '@/types/cardapio';

export const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Dia da semana (0 = domingo) e minuto do dia no fuso da loja. */
export function horaLoja(fuso?: string, agora: Date = new Date()): { dia: number; min: number } {
  const f = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso || 'America/Sao_Paulo', hour12: false,
    weekday: 'short', hour: '2-digit', minute: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(agora).map((x) => [x.type, x.value]));
  const dias: Record<string, number> = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, 'sáb': 6, sab: 6 };
  const key = (p.weekday || '').toLowerCase().replace('.', '').slice(0, 3);
  const dia = dias[key];
  return { dia: dia === undefined ? agora.getDay() : dia, min: +p.hour * 60 + +p.minute };
}

export const toMin = (hhmm: string): number => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const hhmm = (s: string): string => String(s).replace(/:00$/, 'h').replace(':', 'h');

export interface StatusLoja { aberta: boolean; texto: string }

/* Uma faixa cujo fim é menor que o início vira a noite: 18:00–01:00 segue
   aberta depois da meia-noite, e por isso o dia anterior também é checado. */
export function statusLoja(cfg: Pick<Loja, 'semana' | 'fuso'> | null | undefined, agora: Date = new Date()): StatusLoja {
  const semana = (cfg && cfg.semana) || {};
  const { dia, min } = horaLoja(cfg ? cfg.fuso : undefined, agora);
  const faixasDe = (d: number) => semana[d] || semana[String(d)] || [];
  const hoje = faixasDe(dia);

  for (const f of faixasDe((dia + 6) % 7)) {
    const ini = toMin(f[0]), fim = toMin(f[1]);
    if (fim <= ini && min <= fim) return { aberta: true, texto: `Aberta até ${hhmm(f[1])}` };
  }
  for (const f of hoje) {
    const ini = toMin(f[0]), fim = toMin(f[1]);
    const dentro = fim > ini ? (min >= ini && min <= fim) : min >= ini;
    if (dentro) return { aberta: true, texto: `Aberta até ${hhmm(f[1])}` };
  }

  const prox = hoje.find((f) => min < toMin(f[0]));
  if (prox) return { aberta: false, texto: `Abre hoje às ${hhmm(prox[0])}` };
  for (let i = 1; i <= 7; i++) {
    const d = (dia + i) % 7;
    const faixas = faixasDe(d);
    if (faixas.length)
      return { aberta: false, texto: `Abre ${i === 1 ? 'amanhã' : NOMES_DIA[d]} às ${hhmm(faixas[0][0])}` };
  }
  return { aberta: false, texto: 'Fechada' };
}

/* ── Pedido agendado (não existe no site original em HTML; existe na v5, que é o modelo) ──
   Decisão de 03/10/2026: com a loja fechada o pedido é aceito e marcado como
   agendado para a próxima abertura; o cliente escolhe o horário dentro dela.
   Formato da mensagem: o da v5 (decisão de 16/10), montado em checkout.ts. */

/** Próxima faixa de funcionamento. `quando` = 'hoje', 'amanhã' ou o nome do dia. */
export interface Abertura { quando: string; inicio: string; fim: string }

/** null = a loja está aberta agora (não há o que agendar);
 *  undefined = não há nenhum horário cadastrado na semana. */
export function proximaAbertura(cfg: Pick<Loja, 'semana' | 'fuso'> | null | undefined, agora: Date = new Date()): Abertura | null | undefined {
  if (statusLoja(cfg, agora).aberta) return null;
  const semana = (cfg && cfg.semana) || {};
  const { dia, min } = horaLoja(cfg ? cfg.fuso : undefined, agora);
  const faixasDe = (d: number) => semana[d] || semana[String(d)] || [];
  const hoje = faixasDe(dia).find((f) => min < toMin(f[0]));
  if (hoje) return { quando: 'hoje', inicio: hoje[0], fim: hoje[1] };
  for (let i = 1; i <= 7; i++) {
    const d = (dia + i) % 7;
    const f = faixasDe(d)[0];
    if (f) return { quando: i === 1 ? 'amanhã' : NOMES_DIA[d], inicio: f[0], fim: f[1] };
  }
  return undefined;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** Horários oferecidos ao cliente ('HH:MM'): de `passo` em `passo` minutos,
 *  da abertura até `passo` minutos antes de fechar. Aceita faixa que passa da meia-noite. */
export function horariosAgendamento(ab: Pick<Abertura, 'inicio' | 'fim'>, passo = 30): string[] {
  const ini = toMin(ab.inicio);
  let fim = toMin(ab.fim);
  if (fim <= ini) fim += 24 * 60;
  const lista: string[] = [];
  for (let m = ini; m <= fim - passo; m += passo) {
    const h = Math.floor(m / 60) % 24;
    lista.push(`${doisDigitos(h)}:${doisDigitos(m % 60)}`);
  }
  if (!lista.length) lista.push(ab.inicio);
  return lista;
}

export interface Agendamento { quando: string; horario: string }

/** Ex.: "hoje às 18h", "amanhã às 19h30". */
export const quandoAgendado = (ag: Agendamento): string => `${ag.quando} às ${hhmm(ag.horario)}`;

/** Ex.: "entrega hoje às 18h", "retirada amanhã às 19h30". */
export const rotuloAgendamento = (ag: Agendamento, modo: 'delivery' | 'retirada'): string =>
  `${modo === 'delivery' ? 'entrega' : 'retirada'} ${quandoAgendado(ag)}`;
