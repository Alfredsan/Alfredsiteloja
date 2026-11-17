'use client';

/* Seção "Bebidas" (P2c): a caixa, o título, o subtítulo e o seletor de modo do BarrilInterno da v5 nova (linhas
   1896–1915), com os modos Lista e "Ver todos". Porte literal do que entra; o que fica de fora:
   - Barril 3D (P2d): o botão "Barril 3D" do seletor e o título "Bebidas em 3D" chegam com ele. Até lá o seletor tem só
     Lista e "Ver todos", e o padrão é Lista também no celular (a v5 abre o celular no Barril).
   - Só no navegador (ADR-023): no HTML do servidor a seção vem com o cabeçalho, a legenda e um esqueleto da faixa, sem
     nenhum card nem foto de bebida. O esqueleto usa as mesmas classes e medidas dos cards, para a seção já nascer com
     a altura final e a página não se deslocar quando os cards entram.
   - Como na v5, a seção não aparece com menos de duas bebidas. */
import { useLayoutEffect, useState } from 'react';
import type { Entrada } from '@/lib/menu';
import type { AoAbrirProduto } from '@/components/product/ItemCard';
import { GradeBebidas } from './GradeBebidas';
import { CLASSES_DA_FAIXA, ESTILO_DA_FAIXA, ListaBebidas } from './ListaBebidas';
import { LegendaFaixas } from './faixas';

type Modo = 'lista' | 'grade';
const MODOS: [Modo, string][] = [['lista', 'Lista'], ['grade', 'Ver todos']];

/* Mesma caixa do CardBebida da faixa (w-44, p-2.5 pt-3.5, foto 3:4, título de UMA linha, rodapé de 36 px), vazia.
   Os 12 nomes de hoje cabem em uma linha; se um nome novo quebrar em duas, a seção pronta fica 16,25 px mais alta que
   o esqueleto, e tests/e2e/bebidas.spec.ts (altura do esqueleto) avisa. */
function EsqueletoLista({ n }: { n: number }) {
  return (
    <div className="relative mt-4" aria-busy="true">
      <LegendaFaixas className="mb-3" />
      <div aria-hidden="true" data-esqueleto-bebidas className={CLASSES_DA_FAIXA} style={ESTILO_DA_FAIXA}>
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="flex w-44 shrink-0 flex-col overflow-hidden rounded-[var(--r-lg)] border border-line bg-surface2/60 p-2.5 pt-3.5">
            <div className="aspect-[3/4] w-full rounded-[calc(var(--r-lg)-6px)] bg-surface2" />
            <div className="mt-3 px-1 text-[13px] leading-tight">&nbsp;</div>
            <div className="mt-auto px-1 pt-3"><span className="block h-9" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SecaoBebidas({ itens, onOpen }: { itens: Entrada[]; onOpen: AoAbrirProduto }) {
  const [montado, setMontado] = useState(false);
  useLayoutEffect(() => setMontado(true), []);
  const [modo, setModo] = useState<Modo>('lista');
  const lista = modo === 'lista';

  if (itens.length <= 1) return null;
  return (
    <div className="secao-cat mb-8 rounded-[var(--r-lg)] border border-line bg-surface/60 p-3 pb-6 sm:mb-10 sm:p-6 md:mb-12 md:p-8"
         aria-roledescription="carrossel" aria-label="Bebidas">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="font-display text-2xl uppercase leading-none tracking-wide text-ink md:text-3xl">Bebidas</h2>
          <p className="mt-1.5 text-sm text-muted">{lista ? 'Arraste para o lado, use a roda do mouse, a barra de rolagem ou as setas.' : 'Todas as bebidas de uma vez.'}</p>
        </div>
        <div role="group" aria-label="Modo de exibição" className="flex rounded-pill border border-line bg-surface2 p-1">
          {MODOS.map(([id, rot]) => (
            <button key={id} type="button" onClick={() => setModo(id)} aria-pressed={modo === id}
                    className={`rounded-pill px-4 py-1.5 font-cond text-xs uppercase tracking-widest transition-colors ${
                      modo === id ? 'bg-accent text-bg' : 'text-muted hover:text-ink'}`}>{rot}</button>
          ))}
        </div>
      </div>

      {!montado ? <EsqueletoLista n={itens.length} />
        : lista ? <ListaBebidas itens={itens} onOpen={onOpen} />
          : <GradeBebidas itens={itens} onOpen={onOpen} />}
    </div>
  );
}
