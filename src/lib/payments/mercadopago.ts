// Adaptador Mercado Pago (estrutura inicial, sem SDK) — Checkout Pro.
// Contrato onda1/01 seção 4. Token e segredo do webhook somente no servidor;
// fetch e base URL injetáveis para testes sem nenhuma chamada real.
// Erros lançados são genéricos: nunca incluem corpo cru, token ou segredo.

import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  CobrancaServidor,
  PagamentoConsultado,
  PreferenciaCriada,
  ProvedorPagamento,
  RequisicaoWebhook,
  ResultadoWebhook,
  StatusPagamento,
} from '@/lib/payments/tipos';

type FetchLike = (url: string, init?: unknown) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export interface OpcoesMercadoPago {
  accessToken?: string;
  webhookSecret?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  /** Só então sandbox_init_point pode ser aceito como URL de retorno. */
  modoSandbox?: boolean;
}

export const HOSTS_MERCADO_PAGO = new Set([
  'www.mercadopago.com.br',
  'www.mercadopago.com',
  'mpago.la',
  'www.mpago.la',
]);

function erroProvedor(): Error {
  return new Error('falha no provedor de pagamento');
}

function urlHttpsPermitida(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length === 0) return null;
  try {
    const url = new URL(valor);
    if (url.protocol !== 'https:') return null;
    return HOSTS_MERCADO_PAGO.has(url.hostname) ? valor : null;
  } catch {
    return null;
  }
}

function mapearStatus(statusMp: unknown): StatusPagamento {
  switch (statusMp) {
    case 'approved':
      return 'pago';
    case 'pending':
    case 'authorized':
      return 'pendente';
    case 'in_process':
      return 'em_analise';
    case 'rejected':
      return 'recusado';
    case 'cancelled':
      return 'cancelado';
    case 'refunded':
    case 'charged_back':
      return 'estornado';
    case 'expired':
      return 'expirado';
    default:
      // Desconhecido nunca vira pago.
      return 'em_analise';
  }
}

function cabecalho(
  headers: RequisicaoWebhook['headers'],
  nome: string,
): string | undefined {
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(nome) ?? undefined;
  }
  const registro = headers as Record<string, string | string[] | undefined>;
  const bruto = registro[nome] ?? registro[nome.toLowerCase()];
  return Array.isArray(bruto) ? bruto[0] : bruto;
}

function centavosDeReais(valor: unknown): number | undefined {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return undefined;
  return Math.round(valor * 100);
}

export class MercadoPagoAdapter implements ProvedorPagamento {
  private readonly accessToken?: string;
  private readonly webhookSecret?: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly modoSandbox: boolean;

  constructor(opcoes: OpcoesMercadoPago = {}) {
    this.accessToken = opcoes.accessToken;
    this.webhookSecret = opcoes.webhookSecret;
    this.baseUrl = (opcoes.baseUrl || 'https://api.mercadopago.com').replace(/\/+$/, '');
    this.fetchImpl =
      opcoes.fetchImpl ?? ((url, init) => globalThis.fetch(url, init as RequestInit));
    this.modoSandbox = opcoes.modoSandbox === true;
  }

  private async chamarJson(url: string, init: unknown): Promise<Record<string, unknown>> {
    if (!this.accessToken) throw erroProvedor();
    let resp: Awaited<ReturnType<FetchLike>>;
    try {
      resp = await this.fetchImpl(url, {
        ...(init as Record<string, unknown>),
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          ...(init as { headers?: Record<string, string> } | undefined)?.headers,
        },
      });
    } catch {
      throw erroProvedor();
    }
    if (!resp.ok) throw erroProvedor();
    const dados = (await resp.json().catch(() => null)) as unknown;
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw erroProvedor();
    return dados as Record<string, unknown>;
  }

  async criarCheckout(cobranca: CobrancaServidor): Promise<PreferenciaCriada> {
    // urlRetorno/notification_url são do nosso domínio: só exigimos https.
    {
      let retorno: URL | null = null;
      let notificacao: URL | null = null;
      try {
        retorno = new URL(cobranca.urlRetorno);
        notificacao = new URL(cobranca.urlNotificacao);
      } catch {
        throw erroProvedor();
      }
      if (retorno.protocol !== 'https:' || notificacao.protocol !== 'https:') {
        throw erroProvedor();
      }
    }

    const dados = await this.chamarJson(`${this.baseUrl}/checkout/preferences`, {
      method: 'POST',
      body: JSON.stringify({
        items: cobranca.itens.map((item) => ({
          title: item.titulo,
          quantity: item.quantidade,
          currency_id: 'BRL',
          unit_price: item.precoUnitarioCentavos / 100,
        })),
        external_reference: cobranca.externalReference,
        notification_url: cobranca.urlNotificacao,
        back_urls: {
          success: cobranca.urlRetorno,
          pending: cobranca.urlRetorno,
          failure: cobranca.urlRetorno,
        },
        auto_return: 'approved',
        marketplace_fee: cobranca.marketplaceFeeCentavos / 100,
      }),
    });

    const id = typeof dados.id === 'string' && dados.id.length > 0 ? dados.id : null;
    const url =
      urlHttpsPermitida(dados.init_point) ||
      (this.modoSandbox ? urlHttpsPermitida(dados.sandbox_init_point) : null);
    if (!id || !url) throw erroProvedor();
    return { id, url };
  }

  async consultarPagamento(id: string): Promise<PagamentoConsultado> {
    if (!id || typeof id !== 'string') throw erroProvedor();
    const dados = await this.chamarJson(
      `${this.baseUrl}/v1/payments/${encodeURIComponent(id)}`,
      { method: 'GET' },
    );
    const idRetorno = typeof dados.id === 'number' || typeof dados.id === 'string'
      ? String(dados.id)
      : id;
    const consultado: PagamentoConsultado = {
      id: idRetorno,
      status: mapearStatus(dados.status),
    };
    if (typeof dados.external_reference === 'string') {
      consultado.externalReference = dados.external_reference;
    }
    const valor = centavosDeReais(dados.transaction_amount);
    if (valor !== undefined) consultado.valorCentavos = valor;
    return consultado;
  }

  validarWebhook(req: RequisicaoWebhook): ResultadoWebhook {
    const invalido = (motivo: string): ResultadoWebhook => ({ valido: false, motivo });

    if (!this.webhookSecret) return invalido('segredo nao configurado');

    const assinaturaCabecalho = cabecalho(req.headers, 'x-signature');
    const requestId = cabecalho(req.headers, 'x-request-id');
    if (!assinaturaCabecalho || !requestId) return invalido('cabecalhos ausentes');

    const partes: Record<string, string> = {};
    for (const parte of assinaturaCabecalho.split(',')) {
      const [chave, ...resto] = parte.split('=');
      if (chave && resto.length > 0) partes[chave.trim()] = resto.join('=').trim();
    }
    const ts = partes.ts;
    const v1 = partes.v1;
    if (!ts || !v1) return invalido('assinatura malformada');

    let corpo: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(req.rawBody);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        corpo = parsed as Record<string, unknown>;
      }
    } catch {
      return invalido('corpo invalido');
    }
    if (!corpo) return invalido('corpo invalido');

    const dataObj =
      corpo.data && typeof corpo.data === 'object' && !Array.isArray(corpo.data)
        ? (corpo.data as Record<string, unknown>)
        : null;
    const dataIdBruto =
      dataObj?.id ??
      req.url?.searchParams.get('data.id') ??
      req.url?.searchParams.get('id');
    const dataId =
      typeof dataIdBruto === 'number' || typeof dataIdBruto === 'string'
        ? String(dataIdBruto).trim()
        : '';
    if (!dataId) return invalido('pagamento ausente');

    const manifesto = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const esperado = createHmac('sha256', this.webhookSecret).update(manifesto).digest('hex');
    const esperadoBuf = Buffer.from(esperado, 'utf8');
    const recebidoBuf = Buffer.from(v1.toLowerCase(), 'utf8');
    if (
      esperadoBuf.length !== recebidoBuf.length ||
      !timingSafeEqual(esperadoBuf, recebidoBuf)
    ) {
      return invalido('assinatura divergente');
    }

    const tipo =
      (typeof corpo.type === 'string' && corpo.type) ||
      (typeof corpo.action === 'string' && corpo.action) ||
      'payment';
    const eventoId = requestId ? `${tipo}:${dataId}:${requestId}` : `${tipo}:${dataId}`;

    return { valido: true, eventoId, pagamentoId: dataId, tipo };
  }
}
