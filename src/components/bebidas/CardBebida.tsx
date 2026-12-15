'use client';

/* Card de bebida da v5 nova (CardBebida, linhas 1711–1733), porte literal: usado na faixa horizontal (Lista) e na grade
   ("Ver todos"). Cor por faixa de volume, zoom suave no hover, clique abre o modal.
   - Trocas do porte: tipos, Foto/brl/partirTitulo/tierBebida do projeto e as cores da faixa pelas classes .faixa-* do
     globals.css (ver faixas.tsx).
   - Movimento reduzido (decisão do Alfredo, P2c): sem escala no hover nem no foco (card, foto e "+"); a v5 escala
     sempre. O anel do hover (.anel) continua. */
import type { Entrada } from '@/lib/menu';
import { partirTitulo } from '@/lib/menu';
import { tierBebida } from '@/lib/bebidas';
import { brl } from '@/lib/format';
import { Foto } from '@/components/product/Foto';
import { BotaoFavorito } from '@/components/favorites/BotaoFavorito';
import type { AoAbrirProduto } from '@/components/product/ItemCard';
import { FUNDO_DA_FAIXA, tomDaFaixa } from './faixas';

export function CardBebida({ e, onOpen, grade = false }: { e: Entrada; onOpen: AoAbrirProduto; grade?: boolean }) {
  const { nome } = partirTitulo(e.title);
  const t = tierBebida(e);
  return (
    <button type="button" disabled={e.soldOut} onClick={() => onOpen(e.product, e.inicial)}
            data-faixa={t.id}
            className={`anel group relative flex ${grade ? 'w-full' : 'w-44 shrink-0'} flex-col overflow-hidden rounded-[var(--r-lg)] border ${FUNDO_DA_FAIXA[t.id]} p-2.5 pt-3.5 text-left shadow-card transition-transform duration-300 ease-out hover:z-10 hover:scale-[1.05] focus-visible:scale-[1.05] disabled:opacity-40 disabled:hover:scale-100 motion-reduce:hover:scale-100 motion-reduce:focus-visible:scale-100 ${tomDaFaixa(t.id)} faixa-borda ${t.id === 'max' ? 'ring-2 faixa-anel-max' : ''}`}>
      <span aria-hidden="true" className="faixa-barra absolute inset-x-0 top-0 h-1.5" />
      <BotaoFavorito chave={e.id} className="right-1.5 top-4" />
      <div className={`card-foto-fundo relative ${grade ? 'aspect-[4/5]' : 'aspect-[3/4]'} w-full overflow-hidden rounded-[calc(var(--r-lg)-6px)]`}>
        {t.vol && <span className="absolute left-2 top-2 z-10 rounded-pill bg-bg/85 px-2 py-0.5 font-cond text-[11px] uppercase tracking-widest text-accent backdrop-blur">{t.vol}</span>}
        {t.id === 'max' && <span className="faixa-selo-max absolute bottom-2 left-2 z-10 rounded-pill px-2.5 py-1 font-cond text-[10px] uppercase tracking-widest">Maior tamanho</span>}
        <div className="pointer-events-none h-full transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:group-hover:scale-100"><Foto item={e} size={150} /></div>
        {e.soldOut && <span className="absolute inset-x-0 bottom-0 bg-bg/85 py-1 text-center font-cond text-[11px] uppercase tracking-widest text-closed">Esgotado</span>}
      </div>
      <h3 className="faixa-titulo clamp2 mt-3 px-1 font-display text-[13px] uppercase leading-tight tracking-wide">{nome}</h3>
      <div className="mt-auto flex items-end justify-between gap-2 px-1 pt-3">
        <span className="faixa-preco font-display text-xl tabular-nums">{brl(e.price)}</span>
        <span aria-hidden="true" className="faixa-btn grid h-9 w-9 place-items-center rounded-pill text-lg leading-none transition-transform duration-300 group-hover:scale-110 motion-reduce:group-hover:scale-100">+</span>
      </div>
    </button>
  );
}
