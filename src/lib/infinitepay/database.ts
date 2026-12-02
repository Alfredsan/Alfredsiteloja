import 'server-only';

import { createHash } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';

const LOCAL_DB_NAME = 'pizzaria_payments';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);
let pool: Pool | null = null;

function getPool() {
  if (pool) return pool;
  const connectionString = process.env.LOCAL_DATABASE_URL;
  if (!connectionString) throw new Error('PostgreSQL local não configurado.');
  const url = new URL(connectionString);
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') throw new Error('URL PostgreSQL inválida.');
  if (!LOOPBACK.has(url.hostname.replace(/^\[|\]$/g, '')) || url.port !== '5433' || url.pathname !== '/' + LOCAL_DB_NAME) {
    throw new Error('A conexão do gateway deve apontar somente ao banco PostgreSQL local isolado.');
  }
  pool = new Pool({ connectionString, max: 4, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 3_000 });
  pool.on('error', () => {});
  return pool;
}

export async function withTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export class DuplicateCheckoutAttemptError extends Error {}

export async function savePendingOrder(input: {
  orderNsu: string;
  idempotencyKey: string;
  amountCents: number;
  paymentMethod: 'pix' | 'credito';
  mode: 'delivery' | 'retirada';
  items: { quantity: number; price: number; description: string }[];
  expiresAt: Date;
}) {
  await withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO infinitepay.orders
        (order_nsu, idempotency_key, amount_cents, payment_method, fulfillment_mode, items,
         payment_status, order_status, link_status, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'PENDENTE', 'AGUARDANDO_PAGAMENTO', 'CRIANDO', $7)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING order_nsu`,
      [input.orderNsu, input.idempotencyKey, input.amountCents, input.paymentMethod, input.mode, JSON.stringify(input.items), input.expiresAt],
    );
    if (inserted.rowCount !== 1) throw new DuplicateCheckoutAttemptError('Este checkout já foi iniciado. Confira seu pedido antes de tentar novamente.');
  });
}

export async function updateLinkStatus(orderNsu: string, status: 'DISPONIVEL' | 'RESULTADO_INDETERMINADO') {
  await getPool().query(
    `UPDATE infinitepay.orders SET link_status = $2, updated_at = now()
     WHERE order_nsu = $1 AND payment_status = 'PENDENTE'`,
    [orderNsu, status],
  );
}

export async function persistPaymentCheck(input: {
  orderNsu: string;
  expectedCents: number;
  transactionNsu: string;
  slug: string;
  paid: boolean;
  paidAmountCents: number | null;
  providerStatus: string | null;
  webhookEvent?: string;
}) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `SELECT amount_cents, payment_status, order_status, transaction_nsu, invoice_slug FROM infinitepay.orders
       WHERE order_nsu = $1 FOR UPDATE`, [input.orderNsu],
    );
    const order = result.rows[0] as {
      amount_cents: number; payment_status: string; order_status: string;
      transaction_nsu: string | null; invoice_slug: string | null;
    } | undefined;
    if (!order || Number(order.amount_cents) !== input.expectedCents) return { verified: false, paid: false };
    if (order.payment_status === 'PAGO' &&
        (order.transaction_nsu !== input.transactionNsu || order.invoice_slug !== input.slug)) {
      return { verified: false, paid: false };
    }

    const providerStatus = (input.providerStatus || '').toLowerCase();
    const knownStatus = ['canceled', 'cancelled', 'refunded', 'payment_failed'].includes(providerStatus) ? providerStatus : null;
    let nextPaymentStatus = order.payment_status;
    let nextOrderStatus = order.order_status;
    if (input.paid && input.paidAmountCents !== null && input.paidAmountCents >= input.expectedCents &&
        !['CANCELADO', 'ESTORNADO'].includes(order.payment_status)) {
      nextPaymentStatus = 'PAGO';
      if (order.order_status !== 'CANCELADO') nextOrderStatus = 'RECEBIDO';
    } else if (knownStatus === 'refunded' && order.payment_status === 'PAGO') {
      nextPaymentStatus = 'ESTORNADO';
      nextOrderStatus = 'AGUARDANDO_REVISAO_LOJA';
    } else if (input.webhookEvent === 'refunded' && !input.paid && order.payment_status === 'PAGO') {
      // A notificação só funciona como pista: o mesmo par transaction/slug já pago foi reconsultado,
      // e payment_check agora confirma que não está mais pago.
      nextPaymentStatus = 'ESTORNADO';
      nextOrderStatus = 'AGUARDANDO_REVISAO_LOJA';
    } else if (['canceled', 'cancelled'].includes(knownStatus || '') && order.payment_status === 'PENDENTE') {
      nextPaymentStatus = 'CANCELADO';
      nextOrderStatus = 'CANCELADO';
    } else if (knownStatus === 'payment_failed' && order.payment_status === 'PENDENTE') {
      nextPaymentStatus = 'FALHA';
      nextOrderStatus = 'PAGAMENTO_FALHOU';
    }

    if (input.webhookEvent) {
      const fingerprint = createHash('sha256').update([
        input.orderNsu, input.webhookEvent, input.transactionNsu, input.slug,
      ].join('\0')).digest('hex');
      await client.query(
        `INSERT INTO infinitepay.webhook_events
          (event_fingerprint, order_nsu, event_type, transaction_nsu, invoice_slug, payment_check_paid, paid_amount_cents, resulting_payment_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (event_fingerprint) DO UPDATE SET
           payment_check_paid = EXCLUDED.payment_check_paid,
           paid_amount_cents = EXCLUDED.paid_amount_cents,
           resulting_payment_status = EXCLUDED.resulting_payment_status`,
        [fingerprint, input.orderNsu, input.webhookEvent, input.transactionNsu, input.slug,
          input.paid, input.paidAmountCents, nextPaymentStatus],
      );
    }

    await client.query(
      `UPDATE infinitepay.orders SET payment_status = $2, order_status = $3,
         transaction_nsu = $4, invoice_slug = $5,
         paid_amount_cents = CASE WHEN $6::bigint IS NULL THEN paid_amount_cents ELSE $6 END,
         last_payment_check_at = now(), updated_at = now()
       WHERE order_nsu = $1`,
      [input.orderNsu, nextPaymentStatus, nextOrderStatus, input.transactionNsu, input.slug, input.paidAmountCents],
    );
    return { verified: true, paid: nextPaymentStatus === 'PAGO', amount: input.expectedCents, paymentStatus: nextPaymentStatus };
  });
}

export async function closeDatabasePool() {
  if (pool) { const current = pool; pool = null; await current.end(); }
}
