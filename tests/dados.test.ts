/* Testes da camada de dados (src/lib/dados.ts).
   Onda 1: o Supabase é a ÚNICA fonte. Sem variáveis ou com falha na leitura, o erro
   sobe (a página mostra o estado de erro) — não há mais queda silenciosa para o
   cardapio.json. Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarCardapio } from '../src/lib/dados';
import { entradasDaCategoria } from '../src/lib/menu';
import { CONSULTAS, ErroCardapio } from '../src/lib/cardapioSupabase';
import respostasApos from './fixtures/supabase-respostas-apos-passo2.json';

const env = process.env as Record<string, string | undefined>;

/** Roda `fn` com ambiente/fetch/log substituídos e restaura tudo no fim. */
async function comAmbiente<T>(opcoes: {
  url?: string | undefined; chave?: string | undefined; fetch?: typeof fetch;
  erro?: (...a: unknown[]) => void; aviso?: (...a: unknown[]) => void;
}, fn: () => Promise<T>): Promise<T> {
  const antes = {
    url: env.NEXT_PUBLIC_SUPABASE_URL, chave: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    pub: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, fetch: globalThis.fetch,
    erro: console.error, aviso: console.warn,
  };
  if (opcoes.url === undefined) delete env.NEXT_PUBLIC_SUPABASE_URL; else env.NEXT_PUBLIC_SUPABASE_URL = opcoes.url;
  delete env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (opcoes.chave === undefined) delete env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else env.NEXT_PUBLIC_SUPABASE_ANON_KEY = opcoes.chave;
  if (opcoes.fetch) globalThis.fetch = opcoes.fetch;
  if (opcoes.erro) console.error = opcoes.erro as typeof console.error;
  if (opcoes.aviso) console.warn = opcoes.aviso as typeof console.warn;
  try {
    return await fn();
  } finally {
    const volta = (k: string, v: string | undefined) => { if (v === undefined) delete env[k]; else env[k] = v; };
    volta('NEXT_PUBLIC_SUPABASE_URL', antes.url);
    volta('NEXT_PUBLIC_SUPABASE_ANON_KEY', antes.chave);
    if (antes.pub !== undefined) env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = antes.pub;
    globalThis.fetch = antes.fetch; console.error = antes.erro; console.warn = antes.aviso;
  }
}

/** fetch falso que devolve a fixture da tabela pedida. */
const fetchDasFixtures = (async (url: string) => {
  const nome = (Object.keys(CONSULTAS) as (keyof typeof CONSULTAS)[])
    .find((k) => url.includes(`/rest/v1/${CONSULTAS[k].split('?')[0]}?`))!;
  return new Response(JSON.stringify((respostasApos as Record<string, unknown>)[nome]), { status: 200 });
}) as typeof fetch;

test('sem as variáveis do Supabase: falha explícita, sem cardápio de reserva', async () => {
  const erro = await comAmbiente({ url: undefined, chave: undefined }, () => carregarCardapio().catch((e) => e));
  assert.ok(erro instanceof ErroCardapio);
  assert.equal(erro.tipo, 'configuracao');
  assert.match(erro.message, /Supabase não configurado/);
});

test('com o Supabase respondendo: entrega menu, loja, bairros e cupons do banco', async () => {
  const c = await comAmbiente({ url: 'https://exemplo.supabase.co', chave: 'chave-de-teste', fetch: fetchDasFixtures },
    () => carregarCardapio());
  assert.equal(c.menu.length, 10);
  assert.equal(c.loja.nome, 'Pizzaria Chefe Paulista');
  assert.ok(c.loja.whatsapp, 'loja sem WhatsApp');
  assert.ok(c.loja.semana, 'loja sem horários');
  assert.ok(Array.isArray(c.bairros) && c.bairros.length > 0, 'sem bairros');
  assert.ok(Array.isArray(c.cupons), 'sem lista de cupons');
  const cards = c.menu.reduce((n, cat) => n + entradasDaCategoria(cat).length, 0);
  assert.equal(cards, 55);
});

test('Supabase fora do ar: o erro sobe (nada de cardápio salvo) e o log é estático', async () => {
  const linhas: string[] = [];
  const erro = await comAmbiente({
    url: 'https://exemplo.supabase.co', chave: 'chave-de-teste',
    fetch: (async () => { throw new TypeError('fetch failed CANARIO exemplo.supabase.co'); }) as typeof fetch,
    erro: (...a: unknown[]) => { linhas.push(a.map(String).join(' ')); },
  }, () => carregarCardapio().catch((e) => e));
  assert.ok(erro instanceof ErroCardapio);
  assert.equal(erro.tipo, 'rede');
  assert.match(linhas.join('\n'), /\[cardápio\] falha ao ler o Supabase: falha de rede ao buscar \w+$/);
  assert.doesNotMatch(linhas.join('\n'), /CANARIO|exemplo\.supabase\.co|chave-de-teste/);
});

test('401 com 42501 e canário na message: o erro e o log não vazam o corpo', async () => {
  const linhas: string[] = [];
  const erro = await comAmbiente({
    url: 'https://exemplo.supabase.co', chave: 'chave-de-teste',
    fetch: (async () => new Response(JSON.stringify(
      { code: '42501', message: 'permission denied CANARIO', details: 'CANARIO', hint: 'CANARIO' }), { status: 401 })) as typeof fetch,
    erro: (...a: unknown[]) => { linhas.push(a.map(String).join(' ')); },
  }, () => carregarCardapio().catch((e) => e));
  assert.ok(erro instanceof ErroCardapio);
  assert.match(erro.message, /42501: sem permissão: falta GRANT ou política para o papel/);
  assert.doesNotMatch(linhas.join('\n'), /CANARIO|chave-de-teste/);
});

const comResposta = (status: number) => async () => {
  const avisos: string[] = [];
  const erro = await comAmbiente({
    url: 'https://exemplo.supabase.co', chave: 'chave-de-teste',
    fetch: (async () => new Response('{"message":"column produtos.imagem_id_nova does not exist"}', { status })) as typeof fetch,
    erro: () => {}, aviso: (...a: unknown[]) => { avisos.push(a.join(' ')); },
  }, () => carregarCardapio().catch((e) => e));
  return { erro, avisos };
};

test('400 do Supabase em desenvolvimento: o erro sobe E avisa que o esquema parece atrasado', async () => {
  const antes = env.NODE_ENV;
  env.NODE_ENV = 'development';
  try {
    const { erro, avisos } = await comResposta(400)();
    assert.ok(erro instanceof ErroCardapio);
    assert.equal((erro as ErroCardapio).status, 400);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0], /esquema do banco/);
    assert.match(avisos[0], /imagem_id_nova/);
  } finally { if (antes === undefined) delete env.NODE_ENV; else env.NODE_ENV = antes; }
});

test('outro erro do Supabase (500) em desenvolvimento: sobe sem o aviso de esquema', async () => {
  const antes = env.NODE_ENV;
  env.NODE_ENV = 'development';
  try {
    const { erro, avisos } = await comResposta(500)();
    assert.ok(erro instanceof ErroCardapio);
    assert.equal(avisos.length, 0);
  } finally { if (antes === undefined) delete env.NODE_ENV; else env.NODE_ENV = antes; }
});
