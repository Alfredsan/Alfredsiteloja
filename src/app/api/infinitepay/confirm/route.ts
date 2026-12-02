import { NextResponse } from 'next/server';
import { confirmPayment } from '@/lib/infinitepay/server';
import { readLimitedText } from '@/lib/infinitepay/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const text = await readLimitedText(request, 4_000);
    if (text === null) return NextResponse.json({ verified: false, paid: false }, { status: 413 });
    const body = JSON.parse(text);
    const result = await confirmPayment({
      orderNsu: body?.order_nsu,
      transactionNsu: body?.transaction_nsu,
      slug: body?.slug || body?.invoice_slug,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ verified: false, paid: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
