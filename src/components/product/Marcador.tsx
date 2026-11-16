'use client';

/* Marcador da v5 nova (linhas 2273-2289): bolinha (escolha única) ou caixinha (várias), bem visível quando
   marcada. Vai dentro de um <label> com o <input className="peer sr-only">; o anel de foco vem do peer.
   Movimento reduzido: o MotionConfig reducedMotion="user" do ProductModal tira o pulo da mola (a escala). */
import { AnimatePresence, motion } from 'framer-motion';
import { Icone } from '@/components/cart/Icone';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

export function Marcador({ on, redondo }: { on: boolean; redondo?: boolean }) {
  return (
    <span aria-hidden="true"
          className={`relative grid h-6 w-6 shrink-0 place-items-center border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-bg ${
            redondo ? 'rounded-pill' : 'rounded-[7px]'} ${on ? 'border-accent bg-accent text-bg' : 'border-[rgb(var(--c-field))] bg-bg'}`}>
      <AnimatePresence initial={false}>
        {on && (
          <motion.span key="v" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={MOLA}>
            {redondo ? <span className="block h-2.5 w-2.5 rounded-pill bg-bg" /> : <Icone nome="check" size={14} />}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
