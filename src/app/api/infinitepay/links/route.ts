import { NextResponse } from 'next/server';
import { CheckoutInputError, createCheckoutLink, DuplicateCheckoutAttemptError } from '@/lib/infinitepay/server';
import { readLimitedText } from '@/lib/infinitepay/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const tentativasPorIp = new Map<string, { inicio: number; total: number }>();

export async function POST(request: Request) {
  try {
    const originHeader = request.headers.get('origin');
    const requestOrigin = new URL(request.url).origin;
    const publicUrl = process.env.INFINITEPAY_PUBLIC_URL?.trim();
    const canonicalOrigin = publicUrl ? new URL(publicUrl).origin : '';
    if (!originHeader || new URL(originHeader).origin !== requestOrigin ||
        (process.env.NODE_ENV === 'production' && requestOrigin !== canonicalOrigin)) {
      return NextResponse.json({ error: 'Requisição inválida.' }, { status: 403 });
    }
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 48_000) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 413 });
    const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const now = Date.now();
    for (const [key, value] of tentativasPorIp) if (now - value.inicio >= 60_000) tentativasPorIp.delete(key);
    const record = tentativasPorIp.get(ip);
    if (record && now - record.inicio < 60_000 && record.total >= 8) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde um minuto.' }, { status: 429 });
    }
    if (!record || now - record.inicio >= 60_000) tentativasPorIp.set(ip, { inicio: now, total: 1 });
    else record.total++;
    const text = await readLimitedText(request, 48_000);
    if (text === null) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 413 });
    let input: unknown;
    try { input = JSON.parse(text); } catch {
      return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
    }
    const result = await createCheckoutLink(new URL(request.url).origin, input as Parameters<typeof createCheckoutLink>[1]);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof DuplicateCheckoutAttemptError) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof CheckoutInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: 'Não foi possível iniciar o pagamento online. Tente novamente ou envie o pedido pelo WhatsApp.' }, { status: 503 });
  }
}
