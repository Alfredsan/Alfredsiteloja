import { NextResponse } from 'next/server';
import { confirmPayment, readSignedOrder } from '@/lib/infinitepay/server';
import { readLimitedText } from '@/lib/infinitepay/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const text = await readLimitedText(request, 16_000);
    if (text === null) return NextResponse.json({ received: true }, { status: 200 });
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return NextResponse.json({ received: true }, { status: 200 });
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ received: true }, { status: 200 });
  }
  const orderNsu = body.order_nsu;
  if (!readSignedOrder(orderNsu)) return NextResponse.json({ received: true }, { status: 200 });
  const transactionNsu = body.transaction_nsu;
  const slug = body.invoice_slug || body.slug;
  if (typeof transactionNsu !== 'string' || typeof slug !== 'string') return NextResponse.json({ received: true }, { status: 200 });
  const event = String(body.event || body.event_type || body.type || '').toLowerCase();
  const webhookEvent = ['paid', 'refunded', 'canceled', 'payment_failed'].includes(event) ? event : undefined;
  try {
    // Webhooks não possuem assinatura: só payment_check autenticado pode confirmar o pagamento.
    // Sem efeitos colaterais, callbacks repetidos são seguros e não liberam produção.
    await confirmPayment({ orderNsu, transactionNsu, slug, webhookEvent });
    return NextResponse.json({ received: true }, { status: 200 });
  } catch {
    // Falha transitória na revalidação: HTTP 5xx permite retry do provedor.
    return NextResponse.json({ received: false }, { status: 503 });
  }
}
