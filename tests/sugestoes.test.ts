/* Sugestão de bebida (005a-1, 3.2). "É bebida" = o mesmo critério da v5:
   produto com arte de lata/garrafa, ou categoria com refrigerante/bebida/suco no título.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import type { Cardapio, LinhaCarrinho } from '../src/types/cardapio';
import { bebidasDoCardapio, sugerirBebidas } from '../src/lib/sugestoes';

const D = dados as unknown as Cardapio;
const linhaDe = (productId: string): LinhaCarrinho => ({
  productId, title: productId, imageId: '', qty: 1, unitPrice: 10, note: '', choices: [],
});

test('bebidasDoCardapio acha as 12 bebidas das três categorias de refrigerante', () => {
  const bebidas = bebidasDoCardapio(D.menu);
  assert.equal(bebidas.length, 12);
  assert.ok(bebidas.some((p) => p.id === 'b1'));
  assert.ok(bebidas.some((p) => p.id === 'b12'));
});

test('adicionais e pizzas não entram como bebida', () => {
  const ids = bebidasDoCardapio(D.menu).map((p) => p.id);
  assert.ok(!ids.includes('cobertura-extra'));
  assert.ok(!ids.includes('trad-g'));
});

test('carrinho sem bebida: mostra até 6 bebidas, todas do cardápio, sem repetir', () => {
  const sugestoes = sugerirBebidas(D.menu, [linhaDe('trad-g')]);
  const ids = sugestoes.map((p) => p.id);
  assert.equal(sugestoes.length, 6);
  assert.equal(new Set(ids).size, 6);
  const todas = bebidasDoCardapio(D.menu).map((p) => p.id);
  assert.ok(ids.every((id) => todas.includes(id)));
});

test('carrinho vazio também mostra até 6 bebidas', () => {
  assert.equal(sugerirBebidas(D.menu, []).length, 6);
});

/* Regra da referência v5 (decisão do Alfredo, 26/10): sempre sugere as bebidas que não estão no
   carrinho, mesmo com bebida no pedido. Antes este teste exigia lista vazia (regra da 005a-1). */
test('carrinho com bebida: continua sugerindo as outras, sem a que já está no pedido', () => {
  const ids = sugerirBebidas(D.menu, [linhaDe('trad-g'), linhaDe('b1')]).map((p) => p.id);
  assert.deepEqual(ids, ['b2', 'b3', 'b4', 'b5', 'b6', 'b7']);
});

test('ordem do cardápio, cortada em 6', () => {
  assert.deepEqual(sugerirBebidas(D.menu, []).map((p) => p.id), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
});

test('todas as bebidas no carrinho: a lista fica vazia', () => {
  const todas = bebidasDoCardapio(D.menu).map((p) => linhaDe(p.id));
  assert.deepEqual(sugerirBebidas(D.menu, todas), []);
});

/* Cardápio com uma categoria de bebida feita para o teste, a partir de uma bebida real. */
const comBebidas = (mudancas: Record<string, object>) => {
  const base = D.menu.find((c) => c.id === 'c-lata')!;
  return [{ ...base, products: base.products.map((p) => ({ ...p, ...(mudancas[p.id] || {}) })) }];
};

test('bebida esgotada não é sugerida', () => {
  const ids = sugerirBebidas(comBebidas({ b1: { soldOut: true } }), []).map((p) => p.id);
  assert.deepEqual(ids, ['b2', 'b3']);
});

test('bebida com opções para escolher ou sem preço não é sugerida', () => {
  const grupo = { id: 'g', title: 'Sabor', min: 1, max: 1, options: [] };
  const ids = sugerirBebidas(comBebidas({ b1: { groups: [grupo] }, b2: { basePrice: 0 } }), []).map((p) => p.id);
  assert.deepEqual(ids, ['b3']);
});

test('cardápio sem bebidas: a lista fica vazia', () => {
  const soPizzas = D.menu.filter((c) => c.id === 'tradicionais');
  assert.deepEqual(sugerirBebidas(soPizzas, []), []);
});
