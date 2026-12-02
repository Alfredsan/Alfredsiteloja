CREATE SCHEMA IF NOT EXISTS infinitepay;
REVOKE ALL ON SCHEMA infinitepay FROM PUBLIC;
GRANT USAGE ON SCHEMA infinitepay TO CURRENT_USER;

CREATE TABLE IF NOT EXISTS infinitepay.orders (
  order_nsu varchar(100) PRIMARY KEY,
  idempotency_key uuid NOT NULL UNIQUE,
  amount_cents bigint NOT NULL CHECK (amount_cents >= 100),
  payment_method text NOT NULL CHECK (payment_method IN ('pix', 'credito')),
  fulfillment_mode text NOT NULL CHECK (fulfillment_mode IN ('delivery', 'retirada')),
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  payment_status text NOT NULL CHECK (payment_status IN ('PENDENTE', 'PAGO', 'CANCELADO', 'ESTORNADO', 'FALHA')),
  order_status text NOT NULL CHECK (order_status IN ('AGUARDANDO_PAGAMENTO', 'RECEBIDO', 'CANCELADO', 'PAGAMENTO_FALHOU', 'AGUARDANDO_REVISAO_LOJA')),
  link_status text NOT NULL CHECK (link_status IN ('CRIANDO', 'DISPONIVEL', 'RESULTADO_INDETERMINADO')),
  transaction_nsu varchar(160),
  invoice_slug varchar(160),
  paid_amount_cents bigint CHECK (paid_amount_cents IS NULL OR paid_amount_cents >= 0),
  expires_at timestamptz NOT NULL,
  last_payment_check_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS infinitepay.webhook_events (
  event_fingerprint char(64) PRIMARY KEY,
  order_nsu varchar(100) NOT NULL REFERENCES infinitepay.orders(order_nsu),
  event_type text NOT NULL CHECK (event_type IN ('paid', 'refunded', 'canceled', 'payment_failed')),
  transaction_nsu varchar(160) NOT NULL,
  invoice_slug varchar(160) NOT NULL,
  payment_check_paid boolean NOT NULL,
  paid_amount_cents bigint,
  resulting_payment_status text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS infinitepay_orders_status_created_idx
  ON infinitepay.orders (payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS infinitepay_webhook_events_order_received_idx
  ON infinitepay.webhook_events (order_nsu, received_at DESC);

REVOKE ALL ON ALL TABLES IN SCHEMA infinitepay FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA infinitepay FROM PUBLIC;
