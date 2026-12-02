'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

export default function PaymentReturn() {
  const params = useSearchParams();
  const order_nsu = params.get('order_nsu');
  const transaction_nsu = params.get('transaction_nsu');
  const slug = params.get('slug') || params.get('invoice_slug');
  const [state, setState] = useState<'checking' | 'paid' | 'pending' | 'error'>('checking');

  useEffect(() => {
    if (!order_nsu || !transaction_nsu || !slug) { setState('pending'); return; }
    let active = true;
    fetch('/api/infinitepay/confirm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ order_nsu, transaction_nsu, slug }),
    }).then(async (response) => {
      const result = await response.json();
      if (active) setState(response.ok && result.verified && result.paid ? 'paid' : 'pending');
    }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [order_nsu, transaction_nsu, slug]);

  const message = {
    checking: 'Confirmando seu pagamento com a InfinitePay…',
    paid: 'Pagamento confirmado pela InfinitePay. Envie os detalhes do pedido pelo WhatsApp para a loja receber e preparar seu pedido.',
    pending: 'Pagamento ainda não confirmado. Aguarde alguns instantes e confirme pelo WhatsApp.',
    error: 'Não foi possível confirmar agora. Tente novamente ou fale com a loja pelo WhatsApp.',
  }[state];
  return <main className="min-h-screen bg-bg px-5 py-16 text-center text-ink">
    <section className="mx-auto max-w-lg rounded-[var(--r-md)] border border-line bg-surface p-8 shadow-card">
      <h1 className="font-display text-2xl uppercase tracking-wider text-accent">Status do pagamento</h1>
      <p role="status" className="mt-4 text-sm leading-relaxed text-muted">{message}</p>
      <a href="/" className="mt-6 inline-flex rounded-pill border border-line px-5 py-3 font-cond text-sm uppercase tracking-wider text-ink hover:border-accent">Voltar à loja</a>
    </section>
  </main>;
}
