'use client';

/* Passo 0 do carrinho (Itens): barra do pedido mínimo, lista com arrastar/lixeira
   e sugestões de bebida. Extraído do CartDrawer sem mudar o visual nem o comportamento. */
import { AnimatePresence, motion } from 'framer-motion';
import type { LinhaCarrinho, Loja, Product } from '@/types/cardapio';
import { brl } from '@/lib/format';
import { Pizza } from '@/components/ui/Arte';
import { Icone } from './Icone';
import { ItemCarrinho } from './ItemCarrinho';
import { TrilhoBebidas } from './TrilhoBebidas';

const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;
const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;

interface PassoItensProps {
  carrinho: LinhaCarrinho[];
  loja: Loja;
  parado: boolean;
  progressoMinimo: number;
  falta: number;
  sugestoes: Product[];
  onFechar: () => void;
  onQty: (uid: string, qtd: number) => void;
  onRemover: (linha: LinhaCarrinho, indice: number) => void;
  onAddBebida: (produto: Product) => void;
}

export function PassoItens({
  carrinho, loja, parado, progressoMinimo, falta, sugestoes, onFechar, onQty, onRemover, onAddBebida,
}: PassoItensProps) {
  if (carrinho.length === 0) {
    return (
      <div className="grid place-items-center gap-4 px-6 py-16 text-center">
        <motion.div animate={parado ? undefined : { rotate: 360 }} transition={{ duration: 24, ease: 'linear', repeat: Infinity }}>
          <Pizza variant="pizza-classic" size={120} />
        </motion.div>
        <p className="font-display text-lg uppercase text-ink">Carrinho vazio</p>
        <p className="max-w-xs text-sm text-muted">Escolha uma pizza e monte com até dois sabores.</p>
        <motion.button type="button" onClick={onFechar}
                whileHover={parado ? undefined : { scale: 1.04 }} whileTap={parado ? undefined : { scale: 0.96 }} transition={MOLA}
                className="rounded-pill bg-accent px-6 py-3 font-display text-sm uppercase tracking-[.1em] text-bg">
          Ver o cardápio
        </motion.button>
      </div>
    );
  }

  return (
    <div className="p-4">
      {/* Barra do pedido mínimo */}
      <div className="mb-4 px-1 py-1">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className={falta > 0 ? 'text-muted' : 'text-ok'}>
            {falta > 0
              ? <>Faltam <strong className="tabular-nums text-ink">{brl(falta)}</strong> para o pedido mínimo</>
              : <span className="inline-flex items-center gap-1.5"><Icone nome="check" size={14} /> Pedido mínimo atingido</span>}
          </span>
          <span className="tabular-nums text-muted">{brl(loja.pedidoMinimo)}</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-pill bg-surface2">
          <motion.div initial={false} animate={{ scaleX: progressoMinimo }} transition={parado ? { duration: 0 } : MOLA_MACIA}
                      className={`h-full origin-left rounded-pill ${falta > 0 ? 'bg-gradient-to-r from-hot2 to-accent' : 'bg-ok'}`} />
        </div>
      </div>

      <ul>
        <AnimatePresence initial={false}>
          {carrinho.map((l, indice) => l.uid && (
            <ItemCarrinho key={l.uid} l={l} onQty={onQty} onRemover={() => onRemover(l, indice)} parado={parado} />
          ))}
        </AnimatePresence>
      </ul>
      <p className="mt-1 text-center text-[11px] text-muted/70 md:hidden">Arraste um item para a esquerda para remover</p>

      {/* Sugestões de bebida (regra da v5: as que não estão no pedido) */}
      {sugestoes.length > 0 && (
        <div className="mt-6">
          <p className="font-display text-sm uppercase tracking-wider text-ink">Que tal uma bebida?</p>
          <TrilhoBebidas ofertas={sugestoes} onAdd={onAddBebida} parado={parado} />
        </div>
      )}
    </div>
  );
}
