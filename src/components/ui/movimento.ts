/* Constantes de movimento da v5 nova (EASE, MOLA, grade e subir; v5 linhas 430-437), para as seções da home.
   O Hero (P1) tem as suas cópias locais. */
import type { Variants } from 'framer-motion';

export const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

export const grade: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
export const subir: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE } },
};
