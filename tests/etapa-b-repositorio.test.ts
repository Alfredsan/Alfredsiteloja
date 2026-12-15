// Etapa B — repositório real (RPC catalogo) e disponibilidade, com fetch falso.
// Nenhuma chamada real: valida URL, perfil do schema, corpo e mapeamentos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RepositorioSupabase } from '../src/lib/server/repositorioSupabase';
import { processarDisponibilidade } from '../src/lib/server/checkoutDisponibilidade';
import { processarCheckout } from '../src/lib/payments/checkout';
import { RepositorioPedidosMemoria } from '../src/lib/server/repositorioMemoria';
import type { CobrancaServidor } from '../src/lib/payments/tipos';

const ENV = {
  SUPABASE_URL: 'https://homolog-exemplo.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_exemplo_nao_real',
};

interface Chamada { url: string; init: { method?: string; headers?: Record<string, string>; body?: string } }

function montarFetchFake() {
  const chamadas: Chamada[] = [];
  const fetchImpl = async (url: string, init?: unknown) => {
    const i = init as Chamada['init'];
    chamadas.push({ url, init: i });
    const responder = (corpo: unknown, status = 200) => ({
      ok: status < 300,
      status,
      json: async () => corpo,
    });
    if (url.includes('/rest/v1/lojas?')) return responder([{ id: 'loja-uuid-1' }]);
    if (url.includes('/rest/v1/bairros?')) return responder([{ id: 'bairro-uuid-1' }]);
    if (url.endsWith('/rpc/criar_pedido')) return responder('pedido-uuid-1');
    if (url.endsWith('/rpc/registrar_tentativa_pagamento')) return responder('tentativa-uuid-1');
    if (url.endsWith('/rpc/registrar_evento_pagamento')) return responder(true);
    if (url.endsWith('/rpc/atualizar_status_pagamento')) return responder(null);
    if (url.endsWith('/rpc/ler_pedido_por_external_reference')) return responder({ pedido: { status: 'pago', total_centavos: 5399 }, itens: [] });
    return responder({ message: 'rota inesperada' }, 404);
  };
  return { chamadas, fetchImpl };
}

const NOVO = {
  pedidoId: 'pedido-externo-1',
  itens: [{ produtoId: 'pizza-1', quantidade: 2, selecoes: [{ grupoId: 'tamanho', opcaoId: 'grande' }] }],
  itensCobranca: [{ indice: 0, produtoId: 'pizza-1', quantidade: 2, unitarioCentavos: 2500, totalCentavos: 5000 }],
  modalidade: 'delivery' as const,
  bairroId: 'r1',
  cupom: null,
  agendamento: null,
  cliente: { nome: 'Cliente Teste' },
  entrega: { endereco: 'Rua das Flores, 123' },
  subtotalCentavos: 5000,
  descontoCentavos: 0,
  freteCentavos: 300,
  descontoFreteCentavos: 100,
  taxaServicoCentavos: 99,
  totalCentavos: 5399,
  marketplaceFeeCentavos: 99,
  versaoDados: 'hash-teste',
  status: 'aguardando_pagamento' as const,
  provedor: 'mercadopago',
};

test('etapa-b: criarPedido chama catalogo.criar_pedido com perfil, chave de servidor e valores cotados', async () => {
  const { chamadas, fetchImpl } = montarFetchFake();
  const repo = new RepositorioSupabase({ env: ENV, fetchImpl: fetchImpl as never });
  const r = await repo.criarPedido(NOVO);
  assert.equal(r.pedidoId, 'pedido-externo-1');

  const rpc = chamadas.find((c) => c.url.endsWith('/rpc/criar_pedido'));
  assert.ok(rpc, 'rpc criar_pedido chamado');
  assert.equal(rpc.init.method, 'POST');
  assert.equal(rpc.init.headers?.['Content-Profile'], 'catalogo');
  assert.equal(rpc.init.headers?.['Accept-Profile'], 'catalogo');
  assert.equal(rpc.init.headers?.apikey, 'sb_secret_exemplo_nao_real');
  const corpo = JSON.parse(rpc.init.body ?? '{}');
  assert.equal(corpo.p_loja_id, 'loja-uuid-1');
  assert.equal(corpo.p_bairro_id, 'bairro-uuid-1');
  assert.equal(corpo.p_modalidade, 'ENTREGA');
  assert.equal(corpo.p_external_reference, 'pedido-externo-1');
  assert.equal(corpo.p_total_centavos, 5399);
  assert.equal(corpo.p_marketplace_fee_centavos, 99);
  assert.equal(corpo.p_taxa_servico_centavos, 99);
  assert.equal(corpo.p_desconto_frete_centavos, 100);
  assert.equal(corpo.p_versao_dados, 'hash-teste');
  assert.deepEqual(corpo.p_itens, [{
    indice: 0, produto_id: 'pizza-1', quantidade: 2,
    selecoes: [{ grupoId: 'tamanho', opcaoId: 'grande' }],
    unitario_centavos: 2500, total_centavos: 5000,
  }]);
});

test('etapa-b: salvarPreferencia e atualizarStatus usam os uuids retornados', async () => {
  const { chamadas, fetchImpl } = montarFetchFake();
  const repo = new RepositorioSupabase({ env: ENV, fetchImpl: fetchImpl as never });
  await repo.criarPedido(NOVO);
  await repo.salvarPreferencia('pedido-externo-1', 'pref-1', 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1');
  await repo.atualizarStatus('pedido-externo-1', 'pago');
  const tent = chamadas.find((c) => c.url.endsWith('/rpc/registrar_tentativa_pagamento'));
  assert.ok(tent);
  assert.equal(JSON.parse(tent.init.body ?? '{}').p_pedido_id, 'pedido-uuid-1');
  const atu = chamadas.find((c) => c.url.endsWith('/rpc/atualizar_status_pagamento'));
  assert.ok(atu);
  const corpoAtu = JSON.parse(atu.init.body ?? '{}');
  assert.equal(corpoAtu.p_tentativa_id, 'tentativa-uuid-1');
  assert.equal(corpoAtu.p_status, 'pago');
  const resumo = await repo.buscarPorId('pedido-externo-1');
  assert.equal(resumo?.totalCentavos, 5399);
  assert.equal(resumo?.status, 'pago');
});

test('etapa-b: registrarEventoWebhook grava evento idempotente com tentativa resolvida', async () => {
  const { chamadas, fetchImpl } = montarFetchFake();
  const repo = new RepositorioSupabase({ env: ENV, fetchImpl: fetchImpl as never });
  await repo.criarPedido(NOVO);
  await repo.salvarPreferencia('pedido-externo-1', 'pref-1', 'https://www.mercadopago.com.br/x');
  assert.equal(await repo.eventoWebhookJaRegistrado('ev-1'), false);
  await repo.registrarEventoWebhook({
    eventoId: 'ev-1', providerPaymentId: '123', pedidoId: 'pedido-externo-1',
    statusReal: 'pago', valorCentavos: 5399, resultado: 'aplicado',
  });
  assert.equal(await repo.eventoWebhookJaRegistrado('ev-1'), true);
  const ev = chamadas.find((c) => c.url.endsWith('/rpc/registrar_evento_pagamento'));
  assert.ok(ev);
  const corpo = JSON.parse(ev.init.body ?? '{}');
  assert.equal(corpo.p_evento_id, 'ev-1');
  assert.equal(corpo.p_tentativa_id, 'tentativa-uuid-1');
});

test('etapa-b: sem itens cotados, criarPedido falha de forma controlada sem chamar o banco', async () => {
  const { chamadas, fetchImpl } = montarFetchFake();
  const repo = new RepositorioSupabase({ env: ENV, fetchImpl: fetchImpl as never });
  await assert.rejects(repo.criarPedido({ ...NOVO, itensCobranca: undefined }));
  assert.equal(chamadas.filter((c) => c.url.includes('/rpc/')).length, 0);
});

test('etapa-b: disponibilidade só liga com o literal true', async () => {
  assert.deepEqual(processarDisponibilidade('GET', { PAGAMENTO_ONLINE_HABILITADO: 'true' }).json,
    { ok: true, habilitado: true });
  for (const valor of [undefined, '', 'false', '1', 'TRUE', ' true']) {
    const r = processarDisponibilidade('GET', { PAGAMENTO_ONLINE_HABILITADO: valor });
    assert.equal(r.status, 200);
    if (r.json.ok) assert.equal(r.json.habilitado, false, String(valor));
  }
  assert.equal(processarDisponibilidade('POST', { PAGAMENTO_ONLINE_HABILITADO: 'true' }).status, 405);
});

test('etapa-b: checkout persiste linhas/desconto de frete e retorno vai para a raiz da home', async () => {
  const repositorio = new RepositorioPedidosMemoria();
  const capturada: { c?: CobrancaServidor } = {};
  const r = await processarCheckout({
    method: 'POST',
    rawBody: JSON.stringify({
      itens: [{ produtoId: 'pizza-1', quantidade: 2, selecoes: [] }],
      modalidade: 'delivery', bairroId: 'r1', cupom: null, agendamento: null,
      cliente: { nome: 'Cliente Teste' }, entrega: { endereco: 'Rua das Flores, 123' },
    }),
    env: { PAGAMENTO_ONLINE_HABILITADO: 'true', PAYMENT_PROVIDER: 'mercadopago', APP_URL: 'https://preview.exemplo.com.br' },
    cotacao: {
      cotar: async () => ({
        ok: true,
        linhas: [{ indice: 0, produto_id: 'pizza-1', quantidade: 2, unitario_centavos: 2500, total_centavos: 5000 }],
        subtotal_centavos: 5000, desconto_centavos: 0,
        frete_centavos: 300, desconto_frete_centavos: 100,
        taxa_servico_centavos: 99, total_centavos: 5399, versao_dados: 'h1',
      }),
    },
    repositorio,
    provedor: {
      criarCheckout: async (c) => { capturada.c = c; return { id: 'pref-1', url: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1' }; },
      consultarPagamento: async () => { throw new Error('nao usado'); },
      validarWebhook: () => ({ valido: false, motivo: 'nao usado' }),
    },
    gerarId: () => 'pedido-etapa-b',
  });
  assert.equal(r.status, 200);
  const salvo = repositorio.pedidos.get('pedido-etapa-b');
  assert.equal(salvo?.descontoFreteCentavos, 100);
  assert.deepEqual(salvo?.itensCobranca, [
    { indice: 0, produtoId: 'pizza-1', quantidade: 2, unitarioCentavos: 2500, totalCentavos: 5000 },
  ]);
  assert.ok(capturada.c);
  assert.equal(capturada.c?.urlRetorno, 'https://preview.exemplo.com.br/');
});

test('etapa-b: SUPABASE_RPC_SCHEMA=public troca o perfil para as funções-ponte', async () => {
  const { chamadas, fetchImpl } = montarFetchFake();
  const repo = new RepositorioSupabase({
    env: { ...ENV, SUPABASE_RPC_SCHEMA: 'public' },
    fetchImpl: fetchImpl as never,
  });
  await repo.criarPedido(NOVO);
  const rpc = chamadas.find((c) => c.url.endsWith('/rpc/criar_pedido'));
  assert.ok(rpc);
  assert.equal(rpc.init.headers?.['Content-Profile'], 'public');
  assert.equal(rpc.init.headers?.['Accept-Profile'], 'public');
});

test('etapa-b: buscarPorId sem índice em memória lê pela external_reference (ponte 090002)', async () => {
  const { chamadas, fetchImpl } = montarFetchFake();
  const repo = new RepositorioSupabase({ env: ENV, fetchImpl: fetchImpl as never });
  const resumo = await repo.buscarPorId('pedido-frio-1');
  assert.deepEqual(resumo, { pedidoId: 'pedido-frio-1', totalCentavos: 5399, status: 'pago' });
  const rpc = chamadas.find((c) => c.url.endsWith('/rpc/ler_pedido_por_external_reference'));
  assert.ok(rpc);
  assert.equal(JSON.parse(rpc.init.body ?? '{}').p_external_reference, 'pedido-frio-1');
});
