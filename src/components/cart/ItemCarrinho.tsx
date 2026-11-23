'use client';

/* Uma linha do carrinho (ItemCarrinho da v5). Arrastar para a esquerda remove; a lixeira continua lá.
   O limiar do arraste vem de src/lib/arraste (005a-1). */
import { useState } from 'react';
import { motion } from 'framer-motion';
import type { LinhaCarrinho } from '@/types/cardapio';
import { deveRemoverNoArraste } from '@/lib/arraste';
import { Stepper } from '@/components/ui/Stepper';
import { Foto } from '@/components/product/Foto';
import { Icone } from './Icone';
import { ValorAnimado } from './ValorAnimado';

const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;
const PARADO = { duration: 0 };

export function ItemCarrinho({ l, onQty, onRemover, parado }: {
  l: LinhaCarrinho; onQty: (uid: string, q: number) => void; onRemover: () => void; parado: boolean;
}) {
  const [arrastando, setArrastando] = useState(false);
  return (
    <motion.li layout="position"
               initial={parado ? false : { opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
               exit={{ opacity: 0, x: -80, height: 0, marginBottom: 0, transition: parado ? PARADO : { duration: 0.22 } }}
               transition={parado ? PARADO : MOLA_MACIA}
               className="relative mb-2.5 overflow-hidden rounded-[var(--r-card)]">
      {/* Fundo vermelho que aparece por trás ao arrastar */}
      <div aria-hidden="true"
           className={`absolute inset-0 flex items-center justify-end gap-2 rounded-[var(--r-card)] bg-hot px-5 font-cond text-xs uppercase tracking-widest text-onhot transition-opacity ${
             arrastando ? 'opacity-100' : 'opacity-0'}`}>
        <Icone nome="lixo" size={16} /> Remover
      </div>
      <motion.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0.7, right: 0 }}
                  dragDirectionLock
                  onDragStart={() => setArrastando(true)}
                  onDragEnd={(_e, info) => { setArrastando(false); if (deveRemoverNoArraste(info.offset.x, info.velocity.x)) onRemover(); }}
                  className="relative flex touch-pan-y gap-3 rounded-[var(--r-md)] border border-line bg-surface p-3">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[12px] bg-surface2">
          <Foto item={l} size={50} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-sm uppercase leading-tight tracking-wide text-ink">{l.title}</p>
            <ValorAnimado valor={l.unitPrice * l.qty} className="shrink-0 text-sm font-semibold text-accent" />
          </div>
          {l.choices.length > 0 && (
            <ul className="mt-1.5 flex flex-wrap gap-1">
              {l.choices.map((c, i) => (
                <li key={i} className="rounded-pill bg-surface2 px-2 py-0.5 text-[11px] text-muted">{c.fraction || c.title}</li>
              ))}
            </ul>
          )}
          {l.note && <p className="mt-1.5 text-xs italic text-muted">“{l.note}”</p>}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <Stepper qty={l.qty} onChange={(q) => onQty(l.uid!, q)} small />
            <button type="button" onClick={onRemover} aria-label={`Remover ${l.title}`}
                    className="grid h-9 w-9 place-items-center rounded-pill text-muted transition-colors hover:bg-closed/15 hover:text-closed">
              <Icone nome="lixo" size={17} />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.li>
  );
}
