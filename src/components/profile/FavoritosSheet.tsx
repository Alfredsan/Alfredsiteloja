'use client';

/* Meus favoritos (Onda 1, D2): lista local por dispositivo, sem login.
   Porta da FavoritosSheet da referência, trocando a conta do banco pelo
   adaptador em src/lib/local/favoritos. O cartão e o modal usam a mesma
   chave, então o coração fica igual nos três lugares. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { Category, Product, Selecao } from '@/types/cardapio';
import { alternarFavorito, useFavoritos } from '@/lib/local/favoritos';
import { entradasDaCategoria, type Entrada } from '@/lib/menu';
import { travarRolagem } from '@/lib/rolagem';
import { ItemCard } from '@/components/product/ItemCard';
import { Coracao } from '@/components/favorites/Coracao';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const ANEL = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

interface FavoritosSheetProps {
  menu: Category[];
  onOpen: (product: Product, inicial: Selecao | null) => void;
  onClose: () => void;
  onCardapio: () => void;
  lojaNome?: string;
}

export function FavoritosSheet({ menu, onOpen, onClose, onCardapio, lojaNome = 'Pizzaria Chefe Paulista' }: FavoritosSheetProps) {
  const { itens, pronto } = useFavoritos();
  const [desfazer, setDesfazer] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const destravar = travarRolagem();
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onCloseRef.current(); };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      destravar();
      if (timerRef.current) clearTimeout(timerRef.current);
      anterior?.focus({ preventScroll: true });
    };
  }, []);

  const mapa = useMemo(() => {
    const m: Record<string, Entrada> = {};
    (menu || []).forEach((c) => entradasDaCategoria(c).forEach((e) => { m[e.id] = e; }));
    return m;
  }, [menu]);

  const lista = Object.keys(itens)
    .filter((k) => mapa[k])
    .sort((a, b) => (itens[b] || 0) - (itens[a] || 0))
    .map((k) => mapa[k]);

  const aoFavoritar = (chave: string, agoraFav: boolean) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (agoraFav) { setDesfazer(null); return; }
    setDesfazer(chave);
    timerRef.current = setTimeout(() => setDesfazer(null), 4000);
  };

  const desfazerRemocao = () => {
    if (!desfazer) return;
    alternarFavorito(desfazer, Date.now());
    if (timerRef.current) clearTimeout(timerRef.current);
    setDesfazer(null);
  };

  const abrir = (product: Product, inicial: Selecao | null) => {
    onClose();
    onOpen(product, inicial);
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.button type="button" aria-label="Fechar favoritos" onClick={onClose}
                     initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                     className="fixed inset-0 z-[36] hidden bg-black/60 backdrop-blur-[2px] lg:block" />
      <motion.div role="dialog" aria-modal="true" aria-label="Meus favoritos"
                  initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="fixed inset-0 z-[36] flex flex-col overflow-hidden bg-bg lg:left-auto lg:w-full lg:max-w-md lg:border-l lg:border-line lg:shadow-card">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-5 pb-4"
                style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top, 0px))' }}>
          <div className="min-w-0">
            <p className="font-cond text-xs uppercase tracking-[.2em] text-muted">{lojaNome}</p>
            <h1 className="mt-0.5 font-display text-2xl uppercase leading-tight tracking-wide text-ink">Meus favoritos</h1>
            {pronto && <p className="mt-0.5 text-xs text-muted">{lista.length} {lista.length === 1 ? 'item salvo' : 'itens salvos'} neste dispositivo</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar favoritos"
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-pill border border-line text-muted hover:text-ink ${ANEL}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-32 pt-5 lg:pb-10">
          {!pronto ? (
            <div className="grid grid-cols-2 gap-3" aria-hidden="true">
              {[0, 1, 2, 3].map((n) => <div key={n} className="h-56 animate-pulse rounded-[var(--r-lg)] border border-line bg-surface" />)}
            </div>
          ) : lista.length === 0 ? (
            <div className="mx-auto mt-10 max-w-xs text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-pill bg-accent/10 text-accent"><Coracao cheio={false} size={30} /></span>
              <h2 className="mt-4 text-lg font-bold text-ink">Você ainda não tem favoritos</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">Toque no coração de um item do cardápio para salvá-lo aqui. Os favoritos ficam guardados só neste dispositivo.</p>
              <button type="button" onClick={onCardapio}
                      className={`mt-5 w-full rounded-[14px] bg-accent px-4 py-3 font-display text-sm uppercase tracking-[.12em] text-bg ${ANEL}`}>
                Ver cardápio
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {lista.map((e) => <ItemCard key={e.id} entrada={e} onOpen={abrir} aoFavoritar={aoFavoritar} />)}
            </div>
          )}
        </div>

        <AnimatePresence>
          {desfazer && (
            <motion.div key="desfazer-favorito" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
                        role="status"
                        className="fixed inset-x-4 z-[37] mx-auto flex max-w-sm items-center justify-between gap-3 rounded-pill border border-line bg-surface2 py-2 pl-4 pr-2 shadow-card"
                        style={{ bottom: 'calc(6.5rem + env(safe-area-inset-bottom, 0px))' }}>
              <span className="text-sm text-ink">Removido dos favoritos</span>
              <button type="button" onClick={desfazerRemocao}
                      className={`rounded-pill bg-accent px-3.5 py-1.5 font-cond text-xs uppercase tracking-widest text-bg ${ANEL}`}>
                Desfazer
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </MotionConfig>
  );
}
