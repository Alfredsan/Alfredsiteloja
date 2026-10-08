/* T17 — o site lê o cardápio do Supabase.
   A fixture tem o formato exato das respostas da API do Supabase (PostgREST) para as
   consultas de src/lib/cardapioSupabase.ts, geradas do mesmo banco que foi carregado
   no Supabase. Remontado, o cardápio tem de ser IGUAL ao cardapio.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import respostas from './fixtures/supabase-respostas.json';
import { montarCardapio, buscarCardapioSupabase, CONSULTAS } from '../src/lib/cardapioSupabase';

/* Campos opcionais vazios (imageId ausente/null) contam como iguais. */
const limpa = (x: unknown): unknown => {
  if (Array.isArray(x)) return x.map(limpa);
  if (x && typeof x === 'object') {
    return Object.fromEntries(Object.entries(x as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== '' ? true : false)
      .map(([k, v]) => [k, limpa(v)]));
  }
  return x;
};

test('cardápio montado a partir do Supabase é igual ao cardapio.json', () => {
  const c = montarCardapio(respostas as never);
  assert.deepEqual(limpa(c), limpa(dados));
});

test('busca: faz as 5 consultas e monta o cardápio', async () => {
  const pedidas: string[] = [];
  const fakeFetch = async (url: string, init?: { headers?: Record<string, string> }) => {
    pedidas.push(url);
    assert.equal(init?.headers?.apikey, 'chave-publica');
    const nome = (Object.keys(CONSULTAS) as (keyof typeof CONSULTAS)[]).find((k) => url.includes(`/rest/v1/${CONSULTAS[k].split('?')[0]}?`))!;
    return new Response(JSON.stringify((respostas as Record<string, unknown>)[nome]), { status: 200 });
  };
  const c = await buscarCardapioSupabase('https://x.supabase.co', 'chave-publica', fakeFetch as never);
  assert.equal(pedidas.length, 5);
  assert.equal(c.menu.length, 10);
  assert.equal(c.loja.whatsapp, '5527998442939');
});

test('busca: erro da API vira exceção (para dados.ts usar o cardápio salvo)', async () => {
  const fakeFetch = async () => new Response('{"message":"nope"}', { status: 500 });
  await assert.rejects(buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never), /500/);
});

test('busca: banco vazio (sem categorias ou sem loja) vira exceção', async () => {
  const fakeFetch = async () => new Response('[]', { status: 200 });
  await assert.rejects(buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never), /vazio/);
});
