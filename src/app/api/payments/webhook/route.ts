// POST /api/payments/webhook (App Router, runtime nodejs) — adapter fino
// sobre src/lib/payments/webhook.ts. Lê o corpo cru (req.text()) antes de
// qualquer parser. Nenhuma URL pública é cadastrada nesta etapa.

import { NextResponse } from 'next/server';
import { MercadoPagoAdapter } from '@/lib/payments/mercadopago';
import { processarWebhook } from '@/lib/payments/webhook';
import { RepositorioSupabase } from '@/lib/server/repositorioSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function responder(req: Request) {
  const env = process.env as Record<string, string | undefined>;
  const rawBody = req.method === 'POST' ? await req.text() : '';

  const provedor = new MercadoPagoAdapter({
    accessToken: env.MERCADO_PAGO_ACCESS_TOKEN,
    webhookSecret: env.MERCADO_PAGO_WEBHOOK_SECRET,
  });

  const saida = await processarWebhook({
    method: req.method,
    rawBody,
    headers: req.headers,
    url: new URL(req.url),
    provedor,
    repositorio: new RepositorioSupabase({ env }),
  });

  return NextResponse.json(saida.json, {
    status: saida.status,
    headers: {
      'Cache-Control': 'no-store',
      ...(saida.status === 405 ? { Allow: 'POST' } : {}),
    },
  });
}

export async function POST(req: Request) {
  return responder(req);
}
export async function GET(req: Request) {
  return responder(req);
}
export async function PUT(req: Request) {
  return responder(req);
}
export async function PATCH(req: Request) {
  return responder(req);
}
export async function DELETE(req: Request) {
  return responder(req);
}
