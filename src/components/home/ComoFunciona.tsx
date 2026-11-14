'use client';

/* Três passos do pedido — porte da v5 nova (linhas 5090-5235): o funil inteiro numa olhada.
   ROLAGEM PRESA (sticky): a seção tem ~220vh de altura e o quadro fica travado na tela enquanto a pessoa rola. Nesse
   trecho, a linha tracejada se desenha do 1º ao 3º ícone (stroke-dashoffset ligado à rolagem) e cada passo acende
   quando a linha chega nele.

   Movimento reduzido (decisão do Alfredo em 13/11):
   - A altura (220vh → auto) e o sticky trocam por CSS (motion-reduce:), sem useReducedMotion no render: a v5 trocava
     o style no render, o que no servidor (valor null) e no navegador (true) daria HTML diferente na hidratação.
   - O trecho em JS que mostra a linha completa (aplicar(1)) roda só em efeito e não troca o DOM no render.
   - As animações do Framer (onda, salto do número, aviso) seguem <MotionConfig reducedMotion="user">, como a v5 faz
     na raiz.
   - O ponto animate-ping do aviso do passo atual fica escondido (divergência aceita no CLAUDE.md).

   TODO(P3): o texto do passo 2 ("Digite o CEP… A taxa aparece na hora") é o da v5, mas o fluxo por CEP só chega na
   P3. Hoje o checkout ainda pede o bairro. Não publicar em produção antes da P3 (card no Kanban). */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useScroll, useSpring, useTransform } from 'framer-motion';
import type { Loja } from '@/types/cardapio';
import { Icone } from '@/components/cart/Icone';
import { TituloSecao } from '@/components/ui/TituloSecao';

const N = 3;   // número de passos

export function ComoFunciona({ cfg }: { cfg: Loja }) {
  const passos: [string, string, string, string][] = [
    ['pizza', 'Escolha os sabores', 'Até 2 sabores por pizza, meio a meio.', 'Meio a meio ✓'],
    ['pino', 'Informe a entrega', `Digite o CEP${cfg.atendeRetirada ? ' ou retire no balcão' : ''}. A taxa aparece na hora.`, 'Taxa calculada ✓'],
    ['zap', 'Envie no WhatsApp', 'O pedido segue pronto, com total e pagamento.', 'Pedido enviado ✓'],
  ];

  const palcoRef = useRef<HTMLElement>(null);   // trecho alto que dá o "tempo" da rolagem
  const olRef = useRef<HTMLOListElement>(null);
  const iconesRef = useRef<(HTMLDivElement | null)[]>([]);
  const linhaRef = useRef<SVGLineElement>(null);

  /* Progresso: 0 quando o quadro gruda no topo, 1 quando vai soltar.
     (Equivalente em JS ao animation-timeline: scroll(), com suporte em todo navegador.) */
  const { scrollYProgress } = useScroll({ target: palcoRef, offset: ['start start', 'end end'] });
  const suave = useSpring(scrollYProgress, { stiffness: 110, damping: 26, restDelta: 0.001 });
  const desenho = useTransform(suave || scrollYProgress, [0.06, 0.82], [0, 1]);

  /* Geometria da linha: do centro do 1º ícone ao centro do último, medida no layout real — vertical no celular,
     horizontal no computador. */
  const [geo, setGeo] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  useEffect(() => {
    const ol = olRef.current;
    if (!ol) return;
    const centro = (el: HTMLElement) => {
      let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
      let n: HTMLElement | null = el;
      while (n && n !== ol) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
      return { x, y };
    };
    const medir = () => {
      const a = iconesRef.current[0], b = iconesRef.current[N - 1];
      if (!a || !b) return;
      const p1 = centro(a), p2 = centro(b);
      setGeo({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    };
    medir();
    if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', medir); return () => window.removeEventListener('resize', medir); }
    const obs = new ResizeObserver(medir);
    obs.observe(ol);
    return () => obs.disconnect();
  }, []);

  /* Quantos passos a linha já alcançou — muda só quando cruza um ícone. Com movimento reduzido a linha aparece
     completa (aplicar(1)). A preferência é lida aqui, no efeito, e não no render (ver o topo do arquivo). */
  const [alcancados, setAlcancados] = useState(0);
  useEffect(() => {
    const aplicar = (v: number) => {
      if (linhaRef.current) linhaRef.current.style.strokeDashoffset = String(1 - v);
      let n = 0;
      for (let i = 0; i < N; i++) if (i === 0 ? v > 0.001 : v >= i / (N - 1) - 0.015) n++;
      setAlcancados((x) => (x === n ? x : n));
    };
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let desligar: (() => void) | undefined;
    const ligar = () => {
      desligar?.();
      desligar = undefined;
      if (mq.matches || !desenho || !desenho.on) { aplicar(1); return; }
      aplicar(desenho.get());
      desligar = desenho.on('change', aplicar);
    };
    ligar();
    mq.addEventListener('change', ligar);
    return () => { mq.removeEventListener('change', ligar); desligar?.(); };
  }, [desenho, geo]);

  return (
    <MotionConfig reducedMotion="user">
      <section id="como" ref={palcoRef} className="relative mx-auto h-[220vh] max-w-6xl px-4 pb-14 motion-reduce:h-auto md:pb-20">
        <div className="sticky top-[calc(env(safe-area-inset-top,0px)_+_80px)] flex min-h-[calc(100svh_-_96px)] flex-col justify-center motion-reduce:static motion-reduce:block motion-reduce:min-h-0">
          <div className="relative overflow-hidden rounded-[var(--r-lg)] border border-line bg-surface p-6 sm:p-10 lg:p-14">
            <div aria-hidden="true" className="pontilhado pointer-events-none absolute inset-0 opacity-60" />
            <TituloSecao eyebrow="Como funciona" titulo="Peça em 3 toques" className="relative max-w-xl" />

            <ol ref={olRef} className="relative mt-8 grid gap-8 sm:mt-12 md:grid-cols-3 md:gap-6">
              {/* Linha: trilho tracejado apagado + o mesmo tracejado em vermelho, revelado por uma máscara cujo
                  stroke-dashoffset segue a rolagem. */}
              {geo && (
                <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                  <defs>
                    <mask id="como-revela" maskUnits="userSpaceOnUse" x="-20" y="-20" width="200%" height="200%">
                      {/* v5 linha 5166: o #fff da máscara não é cor desenhada, só define o que aparece (ADR-021) */}
                      <line ref={linhaRef} x1={geo.x1} y1={geo.y1} x2={geo.x2} y2={geo.y2}
                            stroke="#fff" strokeWidth="10" strokeLinecap="round"
                            pathLength="1" strokeDasharray="1 1" strokeDashoffset="1" />
                    </mask>
                  </defs>
                  <line x1={geo.x1} y1={geo.y1} x2={geo.x2} y2={geo.y2}
                        stroke="currentColor" strokeWidth="2" strokeDasharray="6 8" strokeLinecap="round" className="text-line" />
                  <line x1={geo.x1} y1={geo.y1} x2={geo.x2} y2={geo.y2} mask="url(#como-revela)"
                        stroke="currentColor" strokeWidth="3.5" strokeDasharray="10 7" strokeLinecap="round" className="text-accent" />
                </svg>
              )}

              {passos.map(([ic, t, s, aviso], i) => {
                const on = i < alcancados;
                const atual = on && i === alcancados - 1;
                return (
                  <li key={t} className="relative flex items-center gap-4 sm:gap-5 md:block">
                    <div ref={(el) => { iconesRef.current[i] = el; }} className="relative z-10 w-fit shrink-0">
                      {/* onda que se espalha quando o passo acende */}
                      <AnimatePresence>
                        {on && (
                          <motion.span key="onda" aria-hidden="true"
                                       initial={{ scale: 0.8, opacity: 0.55 }} animate={{ scale: 1.9, opacity: 0 }} exit={{ opacity: 0 }}
                                       transition={{ duration: 0.9, ease: 'easeOut' }}
                                       className="absolute inset-0 rounded-[22px] bg-accent" />
                        )}
                      </AnimatePresence>
                      <motion.div animate={on ? { scale: [1, 1.14, 1] } : { scale: 0.92 }}
                                  transition={on ? { duration: 0.5, ease: 'easeOut' } : { duration: 0.3 }}
                                  className={`relative grid h-16 w-16 place-items-center rounded-[20px] border-2 transition-colors duration-500 sm:h-20 sm:w-20 sm:rounded-[22px] ${
                                    on ? 'border-accent bg-accent text-bg shadow-card' : 'border-line bg-bg text-muted'}`}>
                        <Icone nome={ic} size={30} />
                        {/* emblema do número: salta quando acende */}
                        <motion.span animate={on ? { scale: [0.6, 1.25, 1], rotate: [0, -12, 0] } : { scale: 1 }}
                                     transition={{ duration: 0.45, delay: on ? 0.12 : 0 }}
                                     className={`absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-pill border-2 border-surface font-cond text-xs transition-colors duration-300 ${
                                       on ? 'bg-hot text-onhot' : 'bg-surface2 text-muted'}`}>
                          {i + 1}
                        </motion.span>
                      </motion.div>
                    </div>

                    <div className={`min-w-0 transition-opacity duration-500 ${on ? 'opacity-100' : 'opacity-[.45]'}`}>
                      <h3 className="font-display text-lg uppercase leading-tight tracking-wide text-ink sm:text-xl md:mt-6 lg:text-2xl">{t}</h3>
                      <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-muted sm:text-sm md:mt-2">{s}</p>
                      {/* "notificação" do passo: entra quando a linha chega */}
                      {/* text-sm leading-normal: na v5 esta caixa herda o font: 14px do invólucro do Artifact (PEN-21); no app
                          o body é 16 px, e sem isso o aviso ficava 2 px mais baixo. */}
                      <div className="mt-2 h-7 text-sm leading-normal">
                        <AnimatePresence>
                          {on && (
                            <motion.span key="aviso"
                                         initial={{ opacity: 0, y: 8, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                                         exit={{ opacity: 0, y: 6, scale: 0.9 }}
                                         transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.18 }}
                                         className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[11px] font-semibold ${
                                           atual ? 'bg-accent text-bg' : 'bg-ok/15 text-ok'}`}>
                              {atual && <span className="h-1.5 w-1.5 animate-ping rounded-full bg-bg motion-reduce:invisible" />}
                              {aviso}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
