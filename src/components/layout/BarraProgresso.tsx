'use client';

/* Barra de progresso do topo — porte literal da BarraProgresso da v5 nova (linhas 6914-6922, usada na 6837): um fio de 3 px, fixo,
   com o gradiente hot2 > accent > hot2, cuja largura (scaleX, a partir da esquerda) segue o quanto da página já foi rolado. No topo
   da página a largura é 0 (invisível). Fica acima do cabeçalho (z-30) e abaixo da barra inferior (z-38), da gaveta e do modal (z-40/50).
   `top: env(safe-area-inset-top)` vale com viewportFit "cover" (layout.tsx). */
import { motion, useScroll, useSpring } from 'framer-motion';

export function BarraProgresso() {
  const { scrollYProgress } = useScroll();
  const escala = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });
  return (
    <motion.div aria-hidden="true" style={{ scaleX: escala, top: 'env(safe-area-inset-top, 0px)' }}
                className="fixed inset-x-0 z-[35] h-[3px] origin-left bg-gradient-to-r from-hot2 via-accent to-hot2" />
  );
}
