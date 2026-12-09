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

/* Aviso só em desenvolvimento quando o select do Supabase falha com 400 (esquema do banco atrasado) e o app cai no cardápio salvo. */
async function carregarComResposta(status: number, ambiente: string) {
  const env = process.env as Record<string, string | undefined>;
  const antes = { url: env.NEXT_PUBLIC_SUPABASE_URL, chave: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, nodeEnv: env.NODE_ENV, fetch: globalThis.fetch, erro: console.error, aviso: console.warn };
  env.NEXT_PUBLIC_SUPABASE_URL = 'https://exemplo.supabase.co';
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'chave-de-teste';
  env.NODE_ENV = ambiente;
  globalThis.fetch = (async () => new Response('{"message":"column produtos.imagem_id_nova does not exist"}', { status })) as typeof fetch;
  const avisos: string[] = [];
  console.error = () => {};
  console.warn = (...a: unknown[]) => { avisos.push(a.join(' ')); };
  try {
    const c = await carregarCardapio();
    return { c, avisos };
  } finally {
    const volta = (k: string, v: string | undefined) => { if (v === undefined) delete env[k]; else env[k] = v; };
    volta('NEXT_PUBLIC_SUPABASE_URL', antes.url); volta('NEXT_PUBLIC_SUPABASE_ANON_KEY', antes.chave); volta('NODE_ENV', antes.nodeEnv);
    globalThis.fetch = antes.fetch; console.error = antes.erro; console.warn = antes.aviso;
  }
}

test('400 do Supabase em desenvolvimento: cai no cardápio salvo E avisa que o esquema do banco parece atrasado', async () => {
  const { c, avisos } = await carregarComResposta(400, 'development');
  assert.equal(c.menu.length, 10);                       // caiu no cardápio salvo
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /400/);
  assert.match(avisos[0], /esquema do banco/);
  assert.match(avisos[0], /imagem_id_nova/);
});

test('400 do Supabase em produção: cai no cardápio salvo e NÃO emite o aviso de desenvolvimento', async () => {
  const { c, avisos } = await carregarComResposta(400, 'production');
  assert.equal(c.menu.length, 10);
  assert.equal(avisos.length, 0);
});

test('outro erro do Supabase (500) em desenvolvimento: cai no cardápio salvo sem o aviso de esquema', async () => {
  const { c, avisos } = await carregarComResposta(500, 'development');
  assert.equal(c.menu.length, 10);
  assert.equal(avisos.length, 0);
});

test('log do fallback: registra status, tabela, código e mensagem do PostgREST, sem a chave', async () => {
  const antes = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, chave: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    pub: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, fetch: globalThis.fetch, erro: console.error };
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://exemplo.supabase.co';
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'chave-de-teste-xyz';
  globalThis.fetch = (async () => new Response(JSON.stringify({ code: '42501', message: 'permission denied for table loja chave-de-teste-xyz' }), { status: 401 })) as typeof fetch;
  const linhas: string[] = [];
  console.error = (...a: unknown[]) => { linhas.push(a.map(String).join(' ')); };
  try {
    const c = await carregarCardapio();
    assert.equal(c.loja.nome, 'Pizzaria Chefe Paulista');
    const log = linhas.find((l) => l.startsWith('[cardápio] Supabase indisponível'));
    assert.ok(log, 'sem a linha do fallback');
    assert.match(log!, /respondeu 401 em \w+ \(42501: permission denied for table loja <chave>\)/);
    assert.doesNotMatch(log!, /chave-de-teste-xyz/);
  } finally {
    if (antes.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = antes.url;
    if (antes.chave === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = antes.chave;
    if (antes.pub !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = antes.pub;
    globalThis.fetch = antes.fetch; console.error = antes.erro;
  }
});
