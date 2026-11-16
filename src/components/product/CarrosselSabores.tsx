'use client';

/* Carrossel de sabores da v5 nova (CarrosselSabores, linhas 2117-2271), porte literal.
   - Trocas do porte: tipos, fotoUrl/brl/Art do projeto, Marcador em arquivo próprio.
   - Movimento reduzido (CLAUDE.md): as molas e o giro da foto seguem o MotionConfig reducedMotion="user" do ProductModal;
     o passo das setas fica sem 'smooth' com a preferência ativa (a v5 rola sempre suave). O scroll-snap em si é só
     encaixe e não anima. */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Option, OptionGroup } from '@/types/cardapio';
import { Art } from '@/components/ui/Arte';
import { fotoUrl } from '@/lib/fotos';
import { brl } from '@/lib/format';
import { Marcador } from './Marcador';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

const reduzido = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Props {
  grupo: OptionGroup;
  escolhidos: string[];
  unico: boolean;
  art?: string;
  onEscolher: (o: Option) => void;
}

export function CarrosselSabores({ grupo: g, escolhidos, unico, art, onEscolher }: Props) {
  const trilho = useRef<HTMLDivElement>(null);
  const arraste = useRef({ ativo: false, x: 0, inicio: 0, moveu: false });
  const [arrastando, setArrastando] = useState(false);
  const [bordas, setBordas] = useState({ inicio: true, fim: false });

  const medir = () => {
    const el = trilho.current;
    if (!el) return;
    const ini = el.scrollLeft <= 4;
    const fim = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setBordas((b) => (b.inicio === ini && b.fim === fim ? b : { inicio: ini, fim }));
  };

  /* Abre centralizado no sabor já escolhido, sem mexer na rolagem do modal. */
  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const alvo = escolhidos.length ? el.querySelector<HTMLElement>(`[data-sabor="${escolhidos[0]}"]`) : null;
    if (alvo) el.scrollLeft = alvo.offsetLeft - (el.clientWidth - alvo.offsetWidth) / 2;
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
    // só na montagem, como na v5
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const passo = (dir: number) => {
    const el = trilho.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reduzido() ? 'auto' : 'smooth' });
  };

  /* Arrastar com o mouse (o toque já desliza sozinho). */
  const aoApertar = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !trilho.current) return;
    arraste.current = { ativo: true, x: e.clientX, inicio: trilho.current.scrollLeft, moveu: false };
  };
  const aoMover = (e: React.PointerEvent) => {
    const a = arraste.current;
    if (!a.ativo || !trilho.current) return;
    const dx = e.clientX - a.x;
    if (!a.moveu && Math.abs(dx) > 6) { a.moveu = true; setArrastando(true); }
    if (a.moveu) trilho.current.scrollLeft = a.inicio - dx;
  };
  const aoSoltar = () => {
    const a = arraste.current;
    if (!a.ativo) return;
    a.ativo = false;
    if (a.moveu) {
      setArrastando(false);            // devolve o snap: o card mais próximo encaixa
      setTimeout(() => { arraste.current.moveu = false; }, 0);
    }
  };
  /* Depois de um arraste, o clique de soltar não marca sabor. */
  const aoClicarCaptura = (e: React.MouseEvent) => { if (arraste.current.moveu) { e.preventDefault(); e.stopPropagation(); } };

  const mascara = `linear-gradient(to right, ${bordas.inicio ? '#000' : 'transparent'} 0, #000 28px, #000 calc(100% - 28px), ${bordas.fim ? '#000' : 'transparent'} 100%)`;

  return (
    <div className="relative pt-1">
      <div ref={trilho} role={unico ? 'radiogroup' : 'group'} aria-labelledby={`grp-t-${g.id}`}
           onScroll={medir}
           onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerLeave={aoSoltar}
           onClickCapture={aoClicarCaptura}
           style={{ WebkitMaskImage: mascara, maskImage: mascara }}
           className={`sem-barra flex gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 pt-2 scroll-px-4 ${
             arrastando ? 'cursor-grabbing select-none' : 'snap-x snap-mandatory sm:cursor-grab'}`}>
        {g.options.map((o) => {
          const on = escolhidos.includes(o.id);
          const dis = o.soldOut || (!on && !unico && escolhidos.length >= g.max);
          const nome = String(o.title).replace(/^\s*\d+\s*[·.\-–]\s*/, '');
          const numero = (String(o.title).match(/^\s*(\d+)/) || [])[1];
          return (
            <motion.label key={o.id} data-sabor={o.id}
                          animate={{ y: on ? -4 : 0 }}
                          whileHover={dis ? undefined : { y: on ? -4 : -2 }}
                          whileTap={dis ? undefined : { scale: 0.96 }}
                          transition={MOLA}
                          className={`relative flex w-[44%] min-w-[148px] max-w-[176px] shrink-0 snap-start flex-col outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-bg overflow-hidden rounded-[18px] border-2 transition-[border-color,background-color,box-shadow] duration-200 sm:w-[168px] ${
                            on ? 'border-accent bg-accent/10 shadow-card' : 'border-[rgb(var(--c-field))] bg-surface'} ${
                            dis ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`}>
              <input type={unico ? 'radio' : 'checkbox'} name={`grp-input-${g.id}`}
                     id={`opt-${g.id}-${o.id}`} checked={on} disabled={dis}
                     onChange={() => onEscolher(o)} className="peer sr-only" />

              {/* Foto: a pizza recortada inteira sobre um brilho suave */}
              <span className="relative grid aspect-square w-full place-items-center overflow-hidden">
                <span aria-hidden="true"
                      className={`absolute inset-[14%] rounded-full blur-xl transition-opacity duration-300 ${on ? 'bg-accent/25 opacity-100' : 'bg-ink/5 opacity-70'}`} />
                {o.imageId
                  ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <motion.img src={fotoUrl(o.imageId)} alt="" loading="lazy" draggable={false}
                                animate={{ rotate: on ? 18 : 0, scale: on ? 1.04 : 1 }}
                                transition={{ type: 'spring', stiffness: 160, damping: 18 }}
                                className={`relative h-full w-full ${o.semFundo ? 'object-contain p-2 foto-sem-fundo' : 'object-cover'}`} />
                  )
                  : <span className="relative"><Art kind={art || 'pizza-classic'} size={84} /></span>}
                {numero && (
                  <span className="absolute left-2 top-2 rounded-pill bg-bg/80 px-2 py-0.5 text-[10px] font-bold tabular-nums text-muted backdrop-blur">
                    {numero}
                  </span>
                )}
                <span className="absolute right-2 top-2"><Marcador on={on} redondo={unico} /></span>
                <AnimatePresence>
                  {g.fractional && on && escolhidos.length > 1 && (
                    <motion.span key="fr" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                                 exit={{ scale: 0.4, opacity: 0 }} transition={MOLA}
                                 className="absolute bottom-2 left-2 rounded-pill bg-accent px-2 py-0.5 text-[10px] font-bold text-bg">
                      1/{escolhidos.length}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>

              <span className="flex flex-1 flex-col px-3 pb-3">
                <span className={`text-[13.5px] font-bold leading-tight ${on ? 'text-accent' : 'text-ink'}`}>{nome}</span>
                {o.description && <span className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted">{o.description}</span>}
                <span className="mt-auto flex items-end justify-between gap-2 pt-2">
                  {Number(o.price) > 0
                    ? <span className="text-[13px] font-bold tabular-nums text-ink">{g.priceModel === 'max' ? brl(o.price) : `+ ${brl(o.price)}`}</span>
                    : <span />}
                  {o.soldOut && <span className="text-[10px] text-closed">esgotado</span>}
                </span>
              </span>
            </motion.label>
          );
        })}
      </div>

      {/* Setas no computador; no celular, deslizar basta */}
      {!bordas.inicio && (
        <button type="button" onClick={() => passo(-1)} aria-label="Sabores anteriores"
                className="absolute left-1 top-[38%] z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-pill border border-line bg-bg/90 text-ink shadow-card backdrop-blur hover:text-accent sm:grid">‹</button>
      )}
      {!bordas.fim && (
        <button type="button" onClick={() => passo(1)} aria-label="Próximos sabores"
                className="absolute right-1 top-[38%] z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-pill border border-line bg-bg/90 text-ink shadow-card backdrop-blur hover:text-accent sm:grid">›</button>
      )}

      <p className="px-5 text-[11px] text-muted">
        {g.options.length} sabores · <span className="sm:hidden">deslize para ver mais</span><span className="hidden sm:inline">arraste ou use as setas</span>
      </p>
    </div>
  );
}
