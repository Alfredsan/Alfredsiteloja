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

/* Celular (v5 linhas 451-456): cada card só surge (fade) ao entrar na tela, no lugar da entrada em grade. */
export const FADE_CARD = {
  variants: undefined,
  initial: { opacity: 0, y: 10 }, whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2, margin: '0px 0px -6% 0px' },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
};
