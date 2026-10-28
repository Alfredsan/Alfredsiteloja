'use client';

import { motion } from 'framer-motion';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/* Selo do "Pedido pronto!" (porte literal da v5): o traço corre quando o pedido fica pronto.
   Com movimento reduzido o selo já aparece desenhado, sem o pulso em volta. */
export function CheckDesenhado({ parado }: { parado?: boolean }) {
  return (
    <motion.div initial={parado ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                className="relative mx-auto grid h-24 w-24 place-items-center">
      {!parado && (
        <motion.span aria-hidden="true" className="absolute inset-0 rounded-pill bg-ok/20"
                     initial={{ scale: 0.8, opacity: 0.9 }} animate={{ scale: 1.6, opacity: 0 }}
                     transition={{ duration: 1.4, repeat: 2, ease: 'easeOut' }} />
      )}
      <svg viewBox="0 0 52 52" width="96" height="96" aria-hidden="true">
        <motion.circle cx="26" cy="26" r="24" fill="none" stroke="rgb(var(--c-ok))" strokeWidth="3"
                       initial={parado ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: EASE }} />
        <motion.path d="M15 27l7 7 15-16" fill="none" stroke="rgb(var(--c-ok))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
                     initial={parado ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.5, ease: EASE }} />
      </svg>
    </motion.div>
  );
}
