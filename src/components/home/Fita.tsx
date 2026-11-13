'use client';

/* Fita correndo embaixo do topo. Porte da v5 nova (linhas 1327–1353).
   Para sozinha com "reduzir movimento", como na v5. */
import { motion, useReducedMotion } from 'framer-motion';

export function Fita({ itens }: { itens: string[] }) {
  const parado = useReducedMotion();
  const linha = [...itens, ...itens];
  return (
    <div className="relative overflow-hidden border-b-4 border-accent bg-hot py-3" aria-hidden="true">
      <motion.div className="flex w-max gap-8 whitespace-nowrap"
                  animate={parado ? undefined : { x: ['0%', '-50%'] }}
                  /* 60s por volta (antes 28s): ritmo de leitura, sem chamar atenção demais. */
                  transition={{ duration: 60, ease: 'linear', repeat: Infinity }}>
        {[0, 1].map((k) => (
          <div key={k} className="flex gap-8">
            {linha.map((t, i) => (
              <span key={i} className="flex items-center gap-8 font-display text-lg uppercase tracking-wide text-onhot">
                {t}
                <svg viewBox="0 0 24 24" width="16" height="16" className="text-hotmark" aria-hidden="true">
                  <path fill="currentColor" d="M12 2l2.4 7.2H22l-6.2 4.5 2.4 7.3L12 16.5 5.8 21l2.4-7.3L2 9.2h7.6z" />
                </svg>
              </span>
            ))}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
