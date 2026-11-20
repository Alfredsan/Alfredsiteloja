'use client';

/* Trilha de três passos com a linha dourada se preenchendo (PassosCheckout da v5).
   Só volta para um passo já feito, como antes. */
import { motion, AnimatePresence } from 'framer-motion';
import { Icone } from './Icone';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const PARADO = { duration: 0 };

/* Trilha de três passos (PassosCheckout da v5, referencia.html:3086-3134). `compacto` é o cabeçalho encolhido (P3a):
   círculos de 24 px, sem rótulos, trilho mais alto. Com movimento reduzido (`parado`) nada anima: estado final direto. */
export function PassosCheckout({ step, setStep, passos, parado, compacto = false }: {
  step: number; setStep: (i: number) => void; passos: [string, string][]; parado: boolean; compacto?: boolean;
}) {
  /* Trilho em pílula (6 px) por trás dos círculos, com sobra nas pontas. O preenchimento anima a largura (não scaleX,
     que achataria as pontas); os centros dos círculos ficam a `ext` das bordas do trilho. */
  const ext = compacto ? 18 : 24;
  const topo = compacto ? 'top-[9px]' : 'top-[15px]';
  const lados = { left: `calc(16.667% - ${ext}px)`, right: `calc(16.667% - ${ext}px)` };
  const frac = step / (passos.length - 1);
  const css = (classes: string) => (parado ? '' : classes);
  return (
    <ol className={`relative flex items-start justify-between ${css('transition-[margin] duration-300')} ${compacto ? 'mt-2.5' : 'mt-5'}`} aria-label="Etapas do pedido">
      <span aria-hidden="true" style={lados}
            className={`trilho-passos absolute ${topo} h-1.5 overflow-hidden rounded-pill bg-line ${css('transition-[top] duration-300')}`}>
        <span className={`absolute inset-y-0 left-0 rounded-pill bg-gradient-to-r from-accent to-hot2 ${css('transition-[width] duration-500 ease-out')}`}
              style={{ width: frac >= 1 ? '100%' : `calc(${ext}px + (100% - ${ext * 2}px) * ${frac})` }} />
      </span>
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
                           className={`grid place-items-center rounded-pill border-2 ${css('transition-[width,height,background-color,border-color] duration-300')} ${compacto ? 'h-6 w-6' : 'h-9 w-9'} ${
                             atual ? 'border-accent bg-accent text-bg shadow-[0_0_0_6px_rgb(var(--c-accent)/.15)]'
                             : feito ? 'border-accent bg-bg text-accent group-hover:bg-accent/15'
                             : 'border-line bg-bg text-muted'}`}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={feito ? 'ok' : 'ic'} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                               exit={{ scale: 0.4, opacity: 0 }} transition={parado ? PARADO : { duration: 0.16 }}>
                    <Icone nome={feito ? 'check' : icone} size={compacto ? 12 : 16} />
                  </motion.span>
                </AnimatePresence>
              </motion.span>
              <span className={`overflow-hidden font-cond text-[11px] uppercase leading-none tracking-widest ${css('transition-[max-height,opacity] duration-300')} ${
                compacto ? 'max-h-0 opacity-0' : 'max-h-4 opacity-100'} ${atual ? 'text-ink' : feito ? 'text-accent' : 'text-muted'}`}>
                {rotulo}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
