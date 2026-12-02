'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { Loja, Bairro, Cupom, Category } from '@/types/cardapio';
import { BarraProgresso } from '@/components/layout/BarraProgresso';
import { Header } from '@/components/layout/Header';
import { EmBreveSheet } from '@/components/layout/EmBreveSheet';
import { BottomNav, type AbaNav } from '@/components/layout/BottomNav';
import { CartDrawer, type GatilhoCarrinho } from '@/components/cart/CartDrawer';
import { useCart } from '@/components/cart/CartProvider';
import { brl } from '@/lib/format';

const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;

interface PageClientProps {
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
  menu: Category[];
}

export function PageClient({ loja, bairros, cupons, menu }: PageClientProps) {
  const [cartOpen, setCartOpen] = useState(false);
  /* DES-41a: qual gatilho abriu a gaveta. Guarda o tipo, não o elemento: a barra flutuante sai do DOM enquanto a gaveta está aberta. */
  const gatilhoCarrinho = useRef<GatilhoCarrinho>('cabecalho');
  /* DES-41b: a gaveta foi aberta pelo teclado? Um clique com `detail === 0` vem de Enter ou Espaço (mouse e toque dão 1 ou mais). */
  const abertaPeloTeclado = useRef(false);
  /* TODO(P4): perfil e favoritos da v5 (ProfileSheet, FavoritosSheet). Até lá, o placeholder "Em breve". */
  const [perfilOpen, setPerfilOpen] = useState(false);
  const [favOpen, setFavOpen] = useState(false);
  const [abaRolagem, setAbaRolagem] = useState<AbaNav>('inicio');
  const reduzido = useReducedMotion() === true;
  const { carrinho } = useCart();
  const count = carrinho.reduce((s, l) => s + l.qty, 0);

  /* Qual aba da barra inferior acompanha a rolagem: Início até o cardápio chegar na metade da tela (v5 linhas 6664–6673). */
  useEffect(() => {
    const f = () => {
      const el = document.getElementById('cardapio');
      setAbaRolagem(el && el.getBoundingClientRect().top < window.innerHeight * 0.55 ? 'cardapio' : 'inicio');
    };
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);

  /* v5 linhas 6771–6783. */
  const abaAtual: AbaNav = perfilOpen ? 'perfil' : favOpen ? 'favoritos' : abaRolagem;
  const escolherAba = (id: AbaNav) => {
    if (id === 'perfil') { setCartOpen(false); setFavOpen(false); setPerfilOpen((v) => !v); return; }
    if (id === 'favoritos') { setCartOpen(false); setPerfilOpen(false); setFavOpen((v) => !v); return; }
    const estavaPreso = perfilOpen || cartOpen || favOpen;
    setPerfilOpen(false); setFavOpen(false);
    setCartOpen(false);
    const rolar = () => {
      if (id === 'inicio') window.scrollTo({ top: 0, behavior: 'smooth' });
      else { const el = document.getElementById('cardapio'); if (el) el.scrollIntoView({ behavior: 'smooth' }); }
    };
    if (estavaPreso) setTimeout(rolar, 90); else rolar();   /* espera a rolagem destravar */
  };

  return (
    <>
      <BarraProgresso />{/* v5 linha 6837: antes do cabeçalho. */}
      <Header loja={loja} onCart={(e) => { gatilhoCarrinho.current = 'cabecalho'; abertaPeloTeclado.current = e.detail === 0; setCartOpen(true); }} onPerfil={() => { setCartOpen(false); setFavOpen(false); setPerfilOpen(true); }} />
      {perfilOpen && <EmBreveSheet titulo="Meu perfil" onClose={() => setPerfilOpen(false)} />}
      {favOpen && <EmBreveSheet titulo="Favoritos" onClose={() => setFavOpen(false)} />}
      {/* Barra do carrinho no celular, acima da barra inferior (v5 linhas 6858–6869). */}
      <AnimatePresence>
        {count > 0 && !cartOpen && (
          <motion.button key="carrinho-flutuante" type="button" data-gatilho-carrinho="flutuante"
                  onClick={(e) => { gatilhoCarrinho.current = 'flutuante'; abertaPeloTeclado.current = e.detail === 0; setCartOpen(true); }}
                  initial={reduzido ? false : { y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduzido ? undefined : { y: 90, opacity: 0 }}
                  whileTap={reduzido ? undefined : { scale: 0.97 }} transition={MOLA_MACIA}
                  className="fixed inset-x-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-pill bg-accent px-5 py-3.5 font-display text-sm uppercase tracking-[.1em] text-bg shadow-card lg:hidden"
                  style={{ bottom: 'calc(6.25rem + env(safe-area-inset-bottom, 0px))' }}>
            <span>{count} {count === 1 ? 'item' : 'itens'}</span>
            <span className="tabular-nums">{brl(carrinho.reduce((s, l) => s + l.unitPrice * l.qty, 0))}</span>
          </motion.button>
        )}
      </AnimatePresence>
      <BottomNav aba={abaAtual} onPick={escolherAba} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} gatilhoRef={gatilhoCarrinho} tecladoRef={abertaPeloTeclado} loja={loja} bairros={bairros} cupons={cupons} menu={menu} />
    </>
  );
}
