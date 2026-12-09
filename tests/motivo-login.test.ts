/* TEST-7 (#90): o login do painel distingue o motivo do erro SÓ no log do servidor; a tela não muda.
   Erros falsos do auth-js, cliente falso; nada conecta na rede. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { motivoLogin, refDoProjeto, tentarLogin } from '../src/lib/admin/login';

const EMAIL = 'dono-falso@exemplo.test';
const SENHA = 'SenhaFalsa#456-nao-vazar';
const CHAVE = 'sb_publishable_FALSAchave456';

test('motivoLogin: cada erro do Auth vira um motivo', () => {
  assert.equal(motivoLogin(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')), 'credencial');
  assert.equal(motivoLogin(new AuthApiError('Too many requests', 429, 'over_request_rate_limit')), 'limite');
  assert.equal(motivoLogin(new AuthApiError('Invalid API key', 401, undefined)), 'chave');
  assert.equal(motivoLogin(new AuthApiError('Forbidden', 403, undefined)), 'chave');
  assert.equal(motivoLogin(new AuthRetryableFetchError('fetch failed', 0)), 'rede');
  assert.equal(motivoLogin(new AuthRetryableFetchError('Bad gateway', 502)), 'rede');
  assert.equal(motivoLogin(new AuthApiError('Internal error', 500, 'unexpected_failure')), 'servidor');
  assert.equal(motivoLogin(new AuthApiError('Bad request', 400, 'validation_failed')), 'desconhecido');
  assert.equal(motivoLogin(new Error('qualquer')), 'desconhecido');
  assert.equal(motivoLogin(null), 'desconhecido');
});

test('refDoProjeto: só o subdomínio público, nunca a URL inteira', () => {
  assert.equal(refDoProjeto('https://lyxlfhoajxqsdxodlqph.supabase.co'), 'lyxlfhoajxqsdxodlqph');
  assert.equal(refDoProjeto('https://lyxlfhoajxqsdxodlqph.supabase.co/'), 'lyxlfhoajxqsdxodlqph');
  assert.equal(refDoProjeto('http://127.0.0.1:54321'), 'outro_host');
  assert.equal(refDoProjeto(undefined), 'sem_url');
  assert.equal(refDoProjeto(''), 'sem_url');
});

type Erro = Error | null;
const clienteFalso = (erro: Erro) => async () => ({
  auth: { signInWithPassword: async (_c: { email: string; password: string }) => ({ error: erro }) },
});

function capturar() {
  const linhas: string[] = [];
  return { linhas, log: (l: string) => { linhas.push(l); } };
}
const URL_H = 'https://lyxlfhoajxqsdxodlqph.supabase.co';

test('erro de credencial: a mesma mensagem de hoje e uma linha de log só com os campos permitidos', async () => {
  const { linhas, log } = capturar();
  const r = await tentarLogin(EMAIL, SENHA, clienteFalso(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')), URL_H, log);
  assert.deepEqual(r, { ok: false, erro: 'E-mail ou senha incorretos.' });
  assert.equal(linhas.length, 1);
  const obj = JSON.parse(linhas[0]);
  assert.deepEqual(Object.keys(obj).sort(), ['code', 'evento', 'motivo', 'projeto', 'status']);
  assert.deepEqual(obj, { evento: 'admin_login_falhou', motivo: 'credencial', status: 400, code: 'invalid_credentials',
    projeto: 'lyxlfhoajxqsdxodlqph' });
  for (const v of [EMAIL, SENHA, CHAVE, URL_H, 'Invalid login credentials']) assert.ok(!linhas[0].includes(v));
});

test('limite: a mensagem de hoje (429)', async () => {
  const { linhas, log } = capturar();
  const r = await tentarLogin(EMAIL, SENHA, clienteFalso(new AuthApiError('Too many', 429, 'over_request_rate_limit')), URL_H, log);
  assert.deepEqual(r, { ok: false, erro: 'Muitas tentativas. Espere um minuto e tente de novo.' });
  assert.equal(JSON.parse(linhas[0]).motivo, 'limite');
});

test('chave de outro projeto: a tela continua igual; o log diz "chave"', async () => {
  const { linhas, log } = capturar();
  const r = await tentarLogin(EMAIL, SENHA, clienteFalso(new AuthApiError('Invalid API key', 401, undefined)), URL_H, log);
  assert.deepEqual(r, { ok: false, erro: 'E-mail ou senha incorretos.' });
  assert.deepEqual(JSON.parse(linhas[0]), { evento: 'admin_login_falhou', motivo: 'chave', status: 401, code: null,
    projeto: 'lyxlfhoajxqsdxodlqph' });
});

test('variáveis ausentes: motivo "configuracao", sem quebrar a página', async () => {
  const { linhas, log } = capturar();
  const semConfig = async () => { throw new Error('Supabase não configurado: preencha NEXT_PUBLIC_SUPABASE_URL'); };
  // URL vazia de propósito: com `undefined`, o parâmetro cai no padrão (process.env), e no CI a URL da homologação
  // está no ambiente (#90). O caso é "variável ausente", então a URL ausente vai explícita.
  const r = await tentarLogin(EMAIL, SENHA, semConfig, '', log);
  assert.deepEqual(r, { ok: false, erro: 'E-mail ou senha incorretos.' });
  assert.deepEqual(JSON.parse(linhas[0]), { evento: 'admin_login_falhou', motivo: 'configuracao', status: null, code: null,
    projeto: 'sem_url' });
});

test('login certo: ok, sem log', async () => {
  const { linhas, log } = capturar();
  assert.deepEqual(await tentarLogin(EMAIL, SENHA, clienteFalso(null), URL_H, log), { ok: true });
  assert.equal(linhas.length, 0);
});

test('a ação entrar() usa tentarLogin e mantém a mensagem de campos vazios', async () => {
  const fs = await import('node:fs');
  const acoes = fs.readFileSync('src/app/admin/acoes.ts', 'utf8');
  assert.match(acoes, /tentarLogin\(/);
  assert.match(acoes, /Preencha o e-mail e a senha\./);
});
