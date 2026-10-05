'use client';

/* Faixa do cupom de primeiro pedido — porte literal do PromoBanner do HTML original,
   mais o botão "Aplicar" (pedido do Alfredo em 04/10): o cupom já entra no carrinho. */
import { useCart } from '@/components/cart/CartProvider';
import type { Cupom, Loja } from '@/types/cardapio';
import { fotoUrl } from '@/lib/fotos';
import { Pizza } from '@/components/ui/Arte';
import { Eyebrow } from '@/components/ui/Eyebrow';

export function PromoBanner({ cupons, cfg }: { cupons: Cupom[]; cfg: Loja }) {
  const { pedirCupom, cupomAplicado } = useCart();
  const c = cupons.find((x) => x.ativo !== false);
  if (!c) return null;
  const aplicado = cupomAplicado === c.codigo;
  return (
    <section id="promocoes" className="mx-auto max-w-6xl px-4 pb-12 md:pb-16">
      <div className="ember-field relative overflow-hidden rounded-[var(--r-lg)] border border-line bg-surface">
        <div className="relative flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
          <div className="mx-auto shrink-0 sm:mx-0">
            {cfg.logoId ? (
              <img src={fotoUrl(cfg.logoId)} alt={cfg.nome || ''}
                   className="h-32 w-32 object-contain sm:h-40 sm:w-40" />
            ) : (
              <Pizza variant="pizza-classic" size={130} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <Eyebrow>Primeiro pedido</Eyebrow>
            <p className="mt-2 font-display text-2xl uppercase leading-tight tracking-wide text-ink md:text-3xl">
              {c.rotulo}
            </p>
            <p className="mt-2 max-w-md text-sm text-muted">
              Toque em Aplicar e o desconto já entra no carrinho.
            </p>
          </div>
          <div className="shrink-0">
            <div className="rounded-[var(--r-md)] border border-dashed border-accent bg-bg/60 px-5 py-4 text-center">
              <p className="font-cond text-[11px] uppercase tracking-[.2em] text-muted">Use o cupom</p>
              <p className="mt-1 font-display text-2xl uppercase tracking-widest text-accent">{c.codigo}</p>
              <button type="button" onClick={() => pedirCupom(c.codigo)} disabled={aplicado}
                      className={`mt-3 w-full rounded-pill px-4 py-2 font-cond text-xs uppercase tracking-widest transition ${
                        aplicado ? 'border border-ok/50 text-ok' : 'bg-accent text-bg hover:brightness-110'}`}>
                {aplicado ? 'Aplicado ✓' : 'Aplicar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
