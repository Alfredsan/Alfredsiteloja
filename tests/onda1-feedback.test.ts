// Onda 1 — POST /api/feedback: contrato de onda1/01 seção 2 e 8.
// Sem rede real: fetch falso injeta respostas do Telegram.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  processarFeedback,
  reiniciarLimiteFeedback,
} from '../src/lib/feedback/processar';

const ENV_OK = {
  TELEGRAM_BOT_TOKEN: 'token-telegram-de-teste',
  TELEGRAM_CHAT_ID: '123456',
};

type FetchFake = (url: string, init?: unknown) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

function montar(
  fetchImpl?: FetchFake,
  env: Record<string, string | undefined> = ENV_OK,
) {
  const chamadas: Array<{ url: string; init: { body?: string } }> = [];
  const fetchFake: FetchFake =
    fetchImpl ??
    (async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }));
  return {
    chamadas,
    env,
    fetchImpl: (async (url: string, init?: unknown) => {
      chamadas.push({ url, init: init as { body?: string } });
      return fetchFake(url, init);
    }) as FetchFake,
  };
}

const corpoValido = JSON.stringify({
  categoria: 'elogio',
  texto: 'Pizza ótima!',
  anonimo: true,
});

test('feedback: método diferente de POST retorna 405', async () => {
  reiniciarLimiteFeedback();
  const { fetchImpl, env } = montar();
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const r = await processarFeedback({ method, rawBody: corpoValido, ip: '10.0.0.1', env, fetchImpl });
    assert.equal(r.status, 405);
    assert.equal(r.json.ok, false);
    if (!r.json.ok) assert.equal(r.json.codigo, 'METODO_NAO_PERMITIDO');
  }
});

test('feedback: JSON inválido, categoria, texto e anonimo inválidos retornam 400 sem chamar o Telegram', async () => {
  reiniciarLimiteFeedback();
  const { fetchImpl, env, chamadas } = montar();
  const casos = [
    '{quebrado',
    JSON.stringify({ categoria: 'outra', texto: 'ola' }),
    JSON.stringify({ categoria: 'elogio', texto: '   ' }),
    JSON.stringify({ categoria: 'elogio', texto: 'a'.repeat(1001) }),
    JSON.stringify({ categoria: 'elogio', texto: 'ok', anonimo: 'sim' }),
    JSON.stringify([{ categoria: 'elogio', texto: 'ok' }]),
  ];
  for (const [i, rawBody] of casos.entries()) {
    const r = await processarFeedback({
      method: 'POST',
      rawBody,
      ip: `10.0.1.${i}`,
      env,
      fetchImpl,
    });
    assert.equal(r.status, 400, rawBody.slice(0, 40));
    assert.equal(r.json.ok, false);
  }
  assert.equal(chamadas.length, 0);
});

test('feedback: corpo acima de 16 KB retorna 413', async () => {
  reiniciarLimiteFeedback();
  const { fetchImpl, env, chamadas } = montar();
  const r = await processarFeedback({
    method: 'POST',
    rawBody: JSON.stringify({ categoria: 'elogio', texto: 'a'.repeat(17000) }),
    ip: '10.0.2.1',
    env,
    fetchImpl,
  });
  assert.equal(r.status, 413);
  assert.equal(chamadas.length, 0);
});

test('feedback: 200 quando o Telegram aceita; mensagem não leva IP nem campos extras', async () => {
  reiniciarLimiteFeedback();
  const { fetchImpl, env, chamadas } = montar();
  const r = await processarFeedback({
    method: 'POST',
    rawBody: JSON.stringify({
      categoria: 'sugestao',
      texto: '  melhorar o tempo  ',
      anonimo: false,
      campoExtra: 'nao-deve-ir',
    }),
    ip: '203.0.113.9',
    env,
    fetchImpl,
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(chamadas.length, 1);
  assert.match(chamadas[0].url, /api\.telegram\.org\/bot.+\/sendMessage$/);
  const payload = JSON.parse(chamadas[0].init.body || '{}') as {
    chat_id: string;
    text: string;
  };
  assert.equal(payload.chat_id, '123456');
  assert.match(payload.text, /Feedback \(Sugestao\)/);
  assert.match(payload.text, /Anonimo: nao/);
  assert.match(payload.text, /melhorar o tempo/);
  assert.doesNotMatch(payload.text, /203\.0\.113\.9|campoExtra|nao-deve-ir/);
});

test('feedback: sem token ou sem chat ID retorna 503 e não chama o Telegram', async () => {
  reiniciarLimiteFeedback();
  for (const env of [
    {},
    { TELEGRAM_BOT_TOKEN: 'token-telegram-de-teste' },
    { TELEGRAM_CHAT_ID: '123456' },
  ]) {
    const { fetchImpl, chamadas } = montar(undefined, env);
    const r = await processarFeedback({
      method: 'POST',
      rawBody: corpoValido,
      ip: '10.0.3.1',
      env,
      fetchImpl,
    });
    assert.equal(r.status, 503);
    assert.equal(chamadas.length, 0);
  }
});

test('feedback: erro do Telegram (HTTP, ok=false, rede) vira 502', async () => {
  const comportamentos: FetchFake[] = [
    async () => ({ ok: false, status: 400, json: async () => ({ ok: false }) }),
    async () => ({ ok: true, status: 200, json: async () => ({ ok: false }) }),
    async () => {
      throw new Error('rede caiu');
    },
  ];
  for (const [i, comportamento] of comportamentos.entries()) {
    reiniciarLimiteFeedback();
    const { fetchImpl, env } = montar(comportamento);
    const r = await processarFeedback({
      method: 'POST',
      rawBody: corpoValido,
      ip: `10.0.4.${i}`,
      env,
      fetchImpl,
    });
    assert.equal(r.status, 502);
  }
});

test('feedback: limite de 5/min por IP; IP diferente não é afetado; janela reinicia', async () => {
  reiniciarLimiteFeedback();
  const { fetchImpl, env } = montar();
  const ip = '10.0.5.99';
  const agora = 1_700_000_000_000;
  for (let i = 0; i < 5; i++) {
    const r = await processarFeedback({
      method: 'POST',
      rawBody: corpoValido,
      ip,
      env,
      fetchImpl,
      agora,
    });
    assert.equal(r.status, 200);
  }
  const sexto = await processarFeedback({
    method: 'POST',
    rawBody: corpoValido,
    ip,
    env,
    fetchImpl,
    agora: agora + 1_000,
  });
  assert.equal(sexto.status, 429);
  if (!sexto.json.ok) assert.equal(sexto.json.codigo, 'MUITAS_TENTATIVAS');

  const outroIp = await processarFeedback({
    method: 'POST',
    rawBody: corpoValido,
    ip: '10.0.5.100',
    env,
    fetchImpl,
    agora: agora + 1_000,
  });
  assert.equal(outroIp.status, 200);

  const depoisDaJanela = await processarFeedback({
    method: 'POST',
    rawBody: corpoValido,
    ip,
    env,
    fetchImpl,
    agora: agora + 61_000,
  });
  assert.equal(depoisDaJanela.status, 200);
});
