import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularTotais, validarCupom } from '@/lib/checkout';
import dados from '../src/data/cardapio.json';
import type { Cardapio } from '../src/types/cardapio';

const D = dados as unknown as Cardapio;
const cupom = (codigo: string) => D.cupons.find((c) => c.codigo === codigo)!;
const bairro = (id: string) => D.bairros.find((b) => b.id === id)!;

test('carrinho vazio tem totais zerados', () => {
  const t = calcularTotais({ lines: [], modo: 'retirada', cfg: D.loja });
  assert.equal(t.subtotal, 0);
  assert.equal(t.total, 0);
  assert.equal(t.servico, 0);
});

test('carrinho com bebida tem taxa de serviço', () => {
  const lines = [
    { uid: 'b1', productId: 'b1', title: 'Coca-Cola 350', art: 'can', imageId: '', qty: 1, unitPrice: 7, note: '', choices: [] },
  ];
  const t = calcularTotais({ lines, modo: 'retirada', cfg: D.loja });
  assert.equal(t.subtotal, 7);
  assert.equal(t.servico, 0.99);
  assert.equal(t.total, 7.99);
});

test('delivery sem bairro tem frete indefinido', () => {
  const lines = [
    { uid: 'a1', productId: 'b1', title: 'Coca-Cola 350', art: 'can', imageId: '', qty: 1, unitPrice: 7, note: '', choices: [] },
  ];
  const t = calcularTotais({ lines, modo: 'delivery', cfg: D.loja });
  assert.ok(t.total > 0);
});

test('cupom de frete só funciona em delivery', () => {
  const cups = D.cupons.filter((c) => c.ativo !== false);
  const frete = cupom('FRETEGRATIS');

  const retirada = validarCupom('FRETEGRATIS', cups, 'retirada');
  assert.equal(retirada?.ok, false);
  assert.match(retirada?.erro || '', /só vale para entrega/i);

  const delivery = validarCupom('FRETEGRATIS', cups, 'delivery');
  assert.equal(delivery?.ok, true);
  assert.equal(delivery?.cupom.codigo, 'FRETEGRATIS');
});

test('cupom inválido retorna erro', () => {
  const cups = D.cupons.filter((c) => c.ativo !== false);
  const resultado = validarCupom('INVALIDO', cups, 'delivery');
  assert.equal(resultado?.ok, false);
  assert.equal(resultado?.limpar, true);
});

test('cupom vazio é ignorado', () => {
  const cups = D.cupons.filter((c) => c.ativo !== false);
  const resultado = validarCupom('   ', cups, 'delivery');
  assert.equal(resultado, null);
});

test('cupom ativo é encontrado', () => {
  const cups = D.cupons.filter((c) => c.ativo !== false);
  const resultado = validarCupom('WELCOME5', cups, 'delivery');
  assert.equal(resultado?.ok, true);
  assert.equal(resultado?.cupom.codigo, 'WELCOME5');
});

test('pedido mínimo bloqueia envio', () => {
  const lines = [
    { uid: 'b1', productId: 'b1', title: 'Coca-Cola 350', art: 'can', imageId: '', qty: 1, unitPrice: 7, note: '', choices: [] },
  ];
  const t = calcularTotais({ lines, modo: 'retirada', cfg: D.loja });
  assert.ok(t.falta > 0);
});

test('cupom de desconto reduz total', () => {
  const lines = [
    { uid: 'c1', productId: 'combo-1', title: 'Combo 1', art: 'combo', imageId: '', qty: 1, unitPrice: 54.99, note: '', choices: [] },
  ];
  const c = cupom('WELCOME5');
  const t = calcularTotais({ lines, modo: 'retirada', cupom: c, cfg: D.loja });
  assert.ok(t.descontoProdutos > 0);
  assert.ok(t.total < 54.99 + 0.99);
});
