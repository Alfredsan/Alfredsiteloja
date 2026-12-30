// Adaptador do Mercado Pago (Checkout Pro), sem SDK. PR A: sem rota, sem banco; fetch e relógio injetáveis.
// O token vem por chamada (CredencialVendedor, MP-01), nunca de variável global. Erros são genéricos: nunca
// trazem corpo cru, token nem segredo.
//
// Pontos ainda a confirmar no sandbox (MP-04), marcados com "MP-04" abaixo: unidade do ts da assinatura, aceite do
// X-Idempotency-Key na criação da preferência e o efeito exato das exclusões de meio de pagamento.

import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  CobrancaServidor,
  CredencialVendedor,
  PagamentoConsultado,
  PreferenciaCriada,
  ProvedorPagamento,
  RequisicaoWebhook,
  ResultadoWebhook,
  StatusPagamento,
} from '@/lib/payments/tipos';
import { parcelasMaximas } from '@/lib/payments/regras';

type RespostaFetch = { ok: boolean; status: number; json: () => Promise<unknown> };
export type FetchLike = (url: string, init?: Record<string, unknown>) => Promise<RespostaFetch>;

export interface OpcoesMercadoPago {
  webhookSecret?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  /** Só então sandbox_init_point pode ser aceito como URL de pagamento. */
  modoSandbox?: boolean;
  /** Tolerância da assinatura do aviso, em segundos (padrão 300). */
  janelaWebhookSegundos?: number;
}

export const HOSTS_MERCADO_PAGO = new Set(['www.mercadopago.com.br', 'www.mercadopago.com', 'mpago.la', 'www.mpago.la']);

/**
 * Online só Pix e crédito (ADR-032, D4; ADR-047), com parcelas por faixa do total (ADR-085). Ficam fora: débito,
 * pré-pago, boleto, lotérica, carteira digital e moeda digital. MP-04: confirmar no sandbox que só sobram Pix e crédito. A conferência do
 * pagamento (regras.ts) recusa outro meio de qualquer jeito.
 */
export const TIPOS_EXCLUIDOS = ['debit_card', 'prepaid_card', 'ticket', 'atm', 'digital_wallet', 'digital_currency'] as const;

function erroProvedor(): Error {
  return new Error('falha no provedor de pagamento');
}

function urlPagamentoPermitida(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length === 0) return null;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && HOSTS_MERCADO_PAGO.has(url.hostname) ? valor : null;
  } catch {
    return null;
  }
}

function urlHttps(valor: string): boolean {
  try {
    return new URL(valor).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Status do provedor → status da tentativa. Desconhecido nunca vira pago. */
export function mapearStatus(statusMp: unknown): StatusPagamento {
  switch (statusMp) {
    case 'approved':
      return 'pago';
    case 'pending':
    case 'authorized':
      return 'pendente';
    case 'in_process':
    case 'in_mediation':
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
      return 'em_analise';
  }
}

function cabecalho(headers: RequisicaoWebhook['headers'], nome: string): string | undefined {
  if (typeof (headers as Headers).get === 'function') return (headers as Headers).get(nome) ?? undefined;
  const r = headers as Record<string, string | string[] | undefined>;
  const bruto = r[nome] ?? r[nome.toLowerCase()];
  return Array.isArray(bruto) ? bruto[0] : bruto;
}

function centavos(valor: unknown): number | null {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) return null;
  return Math.round(valor * 100);
}

function textoOuNulo(valor: unknown): string | null {
  if (typeof valor === 'string' && valor.length > 0) return valor;
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
  return null;
}

/** Identificador do pagamento no aviso: só dígitos e letras (minúsculas, como pede o manifesto do provedor). */
function normalizarId(bruto: unknown): string | null {
  if (typeof bruto !== 'string' && typeof bruto !== 'number') return null;
  const v = String(bruto).trim().toLowerCase();
  return /^[0-9a-z]{1,64}$/.test(v) ? v : null;
}

export class MercadoPagoAdapter implements ProvedorPagamento {
  private readonly webhookSecret?: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly modoSandbox: boolean;
  private readonly janelaMs: number;

  constructor(opcoes: OpcoesMercadoPago = {}) {
    this.webhookSecret = opcoes.webhookSecret;
    this.baseUrl = (opcoes.baseUrl || 'https://api.mercadopago.com').replace(/\/+$/, '');
    this.fetchImpl = opcoes.fetchImpl ?? ((url, init) => globalThis.fetch(url, init as RequestInit));
    this.modoSandbox = opcoes.modoSandbox === true;
    this.janelaMs = Math.max(1, opcoes.janelaWebhookSegundos ?? 300) * 1000;
  }

  private async chamarJson(
    url: string,
    vendedor: CredencialVendedor,
    init: { method: string; body?: string; headers?: Record<string, string> },
  ): Promise<Record<string, unknown>> {
    if (!vendedor?.accessToken) throw erroProvedor();
    let resp: RespostaFetch;
    try {
      resp = await this.fetchImpl(url, {
        method: init.method,
        body: init.body,
        headers: {
          Authorization: `Bearer ${vendedor.accessToken}`,
          'Content-Type': 'application/json',
          ...init.headers,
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

  async criarCheckout(cobranca: CobrancaServidor, vendedor: CredencialVendedor): Promise<PreferenciaCriada> {
    if (!urlHttps(cobranca.urlRetorno) || !urlHttps(cobranca.urlNotificacao)) throw erroProvedor();
    if (!(cobranca.expiraEm instanceof Date) || Number.isNaN(cobranca.expiraEm.getTime())) throw erroProvedor();
    if (!cobranca.chaveIdempotencia) throw erroProvedor();
    const somaItens = cobranca.itens.reduce((s, i) => s + i.precoUnitarioCentavos * i.quantidade, 0);
    if (somaItens !== cobranca.totalCentavos) throw erroProvedor();

    const expira = cobranca.expiraEm.toISOString();
    const corpo: Record<string, unknown> = {
      items: cobranca.itens.map((item) => ({
        title: item.titulo,
        quantity: item.quantidade,
        currency_id: 'BRL',
        unit_price: item.precoUnitarioCentavos / 100,
      })),
      external_reference: cobranca.externalReference,
      notification_url: cobranca.urlNotificacao,
      back_urls: { success: cobranca.urlRetorno, pending: cobranca.urlRetorno, failure: cobranca.urlRetorno },
      auto_return: 'approved',
      payment_methods: {
        excluded_payment_types: TIPOS_EXCLUIDOS.map((id) => ({ id })),
        // MP-04: confirmar que o limite é respeitado e que os juros ficam com o comprador (depende da conta do vendedor).
        installments: parcelasMaximas(cobranca.totalCentavos),
      },
      expires: true,
      expiration_date_to: expira,
      date_of_expiration: expira,
    };
    // marketplace_fee só com o token do vendedor obtido pelo marketplace (MP-01); com o token do próprio vendedor,
    // a taxa não tem para onde ir e a cobrança sai sem ela.
    if (vendedor.marketplace) corpo.marketplace_fee = cobranca.marketplaceFeeCentavos / 100;

    const dados = await this.chamarJson(`${this.baseUrl}/checkout/preferences`, vendedor, {
      method: 'POST',
      body: JSON.stringify(corpo),
      // MP-04: confirmar que a criação da preferência respeita a chave (é documentada para pagamentos).
      headers: { 'X-Idempotency-Key': cobranca.chaveIdempotencia },
    });

    const id = typeof dados.id === 'string' && dados.id.length > 0 ? dados.id : null;
    const url = urlPagamentoPermitida(dados.init_point) || (this.modoSandbox ? urlPagamentoPermitida(dados.sandbox_init_point) : null);
    if (!id || !url) throw erroProvedor();
    return { id, url };
  }

  async consultarPagamento(id: string, vendedor: CredencialVendedor): Promise<PagamentoConsultado> {
    const idNormal = normalizarId(id);
    if (!idNormal) throw erroProvedor();
    const d = await this.chamarJson(`${this.baseUrl}/v1/payments/${encodeURIComponent(idNormal)}`, vendedor, { method: 'GET' });
    const idRetorno = normalizarId(d.id);
    if (idRetorno !== idNormal) throw erroProvedor();
    const parcelas = typeof d.installments === 'number' && Number.isSafeInteger(d.installments) ? d.installments : null;
    return {
      id: idRetorno,
      status: mapearStatus(d.status),
      statusProvedor: typeof d.status === 'string' ? d.status.slice(0, 40) : 'desconhecido',
      externalReference: typeof d.external_reference === 'string' ? d.external_reference : null,
      valorCentavos: centavos(d.transaction_amount),
      moeda: typeof d.currency_id === 'string' ? d.currency_id : null,
      collectorId: textoOuNulo(d.collector_id),
      tipoPagamento: typeof d.payment_type_id === 'string' ? d.payment_type_id : null,
      metodoPagamento: typeof d.payment_method_id === 'string' ? d.payment_method_id : null,
      parcelas,
    };
  }

  /**
   * Assinatura x-signature: HMAC-SHA256 do manifesto "id:<data.id>;request-id:<x-request-id>;ts:<ts>;".
   * O id vem do parâmetro data.id da URL (o que o provedor assina); se o corpo também trouxer, tem de ser o mesmo.
   * O ts tem de estar dentro da janela (contra reenvio de aviso antigo). MP-04: o ts chega em segundos ou em
   * milissegundos, conforme a documentação consultada; aceitam-se os dois, julgados pelo tamanho.
   */
  validarWebhook(req: RequisicaoWebhook): ResultadoWebhook {
    const invalido = (motivo: Extract<ResultadoWebhook, { valido: false }>['motivo']): ResultadoWebhook => ({ valido: false, motivo });
    if (!this.webhookSecret) return invalido('segredo_nao_configurado');

    const assinatura = cabecalho(req.headers, 'x-signature');
    const requestId = cabecalho(req.headers, 'x-request-id');
    if (!assinatura || !requestId) return invalido('cabecalhos_ausentes');

    const partes: Record<string, string> = {};
    for (const parte of assinatura.split(',')) {
      const [chave, ...resto] = parte.split('=');
      if (chave && resto.length > 0) partes[chave.trim()] = resto.join('=').trim();
    }
    const ts = partes.ts;
    const v1 = partes.v1;
    if (!ts || !/^\d{9,13}$/.test(ts) || !v1 || !/^[0-9a-fA-F]{64}$/.test(v1)) return invalido('assinatura_malformada');

    let corpo: Record<string, unknown> | null = null;
    try {
      const p: unknown = JSON.parse(req.rawBody);
      if (p && typeof p === 'object' && !Array.isArray(p)) corpo = p as Record<string, unknown>;
    } catch {
      return invalido('corpo_invalido');
    }
    if (!corpo) return invalido('corpo_invalido');

    const dataObj = corpo.data && typeof corpo.data === 'object' && !Array.isArray(corpo.data) ? (corpo.data as Record<string, unknown>) : null;
    const idUrl = req.url ? normalizarId(req.url.searchParams.get('data.id')) : null;
    const idCorpo = dataObj && dataObj.id !== undefined ? normalizarId(dataObj.id) : null;
    if (dataObj && dataObj.id !== undefined && !idCorpo) return invalido('pagamento_ausente');
    if (idUrl && idCorpo && idUrl !== idCorpo) return invalido('id_divergente');
    const dataId = idUrl ?? idCorpo;
    if (!dataId) return invalido('pagamento_ausente');

    const tsMs = ts.length >= 13 ? Number(ts) : Number(ts) * 1000;
    const agora = (req.agora ?? new Date()).getTime();
    if (!Number.isFinite(tsMs) || Math.abs(agora - tsMs) > this.janelaMs) return invalido('fora_da_janela');

    const manifesto = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const esperado = Buffer.from(createHmac('sha256', this.webhookSecret).update(manifesto).digest('hex'), 'utf8');
    const recebido = Buffer.from(v1.toLowerCase(), 'utf8');
    if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return invalido('assinatura_divergente');

    const tipo =
      (typeof corpo.type === 'string' && corpo.type) ||
      (typeof corpo.topic === 'string' && corpo.topic) ||
      (req.url?.searchParams.get('type') ?? '') ||
      'desconhecido';
    return { valido: true, pagamentoId: dataId, tipo: tipo.slice(0, 40) };
  }
}
