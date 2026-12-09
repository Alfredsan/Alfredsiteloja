/* T17 — o site lê o cardápio do Supabase.
   A fixture tem o formato exato das respostas da API do Supabase (PostgREST) para as
   consultas de src/lib/cardapioSupabase.ts, geradas do mesmo banco que foi carregado
   no Supabase. Remontado, o cardápio tem de ser IGUAL ao cardapio.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import respostas from './fixtures/supabase-respostas.json';
import respostasApos from './fixtures/supabase-respostas-apos-passo2.json';
import { montarCardapio, buscarCardapioSupabase, CONSULTAS, resumirErroPostgrest } from '../src/lib/cardapioSupabase';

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

/* ARQ-03 (opção B, expandir/contrair). Duas fixtures do mesmo banco:
   - supabase-respostas.json: o banco ANTES do passo 2 (colunas novas existem, mas vazias): fotos antigas, sem semFundo;
   - supabase-respostas-apos-passo2.json: o banco DEPOIS do passo 2 (imagem_id_nova e sem_fundo preenchidas em 12
     produtos e 240 opções).
   A igualdade com o cardapio.json é ESTRITA (sem exceção) e vale só com o banco preenchido; o teste seguinte fixa que
   ela FALHA com o banco sem as colunas preenchidas; e o terceiro fixa que o app novo ainda funciona com o banco antigo. */
const semFundoNoJson = (): { id: string; imageId: string }[] => {
  const achados: { id: string; imageId: string }[] = [];
  (function achar(o: unknown) {
    if (Array.isArray(o)) return o.forEach(achar);
    if (o && typeof o === 'object') {
      const x = o as { id?: string; imageId?: string; semFundo?: boolean };
      if (x.semFundo === true && x.id && x.imageId) achados.push({ id: x.id, imageId: x.imageId });
      Object.values(o as object).forEach(achar);
    }
  })(dados.menu);
  return achados;
};

test('cardápio montado a partir do Supabase (colunas preenchidas) é IGUAL ao cardapio.json, sem exceção', () => {
  const c = montarCardapio(respostasApos as never);
  assert.deepEqual(limpa(c), limpa(dados));
});

test('ARQ-03: a igualdade estrita FALHA com o banco sem as colunas preenchidas (prova de que o teste enxerga a lacuna)', () => {
  const c = montarCardapio(respostas as never);
  assert.throws(() => assert.deepEqual(limpa(c), limpa(dados)), assert.AssertionError);
  assert.equal(semFundoNoJson().length, 252);   // 240 opções (36 sabores nos grupos) + 12 bebidas
});

test('ARQ-03: com o banco ainda sem as colunas preenchidas o app novo monta o cardápio com a foto antiga e sem semFundo', () => {
  const c = montarCardapio(respostas as never);
  const achados = semFundoNoJson();
  const porId = new Map<string, { imageId?: string; semFundo?: boolean }>();
  (function andar(o: unknown) {
    if (Array.isArray(o)) return o.forEach(andar);
    if (o && typeof o === 'object') {
      const x = o as { id?: string; imageId?: string; semFundo?: boolean };
      if (x.id) porId.set(x.id, x);
      Object.values(o as object).forEach(andar);
    }
  })(c.menu);
  for (const { id, imageId } of achados) {
    const x = porId.get(id)!;
    assert.equal(x.semFundo, undefined, `${id}: sem a coluna preenchida não há semFundo`);
    assert.notEqual(x.imageId, imageId, `${id}: sem a coluna preenchida a foto é a antiga (ou nenhuma)`);
  }
});

test('ARQ-03: imagem_id_nova vence imagem_id e sem_fundo só vale quando true', () => {
  const r = JSON.parse(JSON.stringify(respostasApos));
  const prod = r.categorias.flatMap((c: { produtos: unknown[] }) => c.produtos).find((p: { id: string }) => p.id === 'b1');
  prod.imagem_id = 'foto-velha'; prod.imagem_id_nova = 'foto-nova'; prod.sem_fundo = false;
  const b1 = montarCardapio(r).menu.flatMap((c) => c.products).find((p) => p.id === 'b1')!;
  assert.equal(b1.imageId, 'foto-nova');
  assert.equal(b1.semFundo, undefined);
  prod.imagem_id_nova = null; prod.sem_fundo = null;
  assert.equal(montarCardapio(r).menu.flatMap((c) => c.products).find((p) => p.id === 'b1')!.imageId, 'foto-velha');
});

test("ARQ-03: '' e só espaços em imagem_id_nova contam como ausentes (cai em imagem_id) e sem_fundo não vale sem foto", () => {
  const r = JSON.parse(JSON.stringify(respostasApos));
  const prod = r.categorias.flatMap((c: { produtos: unknown[] }) => c.produtos).find((p: { id: string }) => p.id === 'b1');
  const b1 = () => montarCardapio(r).menu.flatMap((c) => c.products).find((p) => p.id === 'b1')!;
  prod.imagem_id = 'foto-velha'; prod.sem_fundo = true;
  prod.imagem_id_nova = '';
  assert.equal(b1().imageId, 'foto-velha');            // '' é ausente: vale a coluna antiga
  prod.imagem_id_nova = '   ';
  assert.equal(b1().imageId, 'foto-velha');            // só espaços também
  prod.imagem_id = null; prod.imagem_id_nova = '';
  assert.equal(b1().imageId, undefined);               // nenhuma das duas: sem foto
  assert.equal(b1().semFundo, undefined);              // e semFundo não aparece sem foto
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

/* Diagnóstico do 401 (09/12): o erro traz o código e a mensagem do PostgREST, sem chave, sem details nem hint. */
test('busca: 401 do PostgREST leva código e mensagem (42501), sem details nem hint', async () => {
  const corpo = { code: '42501', message: 'permission denied for table loja', details: 'linha secreta', hint: 'dica com valor' };
  const fakeFetch = async () => new Response(JSON.stringify(corpo), { status: 401 });
  const erro = await buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never).catch((e) => e);
  assert.match(erro.message, /^Supabase respondeu 401 em (categorias|loja|horarios|bairros|cupons) \(42501: permission denied for table loja\)$/);
  assert.equal(erro.status, 401);
  assert.equal(erro.codigo, '42501');
  assert.doesNotMatch(erro.message, /linha secreta|dica com valor/);
});

test('busca: "Invalid API key" do gateway (sem code) aparece no erro, sem o hint', async () => {
  const fakeFetch = async () => new Response(JSON.stringify({ message: 'Invalid API key', hint: 'Double check your key' }), { status: 401 });
  const erro = await buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never).catch((e) => e);
  assert.match(erro.message, /401 em \w+ \(Invalid API key\)$/);
  assert.equal(erro.codigo, undefined);
  assert.doesNotMatch(erro.message, /Double check/);
});

test('resumirErroPostgrest: a chave usada e textos com cara de chave nunca passam', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.assinatura_qualquer';
  const r = resumirErroPostgrest(JSON.stringify({ code: 'PGRST301', message: `chave minha-chave-123 recusada; sb_publishable_AbC-1 e ${jwt}` }), 'minha-chave-123');
  assert.equal(r.codigo, 'PGRST301');
  assert.equal(r.mensagem, 'chave <chave> recusada; <chave> e <chave>');
});

test('resumirErroPostgrest: corpo que não é JSON, code fora do formato e mensagem longa', () => {
  assert.deepEqual(resumirErroPostgrest('<html>502 Bad Gateway</html>', 'k'), {});
  assert.deepEqual(resumirErroPostgrest('[1,2]', 'k'), {});
  assert.equal(resumirErroPostgrest(JSON.stringify({ code: "42501'; drop", message: 'x' }), 'k').codigo, undefined);
  assert.equal(resumirErroPostgrest(JSON.stringify({ message: 'a'.repeat(500) }), 'k').mensagem?.length, 160);
});

test('busca: corpo de erro que não é JSON fica só com o status', async () => {
  const fakeFetch = async () => new Response('<html>502</html>', { status: 502 });
  const erro = await buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never).catch((e) => e);
  assert.match(erro.message, /^Supabase respondeu 502 em \w+$/);
});
