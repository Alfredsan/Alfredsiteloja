'use client';

/* Barra de progresso do topo — porte literal da BarraProgresso da v5 nova (linhas 6914-6922, usada na 6837): um fio de 3 px, fixo,
   com o gradiente hot2 > accent > hot2, cuja largura (scaleX, a partir da esquerda) segue o quanto da página já foi rolado. No topo
   da página a largura é 0 (invisível). Fica acima do cabeçalho (z-30) e abaixo da barra inferior (z-38), da gaveta e do modal (z-40/50).
   `top: env(safe-area-inset-top)` vale com viewportFit "cover" (layout.tsx).
   Divergências aceitas da v5 (P1d, decisões do Alfredo em 19/11):
   - movimento reduzido: sem a mola; a largura segue a rolagem direto (é indicador de posição, e a rolagem já é o movimento). Os Hooks
     ficam fixos (useSpring sempre chamado) e só a escolha do valor muda; o <MotionConfig reducedMotion="user"> não desliga molas;
   - pointer-events-none: a v5 deixa o fio de 3 px interceptar toques no topo da tela; aqui ele não intercepta. */
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';

export function BarraProgresso() {
  const { scrollYProgress } = useScroll();
  const suave = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });
  const reduzido = useReducedMotion() === true;
  return (
    <motion.div aria-hidden="true" style={{ scaleX: reduzido ? scrollYProgress : suave, top: 'env(safe-area-inset-top, 0px)' }}
                className="pointer-events-none fixed inset-x-0 z-[35] h-[3px] origin-left bg-gradient-to-r from-hot2 via-accent to-hot2" />
  );
}
