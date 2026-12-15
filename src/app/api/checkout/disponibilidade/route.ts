// GET /api/checkout/disponibilidade — adapter fino sobre
// src/lib/server/checkoutDisponibilidade.ts. Sem leitura externa, sem segredo.
import { NextResponse } from 'next/server';
import { processarDisponibilidade } from '@/lib/server/checkoutDisponibilidade';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function responder(req: Request) {
  const saida = processarDisponibilidade(
    req.method,
    process.env as Record<string, string | undefined>,
  );
  return NextResponse.json(saida.json, {
    status: saida.status,
    headers: {
      'Cache-Control': 'no-store',
      ...(saida.status === 405 ? { Allow: 'GET' } : {}),
    },
  });
}

export async function GET(req: Request) {
  return responder(req);
}
export async function POST(req: Request) {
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
