// POST /api/payments/webhook — processamento idempotente (contrato onda1/01 seção 5).
// A assinatura é validada pelo provedor; o status real é sempre consultado
// ao provedor. O corpo do webhook nunca marca um pedido como pago sozinho.

import { erroApi, tamanhoBytes, type EnvelopeErro } from '@/lib/server/http';
import type {
  PedidoRepository,
  ProvedorPagamento,
  RequisicaoWebhook,
} from '@/lib/payments/tipos';

export const LIMITE_CORPO_WEBHOOK_BYTES = 32 * 1024;

export interface EntradaWebhook {
  method: string;
  rawBody: string;
  headers: RequisicaoWebhook['headers'];
  url?: URL;
  provedor: ProvedorPagamento;
  repositorio: PedidoRepository;
}

export type SaidaWebhook =
  | { status: 200; json: { ok: true; ignorado?: true } }
  | { status: number; json: EnvelopeErro };

export async function processarWebhook(entrada: EntradaWebhook): Promise<SaidaWebhook> {
  if (entrada.method !== 'POST') {
    return {
      status: 405,
      json: erroApi('METODO_NAO_PERMITIDO', 'Método não permitido. Use POST.'),
    };
  }

  if (tamanhoBytes(entrada.rawBody) > LIMITE_CORPO_WEBHOOK_BYTES) {
    return { status: 413, json: erroApi('CORPO_MUITO_GRANDE', 'Notificação muito grande.') };
  }

  const validacao = entrada.provedor.validarWebhook({
    headers: entrada.headers,
    rawBody: entrada.rawBody,
    url: entrada.url,
  });
  if (!validacao.valido) {
    return {
      status: 401,
      json: erroApi('ASSINATURA_INVALIDA', 'Assinatura inválida.'),
    };
  }

  const { eventoId, pagamentoId, tipo } = validacao;

  // Evento sem pagamento (ou de outro assunto): responde 200 sem efeitos.
  if (!pagamentoId || (tipo && !/payment/i.test(tipo))) {
    return { status: 200, json: { ok: true, ignorado: true } };
  }

  let jaRegistrado = false;
  try {
    jaRegistrado = await entrada.repositorio.eventoWebhookJaRegistrado(eventoId);
  } catch {
    return {
      status: 503,
      json: erroApi('PAGAMENTO_INDISPONIVEL', 'Não foi possível processar a notificação.'),
    };
  }
  if (jaRegistrado) {
    return { status: 200, json: { ok: true } };
  }

  let consulta;
  try {
    consulta = await entrada.provedor.consultarPagamento(pagamentoId);
  } catch {
    // Falha de rede/provedor: 503 para tentar de novo, sem marcar pago.
    return {
      status: 503,
      json: erroApi('PAGAMENTO_INDISPONIVEL', 'Não foi possível processar a notificação.'),
    };
  }

  const referencia = consulta.externalReference;
  const pedido = referencia ? await entrada.repositorio.buscarPorId(referencia).catch(() => null) : null;

  const divergente =
    !pedido ||
    !referencia ||
    (consulta.valorCentavos !== undefined && consulta.valorCentavos !== pedido.totalCentavos);

  if (divergente) {
    await entrada.repositorio
      .registrarEventoWebhook({
        eventoId,
        providerPaymentId: pagamentoId,
        pedidoId: pedido?.pedidoId ?? null,
        statusReal: consulta.status,
        valorCentavos: consulta.valorCentavos,
        resultado: 'divergente',
      })
      .catch(() => undefined);
    return { status: 200, json: { ok: true } };
  }

  // Somente o status real 'pago' confirma; os demais nunca liberam o pedido
  // e nunca revertem um pedido já pago.
  let statusParaAplicar: string | null = null;
  if (consulta.status === 'pago') {
    statusParaAplicar = 'pago';
  } else if (consulta.status !== 'pendente' && consulta.status !== 'em_analise') {
    if (pedido.status !== 'pago') statusParaAplicar = consulta.status;
  }

  try {
    await entrada.repositorio.registrarEventoWebhook({
      eventoId,
      providerPaymentId: pagamentoId,
      pedidoId: pedido.pedidoId,
      statusReal: consulta.status,
      valorCentavos: consulta.valorCentavos,
      resultado: statusParaAplicar ? 'aplicado' : 'sem_confirmacao',
    });
    if (statusParaAplicar) {
      await entrada.repositorio.atualizarStatus(pedido.pedidoId, statusParaAplicar);
    }
  } catch {
    return {
      status: 503,
      json: erroApi('PAGAMENTO_INDISPONIVEL', 'Não foi possível processar a notificação.'),
    };
  }

  return { status: 200, json: { ok: true } };
}
