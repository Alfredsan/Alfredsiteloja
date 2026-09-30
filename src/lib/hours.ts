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
