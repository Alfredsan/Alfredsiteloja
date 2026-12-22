/* Checkout PR A — validação: entrada estrita, idempotência, cotação oficial e chave do limitador.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chaveLimitador,
  conferirCotacao,
  modalidadeBanco,
  validarChaveIdempotencia,
  validarPedidoCheckout,
} from '../src/lib/payments/validacao';

const VERSAO = 'a'.repeat(64);

function pedido(over: Record<string, unknown> = {}) {
  return {
    itens: [{ produtoId: 'pz-calabresa', quantidade: 1, selecoes: [{ grupoId: 'tamanho', opcaoId: 'grande' }] }],
    modalidade: 'delivery',
    bairroId: 'centro',
    cupom: null,
    agendamento: null,
    cliente: { nome: 'Cliente Sintético' },
    entrega: { endereco: 'Rua Sintética, 100' },
    ...over,
  };
}

function cotacao(over: Record<string, unknown> = {}) {
  return {
    ok: true, subtotal_centavos: 5000, desconto_centavos: 500, frete_centavos: 700, desconto_frete_centavos: 0,
    taxa_servico_centavos: 99, total_centavos: 5299, versao_dados: VERSAO, ...over,
  };
}

test('pedido: entrada válida é normalizada; nenhum campo de preço é aceito', () => {
  const v = validarPedidoCheckout(pedido({ cupom: '  PROMO  ', cliente: { nome: '  Ana  ' } }));
  assert.ok(v);
  assert.equal(v.cupom, 'PROMO');
  assert.equal(v.cliente.nome, 'Ana');
  assert.equal(validarPedidoCheckout(pedido({ total: 1 })), null);
  assert.equal(validarPedidoCheckout(pedido({ itens: [{ produtoId: 'x', quantidade: 1, preco: 1 }] })), null);
  assert.equal(validarPedidoCheckout(pedido({ itens: [{ produtoId: 'x', quantidade: 1, selecoes: [{ grupoId: 'g', opcaoId: 'o', preco: 0 }] }] })), null);
});

test('pedido: limites e formas inválidas', () => {
  assert.equal(validarPedidoCheckout(null), null);
  assert.equal(validarPedidoCheckout([]), null);
  assert.equal(validarPedidoCheckout(pedido({ itens: [] })), null);
  assert.equal(validarPedidoCheckout(pedido({ itens: Array.from({ length: 31 }, () => ({ produtoId: 'x', quantidade: 1 })) })), null);
  assert.equal(validarPedidoCheckout(pedido({ itens: [{ produtoId: 'x', quantidade: 21 }] })), null);
  assert.equal(validarPedidoCheckout(pedido({ itens: [{ produtoId: 'x', quantidade: 1.5 }] })), null);
  assert.equal(validarPedidoCheckout(pedido({ modalidade: 'ENTREGA' })), null);
  assert.equal(validarPedidoCheckout(pedido({ bairroId: null })), null, 'entrega sem bairro');
  assert.equal(validarPedidoCheckout(pedido({ entrega: null })), null, 'entrega sem endereço');
  assert.equal(validarPedidoCheckout(pedido({ modalidade: 'retirada', bairroId: null, entrega: { endereco: 'Rua X, 1' } })), null, 'retirada com endereço');
  assert.equal(validarPedidoCheckout(pedido({ agendamento: '2026-12-21 19:00' })), null, 'agendamento sem fuso');
  assert.equal(validarPedidoCheckout(pedido({ cliente: { nome: 'A' } })), null);
  assert.equal(validarPedidoCheckout(pedido({ cliente: { nome: 'Ana', telefone: '1' } })), null);
  assert.ok(validarPedidoCheckout(pedido({ modalidade: 'retirada', bairroId: null, entrega: null, agendamento: '2026-12-21T19:00:00-03:00' })));
});

test('modalidade: API delivery/retirada vira ENTREGA/RETIRADA no banco e na cotação', () => {
  assert.equal(modalidadeBanco('delivery'), 'ENTREGA');
  assert.equal(modalidadeBanco('retirada'), 'RETIRADA');
});

test('idempotência: só UUID v4; normaliza para minúsculas', () => {
  assert.equal(validarChaveIdempotencia('6F1C2D3E-4A5B-4C6D-8E7F-001122334455'), '6f1c2d3e-4a5b-4c6d-8e7f-001122334455');
  for (const ruim of [null, undefined, '', 'abc', '6f1c2d3e-4a5b-1c6d-8e7f-001122334455', '6f1c2d3e4a5b4c6d8e7f001122334455', "' or 1=1 --"]) {
    assert.equal(validarChaveIdempotencia(ruim as string), null, String(ruim));
  }
});

test('cotação: soma conferida, taxa 99, frete já líquido e versao_dados obrigatória', () => {
  const r = conferirCotacao(cotacao());
  assert.equal(r.tipo, 'ok');
  if (r.tipo === 'ok') {
    assert.equal(r.cotacao.totalCentavos, 5299);
    assert.equal(r.cotacao.marketplaceFeeCentavos, 99);
    assert.equal(r.cotacao.versaoDados, VERSAO);
  }
  // desconto de frete: o frete devolvido já é líquido, a soma continua fechando
  assert.equal(conferirCotacao(cotacao({ frete_centavos: 200, desconto_frete_centavos: 500, total_centavos: 4799 })).tipo, 'ok');
});

test('cotação: qualquer forma inesperada bloqueia', () => {
  for (const over of [
    { total_centavos: 5300 },
    { taxa_servico_centavos: 100, total_centavos: 5300 },
    { versao_dados: undefined },
    { versao_dados: 'v1' },
    { desconto_frete_centavos: undefined },
    { subtotal_centavos: 50.5 },
    { desconto_centavos: -1 },
    { subtotal_centavos: 0, desconto_centavos: 0, frete_centavos: 0, total_centavos: 99 },
  ]) {
    assert.deepEqual(conferirCotacao(cotacao(over)), { tipo: 'bloqueada' }, JSON.stringify(over));
  }
  assert.deepEqual(conferirCotacao(null), { tipo: 'bloqueada' });
  assert.deepEqual(conferirCotacao({ ok: 'true' }), { tipo: 'bloqueada' });
});

test('cotação: recusa conhecida vira mensagem ao cliente; código desconhecido bloqueia', () => {
  assert.deepEqual(conferirCotacao({ ok: false, codigo: 'LOJA_FECHADA' }), { tipo: 'recusada', codigo: 'LOJA_FECHADA', mensagem: 'Loja fechada no momento.' });
  assert.deepEqual(conferirCotacao({ ok: false, codigo: 'ERRO_INTERNO_X' }), { tipo: 'bloqueada' });
  assert.deepEqual(conferirCotacao({ ok: false, codigo: '__proto__' }), { tipo: 'bloqueada' });
});

test('limitador: usa só os cabeçalhos da Vercel, devolve hash (nunca o IP) e ignora x-forwarded-for', () => {
  const a = chaveLimitador({ 'x-vercel-forwarded-for': '203.0.113.7' });
  assert.ok(a);
  assert.equal(a.length, 32);
  assert.doesNotMatch(a.toString('hex'), /203/);
  assert.deepEqual(chaveLimitador({ 'x-real-ip': '203.0.113.7' }), a);
  assert.equal(chaveLimitador({ 'x-forwarded-for': '203.0.113.7' }), null, 'x-forwarded-for sozinho não vale');
  assert.equal(chaveLimitador(new Headers({ 'x-vercel-forwarded-for': 'não é ip' })), null);
  assert.notDeepEqual(chaveLimitador({ 'x-vercel-forwarded-for': '203.0.113.8' }), a);
});
