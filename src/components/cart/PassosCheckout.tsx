'use client';

/* Trilha de três passos com a linha dourada se preenchendo (PassosCheckout da v5).
   Só volta para um passo já feito, como antes. */
import { motion, AnimatePresence } from 'framer-motion';
import { Icone } from './Icone';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;
const PARADO = { duration: 0 };

export function PassosCheckout({ step, setStep, passos, parado }: {
  step: number; setStep: (i: number) => void; passos: [string, string][]; parado: boolean;
}) {
  return (
    <ol className="relative mt-5 flex items-start justify-between" aria-label="Etapas do pedido">
      <span aria-hidden="true" className="absolute left-[16%] right-[16%] top-4 h-[2px] rounded-pill bg-line" />
      <motion.span aria-hidden="true" initial={false}
                   animate={{ scaleX: step / (passos.length - 1) }} transition={parado ? PARADO : MOLA_MACIA}
                   className="absolute left-[16%] right-[16%] top-4 h-[2px] origin-left rounded-pill bg-gradient-to-r from-accent to-hot2" />
      {passos.map(([rotulo, icone], i) => {
        const feito = i < step, atual = i === step;
        return (
          <li key={rotulo} className="relative z-10 flex flex-1 flex-col items-center">
            <button type="button" onClick={() => feito && setStep(i)} disabled={!feito && !atual}
                    aria-current={atual ? 'step' : undefined}
                    aria-label={`${i + 1}. ${rotulo}${feito ? ' — concluído, voltar' : ''}`}
                    className="group flex flex-col items-center gap-1.5 disabled:cursor-default">
              <motion.span initial={false}
                           animate={{ scale: atual ? 1.12 : 1 }} transition={parado ? PARADO : MOLA}
                           className={`grid h-9 w-9 place-items-center rounded-pill border-2 transition-colors duration-300 ${
                             atual ? 'border-accent bg-accent text-bg shadow-[0_0_0_6px_rgb(var(--c-accent)/.15)]'
                             : feito ? 'border-accent bg-bg text-accent group-hover:bg-accent/15'
                             : 'border-line bg-bg text-muted'}`}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={feito ? 'ok' : 'ic'} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                               exit={{ scale: 0.4, opacity: 0 }} transition={parado ? PARADO : { duration: 0.16 }}>
                    <Icone nome={feito ? 'check' : icone} size={16} />
                  </motion.span>
                </AnimatePresence>
              </motion.span>
              <span className={`font-cond text-[11px] uppercase tracking-widest ${atual ? 'text-ink' : feito ? 'text-accent' : 'text-muted'}`}>
                {rotulo}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
