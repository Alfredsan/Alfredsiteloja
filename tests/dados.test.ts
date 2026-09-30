/* Testes da camada de dados (src/lib/dados.ts).
   Garantem que a fonte entrega tudo o que o site usa — continuam valendo
   quando a fonte trocar do JSON para o Supabase. Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarCardapio } from '../src/lib/dados';
import { entradasDaCategoria } from '../src/lib/menu';

test('carregarCardapio entrega menu, loja, bairros e cupons', async () => {
  const c = await carregarCardapio();
  assert.ok(Array.isArray(c.menu) && c.menu.length > 0, 'menu vazio');
  assert.equal(c.loja.nome, 'Pizzaria Chefe Paulista');
  assert.ok(c.loja.whatsapp, 'loja sem WhatsApp');
  assert.ok(c.loja.semana, 'loja sem horários');
  assert.ok(Array.isArray(c.bairros) && c.bairros.length > 0, 'sem bairros');
  assert.ok(Array.isArray(c.cupons), 'sem lista de cupons');
});

test('o cardápio carregado gera os mesmos 55 cards da grade', async () => {
  const c = await carregarCardapio();
  const cards = c.menu.reduce((n, cat) => n + entradasDaCategoria(cat).length, 0);
  assert.equal(cards, 55);
});
