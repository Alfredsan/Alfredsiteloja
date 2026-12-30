/* Checkout PR A — adaptador do Mercado Pago. Nenhuma chamada real: fetch falso; relógio injetado.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { MercadoPagoAdapter, mapearStatus, type FetchLike } from '../src/lib/payments/mercadopago';
import type { CobrancaServidor, CredencialVendedor } from '../src/lib/payments/tipos';

const CREDENCIAL_FALSA = 'sentinela-token-vendedor';
const SEGREDO = 'sentinela-segredo-webhook';
const AGORA = new Date('2026-12-21T12:00:00Z');
const TS_S = String(Math.floor(AGORA.getTime() / 1000));
const VENDEDOR: CredencialVendedor = { accessToken: CREDENCIAL_FALSA, collectorId: '123456', marketplace: false };
const VENDEDOR_MKT: CredencialVendedor = { ...VENDEDOR, marketplace: true };

function cobranca(over: Partial<CobrancaServidor> = {}): CobrancaServidor {
  return {
    externalReference: '6f1c2d3e-4a5b-4c6d-8e7f-001122334455',
    itens: [{ titulo: 'Pedido Pizzaria Chefe Paulista', quantidade: 1, precoUnitarioCentavos: 5299 }],
    totalCentavos: 5299,
    marketplaceFeeCentavos: 99,
    urlRetorno: 'https://preview.exemplo.invalid/checkout/retorno',
    urlNotificacao: 'https://preview.exemplo.invalid/api/payments/webhook',
    expiraEm: new Date('2026-12-21T12:30:00Z'),
    chaveIdempotencia: '6f1c2d3e-4a5b-4c6d-8e7f-001122334455',
    ...over,
  };
}

function fetchQueResponde(dados: unknown, ok = true, chamadas: Array<{ url: string; init: any }> = []): FetchLike {
  return async (url, init) => {
    chamadas.push({ url, init });
    return { ok, status: ok ? 200 : 500, json: async () => dados };
  };
}

function assinar(id: string, requestId: string, ts: string, segredo = SEGREDO): string {
  const v1 = createHmac('sha256', segredo).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
  return `ts=${ts},v1=${v1}`;
}

// ---------- criarCheckout ----------

test('mp: preferência com Pix e crédito até 3x (R$ 52,99), expiração, chave de idempotência e sem marketplace_fee com token do próprio vendedor', async () => {
  const chamadas: Array<{ url: string; init: any }> = [];
  const mp = new MercadoPagoAdapter({
    fetchImpl: fetchQueResponde({ id: 'pref-1', init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1' }, true, chamadas),
  });
  const pref = await mp.criarCheckout(cobranca(), VENDEDOR);
  assert.deepEqual(pref, { id: 'pref-1', url: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1' });
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://api.mercadopago.com/checkout/preferences');
  assert.equal(chamadas[0].init.headers.Authorization, `Bearer ${CREDENCIAL_FALSA}`);
  assert.equal(chamadas[0].init.headers['X-Idempotency-Key'], cobranca().chaveIdempotencia);
  const corpo = JSON.parse(chamadas[0].init.body);
  assert.equal(corpo.external_reference, cobranca().externalReference);
  assert.equal(corpo.payment_methods.installments, 3);
  const excluidos = corpo.payment_methods.excluded_payment_types.map((t: { id: string }) => t.id);
  for (const t of ['debit_card', 'prepaid_card', 'ticket', 'atm']) assert.ok(excluidos.includes(t), `exclui ${t}`);
  assert.ok(!excluidos.includes('credit_card') && !excluidos.includes('bank_transfer'), 'Pix e crédito continuam');
  assert.equal(corpo.expires, true);
  assert.equal(corpo.expiration_date_to, '2026-12-21T12:30:00.000Z');
  assert.equal(corpo.date_of_expiration, '2026-12-21T12:30:00.000Z');
  assert.equal('marketplace_fee' in corpo, false, 'sem token de marketplace, sem marketplace_fee');
  assert.equal(corpo.items[0].unit_price, 52.99);
});

test('mp: o máximo de parcelas da preferência segue o total cobrado (ADR-085)', async () => {
  for (const [total, maximo] of [[4999, 1], [5000, 3], [15000, 3], [15001, 5], [30000, 5], [30001, 6]]) {
    const chamadas: Array<{ url: string; init: any }> = [];
    const mp = new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ id: 'p', init_point: 'https://www.mercadopago.com.br/x' }, true, chamadas) });
    const itens = [
      { titulo: 'Itens, já com desconto', quantidade: 1, precoUnitarioCentavos: total - 1099 },
      { titulo: 'Entrega', quantidade: 1, precoUnitarioCentavos: 1000 },
      { titulo: 'Taxa de serviço', quantidade: 1, precoUnitarioCentavos: 99 },
    ];
    await mp.criarCheckout(cobranca({ itens, totalCentavos: total }), VENDEDOR);
    assert.equal(JSON.parse(chamadas[0].init.body).payment_methods.installments, maximo, `total ${total}`);
  }
});

test('mp: com credencial de marketplace (MP-01), a taxa de R$ 0,99 vai como marketplace_fee', async () => {
  const chamadas: Array<{ url: string; init: any }> = [];
  const mp = new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ id: 'p', init_point: 'https://www.mercadopago.com.br/x' }, true, chamadas) });
  await mp.criarCheckout(cobranca(), VENDEDOR_MKT);
  assert.equal(JSON.parse(chamadas[0].init.body).marketplace_fee, 0.99);
});

test('mp: recusa antes de chamar o provedor (http, sem expiração, sem chave, soma dos itens diferente do total, sem token)', async () => {
  const chamadas: Array<{ url: string; init: any }> = [];
  const mp = new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ id: 'p', init_point: 'https://www.mercadopago.com.br/x' }, true, chamadas) });
  await assert.rejects(mp.criarCheckout(cobranca({ urlRetorno: 'http://inseguro.invalid/r' }), VENDEDOR));
  await assert.rejects(mp.criarCheckout(cobranca({ expiraEm: new Date('x') }), VENDEDOR));
  await assert.rejects(mp.criarCheckout(cobranca({ chaveIdempotencia: '' }), VENDEDOR));
  await assert.rejects(mp.criarCheckout(cobranca({ totalCentavos: 5300 }), VENDEDOR));
  await assert.rejects(mp.criarCheckout(cobranca(), { ...VENDEDOR, accessToken: '' }));
  assert.equal(chamadas.length, 0);
});

test('mp: URL de pagamento fora dos domínios do provedor, ou sandbox sem modo sandbox, é recusada', async () => {
  const fora = new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ id: 'p', init_point: 'https://golpe.invalid/pagar' }) });
  await assert.rejects(fora.criarCheckout(cobranca(), VENDEDOR));
  const so = { id: 'p', sandbox_init_point: 'https://www.mercadopago.com.br/sandbox' };
  await assert.rejects(new MercadoPagoAdapter({ fetchImpl: fetchQueResponde(so) }).criarCheckout(cobranca(), VENDEDOR));
  const ok = await new MercadoPagoAdapter({ fetchImpl: fetchQueResponde(so), modoSandbox: true }).criarCheckout(cobranca(), VENDEDOR);
  assert.equal(ok.url, 'https://www.mercadopago.com.br/sandbox');
});

test('mp: erro do provedor é genérico e não traz token nem corpo', async () => {
  const mp = new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ message: `vazou ${CREDENCIAL_FALSA}` }, false) });
  await assert.rejects(mp.criarCheckout(cobranca(), VENDEDOR), (e: Error) => {
    assert.equal(e.message, 'falha no provedor de pagamento');
    assert.doesNotMatch(String(e.stack), /sentinela/);
    return true;
  });
  const quebra = new MercadoPagoAdapter({ fetchImpl: async () => { throw new Error(`rede caiu ${CREDENCIAL_FALSA}`); } });
  await assert.rejects(quebra.consultarPagamento('123', VENDEDOR), (e: Error) => e.message === 'falha no provedor de pagamento');
});

// ---------- consultarPagamento ----------

test('mp: consulta traz valor, moeda, vendedor, meio e parcelas; id devolvido diferente do pedido é recusado', async () => {
  const dados = {
    id: 987654, status: 'approved', external_reference: 'ref', transaction_amount: 52.99, currency_id: 'BRL',
    collector_id: 123456, payment_type_id: 'credit_card', payment_method_id: 'visa', installments: 3,
  };
  const chamadas: Array<{ url: string; init: any }> = [];
  const pag = await new MercadoPagoAdapter({ fetchImpl: fetchQueResponde(dados, true, chamadas) }).consultarPagamento('987654', VENDEDOR);
  assert.equal(chamadas[0].url, 'https://api.mercadopago.com/v1/payments/987654');
  assert.deepEqual(pag, {
    id: '987654', status: 'pago', statusProvedor: 'approved', externalReference: 'ref', valorCentavos: 5299, moeda: 'BRL',
    collectorId: '123456', tipoPagamento: 'credit_card', metodoPagamento: 'visa', parcelas: 3,
  });
  await assert.rejects(new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ ...dados, id: 1 }) }).consultarPagamento('987654', VENDEDOR));
  await assert.rejects(new MercadoPagoAdapter({ fetchImpl: fetchQueResponde(dados) }).consultarPagamento('../x', VENDEDOR));
});

test('mp: no crédito com juros do comprador, o valor conferido é o da cobrança, não o total pago com juros (ADR-085)', async () => {
  const dados = {
    id: 5, status: 'approved', transaction_amount: 150, installments: 3, payment_type_id: 'credit_card',
    transaction_details: { total_paid_amount: 168.3, installment_amount: 56.1 },
  };
  const p = await new MercadoPagoAdapter({ fetchImpl: fetchQueResponde(dados) }).consultarPagamento('5', VENDEDOR);
  assert.equal(p.valorCentavos, 15000);
});

test('mp: campos ausentes na consulta ficam nulos (a conferência trata como divergência)', async () => {
  const pag = await new MercadoPagoAdapter({ fetchImpl: fetchQueResponde({ id: '5', status: 'approved' }) }).consultarPagamento('5', VENDEDOR);
  assert.equal(pag.valorCentavos, null);
  assert.equal(pag.moeda, null);
  assert.equal(pag.collectorId, null);
});

test('mp: status desconhecido nunca vira pago; reembolso e contestação viram estornado', () => {
  assert.equal(mapearStatus('approved'), 'pago');
  assert.equal(mapearStatus('refunded'), 'estornado');
  assert.equal(mapearStatus('charged_back'), 'estornado');
  assert.equal(mapearStatus('in_mediation'), 'em_analise');
  for (const s of ['APPROVED', 'aprovado', '', null, undefined, 1]) assert.notEqual(mapearStatus(s), 'pago');
});

// ---------- validarWebhook ----------

function aviso(over: { id?: string; requestId?: string; ts?: string; assinatura?: string; corpo?: unknown; urlId?: string | null; agora?: Date } = {}) {
  const id = over.id ?? '987654';
  const requestId = over.requestId ?? 'req-1';
  const ts = over.ts ?? TS_S;
  const url = new URL('https://preview.exemplo.invalid/api/payments/webhook?type=payment');
  if (over.urlId !== null) url.searchParams.set('data.id', over.urlId ?? id);
  return {
    headers: { 'x-signature': over.assinatura ?? assinar(id, requestId, ts), 'x-request-id': requestId },
    rawBody: JSON.stringify(over.corpo ?? { type: 'payment', action: 'payment.updated', data: { id } }),
    url,
    agora: over.agora ?? AGORA,
  };
}

test('webhook: assinatura certa, dentro da janela, devolve só o pagamento e o tipo (a chave de repetição sai depois da consulta)', () => {
  const mp = new MercadoPagoAdapter({ webhookSecret: SEGREDO });
  assert.deepEqual(mp.validarWebhook(aviso()), { valido: true, pagamentoId: '987654', tipo: 'payment' });
  const tsMs = String(AGORA.getTime());
  assert.equal(mp.validarWebhook(aviso({ ts: tsMs })).valido, true, 'ts em milissegundos também (MP-04)');
});

test('webhook: reenvio do mesmo aviso com outro x-request-id dá o mesmo pagamento (a repetição é barrada pela chave do evento)', () => {
  const mp = new MercadoPagoAdapter({ webhookSecret: SEGREDO });
  const a = mp.validarWebhook(aviso({ requestId: 'req-1' }));
  const b = mp.validarWebhook(aviso({ requestId: 'req-2' }));
  assert.ok(a.valido && b.valido);
  assert.deepEqual(a, b);
});

test('webhook: fora da janela de 5 minutos (antigo ou no futuro) é recusado', () => {
  const mp = new MercadoPagoAdapter({ webhookSecret: SEGREDO });
  const antigo = String(Math.floor(AGORA.getTime() / 1000) - 301);
  const futuro = String(Math.floor(AGORA.getTime() / 1000) + 301);
  assert.deepEqual(mp.validarWebhook(aviso({ ts: antigo })), { valido: false, motivo: 'fora_da_janela' });
  assert.deepEqual(mp.validarWebhook(aviso({ ts: futuro })), { valido: false, motivo: 'fora_da_janela' });
  assert.equal(mp.validarWebhook(aviso({ ts: String(Math.floor(AGORA.getTime() / 1000) - 299) })).valido, true);
});

test('webhook: recusas (sem segredo, sem cabeçalho, malformada, divergente, id da URL diferente do corpo, sem id, corpo inválido)', () => {
  const mp = new MercadoPagoAdapter({ webhookSecret: SEGREDO });
  const motivo = (r: ReturnType<MercadoPagoAdapter['validarWebhook']>) => (r.valido ? 'valido' : r.motivo);
  assert.equal(motivo(new MercadoPagoAdapter().validarWebhook(aviso())), 'segredo_nao_configurado');
  assert.equal(motivo(mp.validarWebhook({ ...aviso(), headers: { 'x-request-id': 'r' } })), 'cabecalhos_ausentes');
  assert.equal(motivo(mp.validarWebhook(aviso({ assinatura: 'ts=abc,v1=xyz' }))), 'assinatura_malformada');
  assert.equal(motivo(mp.validarWebhook(aviso({ assinatura: assinar('987654', 'req-1', TS_S, 'outro-segredo') }))), 'assinatura_divergente');
  assert.equal(motivo(mp.validarWebhook(aviso({ urlId: '111' }))), 'id_divergente');
  assert.equal(motivo(mp.validarWebhook(aviso({ urlId: null, corpo: { type: 'payment' } }))), 'pagamento_ausente');
  assert.equal(motivo(mp.validarWebhook({ ...aviso(), rawBody: '{' })), 'corpo_invalido');
  assert.equal(motivo(mp.validarWebhook(aviso({ corpo: { data: { id: '../../x' } }, urlId: null }))), 'pagamento_ausente');
});

test('webhook: id alfanumérico entra em minúsculas no manifesto', () => {
  const mp = new MercadoPagoAdapter({ webhookSecret: SEGREDO });
  const r = mp.validarWebhook(aviso({ id: 'abc123', urlId: 'ABC123', assinatura: assinar('abc123', 'req-1', TS_S), corpo: { type: 'payment', data: { id: 'ABC123' } } }));
  assert.deepEqual(r, { valido: true, pagamentoId: 'abc123', tipo: 'payment' });
});
