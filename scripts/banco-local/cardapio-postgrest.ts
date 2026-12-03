/* Teste do app de hoje contra um banco LOCAL descartável (etapa 4 do plano de migrations, 03/12).
   Roda o MESMO código que o site usa para ler o cardápio (buscarCardapioSupabase + montarCardapio, src/lib/cardapioSupabase.ts)
   contra um PostgREST local ligado ao Postgres do teste, com o papel anon (sem chave nenhuma).
   Uso:
     npx tsx scripts/banco-local/cardapio-postgrest.ts salvar <url do PostgREST> <arquivo.json>
     npx tsx scripts/banco-local/cardapio-postgrest.ts comparar <antes.json> <depois.json>
   "comparar" sai com 1 se o cardápio montado mudou, e diz também se ele bate com src/data/cardapio.json.
   Nunca aponta para o Supabase: recusa URL que não seja localhost/127.0.0.1. */
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import dados from '../../src/data/cardapio.json';
import { buscarCardapioSupabase } from '../../src/lib/cardapioSupabase';

const [modo, a, b] = process.argv.slice(2);

async function salvar(url: string, arquivo: string) {
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)) throw new Error('só PostgREST local (http://localhost:porta)');
  /* O site chama <url>/rest/v1/<consulta> com a chave pública. O PostgREST local serve na raiz e, sem Authorization,
     usa o papel anon: o mesmo que a chave pública dá no Supabase. */
  const buscar = (u: string) => fetch(u.replace('/rest/v1/', '/'), { headers: { Accept: 'application/json' } });
  const cardapio = await buscarCardapioSupabase(url, 'sem-chave', buscar as typeof fetch);
  writeFileSync(arquivo, JSON.stringify(cardapio, null, 1));
  const produtos = cardapio.menu.reduce((n, c) => n + c.products.length, 0);
  console.log(`salvo: ${cardapio.menu.length} categorias, ${produtos} produtos, ${cardapio.bairros.length} bairros, ${cardapio.cupons.length} cupons`);
}

function comparar(antes: string, depois: string): number {
  const x = JSON.parse(readFileSync(antes, 'utf8'));
  const y = JSON.parse(readFileSync(depois, 'utf8'));
  const igual = isDeepStrictEqual(x, y);
  console.log(igual ? 'APP: cardápio montado IGUAL antes e depois (menu, loja, horários, bairros, cupons).'
                    : 'APP: o cardápio montado MUDOU — investigar.');
  if (!igual) for (const k of ['menu', 'loja', 'bairros', 'cupons']) if (!isDeepStrictEqual(x[k], y[k])) console.log(`  diferente: ${k}`);
  const json = JSON.parse(JSON.stringify(dados));
  for (const k of ['menu', 'loja', 'bairros', 'cupons']) {
    console.log(`  ${k} × src/data/cardapio.json: ${isDeepStrictEqual(y[k], json[k]) ? 'igual' : 'diferente'}`);
  }
  return igual ? 0 : 1;
}

(async () => {
  if (modo === 'salvar' && a && b) { await salvar(a, b); return 0; }
  if (modo === 'comparar' && a && b) return comparar(a, b);
  console.error('uso: salvar <url> <arquivo> | comparar <antes> <depois>'); return 2;
})().then((c) => process.exit(c), (e) => { console.error(e); process.exit(2); });
