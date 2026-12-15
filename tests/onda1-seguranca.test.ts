// Onda 1 — Segurança: nenhum segredo em resposta/log; nenhum import de
// servidor a partir de componente cliente (contrato onda1/01 e 02).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { processarFeedback, reiniciarLimiteFeedback } from '../src/lib/feedback/processar';
import { processarCheckout } from '../src/lib/payments/checkout';
import { MercadoPagoAdapter } from '../src/lib/payments/mercadopago';
import { RepositorioPedidosMemoria } from '../src/lib/server/repositorioMemoria';

const SENTINELAS = [
  'sentinela-token-telegram',
  'sentinela-chat-98765',
  'sentinela-token-mp',
  'sentinela-service-role',
  'sentinela-webhook-secret',
];

async function capturarLogs<T>(fn: () => Promise<T>): Promise<{ valor: T; logs: string }> {
  const originais = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  const partes: string[] = [];
  const colete = (...args: unknown[]) => {
    partes.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  };
  console.log = colete;
  console.warn = colete;
  console.error = colete;
  console.info = colete;
  try {
    const valor = await fn();
    return { valor, logs: partes.join('\n') };
  } finally {
    console.log = originais.log;
    console.warn = originais.warn;
    console.error = originais.error;
    console.info = originais.info;
  }
}

function assertSemSegredos(texto: string, contexto: string): void {
  for (const sentinela of SENTINELAS) {
    assert.doesNotMatch(texto, new RegExp(sentinela), `${contexto} vazou: ${sentinela}`);
  }
}

test('segurança: respostas e logs de feedback/checkout nunca contêm segredos', async () => {
  reiniciarLimiteFeedback();
  const env = {
    TELEGRAM_BOT_TOKEN: SENTINELAS[0],
    TELEGRAM_CHAT_ID: SENTINELAS[1],
    PAGAMENTO_ONLINE_HABILITADO: 'true',
    PAYMENT_PROVIDER: 'mercadopago',
    APP_URL: 'https://preview.exemplo.com.br',
    SUPABASE_SERVICE_ROLE_KEY: SENTINELAS[3],
    MERCADO_PAGO_ACCESS_TOKEN: SENTINELAS[2],
    MERCADO_PAGO_WEBHOOK_SECRET: SENTINELAS[4],
  };

  const respostas: string[] = [];

  // Feedback 502 (Telegram falha) — a URL com token não pode aparecer.
  const fb502 = await capturarLogs(() =>
    processarFeedback({
      method: 'POST',
      rawBody: JSON.stringify({ categoria: 'elogio', texto: 'oi' }),
      ip: '198.51.100.7',
      env,
      fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    }),
  );
  respostas.push(JSON.stringify(fb502.valor), fb502.logs);

  // Feedback 503 (sem chat) usando env parcial com token sentinela.
  const fb503 = await capturarLogs(() =>
    processarFeedback({
      method: 'POST',
      rawBody: JSON.stringify({ categoria: 'elogio', texto: 'oi' }),
      ip: '198.51.100.8',
      env: { TELEGRAM_BOT_TOKEN: SENTINELAS[0] },
      fetchImpl: async () => {
        throw new Error('nao deveria ser chamado');
      },
    }),
  );
  respostas.push(JSON.stringify(fb503.valor), fb503.logs);

  // Checkout 400 (campo desconhecido com valor sentinela não volta na resposta).
  const co400 = await capturarLogs(() =>
    processarCheckout({
      method: 'POST',
      rawBody: JSON.stringify({
        itens: [{ produtoId: 'p', quantidade: 1 }],
        modalidade: 'retirada',
        cliente: { nome: 'Cliente' },
        total: SENTINELAS[2],
      }),
      env,
      cotacao: { cotar: async () => ({ ok: true }) },
      repositorio: new RepositorioPedidosMemoria(),
      provedor: {
        criarCheckout: async () => ({ id: 'x', url: 'https://www.mercadopago.com.br/x' }),
        consultarPagamento: async () => ({ id: 'x', status: 'pendente' as const }),
        validarWebhook: () => ({ valido: false as const, motivo: 'x' }),
      },
    }),
  );
  respostas.push(JSON.stringify(co400.valor), co400.logs);

  // Checkout 500 (cotação bloqueada com detalhe interno contendo sentinela).
  const co500 = await capturarLogs(() =>
    processarCheckout({
      method: 'POST',
      rawBody: JSON.stringify({
        itens: [{ produtoId: 'p', quantidade: 1 }],
        modalidade: 'retirada',
        cliente: { nome: 'Cliente' },
      }),
      env,
      cotacao: {
        cotar: async () => {
          throw new Error(`falha com ${SENTINELAS[3]}`);
        },
      },
      repositorio: new RepositorioPedidosMemoria(),
      provedor: {
        criarCheckout: async () => ({ id: 'x', url: 'https://www.mercadopago.com.br/x' }),
        consultarPagamento: async () => ({ id: 'x', status: 'pendente' as const }),
        validarWebhook: () => ({ valido: false as const, motivo: 'x' }),
      },
    }),
  );
  respostas.push(JSON.stringify(co500.valor), co500.logs);

  // Erro do adaptador MP não contém token nem corpo cru.
  let mensagemErro = '';
  try {
    const adapter = new MercadoPagoAdapter({
      accessToken: SENTINELAS[2],
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        json: async () => ({ detalhe: SENTINELAS[2] }),
      }),
    });
    await adapter.consultarPagamento('1');
  } catch (e) {
    mensagemErro = e instanceof Error ? e.message : String(e);
  }
  respostas.push(mensagemErro);

  for (const texto of respostas) {
    assertSemSegredos(texto, 'resposta/log');
  }
});

function arquivosDe(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosDe(caminho));
    else if (/\.(ts|tsx)$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

test('segurança: componente cliente não importa módulo de servidor nem lê segredo', () => {
  const raiz = process.cwd();
  const alvos = [
    ...arquivosDe(join(raiz, 'src/components')),
    join(raiz, 'src/app/page-client.tsx'),
  ];
  const padraoImportServidor =
    /from\s+['"][^'"]*lib\/(payments|feedback|server)\b|import\s+['"][^'"]*lib\/(payments|feedback|server)\b/;
  const padraoSegredo =
    /TELEGRAM_BOT_TOKEN|TELEGRAM_CHAT_ID|MERCADO_PAGO_ACCESS_TOKEN|MERCADO_PAGO_WEBHOOK_SECRET|SUPABASE_SERVICE_ROLE_KEY/;

  for (const arquivo of alvos) {
    const conteudo = readFileSync(arquivo, 'utf8');
    assert.doesNotMatch(conteudo, padraoImportServidor, arquivo);
    assert.doesNotMatch(conteudo, padraoSegredo, arquivo);
  }
});

test('segurança: nenhum arquivo de cliente começa com NEXT_PUBLIC_ de segredo', () => {
  const conteudoEnv = readFileSync(join(process.cwd(), '.env.example'), 'utf8');
  assert.doesNotMatch(
    conteudoEnv,
    /NEXT_PUBLIC_(TELEGRAM|MERCADO_PAGO|SUPABASE_SERVICE_ROLE)/,
  );
});
