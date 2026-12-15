'use client';

/* Bloco visual do pagamento online (Onda 1, contrato §6). Nasce DESLIGADO:
   sem `habilitado`, não renderiza nada. A UI só entra na tela depois do
   mockup aprovado pelo Alfredo e da flag de servidor ligada em homologação.
   Não conhece provedor, SDK, token nem preço: só recebe o estado e o callback
   que chama `iniciarCheckout` (src/lib/checkoutClient). O WhatsApp continua
   disponível em todos os estados. */
import type { EstadoCheckout } from '@/lib/checkoutClient';

interface PagamentoOnlineProps {
  /** `false` (padrão) mantém o bloco fora da tela. */
  habilitado?: boolean;
  estado: EstadoCheckout;
  erro?: string | null;
  onPagar: () => void;
  whatsappHref?: string;
}

const ANEL = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export function PagamentoOnline({ habilitado = false, estado, erro, onPagar, whatsappHref }: PagamentoOnlineProps) {
  if (!habilitado) return null;

  const ocupado = estado === 'processando' || estado === 'redirecionando';
  const rotulo = estado === 'processando' ? 'Abrindo o pagamento…'
    : estado === 'redirecionando' ? 'Redirecionando para o Mercado Pago…'
    : 'Pagar online com Mercado Pago';

  if (estado === 'indisponivel') {
    return (
      <section aria-label="Pagamento online" className="rounded-[var(--r-md)] border border-line bg-surface p-4">
        <p className="text-sm text-ink">Pagamento online indisponível no momento.</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">Você pode fechar o pedido pelo WhatsApp normalmente.</p>
        {whatsappHref && (
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer"
             className={`mt-3 inline-flex min-h-[44px] items-center rounded-pill bg-ok px-4 font-cond text-xs uppercase tracking-widest text-bg ${ANEL}`}>
            Pedir pelo WhatsApp
          </a>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Pagamento online" className="rounded-[var(--r-md)] border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-accent/10 text-accent">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm uppercase tracking-wider text-ink">Pague online</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Pix, cartão ou boleto no ambiente do Mercado Pago. Você será redirecionado para concluir com segurança.
          </p>
        </div>
      </div>

      {estado === 'erro' && erro && (
        <p role="alert" className="mt-3 rounded-[var(--r-sm)] border border-closed/40 bg-closed/10 p-2.5 text-xs text-closed">{erro}</p>
      )}

      <button type="button" onClick={onPagar} disabled={ocupado} aria-busy={ocupado}
              className={`mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-pill bg-accent px-4 font-display text-sm uppercase tracking-[.1em] text-bg transition disabled:opacity-60 ${ANEL}`}>
        {ocupado && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-bg/30 border-t-bg" />}
        {estado === 'erro' ? 'Tentar de novo' : rotulo}
      </button>
      <p className="mt-2 text-center text-[11px] leading-snug text-muted">
        O valor é calculado pelo servidor e já inclui a taxa de serviço de R$ 0,99.
      </p>
      {whatsappHref && (
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer"
           className={`mt-2 block w-full py-2 text-center font-cond text-xs uppercase tracking-widest text-muted hover:text-ink ${ANEL}`}>
          Prefiro pedir pelo WhatsApp
        </a>
      )}
    </section>
  );
}
