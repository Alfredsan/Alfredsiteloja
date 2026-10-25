/* Pedido mínimo (005a-1, 3.1). O cálculo é o `falta` de calcularTotais, que já existia;
   estes testes travam o limite de R$ 15,00 que a gaveta usa para bloquear o botão.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import type { Cardapio, LinhaCarrinho } from '../src/types/cardapio';
import { calcularTotais } from '../src/lib/checkout';

const D = dados as unknown as Cardapio;

const linha = (preco: number, qty = 1): LinhaCarrinho => ({
  productId: 'teste', title: 'Teste', imageId: '', qty, unitPrice: preco, note: '', choices: [],
});
const faltaDoCarrinho = (lines: LinhaCarrinho[], taxaServico = D.loja.taxaServico) =>
  calcularTotais({ lines, modo: 'retirada', cfg: { ...D.loja, taxaServico } }).falta;

test('o pedido mínimo da loja é R$ 15,00 (cardapio.json)', () => {
  assert.equal(D.loja.pedidoMinimo, 15);
});

test('R$ 14,99 bloqueia: faltam R$ 0,01', () => {
  const falta = faltaDoCarrinho([linha(14.99)]);
  assert.ok(Math.abs(falta - 0.01) < 1e-9, `falta=${falta}`);
});

test('R$ 15,00 libera: nada falta', () => {
  assert.equal(faltaDoCarrinho([linha(15)]), 0);
});

test('acima do mínimo libera', () => {
  assert.equal(faltaDoCarrinho([linha(40)]), 0);
});

test('carrinho vazio bloqueia: faltam os R$ 15,00 inteiros', () => {
  assert.equal(faltaDoCarrinho([]), 15);
});

test('o mínimo conta só o subtotal dos itens, sem taxa de serviço', () => {
  // R$ 14,00 em itens + R$ 5,00 de taxa: a taxa não conta, faltam R$ 1,00
  const falta = faltaDoCarrinho([linha(14)], 5);
  assert.ok(Math.abs(falta - 1) < 1e-9, `falta=${falta}`);
});
