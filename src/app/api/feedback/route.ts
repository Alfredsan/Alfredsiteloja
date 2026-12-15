// POST /api/feedback (App Router, runtime nodejs) — adapter fino sobre
// src/lib/feedback/processar.ts. Segredos somente no servidor.

import { NextResponse } from 'next/server';
import { processarFeedback } from '@/lib/feedback/processar';
import { ipDoPedido } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function responder(req: Request) {
  const rawBody = req.method === 'POST' ? await req.text() : '';
  const saida = await processarFeedback({
    method: req.method,
    rawBody,
    ip: ipDoPedido(req.headers),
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
