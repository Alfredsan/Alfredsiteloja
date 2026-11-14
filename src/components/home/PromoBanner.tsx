'use client';

/* Faixa do cupom de primeiro pedido — porte da v5 nova (linhas 5237-5337). As cores da v5 estão em classes .promo-* do
   globals.css (ADR-021).
   Mudanças vindas da v5 (decisões do Alfredo em 13/11):
   - O botão agora é "Toque para copiar" (copia o código do cupom). O "Aplicar", pedido em 04/10, saiu: a v5 nova não o tem.
   - TODO: as imagens de enfeite (etiqueta, caixa, megafone e a garrafa em pé) não existem na pasta de origem; ficam
     de fora até alguém conseguir os arquivos (card no Kanban). Na referência local elas também não aparecem.
   - TODO(P4): a linha "Conectado ao Google: você tem a chance de ganhar cupons de desconto" (com o LogoGoogle) fica de
     fora até a conta entrar na P4.
   Movimento reduzido: <MotionConfig reducedMotion="user"> na seção, como a v5 faz na raiz (as pizzas e o logotipo
   que flutuavam ficam parados). */
import { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { Cupom, Loja } from '@/types/cardapio';
import { fotoUrl, FOLHA_MONTAGEM } from '@/lib/fotos';
import { Pizza } from '@/components/ui/Arte';
import { EASE, MOLA } from '@/components/ui/movimento';

const pizzaFundoBanner = { backgroundImage: `url("${fotoUrl(FOLHA_MONTAGEM)}")`, backgroundSize: '1600% 1200%', backgroundPosition: '100% 100%', backgroundRepeat: 'no-repeat' };

export function PromoBanner({ cupons, cfg }: { cupons: Cupom[]; cfg: Loja }) {
  const [copiado, setCopiado] = useState(false);
  const c = cupons.find((x) => x.ativo !== false);
  if (!c) return null;

  const copiar = async () => {
    try { await navigator.clipboard.writeText(c.codigo); setCopiado(true); setTimeout(() => setCopiado(false), 1800); }
    catch { /* sem área de transferência: o código continua à vista */ }
  };

  return (
    <MotionConfig reducedMotion="user">
      <section id="promocoes" className="mx-auto max-w-6xl px-4 pb-14 md:pb-20">
        <div className="promo-faixa relative isolate overflow-hidden rounded-3xl">
          {/* Pizzas ao fundo (mesmo padrão e opacidade do cartão), surgindo devagar nos cantos */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            {/* Mobile: uma de cada lado, no meio. Desktop: base à esquerda (sob o logotipo) e centro vazio ao lado do texto. */}
            <div className="absolute -left-8 top-1/2 -mt-[4.5rem] h-36 w-36 sm:-mt-[5.5rem] sm:h-44 sm:w-44 md:bottom-1.5 md:left-[4%] md:top-auto md:mt-0">
              <motion.div initial={{ opacity: 0, x: -30, y: 30, scale: 0.9, rotate: -25 }} whileInView={{ opacity: 0.6, x: 0, y: 0, scale: 1, rotate: -15 }}
                          viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE, delay: 0.3 }}
                          className="promo-pizza h-full w-full" style={pizzaFundoBanner} />
            </div>
            <div className="absolute -right-8 top-1/2 -mt-[4.5rem] h-36 w-36 sm:-mt-[5.5rem] sm:h-44 sm:w-44 md:right-[19rem] md:top-0 md:mt-0">
              <motion.div initial={{ opacity: 0, x: 30, y: 30, scale: 0.9, rotate: 35 }} whileInView={{ opacity: 0.6, x: 0, y: 0, scale: 1, rotate: 20 }}
                          viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE, delay: 0.5 }}
                          className="promo-pizza h-full w-full" style={pizzaFundoBanner} />
            </div>
          </div>

          {/* TODO: ícones decorativos da frente (etiqueta, caixa e megafone) e a garrafa em pé: imagens que não existem
              na pasta de origem (card no Kanban). */}

          <div className="relative z-10 grid items-center gap-5 p-6 pb-24 sm:p-8 sm:pb-28 md:grid-cols-[auto_1fr_auto] md:gap-10 md:px-10 md:pb-14">
            <motion.div className="mx-auto shrink-0 md:mx-0"
                        animate={{ y: [0, -10, 0], rotate: [0, -3, 0] }}
                        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
              {cfg && cfg.logoId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fotoUrl(cfg.logoId)} alt={cfg.nome || ''}
                     className="promo-logo h-32 w-32 object-contain sm:h-40 sm:w-40" />
              ) : (
                <Pizza variant="pizza-classic" size={140} />
              )}
            </motion.div>
            <div className="min-w-0 text-center md:text-left">
              <p className="promo-texto font-cond text-[13px] font-semibold uppercase tracking-wide">Primeiro pedido</p>
              <p className="promo-rotulo mt-1.5 font-display text-3xl uppercase leading-[.95] tracking-wide md:text-5xl">
                {c.rotulo}
              </p>
              <p className="promo-texto mx-auto mt-3 max-w-md font-cond text-[13px] font-semibold uppercase leading-tight tracking-wide md:mx-0">
                Use no carrinho, antes de enviar o pedido.
              </p>
            </div>
            <motion.button type="button" onClick={copiar} whileHover={{ rotate: -2, scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={MOLA}
                           aria-label={`Copiar o cupom ${c.codigo}`}
                           className="ticket promo-ticket mx-auto shrink-0 px-9 py-5 text-center md:mx-0">
              <span className="block font-cond text-[11px] font-semibold uppercase tracking-[.2em] opacity-80">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={copiado ? 's' : 'n'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                               transition={{ duration: 0.18 }} className="block">
                    {copiado ? 'Copiado ✓' : 'Toque para copiar'}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className="promo-ticket-linha mt-1 block border-t border-dashed pt-1 font-display text-3xl uppercase tracking-widest text-hot2">{c.codigo}</span>
            </motion.button>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
