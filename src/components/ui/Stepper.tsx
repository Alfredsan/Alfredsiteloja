'use client';

/* Stepper da v5: botões com mola ao tocar e o número que sobe/desce ao mudar.
   Com "reduzir movimento", troca direto. Mínimo 1 (o item sai pelo botão de remover). */
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

interface StepperProps {
  qty: number;
  onChange: (value: number) => void;
  small?: boolean;
}

export function Stepper({ qty, onChange, small }: StepperProps) {
  const parado = useReducedMotion();
  return (
    <div className={`flex items-center gap-1 rounded-pill border border-line bg-surface2 ${small ? 'px-1.5 py-0.5' : 'px-2 py-1'}`}>
      <motion.button type="button" onClick={() => onChange(Math.max(1, qty - 1))} aria-label="Diminuir quantidade"
              whileTap={parado ? undefined : { scale: 0.82 }} transition={MOLA}
              className="grid h-9 w-9 place-items-center rounded-pill text-lg leading-none text-accent hover:bg-accent/15">−</motion.button>
      <span className="relative grid h-6 w-7 place-items-center overflow-hidden text-sm tabular-nums text-ink">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={qty} initial={parado ? false : { y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                       exit={parado ? { opacity: 0, transition: { duration: 0 } } : { y: -12, opacity: 0 }}
                       transition={parado ? { duration: 0 } : { duration: 0.18 }}>{qty}</motion.span>
        </AnimatePresence>
      </span>
      <motion.button type="button" onClick={() => onChange(qty + 1)} aria-label="Aumentar quantidade"
              whileTap={parado ? undefined : { scale: 0.82 }} transition={MOLA}
              className="grid h-9 w-9 place-items-center rounded-pill text-lg leading-none text-accent hover:bg-accent/15">+</motion.button>
    </div>
  );
}
