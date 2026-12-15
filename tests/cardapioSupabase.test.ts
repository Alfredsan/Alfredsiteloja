/* T17 — o site lê o cardápio do Supabase.
   A fixture tem o formato exato das respostas da API do Supabase (PostgREST) para as
   consultas de src/lib/cardapioSupabase.ts, geradas do mesmo banco que foi carregado
   no Supabase. Remontado, o cardápio tem de ser IGUAL ao cardapio.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import respostas from './fixtures/supabase-respostas.json';
import respostasApos from './fixtures/supabase-respostas-apos-passo2.json';
import { montarCardapio, buscarCardapioSupabase, CONSULTAS, codigoDoErroPostgrest, textoDaFalha, descreverFalhaCardapio, ErroCardapio } from '../src/lib/cardapioSupabase';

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

/* Contrato v1: a ordem da categoria vem de `posicao` (0..9, única). O cardapio.json
   antigo gravou a coluna legada `ordem` (5 repetido, sem 8), então a comparação
   estrita ignora só `order`; a ordem em si é fixada em tests/onda1-dados.test.ts. */
const semOrdem = (x: unknown) => {
  const o = x as { menu?: Array<Record<string, unknown>> };
  if (!o || !Array.isArray(o.menu)) return x;
  return { ...o, menu: o.menu.map(({ order: _order, ...resto }) => resto) };
};

test('cardápio montado a partir do Supabase (colunas preenchidas) é IGUAL ao cardapio.json, sem exceção (ordem à parte)', () => {
  const c = montarCardapio(respostasApos as never);
  assert.deepEqual(semOrdem(limpa(c)), semOrdem(limpa(dados)));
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

test('busca: erro da API vira exceção (o erro sobe para a página)', async () => {
  const fakeFetch = async () => new Response('{"message":"nope"}', { status: 500 });
  await assert.rejects(buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never), /500/);
});

test('busca: banco vazio (sem categorias ou sem loja) vira exceção', async () => {
  const fakeFetch = async () => new Response('[]', { status: 200 });
  await assert.rejects(buscarCardapioSupabase('https://x.supabase.co', 'k', fakeFetch as never), /vazio/);
});

/* Diagnóstico do fallback (09/12, decisão do Alfredo): só textos estáticos por status e código. Do corpo, só o `code`
   validado é lido; um dado-canário em `message`, `details` ou `hint` nunca chega ao erro. */
const CANARIO = 'CANARIO-7f3e-linha-secreta';
const corpoComCanario = (extra: Record<string, unknown> = {}) => JSON.stringify({
  message: `${CANARIO} sb_publishable_AbC-1 eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.assinatura`, details: CANARIO, hint: CANARIO, ...extra,
});
const falhaDe = (status: number, corpo: string) => buscarCardapioSupabase('https://x.supabase.co', 'k',
  (async () => new Response(corpo, { status })) as never).catch((e) => e);

test('busca: 401 com 42501 vira texto estático do código, sem nada da message', async () => {
  const erro = await falhaDe(401, corpoComCanario({ code: '42501' }));
  assert.ok(erro instanceof ErroCardapio);
  assert.match(erro.message, /^Supabase respondeu 401 em (categorias|loja|horarios|bairros|cupons) \(42501: sem permissão: falta GRANT ou política para o papel\)$/);
  assert.equal(erro.tipo, 'http');
  assert.equal(erro.status, 401);
  assert.equal(erro.codigo, '42501');
  assert.doesNotMatch(JSON.stringify({ ...erro, m: erro.message }), /CANARIO|sb_publishable|eyJ/);
});

test('busca: 401 sem code (gateway, "Invalid API key") vira o texto fixo "provável chave inválida"', async () => {
  const erro = await falhaDe(401, JSON.stringify({ message: `Invalid API key ${CANARIO}`, hint: CANARIO }));
  assert.match(erro.message, /^Supabase respondeu 401 em \w+ \(sem código: provável chave inválida\)$/);
  assert.equal(erro.codigo, undefined);
  assert.doesNotMatch(erro.message, /CANARIO|Invalid API key/);
});

test('busca: código válido sem texto mapeado aparece só como código', async () => {
  const erro = await falhaDe(400, corpoComCanario({ code: 'PGRST999' }));
  assert.match(erro.message, /^Supabase respondeu 400 em \w+ \(PGRST999: código sem texto mapeado\)$/);
});

test('busca: corpo que não é JSON e 5xx ficam com texto do status', async () => {
  const erro = await falhaDe(502, `<html>502 ${CANARIO}</html>`);
  assert.match(erro.message, /^Supabase respondeu 502 em \w+ \(sem código: erro no servidor do Supabase\)$/);
  assert.doesNotMatch(erro.message, /CANARIO/);
});

test('busca: falha de rede vira texto fixo, sem a mensagem original (que pode trazer o endereço)', async () => {
  const erro = await buscarCardapioSupabase('https://x.supabase.co', 'k',
    (async () => { throw new TypeError(`fetch failed: getaddrinfo ENOTFOUND ${CANARIO}.supabase.co`); }) as never).catch((e) => e);
  assert.ok(erro instanceof ErroCardapio);
  assert.equal(erro.tipo, 'rede');
  assert.match(erro.message, /^falha de rede ao buscar (categorias|loja|horarios|bairros|cupons)$/);
  assert.doesNotMatch(erro.message, /CANARIO|ENOTFOUND/);
});

test('busca: resposta 200 que não é JSON vira texto fixo', async () => {
  const erro = await falhaDe(200, `nao-json ${CANARIO}`);
  assert.equal(erro.tipo, 'resposta');
  assert.match(erro.message, /^resposta de \w+ não é JSON$/);
});

test('codigoDoErroPostgrest: só o code no formato SQLSTATE ou PGRSTnnn', () => {
  assert.equal(codigoDoErroPostgrest(corpoComCanario({ code: '42P01' })), '42P01');
  assert.equal(codigoDoErroPostgrest(corpoComCanario({ code: 'PGRST301' })), 'PGRST301');
  assert.equal(codigoDoErroPostgrest(corpoComCanario({ code: `42501 ${CANARIO}` })), undefined);
  assert.equal(codigoDoErroPostgrest(corpoComCanario({ code: 42501 })), undefined);
  assert.equal(codigoDoErroPostgrest('<html>502</html>'), undefined);
  assert.equal(codigoDoErroPostgrest('[1,2]'), undefined);
});

test('textoDaFalha: textos por status e código', () => {
  assert.equal(textoDaFalha(401), 'sem código: provável chave inválida');
  assert.equal(textoDaFalha(404), 'sem código: rota ou tabela não encontrada');
  assert.equal(textoDaFalha(503), 'sem código: erro no servidor do Supabase');
  assert.equal(textoDaFalha(400), 'sem código');
  assert.equal(textoDaFalha(401, 'PGRST301'), 'PGRST301: JWT inválido');
});

test('descreverFalhaCardapio: erro que não é ErroCardapio vira texto fixo', () => {
  assert.equal(descreverFalhaCardapio(new Error(CANARIO)), 'erro inesperado ao montar o cardápio');
  assert.equal(descreverFalhaCardapio(CANARIO), 'erro inesperado ao montar o cardápio');
  assert.equal(descreverFalhaCardapio(new ErroCardapio('vazio', 'Supabase: cardápio vazio (sem categorias ou sem dados da loja)')),
    'Supabase: cardápio vazio (sem categorias ou sem dados da loja)');
});
