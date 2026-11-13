'use client';

/* Topo da página — porte da v5 nova (linhas 1383–1498): fundo .hero-chama, nome palavra por
   palavra com o "Chefe Paulista" em .texto-brilho, paralaxe leve, selo de entrega, barra de
   serviços e a fita. As cores escritas à mão da v5 ficam em classes do globals.css (ADR-021).
   Movimento reduzido: sem paralaxe, sem entrada e sem o balanço do selo; a montagem da pizza
   continua (ADR-017). Os valores iniciais (initial) são os mesmos no servidor e no navegador:
   só a transição muda (duração 0), para a hidratação não divergir. */
import { useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import type { Bairro, Loja } from '@/types/cardapio';
import { Pizza } from '@/components/ui/Arte';
import { Revela } from '@/components/ui/Revela';
import { Icone } from '@/components/cart/Icone';
import { useStatusLoja } from '@/components/useStatusLoja';
import { MontagemPizza } from './MontagemPizza';
import { Fita } from './Fita';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

const grade = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
const subir = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE } },
};
const subirParado = { hidden: subir.hidden, show: { ...subir.show, transition: { duration: 0 } } };
const IMEDIATO = { duration: 0 };

export function Hero({ cfg }: { cfg: Loja; bairros: Bairro[] }) {
  const { status } = useStatusLoja(cfg);
  const reduzido = useReducedMotion() === true;
  /* Se a folha de quadros não carregar, o topo volta para a ilustração desenhada. */
  const [semFolha, setSemFolha] = useState(false);
  /* "Pizzaria Chefe Paulista" -> PIZZARIA em cima, CHEFE PAULISTA em dourado */
  const palavras = String(cfg.nome || '').trim().split(/\s+/);
  const nomeTopo = palavras.length > 1 ? palavras[0] : (cfg.nome || '');
  const nomeBase = palavras.length > 1 ? palavras.slice(1).join(' ') : '';

  /* Paralaxe leve: a pizza desce mais devagar que a página. */
  const { scrollY } = useScroll();
  const yPizza = useTransform(scrollY, [0, 700], reduzido ? [0, 0] : [0, 90]);
  const yBrilho = useTransform(scrollY, [0, 700], reduzido ? [0, 0] : [0, -60]);

  const entra = (atraso: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: reduzido ? IMEDIATO : { duration: 0.7, ease: EASE, delay: atraso },
  });

  const verCardapio = () => {
    const el = document.getElementById('cardapio');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section id="inicio" className="hero-chama relative -mt-[74px] overflow-hidden pt-[74px]">
      <motion.div aria-hidden="true" style={{ y: yBrilho }} className="ember-field pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="pontilhado hero-pontilhado-mascara pointer-events-none absolute inset-0" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-8 md:grid-cols-[1.05fr_.95fr] md:pb-16 md:pt-12">
        <div>
          <h1 className="font-display text-[clamp(2.6rem,9vw,5.25rem)] uppercase leading-[.9] tracking-tight text-onhot"
              style={{ textWrap: 'balance' }}>
            <Revela texto={nomeTopo} atraso={0.15} />
            {nomeBase && <Revela texto={nomeBase} atraso={0.3} classePalavra="texto-brilho" />}
          </h1>

          {cfg.tagline && (
            <motion.p {...entra(0.55)} className="hero-sombra-texto mt-5 max-w-md text-base font-medium leading-relaxed text-onhot">
              {cfg.tagline}
            </motion.p>
          )}

          <motion.div {...entra(0.65)} className="mt-7 flex flex-wrap items-center gap-3">
            <motion.button type="button" onClick={verCardapio}
                    whileHover={{ scale: reduzido ? 1 : 1.04 }} whileTap={{ scale: reduzido ? 1 : 0.96 }} transition={MOLA}
                    className="hero-sombra-botao group inline-flex items-center gap-3 rounded-pill bg-surface py-3.5 pl-7 pr-3 font-display text-sm uppercase tracking-[.12em] text-hot2">
              Fazer meu pedido
              <span className="grid h-8 w-8 place-items-center rounded-pill bg-accent text-bg transition-transform duration-300 group-hover:translate-x-1">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </motion.button>
            {/* Status só existe no navegador; antes disso o espaço fica reservado, sem texto. */}
            <div className={`flex items-center gap-2.5 rounded-pill border bg-surface/60 px-4 py-3 backdrop-blur ${
              !status ? 'border-line' : status.aberta ? 'border-ok/40' : 'border-closed/40'}`}>
              <span className="relative flex h-2 w-2 shrink-0">
                {status?.aberta && !reduzido && <span className="absolute inset-0 animate-ping rounded-pill bg-ok opacity-70" />}
                <span className={`relative h-2 w-2 rounded-pill ${!status ? 'bg-line' : status.aberta ? 'bg-ok' : 'bg-closed'}`} />
              </span>
              <span className="min-w-[8rem] font-cond text-sm uppercase tracking-wider text-ink">{status ? status.texto : ' '}</span>
            </div>
          </motion.div>

        </div>

        <motion.div style={{ y: yPizza }}
                    initial={{ opacity: 0, scale: 0.85, rotate: -8 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    transition={reduzido ? IMEDIATO : { duration: 1.1, ease: EASE, delay: 0.2 }}
                    className="relative mx-auto flex max-w-sm items-center justify-center md:max-w-none">
          {semFolha ? (
            <div className="relative">
              <div className="absolute inset-0 -z-10 rounded-pill bg-hot2/25 blur-3xl" aria-hidden="true" />
              <Pizza variant="pizza-supreme" size={340} />
            </div>
          ) : (
            <MontagemPizza aoFalhar={() => setSemFolha(true)} />
          )}

          {/* Selo de entrega: o único que fica em volta da pizza */}
          <motion.div aria-hidden="true"
                      initial={{ opacity: 0, x: 20 }}
                      animate={reduzido ? { opacity: 1, x: 0 } : { opacity: 1, x: 0, y: [0, 8, 0] }}
                      transition={reduzido ? IMEDIATO : { opacity: { delay: 1.2 }, x: { delay: 1.2, duration: 0.6 }, y: { duration: 4.6, repeat: Infinity, ease: 'easeInOut' } }}
                      className="absolute bottom-14 right-0 flex items-center gap-2 rounded-pill border border-line bg-bg/85 px-3 py-2 shadow-card backdrop-blur sm:-right-2">
            <span className="grid h-7 w-7 place-items-center rounded-pill bg-accent text-bg"><Icone nome="moto" size={15} /></span>
            <span className="font-cond text-xs uppercase leading-tight tracking-wider text-ink">Na sua porta<br /><span className="text-muted">{cfg.entregaMin}–{cfg.entregaMax} min</span></span>
          </motion.div>
        </motion.div>
      </div>

      {/* Os 4 destaques ficam logo abaixo do topo; a fita fecha a seção. */}
      <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-2 md:pb-14">
        {/* Barra única de serviços: três ícones lado a lado, só o essencial. */}
        <motion.ul variants={grade} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}
                   aria-label="Como pedir"
                   className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-[var(--r-md)] border border-line bg-surface">
          {[
            ['loja', 'Retirada', 'no balcão'],
            ['moto', 'Delivery', 'na sua porta'],
            ['cartao', 'PIX e cartão', 'ou dinheiro'],
          ].map(([ic, t, s]) => (
            <motion.li key={t} variants={reduzido ? subirParado : subir}
                       className="group flex flex-col items-center justify-center gap-1.5 px-2 py-3.5 text-center sm:flex-row sm:gap-3 sm:px-5 sm:py-4 sm:text-left">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent transition-transform duration-300 group-hover:scale-110">
                <Icone nome={ic} size={20} />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-[13px] uppercase leading-tight tracking-wide text-ink sm:text-sm">{t}</span>
                <span className="block text-[11px] leading-tight text-muted">{s}</span>
              </span>
            </motion.li>
          ))}
        </motion.ul>
      </div>

      <Fita itens={['Forno a lenha', 'Meio a meio', 'Massa aberta na hora', 'Pedido pelo WhatsApp', cfg.cidades || 'Delivery']} />
    </section>
  );
}
