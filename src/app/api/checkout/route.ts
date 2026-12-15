// POST /api/checkout (App Router, runtime nodejs) — adapter fino sobre
// src/lib/payments/checkout.ts. Etapa B: persistência real via
// RepositorioSupabase (funções do schema catalogo, só no servidor); sem
// SUPABASE_SERVICE_ROLE_KEY a escrita falha de forma controlada (503).

import { NextResponse } from 'next/server';
import { processarCheckout } from '@/lib/payments/checkout';
import { CotacaoSupabase } from '@/lib/payments/cotacaoSupabase';
import { MercadoPagoAdapter } from '@/lib/payments/mercadopago';
import { RepositorioSupabase } from '@/lib/server/repositorioSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function responder(req: Request) {
  const env = process.env as Record<string, string | undefined>;
  const rawBody = req.method === 'POST' ? await req.text() : '';

  // Sem token do vendedor, o provedor não é configurado: a resposta é
  // 503 PROVEDOR_NAO_CONFIGURADO (nunca uma chamada sem credencial).
  const provedor = env.MERCADO_PAGO_ACCESS_TOKEN
    ? new MercadoPagoAdapter({
        accessToken: env.MERCADO_PAGO_ACCESS_TOKEN,
        modoSandbox: env.MERCADO_PAGO_MODO_SANDBOX === 'true',
      })
    : undefined;

  const saida = await processarCheckout({
    method: req.method,
    rawBody,
    env,
    cotacao: new CotacaoSupabase({ env }),
    repositorio: new RepositorioSupabase({ env }),
    provedor,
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
