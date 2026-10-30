'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { Product, Selecao, LinhaCarrinho, OptionGroup } from '@/types/cardapio';
import { Foto } from './Foto';
import { Stepper } from '@/components/ui/Stepper';
import { Icone } from '@/components/cart/Icone';
import { ValorAnimado } from '@/components/cart/ValorAnimado';
import { fotoUrl } from '@/lib/fotos';
import { brl } from '@/lib/format';
import { linePrice, isValid, groupError, alternarOpcao } from '@/lib/pricing';
import { travarRolagem } from '@/lib/rolagem';

/* Molas copiadas da v5 (MOLA, MOLA_MACIA, entrada da caixa e da foto). */
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;
const CAIXA = { type: 'spring', stiffness: 340, damping: 32 } as const;
const SELO = { type: 'spring', stiffness: 180, damping: 20 } as const;
const SEM = { duration: 0 } as const;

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
  /* A v5 usa MotionConfig reducedMotion="user"; aqui cada animação de movimento
     some com "reduzir movimento" (o app inteiro segue esse padrão). */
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

  const toggle = (g: OptionGroup, id: string) =>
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

  /* Quantos grupos obrigatórios já estão resolvidos — vira a barrinha do topo,
     a mesma ideia da barra de pedido mínimo do carrinho. */
  const obrigatorios = groups.filter((g) => g.min > 0);
  const resolvidos = obrigatorios.filter((g) => !groupError(g, sel[g.id] || [])).length;
  const pendente = groups.find((g) => groupError(g, sel[g.id] || []));

  return (
    <motion.div role="dialog" aria-modal="true" aria-labelledby={`titulo-${product.id}`}
         onMouseDown={(e) => e.target === e.currentTarget && onClose()}
         initial={parado ? false : { opacity: 0 }} animate={{ opacity: 1 }}
         exit={{ opacity: 0, transition: parado ? SEM : { duration: 0.2 } }}
         transition={parado ? SEM : undefined}
         className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] sm:items-center sm:p-4">
      <motion.div ref={caixaRef} tabIndex={-1}
           initial={parado ? false : { y: 60, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }}
           exit={parado ? { opacity: 0, transition: SEM } : { y: 40, opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}
           transition={parado ? SEM : CAIXA}
           className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--r-lg)] border border-line bg-bg shadow-card focus:outline-none sm:rounded-[var(--r-lg)]">

        {/* ── BARRA DE CIMA: altura fixa, não rola e não muda de tamanho.
            touch-none: arrastar aqui não rola nada, nem o modal nem a página. ── */}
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

          {/* text-sm leading-normal: na v5 o ✕ herda o font: 14px do invólucro do Artifact (PEN-21). */}
          <motion.button type="button" onClick={onClose} aria-label="Fechar"
                         whileHover={parado ? undefined : { rotate: 90 }} whileTap={parado ? undefined : { scale: 0.9 }} transition={MOLA}
                         className="absolute right-2 top-1.5 z-10 grid h-11 w-11 place-items-center rounded-pill border border-line bg-bg/70 text-sm leading-normal text-muted backdrop-blur hover:text-ink">✕</motion.button>

          {/* Barra dos obrigatórios */}
          {obrigatorios.length > 0 && (
            <div className="px-5 pb-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className={resolvidos === obrigatorios.length ? 'inline-flex items-center gap-1.5 text-ok' : 'text-muted'}>
                  {resolvidos === obrigatorios.length
                    ? <><Icone nome="check" size={13} /> Tudo certo, é só adicionar</>
                    : <>Falta escolher: <strong className="text-ink">{pendente ? pendente.title.toLowerCase() : ''}</strong></>}
                </span>
                <span className="tabular-nums text-muted">{resolvidos}/{obrigatorios.length}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-surface2">
                <motion.div initial={false} animate={{ scaleX: obrigatorios.length ? resolvidos / obrigatorios.length : 1 }}
                            transition={parado ? SEM : MOLA_MACIA}
                            className={`h-full origin-left rounded-pill ${resolvidos === obrigatorios.length ? 'bg-ok' : 'bg-gradient-to-r from-hot2 to-accent'}`} />
              </div>
            </div>
          )}
        </div>

        {/* scroll-pt-16: quando o carrinho pula até um grupo, a linha não para
            escondida atrás do cabeçalho grudado. */}
        <div ref={listaRef} onScroll={onRolar}
             className="sem-barra min-h-0 flex-1 scroll-pt-16 overflow-y-auto overscroll-contain">
          {/* Foto e nome rolam junto com as opções. */}
          <div ref={heroRef} className="relative overflow-hidden">
            <div aria-hidden="true" className="ember-field pointer-events-none absolute inset-0 opacity-70" />
            <div className={`foto-modal relative overflow-hidden ${product.imageId ? 'h-48 sm:h-56' : 'h-[176px]'}`} aria-hidden="true">
              <motion.div initial={parado ? false : { scale: 0.85, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
                          transition={parado ? SEM : { ...SELO, delay: 0.05 }}
                          className={product.imageId ? 'h-full' : 'grid h-full place-items-center pt-3'}>
                <Foto item={product} size={136} />
              </motion.div>
              {product.imageId && <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg to-transparent" />}
            </div>
            <div className="relative px-5 pb-4 pt-1">
              <h2 id={`titulo-${product.id}`} className="font-display text-2xl uppercase leading-tight tracking-wide text-ink">{product.title}</h2>
              {product.description && <p className="mt-1 text-sm leading-relaxed text-muted">{product.description}</p>}
            </div>
          </div>

          {groups.map((g) => {
            const chosen = sel[g.id] || [];
            const err = groupError(g, chosen);
            const showErr = touched && err;
            const pronto = !err && chosen.length > 0;
            const unico = g.max === 1;
            return (
              <section key={g.id} id={`grp-${g.id}`} aria-labelledby={`grp-t-${g.id}`} className="pb-2">
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-bg px-5 py-3">
                  <div className="min-w-0">
                    <h3 id={`grp-t-${g.id}`} className="font-display text-sm uppercase tracking-wider text-ink">{g.title}</h3>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {g.min > 0 ? 'Obrigatório' : 'Opcional'} · até {g.max}
                      {g.priceModel === 'max' && ' · vale o sabor mais caro'}
                      {g.priceModel === 'avg' && ' · média dos sabores'}
                    </p>
                  </div>
                  <motion.span key={showErr ? 'e' : pronto ? 'p' : 'n'} layout={!parado}
                               initial={parado ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={parado ? SEM : MOLA}
                               role={showErr ? 'alert' : undefined}
                               className={`inline-flex shrink-0 items-center gap-1 rounded-pill px-2.5 py-1 font-cond text-[11px] uppercase tracking-widest ${
                                 showErr ? 'bg-closed/20 text-closed' : pronto ? 'bg-ok/15 text-ok' : 'bg-surface2 text-muted'}`}>
                    {pronto && !showErr && <Icone nome="check" size={12} />}
                    {showErr ? err : `${chosen.length}/${g.max}`}
                  </motion.span>
                </div>

                <ul className="space-y-2 px-4 pt-3" role="list">
                  {g.options.map((o) => {
                    const on = chosen.includes(o.id);
                    const full = !on && chosen.length >= g.max && !unico;
                    const dis = o.soldOut || full;
                    return (
                      <li key={o.id}>
                        <label className={`relative flex items-center gap-3 rounded-[var(--r-md)] border p-3.5 transition-colors ${
                          on ? 'border-accent' : 'border-[rgb(var(--c-field))] bg-surface'} ${
                          dis ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:border-muted/60'}`}>
                          {on && (
                            <motion.span aria-hidden="true" initial={parado ? false : { opacity: 0 }} animate={{ opacity: 1 }}
                                         transition={parado ? SEM : undefined}
                                         className="absolute inset-0 rounded-[var(--r-md)] bg-accent/10" />
                          )}
                          <input type={unico ? 'radio' : 'checkbox'} name={`grp-input-${g.id}`}
                                 id={`opt-${g.id}-${o.id}`} checked={on} disabled={dis}
                                 onChange={() => { setTouched(true); toggle(g, o.id); }}
                                 className="peer sr-only" />
                          {/* Indicador próprio: bolinha para escolha única, quadrado para várias */}
                          <span aria-hidden="true"
                                className={`relative grid h-6 w-6 shrink-0 place-items-center border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-bg ${
                                  unico ? 'rounded-pill' : 'rounded-[7px]'} ${on ? 'border-accent bg-accent text-bg' : 'border-[rgb(var(--c-field))]'}`}>
                            <AnimatePresence initial={false}>
                              {on && (
                                <motion.span key="v" initial={parado ? false : { scale: 0 }} animate={{ scale: 1 }}
                                             exit={parado ? { opacity: 0, transition: SEM } : { scale: 0 }} transition={parado ? SEM : MOLA}>
                                  <Icone nome="check" size={14} />
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </span>
                          {o.imageId && (
                            <img src={fotoUrl(o.imageId)} alt="" loading="lazy"
                                 className="relative h-14 w-14 shrink-0 rounded-[12px] object-cover" />
                          )}
                          <span className="relative min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                              {o.title}
                              <AnimatePresence>
                                {g.fractional && on && chosen.length > 1 && (
                                  <motion.span key="fr" initial={parado ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                                               exit={parado ? { opacity: 0, transition: SEM } : { scale: 0.4, opacity: 0 }} transition={parado ? SEM : MOLA}
                                               className="rounded-pill bg-accent px-1.5 py-0.5 font-cond text-[10px] uppercase tracking-widest text-bg">
                                    1/{chosen.length}
                                  </motion.span>
                                )}
                              </AnimatePresence>
                              {o.soldOut && <span className="text-[11px] font-normal text-closed">esgotado</span>}
                            </span>
                            {o.description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{o.description}</span>}
                          </span>
                          {Number(o.price) > 0 && (
                            <span className={`relative shrink-0 text-sm font-semibold tabular-nums ${on ? 'text-accent' : 'text-ink'}`}>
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

          {/* text-sm leading-normal: na v5 este bloco herda o font: 14px do invólucro do Artifact, que
              define a linha do label e o vão sob o textarea (PEN-21). Medido no tools: sem isso o modal
              fica 4 px mais alto; com leading-[normal], 3 px mais baixo. */}
          <div className="px-5 pb-5 pt-4 text-sm leading-normal">
            <label htmlFor="obs" className="font-display text-sm uppercase tracking-wider text-ink">Observação</label>
            <p className="mt-0.5 text-xs text-muted">Sem cebola, borda fina, ponto da massa…</p>
            <textarea id="obs" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Escreva aqui"
                      className="mt-2.5 w-full resize-none rounded-[12px] border border-[rgb(var(--c-field))] bg-surface p-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
          </div>

          {/* Véu grudado no rodapé da lista: mostra que ainda há sabor abaixo.
              -mt-12 tira a altura dele da conta, então não empurra nada.     */}
          <div aria-hidden="true"
               className={`pointer-events-none sticky bottom-0 -mt-12 h-12 bg-gradient-to-t from-bg via-bg/80 to-transparent transition-opacity duration-200 ${
                 noFim ? 'opacity-0' : 'opacity-100'}`} />
        </div>

        {/* ── RODAPÉ: igual ao do carrinho ── */}
        <div className="shrink-0 border-t border-line bg-surface px-4 pt-3"
             style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          <div className="flex items-center gap-3">
            <Stepper qty={qty} onChange={setQty} />
            {/* Seleção inválida: o botão mostra o grupo que falta e, ao ser tocado, balança
                e rola até ele (confirm); com "reduzir movimento" não balança. */}
            <motion.button type="button" onClick={confirm} aria-disabled={!ok}
                    whileTap={parado ? undefined : ok ? { scale: 0.97 } : { x: [0, -6, 6, -4, 4, 0] }}
                    transition={ok ? MOLA : { duration: 0.35 }}
                    className={`relative flex flex-1 items-center justify-between gap-2 overflow-hidden rounded-pill px-5 py-4 font-display text-sm uppercase tracking-[.1em] transition-colors ${
                      ok ? 'brilho-botao bg-accent text-bg' : 'bg-surface2 text-muted'}`}>
              <span>{ok ? 'Adicionar' : (pendente ? pendente.title : 'Adicionar')}</span>
              <ValorAnimado valor={unit * qty} />
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
