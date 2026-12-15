'use client';

/* ItemCard da v5 nova (linhas 1537-1633), em porte literal: o card pequeno da grade e o card grande (destaque) do bento.
   - Substitui o ProductCard (v5 anterior). Cores só por tokens do tema e pelas classes do globals.css (ADR-021):
     .card-fundo, .card-foto-fundo, .cat-*, .card-cat, .badge-num, .card-produto* e .destaque-* (os "#6a1c14", "#fff",
     "rgb(150 20 20 / .95)" e "#ffe27a" que a v5 escreve no style ficam em classes, com a linha da v5 comentada lá).
   - Favorito (Onda 1): coração no card, local por dispositivo (sem login). A
     chave é a mesma do modal (produto ou produto:sabor). Em "Meus favoritos" o
     card avisa quem o usa para oferecer "Desfazer".
   - Celular: useCelular e FADE_CARD como na v5, mas o valor só muda depois de montar (ver useCelular.ts).
   - Movimento reduzido: quem usa o card envolve a seção em <MotionConfig reducedMotion="user">, como a v5 faz na raiz;
     o resto vai por CSS (motion-reduce: e a regra global de prefers-reduced-motion). */
import { motion } from 'framer-motion';
import type { Product, Selecao } from '@/types/cardapio';
import type { Entrada } from '@/lib/menu';
import { partirTitulo } from '@/lib/menu';
import { brl } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { FADE_CARD, subir } from '@/components/ui/movimento';
import { useCelular } from '@/components/useCelular';
import { BotaoFavorito } from '@/components/favorites/BotaoFavorito';
import { Foto } from './Foto';

export type AoAbrirProduto = (product: Product, inicial: Selecao | null) => void;

const TEMAS = ['promocoes', 'promocionais', 'tradicionais', 'especiais', 'doces'];

export function ItemCard({ entrada, onOpen, destaque = false, tema = '', aoFavoritar }: {
  entrada: Entrada; onOpen: AoAbrirProduto; destaque?: boolean; tema?: string;
  aoFavoritar?: (chave: string, favorito: boolean) => void;
}) {
  const catCls = TEMAS.includes(tema) ? ` cat-${tema} card-cat` : '';
  const celular = useCelular();
  const fade = celular ? FADE_CARD : null;
  /* A chave refaz o botão quando celular muda (logo depois de montar, antes da pintura): trocar o variants de um motion
     já montado deixava o card preso no estado "hidden" herdado da grade (escala 0,97). Movimento reduzido: o Framer
     não anima transform nesse modo e o estado inicial (y 10, escala 0,97) ficava preso; por isso o transform some por
     CSS (motion-reduce:), e só a opacidade (fade) continua. */
  const { num, nome } = partirTitulo(entrada.title);
  const esgotado = entrada.soldOut;

  /* Card grande do bento: a foto ocupa o card de ponta a ponta; título com sombra no topo, descrição em
     realce inline (estilo marca-texto) e só o preço, grande, embaixo. O card inteiro é o botão. */
  if (destaque) {
    return (
      <motion.button key={celular ? "cel" : "pc"}
        type="button" disabled={esgotado} variants={subir} {...fade}
        whileHover={esgotado ? undefined : { y: -6 }} whileTap={esgotado ? undefined : { scale: 0.985 }}
        onClick={() => onOpen(entrada.product, entrada.inicial)}
        aria-label={`Abrir ${nome}, ${brl(entrada.price)}`}
        className="destaque-fundo anel motion-reduce:[transform:none!important] group relative col-span-2 row-span-2 flex aspect-square w-full cursor-pointer flex-col justify-between self-center overflow-hidden rounded-[var(--r-lg)] border border-line text-left disabled:cursor-default disabled:opacity-40"
      >
        <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          <Foto item={entrada} size={240} />
        </div>
        <BotaoFavorito chave={entrada.id} aoMudar={aoFavoritar} className="right-3 top-3" />
        <h3 className="destaque-titulo relative z-10 p-4 pr-16 font-display text-3xl font-bold uppercase leading-none tracking-wide sm:p-5 sm:pr-16 sm:text-5xl">{nome}</h3>
        <div className="relative z-10 p-4 sm:p-5">
          {entrada.description && (
            <p className="max-w-md text-sm font-bold leading-[1.75] sm:text-base">
              <span className="destaque-realce px-2 py-0.5">{entrada.description}</span>
            </p>
          )}
          <p className="destaque-branco mt-3 font-display text-4xl leading-none tabular-nums sm:text-5xl">
            {entrada.aPartirDe && <span className="destaque-apartir mb-1 block font-cond text-[11px] uppercase tracking-widest">a partir de</span>}
            <span className="destaque-realce destaque-preco inline-block px-2.5 py-1">{brl(entrada.price)}</span>
          </p>
        </div>
        {esgotado && (
          <span className="absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 bg-bg/85 py-2 text-center font-cond text-sm uppercase tracking-widest text-closed">
            Esgotado
          </span>
        )}
      </motion.button>
    );
  }

  return (
    <motion.button key={celular ? "cel" : "pc"}
      type="button" disabled={esgotado} variants={subir} {...fade}
      whileHover={esgotado ? undefined : { y: -6 }} whileTap={esgotado ? undefined : { scale: 0.97 }}
      onClick={() => onOpen(entrada.product, entrada.inicial)}
      className={`card-produto anel motion-reduce:[transform:none!important] group relative flex h-full flex-col overflow-hidden rounded-[var(--r-lg)] border border-line card-fundo p-2.5 text-left disabled:opacity-40 sm:p-3${catCls}`}
    >
      <div className="card-produto__foto card-foto-fundo relative aspect-[4/3] w-full overflow-hidden rounded-[calc(var(--r-lg)-6px)]">
        <div className="h-full transition-transform duration-500 ease-out group-hover:scale-110 group-hover:rotate-[4deg]">
          <Foto item={entrada} size={110} />
        </div>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-bg/60 to-transparent" />
        {num && (
          <span className="badge-num absolute left-2 top-2 rounded-pill bg-bg/80 px-2 py-0.5 font-cond text-[11px] tracking-widest text-accent backdrop-blur">
            {num}
          </span>
        )}
        <BotaoFavorito chave={entrada.id} aoMudar={aoFavoritar} className="-right-0.5 -top-0.5" />
        {entrada.tag && (
          <span className="absolute bottom-2 left-2">
            <Badge tone={entrada.tag === 'Combo' ? 'hot' : 'accent'}>{entrada.tag}</Badge>
          </span>
        )}
        {esgotado && (
          <span className="absolute inset-x-0 bottom-0 bg-bg/85 py-1 text-center font-cond text-[11px] uppercase tracking-widest text-closed">
            Esgotado
          </span>
        )}
      </div>

      <div className="card-produto__corpo flex flex-1 flex-col px-1 pb-0.5 pt-3.5">
        <h3 className="card-produto__titulo font-display text-sm uppercase leading-tight tracking-wide text-ink">{nome}</h3>
        {entrada.description && (
          <p className="card-produto__desc clamp2 mt-1.5 text-xs leading-relaxed text-muted">{entrada.description}</p>
        )}
        <div className="card-produto__rodape mt-auto flex items-end justify-between gap-2 pt-4">
          <span className="card-produto__preco font-display text-base text-accent tabular-nums">
            {entrada.aPartirDe && (
              <span className="card-produto__apartir block font-cond text-[10px] uppercase tracking-widest text-muted">a partir de</span>
            )}
            {brl(entrada.price)}
          </span>
          <span aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-pill bg-accent text-lg leading-none text-bg transition-transform duration-300 group-hover:rotate-90 group-hover:scale-110">
            +
          </span>
        </div>
      </div>
    </motion.button>
  );
}
