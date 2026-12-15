'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { Loja, Bairro, Cupom, Category, Product, Selecao } from '@/types/cardapio';
import { BarraProgresso } from '@/components/layout/BarraProgresso';
import { Header } from '@/components/layout/Header';
import { BottomNav, type AbaNav } from '@/components/layout/BottomNav';
import { CartDrawer, type GatilhoCarrinho } from '@/components/cart/CartDrawer';
import { useCart } from '@/components/cart/CartProvider';
import { ProfileSheet } from '@/components/profile/ProfileSheet';
import { FavoritosSheet } from '@/components/profile/FavoritosSheet';
import { useProdutoModal } from '@/components/product/ProdutoModalProvider';
import { linhasDoPedidoLocal } from '@/lib/local/repor';
import type { PedidoLocal } from '@/lib/local/perfil';
import { lerRetornoDoPagamento, limparParametrosDeRetorno, type RetornoPagamento } from '@/lib/checkoutRetorno';
import { brl } from '@/lib/format';

const MOLA_MACIA = { type: 'spring', stiffness: 220, damping: 28 } as const;

interface PageClientProps {
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
  menu: Category[];
  /** Conteúdo da página (Hero, cardápio e A loja), renderizado dentro do provedor do modal. */
  children?: ReactNode;
}

export function PageClient({ loja, bairros, cupons, menu, children }: PageClientProps) {
  const [cartOpen, setCartOpen] = useState(false);
  /* DES-41a: qual gatilho abriu a gaveta. Guarda o tipo, não o elemento: a barra flutuante sai do DOM enquanto a gaveta está aberta. */
  const gatilhoCarrinho = useRef<GatilhoCarrinho>('cabecalho');
  /* DES-41b: a gaveta foi aberta pelo teclado? Um clique com `detail === 0` vem de Enter ou Espaço (mouse e toque dão 1 ou mais). */
  const abertaPeloTeclado = useRef(false);
  /* Perfil e favoritos locais por dispositivo (Onda 1, D2): folhas próprias no lugar do "Em breve". */
  const [perfilOpen, setPerfilOpen] = useState(false);
  const [favOpen, setFavOpen] = useState(false);
  const [abaRolagem, setAbaRolagem] = useState<AbaNav>('inicio');
  const [aviso, setAviso] = useState('');
  const avisoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* Retorno do Mercado Pago (Onda 2, decisão aprovada): chega na URL da home
     e abre a gaveta do carrinho como folha de resultado, sem rota dedicada. */
  const [retornoPagamento, setRetornoPagamento] = useState<RetornoPagamento | null>(null);
  const reduzido = useReducedMotion() === true;
  const { carrinho, adicionar } = useCart();
  const { abrir } = useProdutoModal();
  const count = carrinho.reduce((s, l) => s + l.qty, 0);

  useEffect(() => () => { if (avisoTimer.current) clearTimeout(avisoTimer.current); }, []);

  /* Lê os parâmetros de retorno uma única vez e tira eles da barra de endereço
     (F5 depois do retorno abre a home limpa, sem reexibir o resultado). */
  useEffect(() => {
    const lido = lerRetornoDoPagamento(window.location.search);
    if (!lido) return;
    limparParametrosDeRetorno();
    setRetornoPagamento(lido);
    setCartOpen(true);
  }, []);

  const avisar = (texto: string) => {
    setAviso(texto);
    if (avisoTimer.current) clearTimeout(avisoTimer.current);
    avisoTimer.current = setTimeout(() => setAviso(''), 4500);
  };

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

  const abrirCarrinho = (gatilho: GatilhoCarrinho, peloTeclado: boolean) => {
    setPerfilOpen(false);
    setFavOpen(false);
    gatilhoCarrinho.current = gatilho;
    abertaPeloTeclado.current = peloTeclado;
    setCartOpen(true);
  };

  const irParaCardapio = () => {
    setFavOpen(false);
    setPerfilOpen(false);
    const el = document.getElementById('cardapio');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const abrirDoFavorito = (product: Product, inicial: Selecao | null) => {
    setFavOpen(false);
    abrir(product, inicial);
  };

  /* "Pedir de novo": repõe os itens no carrinho com os preços atuais do cardápio. */
  const repetirPedido = (pedido: PedidoLocal) => {
    const { linhas, ignorados } = linhasDoPedidoLocal(pedido, menu);
    linhas.forEach((l) => adicionar(l));
    if (linhas.length > 0) {
      setPerfilOpen(false);
      abrirCarrinho('cabecalho', false);
      if (ignorados > 0) avisar(`${ignorados} ${ignorados === 1 ? 'item saiu' : 'itens saíram'} do cardápio e não foram adicionados.`);
    } else {
      avisar('Os itens desse pedido não estão disponíveis no cardápio agora.');
    }
  };

  return (
    <>
      <BarraProgresso />{/* v5 linha 6837: antes do cabeçalho. */}
      <Header loja={loja} onCart={(e) => abrirCarrinho('cabecalho', e.detail === 0)} onPerfil={() => { setCartOpen(false); setFavOpen(false); setPerfilOpen(true); }} />
      <AnimatePresence>
        {perfilOpen && (
          <ProfileSheet key="perfil" onClose={() => setPerfilOpen(false)} onRepetir={repetirPedido}
                        onCardapio={irParaCardapio} lojaNome={loja.nome} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {favOpen && (
          <FavoritosSheet key="favoritos" menu={menu} onOpen={abrirDoFavorito}
                          onClose={() => setFavOpen(false)} onCardapio={irParaCardapio} lojaNome={loja.nome} />
        )}
      </AnimatePresence>
      {/* Barra do carrinho no celular, acima da barra inferior (v5 linhas 6858–6869). */}
      <AnimatePresence>
        {count > 0 && !cartOpen && (
          <motion.button key="carrinho-flutuante" type="button" data-gatilho-carrinho="flutuante"
                  onClick={(e) => abrirCarrinho('flutuante', e.detail === 0)}
                  initial={reduzido ? false : { y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduzido ? undefined : { y: 90, opacity: 0 }}
                  whileTap={reduzido ? undefined : { scale: 0.97 }} transition={MOLA_MACIA}
                  className="fixed inset-x-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-pill bg-accent px-5 py-3.5 font-display text-sm uppercase tracking-[.1em] text-bg shadow-card lg:hidden"
                  style={{ bottom: 'calc(6.25rem + env(safe-area-inset-bottom, 0px))' }}>
            <span>{count} {count === 1 ? 'item' : 'itens'}</span>
            <span className="tabular-nums">{brl(carrinho.reduce((s, l) => s + l.unitPrice * l.qty, 0))}</span>
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {aviso && (
          <motion.div key="aviso-repetir" role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      transition={reduzido ? { duration: 0 } : undefined}
                      className="fixed inset-x-4 bottom-28 z-[60] mx-auto max-w-sm rounded-pill border border-line bg-surface2 px-4 py-2.5 text-center text-sm text-ink shadow-card">
            {aviso}
          </motion.div>
        )}
      </AnimatePresence>
      <BottomNav aba={abaAtual} onPick={escolherAba} />
      {children}
      <CartDrawer open={cartOpen} onClose={() => { setCartOpen(false); setRetornoPagamento(null); }}
                  retorno={retornoPagamento} aoConsumirRetorno={() => setRetornoPagamento(null)}
                  gatilhoRef={gatilhoCarrinho} tecladoRef={abertaPeloTeclado} loja={loja} bairros={bairros} cupons={cupons} menu={menu} />
    </>
  );
}
