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

// TODO(ARQ-03): remover esta exceção do teste quando o seed for atualizado.
/* REF-1 (P2a, 14/11/2026): o cardapio.json passou a ligar as fotos sem fundo (imageId <sabor>-sem-fundo e semFundo true nos
   36 sabores com foto nova). O banco (esta fixture) ainda tem as fotos antigas e não tem a coluna semFundo: o esquema é o
   card ARQ-03 (Sprint 4). Até lá, a igualdade vale com UMA exceção bem delimitada: nas opções marcadas semFundo no JSON,
   ignora-se o imageId e o semFundo. Todo o resto continua tendo de ser igual, e o segundo teste abaixo fixa o que o banco
   ainda tem nessas opções. Remover esta exceção quando o esquema e o seed forem atualizados (ARQ-03).
   P2f (14/11/2026): a mesma exceção, com o mesmo limite, vale para as 12 bebidas (b1–b12): produtos com basePrice e semFundo true. */
type Opcao = { id?: string; imageId?: string; semFundo?: boolean };
const idsRef1 = new Set<string>();
(function achar(o: unknown) {
  if (Array.isArray(o)) return o.forEach(achar);
  if (o && typeof o === 'object') {
    const x = o as Opcao;
    if (x.semFundo === true && x.id) idsRef1.add(x.id);
    Object.values(o as object).forEach(achar);
  }
})(dados.menu);
const semRef1 = (x: unknown): unknown => {
  if (Array.isArray(x)) return x.map(semRef1);
  if (x && typeof x === 'object') {
    const o = x as Opcao & Record<string, unknown>;
    const ref1 = !!o.id && idsRef1.has(o.id) && ('price' in o || 'basePrice' in o);   // opção de sabor (REF-1) ou bebida (P2f) com foto sem fundo
    return Object.fromEntries(Object.entries(o)
      .filter(([k]) => !(ref1 && (k === 'imageId' || k === 'semFundo')))
      .map(([k, v]) => [k, semRef1(v)]));
  }
  return x;
};

test('cardápio montado a partir do Supabase é igual ao cardapio.json (exceto as fotos sem fundo do REF-1)', () => {
  const c = montarCardapio(respostas as never);
  assert.deepEqual(limpa(semRef1(c)), limpa(semRef1(dados)));
});

test('REF-1: nas opções com foto sem fundo, o banco ainda tem a foto antiga (ou nenhuma) e nenhum semFundo', () => {
  const c = montarCardapio(respostas as never);
  let conferidas = 0, bebidas = 0;
  (function andar(o: unknown) {
    if (Array.isArray(o)) return o.forEach(andar);
    if (o && typeof o === 'object') {
      const x = o as Opcao & { price?: number; basePrice?: number };
      if (x.id && idsRef1.has(x.id) && 'basePrice' in x) {   // bebida (P2f): o banco não tem foto nem semFundo
        bebidas++;
        assert.equal(x.imageId, undefined, x.id + ": o banco não deveria ter imageId");
        assert.equal(x.semFundo, undefined, x.id + ": o banco não deveria ter semFundo");
      }
      if (x.id && idsRef1.has(x.id) && 'price' in x) {
        conferidas++;
        assert.ok(x.imageId === undefined || x.imageId === x.id, `${x.id}: imageId do banco = ${x.imageId}`);
        assert.equal(x.semFundo, undefined, `${x.id}: o banco não deveria ter semFundo`);
      }
      Object.values(o as object).forEach(andar);
    }
  })(c.menu);
  assert.equal(idsRef1.size, 48);   // 36 sabores (REF-1) + 12 bebidas (P2f)
  assert.equal(bebidas, 12);
  assert.equal(conferidas, 240);   // as 240 ocorrências dos 36 sabores nos grupos do cardápio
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
