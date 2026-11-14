'use client';

/* Título de seção da home — porte literal do TituloSecao da v5 nova (linhas 5034-5045).
   Movimento reduzido: quem usa envolve a seção em <MotionConfig reducedMotion="user">, como a v5 faz na raiz. */
import { motion } from 'framer-motion';
import { Eyebrow } from './Eyebrow';
import { EASE } from './movimento';

export function TituloSecao({ eyebrow, titulo, children, className = '' }: {
  eyebrow?: string; titulo: string; children?: React.ReactNode; className?: string;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.6 }} transition={{ duration: 0.7, ease: EASE }}
                className={className}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="mt-2 font-display text-3xl uppercase leading-[.95] tracking-wide text-ink md:text-5xl" style={{ textWrap: 'balance' }}>
        {titulo}
      </h2>
      {children}
    </motion.div>
  );
}
