'use client';

/* Seção "Bebidas" (P2c e P2d): a caixa, o título, o subtítulo e o seletor de modo do BarrilInterno da v5 nova (linhas
   1896–1915), com os três modos: Lista, Barril 3D e "Ver todos". Porte literal do que entra; o que o app troca:
   - Padrão do modo: a v5 lê o matchMedia no 1º render (celular abre no Barril, desktop na Lista). Aqui o modo nasce
     depois de montar (o servidor não tem matchMedia e o 1º render do navegador tem de sair igual ao do servidor).
   - Só no navegador (ADR-023): no HTML do servidor a seção vem com o cabeçalho, a legenda e um esqueleto, sem nenhum card
     nem foto de bebida. O esqueleto usa as mesmas classes e medidas da seção pronta, para ela já nascer com a altura
     final e a página não se deslocar quando os cards entram. Como o servidor não sabe se é celular, vão os dois
     esqueletos (o do Barril e o da Lista) e o CSS (md:) mostra o certo.
   - O Barril 3D só nasce perto da tela (useQuandoPerto) e pré-carrega as fotos em duas etapas (BarrilBebidas).
   - Como na v5, a seção não aparece com menos de duas bebidas. */
import { useLayoutEffect, useRef, useState } from 'react';
import type { Entrada } from '@/lib/menu';
import type { AoAbrirProduto } from '@/components/product/ItemCard';
import { useQuandoPerto } from '@/components/useQuandoPerto';
import { BarrilBebidas } from './BarrilBebidas';
import { GradeBebidas } from './GradeBebidas';
import { CLASSES_DA_FAIXA, ESTILO_DA_FAIXA, ListaBebidas } from './ListaBebidas';
import { LegendaFaixas } from './faixas';

type Modo = 'lista' | 'barril' | 'grade';
const MODOS: [Modo, string][] = [['lista', 'Lista'], ['barril', 'Barril 3D'], ['grade', 'Ver todos']];
const MQ_CELULAR = '(max-width: 767px)';

/* Mesma caixa do CardBebida da faixa (w-44, p-2.5 pt-3.5, foto 3:4, título de UMA linha, rodapé de 36 px), vazia.
   Os 12 nomes de hoje cabem em uma linha; se um nome novo quebrar em duas, a seção pronta fica 16,25 px mais alta que
   o esqueleto, e tests/e2e/bebidas.spec.ts (altura do esqueleto) avisa. */
function EsqueletoLista({ n, className }: { n: number; className: string }) {
  return (
    <div className={`relative mt-4 ${className}`} aria-busy="true">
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

/* Esqueleto do Barril (celular): o palco (h + 40 = 270 px, mesma caixa e pontilhado) e o botão do nome embaixo (mesmas
   classes, duas linhas de texto). O tamanho final é conferido por tests/e2e/bebidas.spec.ts. */
function EsqueletoBarril({ className }: { className: string }) {
  return (
    <div className={className} aria-busy="true" data-esqueleto-barril>
      <div aria-hidden="true" className="pontilhado relative mt-4 rounded-[var(--r-lg)] border border-line bg-surface2/70" style={{ height: 270 }} />
      <div aria-hidden="true" className="mt-2 flex w-full flex-col items-center gap-1.5 rounded-[var(--r-card)] border border-line bg-surface p-3 text-center">
        <span className="font-display text-base uppercase leading-tight tracking-wide">&nbsp;</span>
        <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1"><span className="font-display text-lg tabular-nums">&nbsp;</span></span>
      </div>
    </div>
  );
}

export function SecaoBebidas({ itens, onOpen }: { itens: Entrada[]; onOpen: AoAbrirProduto }) {
  const [modo, setModo] = useState<Modo | null>(null);   // null = ainda no esqueleto (servidor e 1º render)
  useLayoutEffect(() => setModo(typeof matchMedia === 'function' && matchMedia(MQ_CELULAR).matches ? 'barril' : 'lista'), []);
  const raiz = useRef<HTMLDivElement>(null);
  const perto = useQuandoPerto(raiz);
  const lista = modo === 'lista', barril = modo === 'barril';

  if (itens.length <= 1) return null;
  return (
    <div ref={raiz} className="secao-cat mb-8 rounded-[var(--r-lg)] border border-line bg-surface/60 p-3 pb-6 sm:mb-10 sm:p-6 md:mb-12 md:p-8"
         aria-roledescription="carrossel" aria-label="Bebidas em galeria 3D">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="font-display text-2xl uppercase leading-none tracking-wide text-ink md:text-3xl">
            {modo === null ? <><span className="md:hidden">Bebidas em 3D</span><span className="hidden md:inline">Bebidas</span></> : barril ? 'Bebidas em 3D' : 'Bebidas'}
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            {modo === null ? <><span className="md:hidden">Arraste para girar o barril e toque na bebida da frente para pedir.</span><span className="hidden md:inline">Arraste para o lado, use a roda do mouse, a barra de rolagem ou as setas.</span></>
              : lista ? 'Arraste para o lado, use a roda do mouse, a barra de rolagem ou as setas.'
                : barril ? 'Arraste para girar o barril e toque na bebida da frente para pedir.' : 'Todas as bebidas de uma vez.'}
          </p>
        </div>
        <div role="group" aria-label="Modo de exibição" className="flex rounded-pill border border-line bg-surface2 p-1">
          {MODOS.map(([id, rot]) => (
            <button key={id} type="button" onClick={() => setModo(id)} aria-pressed={modo === id}
                    className={`rounded-pill px-4 py-1.5 font-cond text-xs uppercase tracking-widest transition-colors ${
                      modo === id ? 'bg-accent text-bg' : 'text-muted hover:text-ink'}`}>{rot}</button>
          ))}
        </div>
      </div>

      {modo === null ? <>
          <EsqueletoBarril className="md:hidden" />
          <EsqueletoLista n={itens.length} className="hidden md:block" />
        </>
        : lista ? <ListaBebidas itens={itens} onOpen={onOpen} />
          : barril ? (perto ? <BarrilBebidas itens={itens} onOpen={onOpen} /> : <EsqueletoBarril className="" />)
            : <GradeBebidas itens={itens} onOpen={onOpen} />}
    </div>
  );
}
