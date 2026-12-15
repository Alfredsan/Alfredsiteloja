// POST /api/feedback — porta do núcleo validado em
// test.referencia/lib/feedback-core.js (contrato onda1/01 seção 2).
// Sem login, sem banco, sem SDK. Segredos somente do ambiente do servidor,
// lidos dentro da função (nunca no topo do módulo) para facilitar testes.

import { erroApi, tamanhoBytes, type EnvelopeErro } from '@/lib/server/http';

export const CATEGORIAS_FEEDBACK = {
  elogio: 'Elogio',
  sugestao: 'Sugestao',
  reclamacao: 'Reclamacao',
} as const;

export type CategoriaFeedback = keyof typeof CATEGORIAS_FEEDBACK;

const TEXTO_MAX = 1000;
const LIMITE_POR_IP = 5;
const JANELA_MS = 60_000;
export const LIMITE_CORPO_FEEDBACK_BYTES = 16 * 1024;

type FetchLike = (url: string, init?: unknown) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export interface EntradaFeedback {
  method: string;
  /** Corpo cru em texto (a rota lê com req.text()). */
  rawBody: string;
  ip: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  /** Relógio injetável para testes da janela de limite. */
  agora?: number;
}

export interface SaidaFeedback {
  status: number;
  json: { ok: true } | EnvelopeErro;
}

const envPadrao = () => process.env as Record<string, string | undefined>;

// Janela fixa em memória da instância (best effort em serverless, como no núcleo).
const hits = new Map<string, { count: number; resetAt: number }>();

export function reiniciarLimiteFeedback(): void {
  hits.clear();
}

function excedeuLimite(ip: string, agora: number): boolean {
  let entrada = hits.get(ip);
  if (!entrada || agora >= entrada.resetAt) {
    entrada = { count: 0, resetAt: agora + JANELA_MS };
    hits.set(ip, entrada);
  }
  entrada.count += 1;
  return entrada.count > LIMITE_POR_IP;
}

export async function processarFeedback(entrada: EntradaFeedback): Promise<SaidaFeedback> {
  const env = entrada.env ?? envPadrao();
  const fetchImpl: FetchLike =
    entrada.fetchImpl ?? ((url, init) => globalThis.fetch(url, init as RequestInit));
  const agora = entrada.agora ?? Date.now();

  if (entrada.method !== 'POST') {
    return { status: 405, json: erroApi('METODO_NAO_PERMITIDO', 'Método não permitido. Use POST.') };
  }

  if (tamanhoBytes(entrada.rawBody) > LIMITE_CORPO_FEEDBACK_BYTES) {
    return { status: 413, json: erroApi('CORPO_MUITO_GRANDE', 'Mensagem muito grande.') };
  }

  let corpo: unknown;
  try {
    corpo = JSON.parse(entrada.rawBody);
  } catch {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Corpo JSON inválido.') };
  }
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Corpo JSON inválido.') };
  }

  // Compatível com o núcleo atual: desestrutura os três campos e ignora extras,
  // sem jamais repassar conteúdo extra ao Telegram.
  const { categoria, texto, anonimo } = corpo as Record<string, unknown>;

  if (
    typeof categoria !== 'string' ||
    !Object.prototype.hasOwnProperty.call(CATEGORIAS_FEEDBACK, categoria)
  ) {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Categoria inválida.') };
  }
  if (typeof texto !== 'string' || texto.trim().length === 0 || texto.trim().length > TEXTO_MAX) {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Texto inválido.') };
  }
  if (anonimo !== undefined && typeof anonimo !== 'boolean') {
    return { status: 400, json: erroApi('ENTRADA_INVALIDA', 'Campo anonimo inválido.') };
  }

  if (excedeuLimite(entrada.ip || 'desconhecido', agora)) {
    return {
      status: 429,
      json: erroApi('MUITAS_TENTATIVAS', 'Muitas tentativas, aguarde um minuto.'),
    };
  }

  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return {
      status: 503,
      json: erroApi('FEEDBACK_NAO_CONFIGURADO', 'Feedback indisponível no momento.'),
    };
  }

  const mensagem = [
    `Feedback (${CATEGORIAS_FEEDBACK[categoria as CategoriaFeedback]})`,
    `Anonimo: ${anonimo ? 'sim' : 'nao'}`,
    '',
    texto.trim(),
  ].join('\n');

  try {
    const resp = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: String(chatId), text: mensagem }),
    });
    const data = (await resp.json().catch(() => null)) as { ok?: unknown } | null;
    if (!resp.ok || !data || data.ok !== true) {
      return { status: 502, json: erroApi('FALHA_TELEGRAM', 'Falha ao enviar o feedback.') };
    }
  } catch {
    return { status: 502, json: erroApi('FALHA_TELEGRAM', 'Falha ao enviar o feedback.') };
  }

  return { status: 200, json: { ok: true } };
}
