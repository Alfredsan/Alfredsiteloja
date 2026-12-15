// Onda 1 — POST /api/checkout: contrato de onda1/01 seção 3 e 8.
// Tudo com fakes injetáveis: nenhuma chamada real a banco ou provedor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processarCheckout } from '../src/lib/payments/checkout';
import {
  ErroCotacaoIndisponivel,
  type CobrancaServidor,
  type CotacaoGateway,
  type PedidoCheckoutValidado,
  type PreferenciaCriada,
} from '../src/lib/payments/tipos';
import { RepositorioPedidosMemoria } from '../src/lib/server/repositorioMemoria';

const ENV_LIGADO: Record<string, string | undefined> = {
  PAGAMENTO_ONLINE_HABILITADO: 'true',
  PAYMENT_PROVIDER: 'mercadopago',
  APP_URL: 'https://preview.exemplo.com.br',
};

const COTACAO_OK: Record<string, unknown> = {
  ok: true,
  linhas: [],
  subtotal_centavos: 5000,
  desconto_centavos: 500,
  desconto_indice: 0,
  frete_centavos: 700,
  desconto_frete_centavos: 0,
  taxa_servico_centavos: 99,
  total_centavos: 5299,
  versao_dados: 'v1-teste',
};

function pedidoCorpo(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    itens: [
      {
        produtoId: 'pizza-calabresa',
        quantidade: 1,
        selecoes: [{ grupoId: 'tamanho', opcaoId: 'grande' }],
      },
    ],
    modalidade: 'delivery',
    bairroId: 'bela-victoria',
    cupom: null,
    agendamento: null,
    cliente: { nome: 'Cliente Teste' },
    entrega: { endereco: 'Rua das Flores, 123' },
    ...extra,
  });
}

interface Ambiente {
  env: Record<string, string | undefined>;
  repositorio: RepositorioPedidosMemoria;
  chamadasCotacao: PedidoCheckoutValidado[];
  chamadasProvedor: CobrancaServidor[];
  cotar: (pedido: PedidoCheckoutValidado) => Promise<Record<string, unknown>>;
  criarCheckout: (cobranca: CobrancaServidor) => Promise<PreferenciaCriada>;
}

function montar(alteracoes: Partial<Ambiente> = {}): Ambiente {
  const ambiente: Ambiente = {
    env: { ...ENV_LIGADO },
    repositorio: new RepositorioPedidosMemoria(),
    chamadasCotacao: [],
    chamadasProvedor: [],
    cotar: async () => ({ ...COTACAO_OK }),
    criarCheckout: async () => ({
      id: 'pref-1',
      url: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1',
    }),
    ...alteracoes,
  };
  return ambiente;
}

async function executar(
  ambiente: Ambiente,
  rawBody = pedidoCorpo(),
  method = 'POST',
) {
  const cotacao: CotacaoGateway = {
    cotar: async (pedido) => {
      ambiente.chamadasCotacao.push(pedido);
      return ambiente.cotar(pedido);
    },
  };
  const provedor = {
    criarCheckout: async (cobranca: CobrancaServidor) => {
      ambiente.chamadasProvedor.push(cobranca);
      return ambiente.criarCheckout(cobranca);
    },
    consultarPagamento: async () => {
      throw new Error('nao usado neste teste');
    },
    validarWebhook: () => ({ valido: false as const, motivo: 'nao usado' }),
  };
  return processarCheckout({
    method,
    rawBody,
    env: ambiente.env,
    cotacao,
    repositorio: ambiente.repositorio,
    provedor,
    gerarId: () => 'pedido-teste-uuid',
  });
}

test('checkout: flag desligada/ausente/outra grafia retorna 503 CHECKOUT_DESATIVADO sem tocar em nada', async () => {
  for (const valor of [undefined, 'false', '1', 'TRUE', 'True', 'sim']) {
    const ambiente = montar();
    ambiente.env.PAGAMENTO_ONLINE_HABILITADO = valor;
    const r = await executar(ambiente);
    assert.equal(r.status, 503, String(valor));
    assert.equal(r.json.ok, false);
    if (!r.json.ok) assert.equal(r.json.codigo, 'CHECKOUT_DESATIVADO');
    assert.equal(ambiente.chamadasCotacao.length, 0);
    assert.equal(ambiente.chamadasProvedor.length, 0);
    assert.equal(ambiente.repositorio.pedidos.size, 0);
  }
});

test('checkout: 405 para GET, 413 acima de 64 KB, 400 para JSON inválido', async () => {
  const ambiente = montar();
  assert.equal((await executar(ambiente, pedidoCorpo(), 'GET')).status, 405);
  assert.equal((await executar(ambiente, 'x'.repeat(70 * 1024))).status, 413);
  assert.equal((await executar(ambiente, '{quebrado')).status, 400);
  assert.equal(ambiente.chamadasProvedor.length, 0);
});

test('checkout: esquema estrito rejeita campo desconhecido (total/preco/taxa) e violações de limite', async () => {
  const casos: Array<Record<string, unknown>> = [
    { total: 1 },
    { preco: 1 },
    { taxa: 0 },
    { itens: [] },
    { itens: [{ produtoId: 'p', quantidade: 0, selecoes: [] }] },
    { itens: [{ produtoId: 'p', quantidade: 21, selecoes: [] }] },
    { itens: [{ produtoId: 'p', quantidade: 1.5, selecoes: [] }] },
    { itens: [{ produtoId: 'p', quantidade: 1, unitPrice: 100 }] },
    { itens: [{ produtoId: '', quantidade: 1 }] },
    { modalidade: 'moto' },
    { bairroId: null },
    { bairroId: '' },
    { cupom: 'x'.repeat(41) },
    { agendamento: '2026-12-20T19:00:00' },
    { cliente: { nome: 'A' } },
    { cliente: { nome: 'Nome Ok', email: 'a@b.com' } },
    { entrega: null },
    { entrega: { endereco: 'Rua' } },
    { modalidade: 'retirada', entrega: { endereco: 'Rua das Flores, 123' } },
  ];
  for (const extra of casos) {
    const ambiente = montar();
    const r = await executar(ambiente, pedidoCorpo(extra));
    assert.equal(r.status, 400, JSON.stringify(extra).slice(0, 80));
    assert.equal(ambiente.chamadasCotacao.length, 0);
    assert.equal(ambiente.repositorio.pedidos.size, 0);
  }
});

test('checkout: retirada sem bairro/entrega é aceita e resposta 200 traz só pedidoId/status/redirectUrl', async () => {
  const ambiente = montar();
  const corpo = JSON.stringify({
    itens: [{ produtoId: 'pizza-calabresa', quantidade: 2 }],
    modalidade: 'retirada',
    cliente: { nome: 'Cliente Teste' },
  });
  const r = await executar(ambiente, corpo);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.ok && {
    pedidoId: r.json.pedidoId,
    status: r.json.status,
    redirectUrl: r.json.redirectUrl,
  }, {
    pedidoId: 'pedido-teste-uuid',
    status: 'aguardando_pagamento',
    redirectUrl: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1',
  });

  // A cotação recebe somente IDs/quantidades/seleções (sem preços do cliente).
  assert.equal(ambiente.chamadasCotacao.length, 1);
  assert.deepEqual(ambiente.chamadasCotacao[0].itens, [
    { produtoId: 'pizza-calabresa', quantidade: 2, selecoes: [] },
  ]);

  // O provedor recebe a cobrança montada no servidor, com a taxa de 99.
  assert.equal(ambiente.chamadasProvedor.length, 1);
  const cobranca = ambiente.chamadasProvedor[0];
  assert.equal(cobranca.marketplaceFeeCentavos, 99);
  assert.equal(cobranca.totalCentavos, 5299);
  assert.equal(cobranca.externalReference, 'pedido-teste-uuid');
  assert.equal(cobranca.itens[0].precoUnitarioCentavos, 5299);
  assert.match(cobranca.urlNotificacao, /\/api\/payments\/webhook$/);

  // O pedido foi persistido com os valores da cotação oficial.
  const salvo = ambiente.repositorio.pedidos.get('pedido-teste-uuid');
  assert.equal(salvo?.totalCentavos, 5299);
  assert.equal(salvo?.taxaServicoCentavos, 99);
  assert.equal(salvo?.marketplaceFeeCentavos, 99);
  assert.equal(
    ambiente.repositorio.preferencias.get('pedido-teste-uuid')?.preferenciaId,
    'pref-1',
  );
});

test('checkout: provedor não configurado (nome outro ou ausente) retorna 503 sem cotar', async () => {
  for (const valor of [undefined, 'outro', 'MercadoPago']) {
    const ambiente = montar();
    ambiente.env.PAYMENT_PROVIDER = valor;
    const r = await executar(ambiente);
    assert.equal(r.status, 503, String(valor));
    if (!r.json.ok) assert.equal(r.json.codigo, 'PROVEDOR_NAO_CONFIGURADO');
    assert.equal(ambiente.chamadasCotacao.length, 0);
  }
});

test('checkout: códigos da whitelist da cotação viram 422; desconhecido vira 500', async () => {
  const whitelist = [
    'PEDIDO_MINIMO',
    'PRODUTO_ESGOTADO',
    'CUPOM_INVALIDO',
    'LOJA_FECHADA',
    'BAIRRO_INVALIDO',
  ];
  for (const codigo of whitelist) {
    const ambiente = montar({ cotar: async () => ({ ok: false, codigo }) });
    const r = await executar(ambiente);
    assert.equal(r.status, 422, codigo);
    if (!r.json.ok) assert.equal(r.json.codigo, codigo);
    assert.equal(ambiente.chamadasProvedor.length, 0);
    assert.equal(ambiente.repositorio.pedidos.size, 0);
  }

  const ambiente = montar({
    cotar: async () => ({ ok: false, codigo: 'SEGREDO_INTERNO_XYZ' }),
  });
  const r = await executar(ambiente);
  assert.equal(r.status, 500);
  assert.doesNotMatch(JSON.stringify(r.json), /SEGREDO_INTERNO_XYZ/);
  assert.equal(ambiente.chamadasProvedor.length, 0);
});

test('checkout: falha transitória de cotação vira 503; erro de configuração vira 500', async () => {
  const transit = montar({
    cotar: async () => {
      throw new ErroCotacaoIndisponivel();
    },
  });
  const r1 = await executar(transit);
  assert.equal(r1.status, 503);
  if (!r1.json.ok) assert.equal(r1.json.codigo, 'COTACAO_INDISPONIVEL');

  const generica = montar({
    cotar: async () => {
      throw new Error('detalhe interno qualquer');
    },
  });
  const r2 = await executar(generica);
  assert.equal(r2.status, 500);
  assert.doesNotMatch(JSON.stringify(r2.json), /detalhe interno/);
});

test('checkout: taxa diferente de 99 ou total incoerente bloqueia (500) sem criar pedido/chamar provedor', async () => {
  const taxaErrada = montar({
    cotar: async () => ({ ...COTACAO_OK, taxa_servico_centavos: 150, total_centavos: 5350 }),
  });
  assert.equal((await executar(taxaErrada)).status, 500);
  assert.equal(taxaErrada.repositorio.pedidos.size, 0);
  assert.equal(taxaErrada.chamadasProvedor.length, 0);

  const totalErrado = montar({
    cotar: async () => ({ ...COTACAO_OK, total_centavos: 9999 }),
  });
  assert.equal((await executar(totalErrado)).status, 500);
  assert.equal(totalErrado.repositorio.pedidos.size, 0);
  assert.equal(totalErrado.chamadasProvedor.length, 0);

  const naoInteiro = montar({
    cotar: async () => ({ ...COTACAO_OK, frete_centavos: 7.5 }),
  });
  assert.equal((await executar(naoInteiro)).status, 500);
});

test('checkout: falha do provedor vira 502, marca a tentativa como falha e não devolve redirect', async () => {
  const ambiente = montar({
    criarCheckout: async () => {
      throw new Error('provedor recusou com detalhe interno');
    },
  });
  const r = await executar(ambiente);
  assert.equal(r.status, 502);
  if (!r.json.ok) assert.equal(r.json.codigo, 'FALHA_NO_PROVEDOR');
  assert.deepEqual(ambiente.repositorio.tentativasFalhas, ['pedido-teste-uuid']);
  assert.doesNotMatch(JSON.stringify(r.json), /redirectUrl|detalhe interno/);
});

test('checkout: persistência indisponível vira 503 CHECKOUT_INDISPONIVEL antes do provedor', async () => {
  const ambiente = montar();
  const repositorioQuebrado = {
    ...Object.create(RepositorioPedidosMemoria.prototype),
    criarPedido: async () => {
      throw new Error('banco fora');
    },
  } as unknown as RepositorioPedidosMemoria;
  ambiente.repositorio = repositorioQuebrado;
  const r = await executar(ambiente);
  assert.equal(r.status, 503);
  if (!r.json.ok) assert.equal(r.json.codigo, 'CHECKOUT_INDISPONIVEL');
  assert.equal(ambiente.chamadasProvedor.length, 0);
});
