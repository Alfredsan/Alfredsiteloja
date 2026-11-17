'use client';

/* Faixa horizontal de bebidas da v5 nova (ListaBebidas, linhas 1735–1803), porte literal: legenda das faixas, os cards
   lado a lado, arraste com o mouse (sem selecionar texto), setas do teclado e os dois botões.
   O que o app NÃO copia (decisões do Alfredo na P2c):
   - Roda do mouse: a v5 intercepta a roda (preventDefault) e transforma a rolagem vertical em horizontal, com um
     amortecimento por requestAnimationFrame. Aqui a roda é a do navegador: a vertical rola a página; de lado só com
     Shift + roda ou com o gesto horizontal do trackpad. Não há ouvinte de wheel.
   - Movimento reduzido: as setas e os botões rolam sem 'smooth' (a v5 rola sempre suave).
   - Depois de um arraste que termina fora da faixa, a v5 engolia o clique seguinte (a marca `moveu` só era limpa num
     clique dentro da faixa); aqui a marca é limpa logo depois de soltar, como no CarrosselSabores. */
import { useRef, useState } from 'react';
import type { Entrada } from '@/lib/menu';
import type { AoAbrirProduto } from '@/components/product/ItemCard';
import { CardBebida } from './CardBebida';
import { LegendaFaixas } from './faixas';

const reduzido = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Classes e estilo da faixa rolável; o esqueleto da seção usa os mesmos, para ocupar a mesma altura. */
export const CLASSES_DA_FAIXA = 'flex gap-4 overflow-x-auto overscroll-x-contain rounded-[var(--r-lg)] px-3 pb-6 pt-4 outline-none focus-visible:ring-2 focus-visible:ring-accent/40';
export const ESTILO_DA_FAIXA = {
  userSelect: 'none', WebkitUserSelect: 'none', scrollbarWidth: 'thin', scrollbarColor: 'rgb(var(--c-accent)) transparent',
} as const;

export function ListaBebidas({ itens, onOpen }: { itens: Entrada[]; onOpen: AoAbrirProduto }) {
  const ref = useRef<HTMLDivElement>(null);
  const arr = useRef({ ativo: false, x: 0, sl: 0, moveu: false });
  const [arrastando, setArrastando] = useState(false);
  const rolar = (d: number) => { if (ref.current) ref.current.scrollBy({ left: d * 360, behavior: reduzido() ? 'auto' : 'smooth' }); };

  const dn = (ev: React.PointerEvent) => {
    if (ev.pointerType !== 'mouse' || ev.button !== 0 || !ref.current) return;
    arr.current = { ativo: true, x: ev.clientX, sl: ref.current.scrollLeft, moveu: false };
  };
  const mv = (ev: React.PointerEvent) => {
    const a = arr.current;
    if (!a.ativo || !ref.current) return;
    const dx = ev.clientX - a.x;
    if (!a.moveu && Math.abs(dx) > 5) { a.moveu = true; setArrastando(true); }
    if (a.moveu) ref.current.scrollLeft = a.sl - dx;
  };
  const up = () => {
    const a = arr.current;
    if (!a.ativo) return;
    a.ativo = false;
    setArrastando(false);
    if (a.moveu) setTimeout(() => { arr.current.moveu = false; }, 0);   // o clique de soltar vem antes e é engolido
  };

  return (
    <div className="relative mt-4">
      <LegendaFaixas className="mb-3" />
      <div ref={ref} tabIndex={0} aria-label="Bebidas: rolagem horizontal" data-faixa-bebidas
           onPointerDown={dn} onPointerMove={mv} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
           onDragStart={(e) => e.preventDefault()}
           onClickCapture={(e) => { if (arr.current.moveu) { e.preventDefault(); e.stopPropagation(); } }}
           onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); rolar(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); rolar(-1); } }}
           className={`${CLASSES_DA_FAIXA} ${arrastando ? 'cursor-grabbing' : 'cursor-grab'}`}
           style={ESTILO_DA_FAIXA}>
        {itens.map((e) => <CardBebida key={e.id} e={e} onOpen={onOpen} />)}
      </div>
      <button type="button" onClick={() => rolar(-1)} aria-label="Rolar para a esquerda"
              className="absolute -left-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-pill border border-line bg-bg/90 text-xl text-accent shadow-card backdrop-blur transition-transform active:scale-90">‹</button>
      <button type="button" onClick={() => rolar(1)} aria-label="Rolar para a direita"
              className="absolute -right-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-pill border border-line bg-bg/90 text-xl text-accent shadow-card backdrop-blur transition-transform active:scale-90">›</button>
    </div>
  );
}
