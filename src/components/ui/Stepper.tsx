'use client';

import { motion } from 'framer-motion';
import { useReducedMovimentoDepoisDeMontar } from '@/components/useReducedMovimento';

interface StepperProps {
  qty: number;
  onChange: (value: number) => void;
  small?: boolean;
}

/* Área de toque de 44px na vertical (o visual continua 36px); só estende para cima e para baixo,
   para não sobrepor os botões vizinhos. */
const AREA_TOQUE = 'relative before:absolute before:-inset-y-1 before:inset-x-0 before:content-[\'\']';

export function Stepper({ qty, onChange, small }: StepperProps) {
  const parado = useReducedMovimentoDepoisDeMontar();
  return (
    <div className={`flex items-center gap-1 rounded-pill border border-line bg-surface2 ${small ? 'px-1.5 py-0.5' : 'px-2 py-1'}`}>
      <motion.button type="button" onClick={() => onChange(Math.max(1, qty - 1))} aria-label="Diminuir quantidade"
                     whileTap={parado ? undefined : { scale: 0.92 }}
                     className={`${AREA_TOQUE} grid h-9 w-9 place-items-center rounded-pill text-lg leading-none text-accent transition-colors hover:bg-accent/15`}>−</motion.button>
      <span className="w-7 overflow-hidden text-center text-sm tabular-nums text-ink">
        <motion.span key={qty} className="inline-block"
                     initial={parado ? false : { opacity: 0, y: 4 }}
                     animate={{ opacity: 1, y: 0 }}
                     transition={parado ? { duration: 0 } : { duration: 0.15 }}>
          {qty}
        </motion.span>
      </span>
      <motion.button type="button" onClick={() => onChange(qty + 1)} aria-label="Aumentar quantidade"
                     whileTap={parado ? undefined : { scale: 0.92 }}
                     className={`${AREA_TOQUE} grid h-9 w-9 place-items-center rounded-pill text-lg leading-none text-accent transition-colors hover:bg-accent/15`}>+</motion.button>
    </div>
  );
}
