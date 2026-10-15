'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Product, Selecao, LinhaCarrinho } from '@/types/cardapio';
import { Foto } from './Foto';
import { Stepper } from '@/components/ui/Stepper';
import { fotoUrl } from '@/lib/fotos';
import { brl } from '@/lib/format';
import { linePrice, isValid, groupError, alternarOpcao } from '@/lib/pricing';
import { travarRolagem } from '@/lib/rolagem';

/* Curvas e molas copiadas da v5 (EASE, MOLA, entrada da caixa e do selo). */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const CAIXA = { type: 'spring', stiffness: 340, damping: 32 } as const;
const SELO = { type: 'spring', stiffness: 180, damping: 20 } as const;

interface ProductModalProps {
  product: Product;
  inicial?: Selecao | null;
  onClose: () => void;
  onAdd: (linha: LinhaCarrinho) => void;
}

export function ProductModal({ product, inicial, onClose, onAdd }: ProductModalProps) {
  const [sel, setSel] = useState<Selecao>(() => {
    const base: Selecao = {};
    if (inicial) Object.keys(inicial).forEach((k) => { base[k] = [...inicial[k]]; });
    return base;
  });
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const [compacto, setCompacto] = useState(false);
  const [noFim, setNoFim] = useState(true);

  const caixaRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const parado = useReducedMotion();

  const medirFim = (el: HTMLDivElement | null) => {
    if (!el) return;
    setNoFim(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
  };

  /* A foto rola junto com as opções, dentro da lista: nada muda de tamanho
     enquanto o dedo arrasta. A miniatura só aparece na barra quando a foto
     já saiu da tela (mesmo limite da v5). */
  const onRolar = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const limite = heroRef.current ? heroRef.current.offsetHeight - 12 : 160;
    setCompacto(el.scrollTop > limite);
    medirFim(el);
  };

  useEffect(() => {
    const el = listaRef.current;
    if (!el) return;
    medirFim(el);
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => medirFim(el));
    obs.observe(el);
    return () => obs.disconnect();
  }, [product.id, compacto]);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement;
    const foco = () => Array.from(
      caixaRef.current ? caixaRef.current.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
        : []
    ).filter((el) => (el as HTMLElement).offsetParent !== null || el === document.activeElement) as HTMLElement[];

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const alvos = foco();
      if (!alvos.length) return;
      const primeiro = alvos[0], ultimo = alvos[alvos.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };

    document.addEventListener('keydown', onKey);
    const destravar = travarRolagem();
    if (caixaRef.current) caixaRef.current.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      destravar();
      if (anterior && anterior.focus) anterior.focus();
    };
  }, [onClose]);

  const toggle = (g: any, id: string) =>
    setSel((prev) => alternarOpcao(prev, g, id));

  const unit = linePrice(product, sel);
  const ok = isValid(product, sel);
  const groups = product.groups || [];

  const confirm = () => {
    setTouched(true);
    if (!ok) {
      const bad = groups.find((g) => groupError(g, sel[g.id] || []));
      const el = bad && document.getElementById(`grp-${bad.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    onAdd({
      productId: product.id, title: product.title, art: product.art,
      imageId: product.imageId || '',
      qty, unitPrice: unit, note,
      choices: groups.flatMap((g) => {
        const escolhidas = (sel[g.id] || [])
          .map((id) => g.options.find((x) => x.id === id))
          .filter((o): o is NonNullable<typeof o> => Boolean(o));
        const n = escolhidas.length;
        return escolhidas.map((o) => ({
          groupId: g.id, groupTitle: g.title, optionId: o.id,
          title: o.title, price: o.price,
          fraction: g.fractional && n > 1 ? `1/${n} ${o.title}` : null,
        }));
      }),
    });
    onClose();
  };

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={product.title}
         onMouseDown={(e) => e.target === e.currentTarget && onClose()}
         initial={parado ? false : { opacity: 0 }}
         animate={{ opacity: 1 }}
         transition={parado ? { duration: 0 } : { duration: 0.2 }}
         className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <motion.div ref={caixaRef} tabIndex={-1}
           initial={parado ? false : { opacity: 0, y: 60, scale: 0.97 }}
           animate={{ opacity: 1, y: 0, scale: 1 }}
           transition={parado ? { duration: 0 } : CAIXA}
           className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--r-lg)] border border-line bg-bg shadow-card focus:outline-none sm:rounded-[var(--r-lg)]">
        <div className="relative shrink-0 touch-none border-b border-line bg-bg">
          <div className="flex h-14 items-center gap-3 py-2 pl-4 pr-16">
            <div className={`h-10 w-10 shrink-0 overflow-hidden rounded-[10px] bg-surface2 transition-[opacity,transform] duration-300 ${
                   compacto ? 'scale-100 opacity-100' : 'pointer-events-none -ml-[52px] scale-75 opacity-0'}`} aria-hidden="true">
              <Foto item={product} size={40} />
            </div>
            <div className="min-w-0 flex-1">
              {compacto
                ? <p className="truncate font-display text-base uppercase leading-tight tracking-wide text-ink">{product.title}</p>
                : <p className="font-cond text-[11px] uppercase tracking-[.22em] text-accent">Monte a sua</p>}
            </div>
          </div>
          <motion.button type="button" onClick={onClose} aria-label="Fechar"
                  whileHover={parado ? undefined : { rotate: 90 }}
                  whileTap={parado ? undefined : { scale: 0.9 }}
                  transition={MOLA}
                  className="absolute right-2 top-1.5 z-10 grid h-11 w-11 place-items-center rounded-pill border border-line bg-bg/70 text-muted backdrop-blur hover:text-ink">✕</motion.button>
        </div>

        <div ref={listaRef} onScroll={onRolar}
             className="sem-barra min-h-0 flex-1 scroll-pt-16 overflow-y-auto overscroll-contain">
          <div ref={heroRef} className="relative overflow-hidden">
            <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-70" />
            <div className={`foto-modal relative overflow-hidden ${product.imageId ? 'h-48 sm:h-56' : 'h-[176px]'}`} aria-hidden="true">
              <div className={product.imageId ? 'h-full' : 'grid h-full place-items-center pt-3'}>
                <Foto item={product} size={136} />
              </div>
              {product.imageId && <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg to-transparent" />}
            </div>
            <div className="relative px-5 pb-4 pt-1">
              <h2 className="font-display text-2xl uppercase leading-tight tracking-wide text-ink">{product.title}</h2>
              {product.description && <p className="mt-1 text-sm leading-relaxed text-muted">{product.description}</p>}
            </div>
          </div>

          {groups.map((g) => {
            const chosen = sel[g.id] || [];
            const err = groupError(g, chosen);
            const showErr = touched && err;
            return (
              <section key={g.id} id={`grp-${g.id}`} className="border-b border-line">
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm uppercase tracking-wider text-ink">{g.title}</h3>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {g.min > 0 ? 'Obrigatório' : 'Opcional'} · até {g.max}
                      {g.priceModel === 'max' && ' · vale o sabor mais caro'}
                      {g.priceModel === 'avg' && ' · média dos sabores'}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-pill px-2.5 py-1 font-cond text-[11px] uppercase tracking-widest ${
                    showErr ? 'bg-closed/20 text-closed' : 'bg-surface2 text-muted'}`}>
                    {showErr ? err : `${chosen.length}/${g.max}`}
                  </span>
                </div>

                <ul className="divide-y divide-line/60">
                  {g.options.map((o) => {
                    const on = chosen.includes(o.id);
                    const full = !on && chosen.length >= g.max;
                    const dis = o.soldOut || full;
                    return (
                      <li key={o.id}>
                        <label className={`flex items-center gap-3 px-5 py-3.5 ${dis ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:bg-surface/60'}`}>
                          <input type={g.max === 1 ? 'radio' : 'checkbox'} name={`grp-input-${g.id}`}
                                 id={`opt-${g.id}-${o.id}`} checked={on} disabled={dis}
                                 onChange={() => { setTouched(true); toggle(g, o.id); }}
                                 className="h-[18px] w-[18px] shrink-0 accent-[rgb(var(--c-accent))]" />
                          {o.imageId && (
                            <img src={fotoUrl(o.imageId)} alt="" loading="lazy"
                                 className="h-14 w-14 shrink-0 rounded-[var(--r-sm)] object-cover" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                              {o.title}
                              {g.fractional && on && chosen.length > 1 && (
                                <motion.span key={chosen.length}
                                             initial={parado ? false : { opacity: 0, scale: 0.85, rotate: -10 }}
                                             animate={{ opacity: 1, scale: 1, rotate: 0 }}
                                             transition={parado ? { duration: 0 } : { ...SELO, delay: 0.05 }}
                                             className="rounded-pill bg-accent/15 px-1.5 py-0.5 font-cond text-[10px] uppercase tracking-widest text-accent">
                                  1/{chosen.length}
                                </motion.span>
                              )}
                              {o.soldOut && <span className="text-[11px] text-closed">esgotado</span>}
                            </span>
                            {o.description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{o.description}</span>}
                          </span>
                          {Number(o.price) > 0 && (
                            <span className="shrink-0 text-sm text-accent tabular-nums">
                              {g.priceModel === 'max' ? brl(o.price) : `+ ${brl(o.price)}`}
                            </span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          <div className="p-5">
            <label htmlFor="obs" className="font-display text-sm uppercase tracking-wider text-ink">Observação</label>
            <p className="mt-0.5 text-xs text-muted">Sem cebola, borda fina, ponto da massa…</p>
            <textarea id="obs" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Escreva aqui"
                      className="mt-2.5 w-full resize-none rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none" />
          </div>

          <div aria-hidden="true"
               className={`pointer-events-none sticky bottom-0 -mt-12 h-12 bg-gradient-to-t from-bg via-bg/80 to-transparent transition-opacity duration-200 ${
                 noFim ? 'opacity-0' : 'opacity-100'}`} />
        </div>

        <footer className="flex shrink-0 items-center gap-3 border-t border-line bg-surface p-4"
                style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          <Stepper qty={qty} onChange={setQty} />
          <motion.button type="button" onClick={confirm}
                  whileTap={parado ? undefined : { scale: ok ? 0.97 : 0.98 }}
                  transition={ok ? MOLA : { duration: 0.35, ease: EASE }}
                  className={`flex flex-1 items-center justify-between gap-2 rounded-pill px-5 py-3.5 font-display text-sm uppercase tracking-[.1em] transition ${
                    ok ? 'bg-accent text-bg hover:brightness-110' : 'bg-surface2 text-muted'}`}>
            <span>Adicionar</span>
            <span className="tabular-nums">{brl(unit * qty)}</span>
          </motion.button>
        </footer>
      </motion.div>
    </motion.div>
  );
}
