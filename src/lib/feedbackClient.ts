/* Cliente do feedback (Onda 1). O navegador só conhece `POST /api/feedback`:
   sem login, sem banco local, sem SDK. A rota no servidor entrega ao Telegram.
   As regras de tamanho e categoria espelham o contrato (seção 2). */

export const FEEDBACK_CATEGORIAS = ['elogio', 'sugestao', 'reclamacao'] as const;
export type CategoriaFeedback = (typeof FEEDBACK_CATEGORIAS)[number];
export const FEEDBACK_MAX = 1000;
export const FEEDBACK_MIN = 3;
export const FEEDBACK_ENDPOINT = '/api/feedback';

export interface FeedbackPayload {
  categoria: CategoriaFeedback;
  texto: string;
  anonimo: boolean;
}

export type ResultadoFeedback = { ok: true } | { ok: false; erro: string };

export interface RespostaHttpFeedback {
  ok: boolean;
  status: number;
  json?(): Promise<unknown>;
}

export type FetchFeedback = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<RespostaHttpFeedback>;

export const FEEDBACK_ERRO_GENERICO = 'Não deu para enviar agora. Tente de novo em instantes.';

const MENSAGENS_POR_STATUS: Record<number, string> = {
  400: 'Confira a mensagem e tente de novo.',
  413: 'A mensagem ficou grande demais. Tente resumir um pouco.',
  429: 'Muitas tentativas. Aguarde um minuto e tente de novo.',
  503: 'O envio de feedback está indisponível no momento. Tente de novo mais tarde.',
};

/** Valida e limpa os campos do modal antes de enviar. */
export function validarFeedback(args: {
  categoria: unknown;
  texto: unknown;
  anonimo?: unknown;
}): { ok: true; payload: FeedbackPayload } | { ok: false; erro: string } {
  const categoria = typeof args.categoria === 'string' ? args.categoria.trim() : '';
  if (!(FEEDBACK_CATEGORIAS as readonly string[]).includes(categoria)) {
    return { ok: false, erro: 'Escolha o tipo da mensagem.' };
  }
  const texto = typeof args.texto === 'string' ? args.texto.trim().slice(0, FEEDBACK_MAX) : '';
  if (texto.length < FEEDBACK_MIN) {
    return { ok: false, erro: 'Escreva pelo menos 3 caracteres.' };
  }
  return {
    ok: true,
    payload: { categoria: categoria as CategoriaFeedback, texto, anonimo: args.anonimo === true },
  };
}

/** Envia o feedback ao endpoint do servidor. Nunca lança: erros viram uma
 *  mensagem curta e segura para a tela. */
export async function enviarFeedback(args: {
  categoria: unknown;
  texto: unknown;
  anonimo?: unknown;
  fetchImpl?: FetchFeedback;
}): Promise<ResultadoFeedback> {
  const validado = validarFeedback(args);
  if (!validado.ok) return validado;

  const executar: FetchFeedback = args.fetchImpl ?? ((url, init) => fetch(url, init));
  let resposta: RespostaHttpFeedback;
  try {
    resposta = await executar(FEEDBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(validado.payload),
    });
  } catch {
    return { ok: false, erro: FEEDBACK_ERRO_GENERICO };
  }

  if (!resposta.ok) {
    return { ok: false, erro: MENSAGENS_POR_STATUS[resposta.status] ?? FEEDBACK_ERRO_GENERICO };
  }
  return { ok: true };
}
