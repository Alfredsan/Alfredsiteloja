'use client';

/* Trilho "Que tal uma bebida?" da gaveta (TrilhoBebidas da v5, referencia.html:2963-3054). Porte literal.
   • Dedo: rolagem nativa (touch-pan-x), com scroll-snap travando cada cartão no começo do trilho.
   • Mouse: dá para arrastar com o botão pressionado. A roda vertical segue NATIVA (decisão D3, ADR-032): a v5 a converte em
     rolagem lateral; o app não tem ouvinte de wheel.
   • Durante o arraste o snap fica desligado (senão ele briga com o mouse) e volta ao soltar, assentando no cartão mais próximo.
   • Um arraste não conta como clique: soltar sobre um cartão depois de arrastar não adiciona a bebida.
   • Barra de rolagem escondida (.rail); a rolagem continua inteira.
   Desvios aprovados: (1) DES-42: a marca do arraste é limpa ao soltar (como na Lista, P2c); a v5 só a limpa num clique dentro do
   trilho, e soltar o mouse fora dele engolia o clique seguinte num cartão. (2) Movimento reduzido (ADR-017 e `reduzido.spec.ts`): sem
   entrada em cascata, sem escala no hover e sem rolagem suave; a v5 anima sempre. */
import { useRef, useState } from 'react';
import { motion, type Variants } from 'framer-motion';
import type { Product } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { Foto } from '@/components/product/Foto';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const grade: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
const subir: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE } },
};

export function TrilhoBebidas({ ofertas, onAdd, parado }: { ofertas: Product[]; onAdd: (p: Product) => void; parado: boolean }) {
  const ref = useRef<HTMLUListElement>(null);
  const arraste = useRef({ ativo: false, x: 0, scroll: 0, moveu: false });
  const [arrastando, setArrastando] = useState(false);

  const inicio = (e: React.PointerEvent<HTMLUListElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !ref.current) return;      /* toque usa a rolagem nativa */
    arraste.current = { ativo: true, x: e.clientX, scroll: ref.current.scrollLeft, moveu: false };
  };
  const mover = (e: React.PointerEvent<HTMLUListElement>) => {
    const a = arraste.current;
    if (!a.ativo || !ref.current) return;
    const dx = e.clientX - a.x;
    if (!a.moveu && Math.abs(dx) > 5) {
      a.moveu = true;
      setArrastando(true);
      ref.current.setPointerCapture(e.pointerId);
    }
    if (a.moveu) ref.current.scrollLeft = a.scroll - dx;
  };
  const fim = (e: React.PointerEvent<HTMLUListElement>) => {
    const a = arraste.current;
    if (!a.ativo) return;
    a.ativo = false;
    if (a.moveu) {
      try { ref.current?.releasePointerCapture(e.pointerId); } catch { /* já solto */ }
      setArrastando(false);
      setTimeout(() => { arraste.current.moveu = false; }, 0);   // DES-42: o clique de soltar vem antes e é engolido; a marca some logo depois
    }
  };
  /* Engole o clique que vem logo depois de um arraste. */
  const aoClicarCaptura = (e: React.MouseEvent<HTMLUListElement>) => {
    if (arraste.current.moveu) { e.stopPropagation(); e.preventDefault(); }
  };

  return (
    <motion.ul ref={ref} variants={parado ? undefined : grade} initial="hidden" animate="show"
               onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim}
               onClickCapture={aoClicarCaptura}
               aria-label="Bebidas sugeridas"
               className={`rail -mx-4 mt-3 flex touch-pan-x gap-2.5 overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-3 pt-1 ${
                 arrastando ? 'cursor-grabbing select-none snap-none' : `cursor-grab snap-x snap-mandatory ${parado ? '' : 'scroll-smooth'}`}`}>
      {ofertas.map((p) => (
        <motion.li key={p.id} variants={parado ? undefined : subir} className="w-32 shrink-0 snap-start">
          <motion.button type="button" onClick={() => onAdd(p)}
                         whileHover={parado ? undefined : { scale: 1.02 }} whileTap={parado ? undefined : { scale: 0.97 }} whileFocus={parado ? undefined : { scale: 1.02 }}
                         transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                         draggable={false}
                         aria-label={`Adicionar ${p.title} por ${brl(p.basePrice)}`}
                         className="anel group flex h-full w-full flex-col rounded-[var(--r-md)] border border-line bg-surface p-2 text-left transition-shadow duration-200 hover:shadow-card focus-visible:shadow-card">
            <div className="pointer-events-none h-20 overflow-hidden rounded-[10px] bg-surface2"><Foto item={p} size={64} /></div>
            <span className="mt-2 line-clamp-2 text-xs leading-snug text-ink">{p.title}</span>
            <span className="mt-auto flex items-center justify-between pt-2">
              <span className="text-xs font-semibold tabular-nums text-accent">{brl(p.basePrice)}</span>
              <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-pill bg-accent text-sm leading-none text-bg transition-transform duration-200 group-hover:rotate-90">+</span>
            </span>
          </motion.button>
        </motion.li>
      ))}
    </motion.ul>
  );
}
