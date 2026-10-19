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

test('carrinho com bebida: a lista fica vazia', () => {
  assert.deepEqual(sugerirBebidas(D.menu, [linhaDe('trad-g'), linhaDe('b1')]), []);
});

test('cardápio sem bebidas: a lista fica vazia', () => {
  const soPizzas = D.menu.filter((c) => c.id === 'tradicionais');
  assert.deepEqual(sugerirBebidas(soPizzas, []), []);
});
