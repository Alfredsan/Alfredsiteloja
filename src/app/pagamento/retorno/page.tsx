import { Suspense } from 'react';
import PaymentReturn from './PaymentReturn';

export const dynamic = 'force-dynamic';

export default function PaymentReturnPage() {
  return <Suspense fallback={<main className="min-h-screen bg-bg p-10 text-center text-ink">Confirmando pagamento…</main>}>
    <PaymentReturn />
  </Suspense>;
}
