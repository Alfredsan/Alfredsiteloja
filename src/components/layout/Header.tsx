'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
import type { Loja } from '@/types/cardapio';
import { statusLoja } from '@/lib/hours';
import { Marca } from '@/components/ui/Marca';
import { fotoUrl } from '@/lib/fotos';
import { useCart } from '@/components/cart/CartProvider';

const NAV = [
  { id: 'inicio', label: 'Início' },
  { id: 'destaques', label: 'Destaques' },
  { id: 'cardapio', label: 'Cardápio' },
  { id: 'promocoes', label: 'Promoções' },
  { id: 'loja', label: 'A loja' },
];

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

interface HeaderProps {
  loja: Loja;
  /** Recebe o clique: `detail === 0` é Enter ou Espaço (DES-41b). */
  onCart: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Botão de conta (v5 linha 1277). Até a P4 abre o placeholder "Em breve". */
  onPerfil: () => void;
}

/* Porte da v5 nova (linhas 1175–1308): cartão flutuante (.cab-barra) em vez da faixa
   que ficava sólida ao rolar, e o botão de conta. Movimento reduzido como antes. */
export function Header({ loja, onCart, onPerfil }: HeaderProps) {
  const [active, setActive] = useState('inicio');
  const [status, setStatus] = useState<{ aberta: boolean; texto: string } | null>(null);
  const [montado, setMontado] = useState(false);
  const travaRef = useRef(0);
  const reduzido = useReducedMotion();
  const animar = montado && !reduzido;
  const parado = montado && reduzido === true;
  const { carrinho } = useCart();

  const count = carrinho.reduce((s, l) => s + l.qty, 0);

  useLayoutEffect(() => setMontado(true), []);

  useEffect(() => {
    const atualizar = () => setStatus(statusLoja(loja, new Date()));
    atualizar();
    const interval = setInterval(atualizar, 60000);
    return () => clearInterval(interval);
  }, [loja]);

  useEffect(() => {
    const onScroll = () => {
      if (Date.now() < travaRef.current) return;
      let atual = 'inicio';
      let melhor = -Infinity;
      NAV.forEach((n) => {
        const el = document.getElementById(n.id);
        const topo = el ? el.getBoundingClientRect().top : Infinity;
        if (topo <= 140 && topo > melhor) { melhor = topo; atual = n.id; }
      });
      setActive(atual);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (id: string) => {
    setActive(id);
    travaRef.current = Date.now() + 900;
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const classe = 'pointer-events-none sticky z-30 px-4 pt-3';

  const conteudo = (
    <>
      <div className="cab-barra pointer-events-auto mx-auto flex max-w-6xl items-center gap-4 rounded-[22px] border border-line bg-surface px-4 py-2"
           style={{ filter: 'drop-shadow(0 10px 16px rgb(var(--c-shadow) / .22)) drop-shadow(0 4px 6px rgb(var(--c-shadow) / .1))' }}>
        <a href="#inicio" onClick={(e) => { e.preventDefault(); go('inicio'); }} className="shrink-0 leading-none">
          {loja.logoId ? (
            <motion.img src={fotoUrl(loja.logoId)} alt={loja.nome} className="h-11 w-auto sm:h-12"
                        whileHover={animar ? { rotate: -4, scale: 1.05 } : undefined} transition={MOLA} />
          ) : (
            <Marca nome={loja.nome} />
          )}
        </a>

        <nav aria-label="Seções" className="rail mx-auto hidden overflow-x-auto lg:block">
          <LayoutGroup id="nav">
            <ul className="flex items-center gap-1 rounded-pill border border-line bg-surface/70 p-1 backdrop-blur">
              {NAV.map((n) => (
                <li key={n.id} className="relative">
                  {active === n.id && (
                    <motion.span layoutId="nav-pilula" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                                 className="absolute inset-0 rounded-pill bg-accent" />
                  )}
                  <button type="button" onClick={() => go(n.id)}
                          aria-current={active === n.id ? 'true' : undefined}
                          className={`relative rounded-pill px-4 py-1.5 font-cond text-sm uppercase tracking-wider transition-colors ${
                            active === n.id ? 'text-bg' : 'text-muted hover:text-ink'}`}>
                    {n.label}
                  </button>
                </li>
              ))}
            </ul>
          </LayoutGroup>
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          {status && (
            <span className={`hidden items-center gap-1.5 rounded-pill border px-3 py-1.5 font-cond text-xs uppercase tracking-widest sm:inline-flex ${
              status.aberta ? 'border-ok/40 text-ok' : 'border-closed/40 text-closed'}`}>
              <span className="relative flex h-1.5 w-1.5">
                {status.aberta && !parado && <span className="absolute inset-0 animate-ping rounded-pill bg-ok opacity-70" />}
                <span className={`relative h-1.5 w-1.5 rounded-pill ${status.aberta ? 'bg-ok' : 'bg-closed'}`} />
              </span>
              {status.aberta ? 'Aberta' : 'Fechada'}
            </span>
          )}

          <button type="button" onClick={onPerfil} aria-label="Abrir meu perfil"
                  className="hidden h-11 w-11 place-items-center rounded-pill border border-line bg-surface text-ink hover:border-accent lg:grid">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8.2" r="3.7" /><path d="M4.8 20c.6-3.6 3.5-5.8 7.2-5.8s6.6 2.2 7.2 5.8" />
            </svg>
          </button>

          <motion.button type="button" onClick={onCart} tabIndex={0} data-gatilho-carrinho="cabecalho"
                  whileHover={animar ? { scale: 1.06 } : undefined}
                  whileTap={animar ? { scale: 0.92 } : undefined}
                  transition={MOLA}
                  className="relative grid h-11 w-11 place-items-center rounded-pill border border-line bg-surface text-ink hover:border-accent"
                  aria-label={`Abrir carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 5h2l2 11h9l2-8H7" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="10" cy="20" r="1.4" fill="currentColor" stroke="none" />
              <circle cx="17" cy="20" r="1.4" fill="currentColor" stroke="none" />
            </svg>
            <AnimatePresence>
              {count > 0 && (
                <motion.span key={count} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.3, opacity: 0 }}
                             transition={parado ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 16 }}
                             className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-pill bg-accent px-1 text-[11px] font-bold tabular-nums text-bg">
                  {count}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </>
  );

  return animar ? (
    <motion.header initial={{ y: -24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: EASE }}
                   className={classe} style={{ top: 'env(safe-area-inset-top, 0px)' }}>
      {conteudo}
    </motion.header>
  ) : (
    <header className={classe} style={{ top: 'env(safe-area-inset-top, 0px)' }}>
      {conteudo}
    </header>
  );
}
