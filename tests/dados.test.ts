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

test('Supabase fora do ar: usa o cardápio salvo no projeto (o site não fica sem cardápio)', async () => {
  const antes = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, chave: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, fetch: globalThis.fetch, erro: console.error };
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://exemplo.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'chave-de-teste';
  globalThis.fetch = (async () => { throw new Error('sem rede'); }) as typeof fetch;
  console.error = () => {};
  try {
    const c = await carregarCardapio();
    assert.equal(c.loja.nome, 'Pizzaria Chefe Paulista');
    assert.equal(c.menu.length, 10);
  } finally {
    if (antes.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = antes.url;
    if (antes.chave === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = antes.chave;
    globalThis.fetch = antes.fetch; console.error = antes.erro;
  }
});
