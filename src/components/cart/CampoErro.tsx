'use client';

/* Mensagem de erro animada de um campo do carrinho (extraída do CartDrawer). */
import { AnimatePresence, motion } from 'framer-motion';

export function CampoErro({ id, texto, parado }: { id: string; texto: string; parado: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {texto && (
        <motion.p key={id} id={id} role="alert" initial={{ opacity: 0, y: -4, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }} transition={parado ? { duration: 0 } : { duration: 0.18 }}
                  className="mt-1.5 overflow-hidden text-xs text-closed">{texto}</motion.p>
      )}
    </AnimatePresence>
  );
}
