// Onda 1 — Adaptador Mercado Pago e webhook: contrato onda1/01 seções 4-5 e 8.
// Nenhuma chamada real: fetch falso injeta as respostas do provedor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { MercadoPagoAdapter } from '../src/lib/payments/mercadopago';
import { processarWebhook } from '../src/lib/payments/webhook';
import type { CobrancaServidor, NovoPedido } from '../src/lib/payments/tipos';
import { RepositorioPedidosMemoria } from '../src/lib/server/repositorioMemoria';

const TOKEN = 'token-mp-de-teste';
const SEGREDO = 'segredo-webhook-de-teste';
const TS = '1700000000';

type FetchFake = (url: string, init?: unknown) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

function cobrar(): CobrancaServidor {
  return {
    pedidoId: 'pedido-1',
    externalReference: 'pedido-1',
    itens: [
      { titulo: 'Pedido Pizzaria Chefe Paulista', quantidade: 1, precoUnitarioCentavos: 5299 },
    ],
    totalCentavos: 5299,
    marketplaceFeeCentavos: 99,
    urlRetorno: 'https://preview.exemplo.com.br/checkout/retorno',
    urlNotificacao: 'https://preview.exemplo.com.br/api/payments/webhook',
  };
}

test('mp: criarCheckout envia preferência correta e devolve id/url https permitida', async () => {
  const chamadas: Array<{ url: string; init: { headers: Record<string, string>; body: string } }> = [];
  const fetchImpl: FetchFake = async (url, init) => {
    chamadas.push({ url, init: init as never });
    return {
      ok: true,
      status: 201,
      json: async () => ({
        id: 'pref-123',
        init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-123',
      }),
    };
  };
  const adapter = new MercadoPagoAdapter({ accessToken: TOKEN, fetchImpl });
  const pref = await adapter.criarCheckout(cobrar());

  assert.equal(pref.id, 'pref-123');
  assert.match(pref.url, /^https:\/\//);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://api.mercadopago.com/checkout/preferences');
  assert.equal(chamadas[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  const corpo = JSON.parse(chamadas[0].init.body) as Record<string, unknown>;
  assert.equal(corpo.marketplace_fee, 0.99);
  assert.equal(corpo.external_reference, 'pedido-1');
  assert.equal(corpo.notification_url, 'https://preview.exemplo.com.br/api/payments/webhook');
  assert.equal(corpo.auto_return, 'approved');
  const items: Array<Record<string, unknown>> = corpo.items as Array<Record<string, unknown>>;
  assert.equal(items[0].unit_price, 52.99);
  assert.equal(items[0].currency_id, 'BRL');
  const back = corpo.back_urls as Record<string, string>;
  assert.match(back.success, /^https:\/\//);
});

test('mp: resposta inválida do provedor (sem id/init_point, host errado, http) vira erro genérico sem vazar corpo/token', async () => {
  const respostas: Array<Record<string, unknown>> = [
    { id: 'x' },
    { init_point: 'https://www.mercadopago.com.br/x' },
    { id: 'x', init_point: 'https://evil.example.com/x' },
    { id: 'x', init_point: 'http://www.mercadopago.com.br/x' },
    { id: 'x', sandbox_init_point: 'https://sandbox.mercadopago.com.br/x' },
  ];
  for (const dados of respostas) {
    const adapter = new MercadoPagoAdapter({
      accessToken: TOKEN,
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => dados }),
    });
    await assert.rejects(
      () => adapter.criarCheckout(cobrar()),
      (erro: unknown) => {
        const msg = erro instanceof Error ? erro.message : String(erro);
        assert.doesNotMatch(msg, /token-mp|evil|sandbox_init_point|init_point/);
        return true;
      },
    );
  }

  const adapterErro = new MercadoPagoAdapter({
    accessToken: TOKEN,
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      json: async () => ({ detalhe: 'erro interno com token-mp-de-teste' }),
    }),
  });
  await assert.rejects(() => adapterErro.criarCheckout(cobrar()), /falha no provedor/);
});

test('mp: sandbox_init_point só é aceito em modo sandbox explícito', async () => {
  const adapter = new MercadoPagoAdapter({
    accessToken: TOKEN,
    modoSandbox: true,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'pref-sandbox',
        sandbox_init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=s',
      }),
    }),
  });
  const pref = await adapter.criarCheckout(cobrar());
  assert.equal(pref.id, 'pref-sandbox');
});

test('mp: consultarPagamento mapeia todos os status e desconhecido nunca vira pago', async () => {
  const casos: Array<[string, string]> = [
    ['approved', 'pago'],
    ['pending', 'pendente'],
    ['authorized', 'pendente'],
    ['in_process', 'em_analise'],
    ['rejected', 'recusado'],
    ['cancelled', 'cancelado'],
    ['refunded', 'estornado'],
    ['charged_back', 'estornado'],
    ['expired', 'expirado'],
    ['qualquer-outra', 'em_analise'],
  ];
  for (const [statusMp, esperado] of casos) {
    const adapter = new MercadoPagoAdapter({
      accessToken: TOKEN,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: 999,
          status: statusMp,
          external_reference: 'pedido-1',
          transaction_amount: 52.99,
        }),
      }),
    });
    const consulta = await adapter.consultarPagamento('999');
    assert.equal(consulta.status, esperado, statusMp);
    assert.equal(consulta.valorCentavos, 5299);
    assert.equal(consulta.externalReference, 'pedido-1');
  }
});

function assinar(dados: Record<string, unknown>, opcoes: {
  id?: string;
  requestId?: string;
  ts?: string;
  segredo?: string;
  tipo?: string;
} = {}) {
  const id = opcoes.id ?? '12345';
  const requestId = opcoes.requestId ?? 'req-abc';
  const ts = opcoes.ts ?? TS;
  const segredo = opcoes.segredo ?? SEGREDO;
  const manifesto = `id:${id};request-id:${requestId};ts:${ts};`;
  const v1 = createHmac('sha256', segredo).update(manifesto).digest('hex');
  const corpo = {
    action: 'payment.created',
    type: opcoes.tipo ?? 'payment',
    data: { id },
    ...dados,
  };
  return {
    rawBody: JSON.stringify(corpo),
    headers: {
      'x-signature': `ts=${ts},v1=${v1}`,
      'x-request-id': requestId,
    },
  };
}

test('mp: validarWebhook aceita assinatura válida e rejeita errada, ausente, ts adulterado e data.id divergente', () => {
  const adapter = new MercadoPagoAdapter({ accessToken: TOKEN, webhookSecret: SEGREDO });

  const valido = assinar({});
  const ok = adapter.validarWebhook({ headers: valido.headers, rawBody: valido.rawBody });
  assert.equal(ok.valido, true);
  if (ok.valido) {
    assert.equal(ok.pagamentoId, '12345');
    assert.equal(ok.tipo, 'payment');
    assert.ok(ok.eventoId.length > 0);
  }

  const assinaturaErrada = assinar({}, { segredo: 'outro-segredo' });
  assert.equal(
    adapter.validarWebhook({ headers: assinaturaErrada.headers, rawBody: assinaturaErrada.rawBody }).valido,
    false,
  );

  assert.equal(adapter.validarWebhook({ headers: {}, rawBody: valido.rawBody }).valido, false);

  // ts adulterado no cabeçalho (assinatura foi gerada para outro ts).
  const tsAdulterado = assinar({}, { ts: '1700000001' });
  const cabecalhosTs = {
    ...tsAdulterado.headers,
    'x-signature': tsAdulterado.headers['x-signature'].replace('1700000001', '1700000999'),
  };
  assert.equal(
    adapter.validarWebhook({ headers: cabecalhosTs, rawBody: tsAdulterado.rawBody }).valido,
    false,
  );

  // Corpo com data.id diferente do assinado.
  const corpoTrocado = JSON.stringify({ type: 'payment', data: { id: '99999' } });
  assert.equal(
    adapter.validarWebhook({ headers: valido.headers, rawBody: corpoTrocado }).valido,
    false,
  );
});

// ---------- Webhook (processador) ----------

function novoPedido(): NovoPedido {
  return {
    pedidoId: 'pedido-1',
    itens: [{ produtoId: 'pizza-calabresa', quantidade: 1, selecoes: [] }],
    modalidade: 'delivery',
    bairroId: 'bela-victoria',
    cupom: null,
    agendamento: null,
    cliente: { nome: 'Cliente Teste' },
    entrega: { endereco: 'Rua das Flores, 123' },
    subtotalCentavos: 5000,
    descontoCentavos: 500,
    freteCentavos: 700,
    taxaServicoCentavos: 99,
    totalCentavos: 5299,
    marketplaceFeeCentavos: 99,
    status: 'aguardando_pagamento',
    provedor: 'mercadopago',
  };
}

interface AmbienteWebhook {
  repositorio: RepositorioPedidosMemoria;
  adapter: MercadoPagoAdapter;
  consultas: number;
}

function montarWebhook(
  respostaConsulta: () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>,
): AmbienteWebhook {
  const repositorio = new RepositorioPedidosMemoria();
  const ambiente: AmbienteWebhook = {
    repositorio,
    consultas: 0,
    adapter: new MercadoPagoAdapter({
      accessToken: TOKEN,
      webhookSecret: SEGREDO,
      fetchImpl: async (url, init) => {
        ambiente.consultas += 1;
        assert.match(url, /\/v1\/payments\//);
        void init;
        return respostaConsulta();
      },
    }),
  };
  return ambiente;
}

const consultaApproved = async () => ({
  ok: true,
  status: 200,
  json: async () => ({
    id: 12345,
    status: 'approved',
    external_reference: 'pedido-1',
    transaction_amount: 52.99,
  }),
});

async function enviar(ambiente: AmbienteWebhook, assinatura: ReturnType<typeof assinar>, method = 'POST') {
  return processarWebhook({
    method,
    rawBody: assinatura.rawBody,
    headers: assinatura.headers,
    provedor: ambiente.adapter,
    repositorio: ambiente.repositorio,
  });
}

test('webhook: GET 405; assinatura inválida 401 sem gravar nada', async () => {
  const ambiente = montarWebhook(consultaApproved);
  await ambiente.repositorio.criarPedido(novoPedido());

  const get = await enviar(ambiente, assinar({}), 'GET');
  assert.equal(get.status, 405);

  const invalido = await enviar(ambiente, assinar({}, { segredo: 'errado' }));
  assert.equal(invalido.status, 401);
  if (!invalido.json.ok) assert.equal(invalido.json.codigo, 'ASSINATURA_INVALIDA');
  assert.equal(ambiente.repositorio.eventos.size, 0);
  assert.equal((await ambiente.repositorio.buscarPorId('pedido-1'))?.status, 'aguardando_pagamento');
  assert.equal(ambiente.consultas, 0);
});

test('webhook: evento válido + approved real marca pago uma única vez (duplicado é idempotente)', async () => {
  const ambiente = montarWebhook(consultaApproved);
  await ambiente.repositorio.criarPedido(novoPedido());

  const assinatura = assinar({});
  const r1 = await enviar(ambiente, assinatura);
  assert.equal(r1.status, 200);
  assert.equal((await ambiente.repositorio.buscarPorId('pedido-1'))?.status, 'pago');
  assert.equal(ambiente.repositorio.eventos.size, 1);

  const r2 = await enviar(ambiente, assinatura);
  assert.equal(r2.status, 200);
  assert.equal(ambiente.repositorio.eventos.size, 1);
  assert.equal(ambiente.consultas, 1, 'duplicado não deve consultar o provedor de novo');
});

test('webhook: corpo mentindo approved, mas consulta real pending, não marca pago', async () => {
  const ambiente = montarWebhook(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      id: 12345,
      status: 'pending',
      external_reference: 'pedido-1',
      transaction_amount: 52.99,
    }),
  }));
  await ambiente.repositorio.criarPedido(novoPedido());

  const r = await enviar(ambiente, assinar({ status: 'approved' }));
  assert.equal(r.status, 200);
  assert.equal((await ambiente.repositorio.buscarPorId('pedido-1'))?.status, 'aguardando_pagamento');
});

test('webhook: valor divergente ou referência de outro pedido não marca pago', async () => {
  for (const consulta of [
    { external_reference: 'pedido-1', transaction_amount: 10.0 },
    { external_reference: 'outro-pedido', transaction_amount: 52.99 },
  ]) {
    const ambiente = montarWebhook(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: 12345, status: 'approved', ...consulta }),
    }));
    await ambiente.repositorio.criarPedido(novoPedido());

    const r = await enviar(ambiente, assinar({}));
    assert.equal(r.status, 200);
    assert.equal(
      (await ambiente.repositorio.buscarPorId('pedido-1'))?.status,
      'aguardando_pagamento',
    );
    const evento = [...ambiente.repositorio.eventos.values()][0];
    assert.equal(evento.resultado, 'divergente');
  }
});

test('webhook: evento sem pagamento é ignorado (200) sem consultar o provedor', async () => {
  const ambiente = montarWebhook(consultaApproved);
  await ambiente.repositorio.criarPedido(novoPedido());

  const r = await enviar(ambiente, assinar({}, { tipo: 'merchant_order' }));
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  if (r.json.ok) assert.equal(r.json.ignorado, true);
  assert.equal(ambiente.consultas, 0);
  assert.equal(ambiente.repositorio.eventos.size, 0);
});

test('webhook: falha de rede na consulta vira 503 sem marcar pago nem registrar evento', async () => {
  const ambiente = montarWebhook(async () => {
    throw new Error('rede caiu');
  });
  await ambiente.repositorio.criarPedido(novoPedido());

  const r = await enviar(ambiente, assinar({}));
  assert.equal(r.status, 503);
  assert.equal((await ambiente.repositorio.buscarPorId('pedido-1'))?.status, 'aguardando_pagamento');
  assert.equal(ambiente.repositorio.eventos.size, 0);
});

test('webhook: corpo acima de 32 KB retorna 413', async () => {
  const ambiente = montarWebhook(consultaApproved);
  const r = await processarWebhook({
    method: 'POST',
    rawBody: 'x'.repeat(40 * 1024),
    headers: {},
    provedor: ambiente.adapter,
    repositorio: ambiente.repositorio,
  });
  assert.equal(r.status, 413);
});
