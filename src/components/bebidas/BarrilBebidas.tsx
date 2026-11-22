'use client';

/* Palco do Barril 3D (o miolo do BarrilInterno da v5 nova, linhas 1844–1960; o cabeçalho e o seletor ficam em
   SecaoBebidas), porte literal: cartões verticais num círculo (cilindro). Arrastar com mouse ou dedo gira o barril; ao
   soltar, ele encaixa no cartão mais próximo com mola. Setas do teclado e botões também giram. Tocar no cartão da frente
   abre a bebida; num cartão do lado, traz ele para a frente. Roda horizontal (trackpad ou Shift + roda) gira; a roda
   vertical segue rolando a página.
   O que o app troca (decisões do Alfredo, P2d):
   - Pré-carga em duas etapas, e só perto da tela: o palco nasce quando a seção chega perto (SecaoBebidas); na 1ª etapa só
     a frente e as 2 vizinhas de cada lado pedem foto, na 2ª (navegador ocioso, com setTimeout onde não há
     requestIdleCallback) as demais. A v5 pede as 12 ao montar, em qualquer modo.
   - Sem `window.Motion`: o framer-motion é importado.
   - As cores das sombras vêm das variáveis .barril do globals.css (ADR-021). */
import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import type { Entrada } from '@/lib/menu';
import { partirTitulo } from '@/lib/menu';
import { tierBebida } from '@/lib/bebidas';
import { brl } from '@/lib/format';
import {
  alvoAoEncaixar, alvoAoGirar, alvoAoSoltar, alvoAoTrazer, indiceDaFrente, medidasDoBarril, passoDoBarril, raioDoBarril,
} from '@/lib/barril';
import { agendarOcioso } from '@/lib/ocioso';
import { useCelular } from '@/components/useCelular';
import type { AoAbrirProduto } from '@/components/product/ItemCard';
import { BarrilFace } from './BarrilFace';
import { BarrilGarrafa } from './BarrilGarrafa';
import { FUNDO_DA_FAIXA, tomDaFaixa } from './faixas';

/** Quantas fotos de cada lado da frente pedem foto na 1ª etapa da pré-carga. */
export const VIZINHAS_NA_1A_ETAPA = 2;

/** O cartão `i` está até `ate` posições da frente `ativo` (no círculo)? */
export const pertoDaFrente = (i: number, ativo: number, n: number, ate = VIZINHAS_NA_1A_ETAPA): boolean => {
  const d = Math.abs(i - ativo);
  return Math.min(d, n - d) <= ate;
};

export function BarrilBebidas({ itens, onOpen }: { itens: Entrada[]; onOpen: AoAbrirProduto }) {
  const n = itens.length;
  const passo = passoDoBarril(n);
  const celular = useCelular();
  const parado = useReducedMotion();
  const { w, h } = medidasDoBarril(celular);
  const raio = raioDoBarril(n, w);
  const alvo = useMotionValue(0);                                       // ângulo de destino (graus)
  const molaRot = useSpring(alvo, { stiffness: 85, damping: 17, mass: 0.9 });
  const rot = parado ? alvo : molaRot;
  const [ativo, setAtivo] = useState(0);
  const moveu = useRef(false);

  /* Barril: roda horizontal (trackpad ou Shift + roda) gira; a roda vertical segue rolando a página. */
  const palcoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = palcoRef.current; if (!el) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return;
      ev.preventDefault();
      alvo.set(alvo.get() - ev.deltaX * 0.2);
      clearTimeout(t);
      t = setTimeout(() => alvo.set(alvoAoEncaixar(alvo.get(), passo)), 140);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(t); };
  }, [alvo, passo]);

  useEffect(() => alvo.on('change', (a) => setAtivo(indiceDaFrente(a, passo, n))), [alvo, passo, n]);

  /* Foco: se ele estava numa face que acabou de ficar oculta (aria-hidden), migra para a nova frente. O navegador tira o foco
     do elemento quando ele perde o tabindex, então a última face focada é guardada (onFocus do palco) e, se o foco caiu no
     <body> ou ainda está nela, vai para a frente nova. Sem isso o teclado perdia o lugar ao girar. */
  const ultimaFace = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const palco = palcoRef.current; const face = ultimaFace.current; const foco = document.activeElement;
    if (!palco || !face || face.getAttribute('aria-hidden') !== 'true') return;
    ultimaFace.current = null;
    if (foco !== document.body && foco !== face) return;
    palco.querySelector<HTMLElement>('[aria-roledescription="cartão"]:not([aria-hidden="true"]), [aria-roledescription="garrafa"]:not([aria-hidden="true"])')?.focus();
  }, [ativo]);

  const girar = (d: number) => alvo.set(alvoAoGirar(alvo.get(), passo, d));
  const trazer = (i: number) => alvo.set(alvoAoTrazer(alvo.get(), passo, n, i));
  const e = itens[ativo];
  const t = tierBebida(e);
  const Face = celular ? BarrilGarrafa : BarrilFace;

  /* Pré-carga, 2ª etapa: com o navegador ocioso, todas as fotos. Antes disso, só a frente e as vizinhas, e o que já foi
     liberado continua liberado ao girar (a janela só cresce; a foto não some nem pisca). */
  const [todas, setTodas] = useState(false);
  useEffect(() => agendarOcioso(() => setTodas(true)), []);
  const [liberadas, setLiberadas] = useState<ReadonlySet<number>>(() => new Set());
  useEffect(() => setLiberadas((antes) => {
    const novo = new Set(antes);
    for (let i = 0; i < n; i++) if (pertoDaFrente(i, ativo, n)) novo.add(i);
    return novo.size === antes.size ? antes : novo;
  }), [ativo, n]);

  return (
    <div className="barril">
      <div ref={palcoRef} tabIndex={0} role="group" aria-label="Girar bebidas: setas esquerda e direita"
           onKeyDown={(ev) => { if (ev.key === 'ArrowLeft') { ev.preventDefault(); girar(-1); } else if (ev.key === 'ArrowRight') { ev.preventDefault(); girar(1); } }}
           className={`relative mt-4 outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-[var(--r-lg)] ${celular ? 'pontilhado border border-line bg-surface2/70' : ''}`}
           style={{ height: celular ? h + 40 : h + 70, perspective: 760, perspectiveOrigin: '50% 40%', touchAction: 'pan-y', cursor: 'grab' }}
           onFocus={(ev) => { const t = ev.target as HTMLElement; ultimaFace.current = t.hasAttribute('aria-roledescription') ? t : null; }}
           onBlur={(ev) => { if (ev.relatedTarget) ultimaFace.current = null; }}
           onPointerDown={() => { moveu.current = false; }}>
        {celular && <div aria-hidden="true" className="barril-vinheta pointer-events-none absolute inset-0 rounded-[var(--r-lg)]" />}
        <motion.div
          onPan={(_, info) => { if (Math.abs(info.offset.x) > 6) moveu.current = true; alvo.set(alvo.get() + info.delta.x * 0.4); }}
          onPanEnd={(_, info) => { alvo.set(alvoAoSoltar(alvo.get(), info.velocity.x, passo)); }}
          className="absolute inset-0">
          {/* sombra no chão */}
          <div aria-hidden="true" className="barril-chao absolute left-1/2 rounded-[50%] blur-xl"
               style={{ width: w * 1.3, height: 26, marginLeft: -w * 0.65, top: `calc(50% + ${h / 2 + 6}px)` }} />
          <motion.div style={{ rotateY: rot, z: -raio, transformStyle: 'preserve-3d' }}
                      className="barril-cilindro absolute left-1/2 top-1/2 h-0 w-0">
            {itens.map((it, i) => (
              <Face key={it.id} e={it} i={i} passo={passo} raio={raio} w={w} h={h} rot={rot} frente={i === ativo}
                    foto={todas || liberadas.has(i) || pertoDaFrente(i, ativo, n)}
                    onTap={(porTeclado) => { if (!porTeclado && moveu.current) return; if (i === ativo) { if (!it.soldOut) onOpen(it.product, it.inicial); } else trazer(i); }} />
            ))}
          </motion.div>
        </motion.div>
        <button type="button" onClick={() => girar(-1)} aria-label="Bebida anterior"
                className={`absolute z-10 grid place-items-center rounded-pill border border-line bg-bg/85 text-xl text-accent shadow-card backdrop-blur transition-transform active:scale-90 ${celular ? 'bottom-2 left-2 h-10 w-10' : 'left-0 top-1/2 h-11 w-11 -translate-y-1/2'}`}>‹</button>
        <button type="button" onClick={() => girar(1)} aria-label="Próxima bebida"
                className={`absolute z-10 grid place-items-center rounded-pill border border-line bg-bg/85 text-xl text-accent shadow-card backdrop-blur transition-transform active:scale-90 ${celular ? 'bottom-2 right-2 h-10 w-10' : 'right-0 top-1/2 h-11 w-11 -translate-y-1/2'}`}>›</button>
      </div>

      <button type="button" disabled={e.soldOut} onClick={() => onOpen(e.product, e.inicial)} aria-live="polite"
              aria-label={`Ver detalhes: ${partirTitulo(e.title).nome}, ${brl(e.price)}`}
              className={`mt-2 flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-[var(--r-card)] border border-line bg-surface p-3 text-center transition-transform duration-200 hover:scale-[1.015] hover:border-accent/60 active:scale-[.98] disabled:cursor-default disabled:opacity-60 disabled:hover:scale-100 ${celular ? 'sticky z-20 shadow-card bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))]' : ''}`}>
        <span className="font-display text-base uppercase leading-tight tracking-wide text-ink">{partirTitulo(e.title).nome}</span>
        <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span className="font-display text-lg tabular-nums text-accent">{brl(e.price)}</span>
          {t.vol && <span className={`rounded-pill border px-2 py-0.5 font-cond text-[10px] tracking-widest ${FUNDO_DA_FAIXA[t.id]} ${tomDaFaixa(t.id)} faixa-borda faixa-titulo`}>{t.vol}</span>}
          <span className="font-cond text-[11px] uppercase tracking-widest text-muted">{ativo + 1} / {n}</span>
          {e.soldOut && <span className="font-cond text-[11px] uppercase tracking-widest text-closed">Esgotado</span>}
        </span>
      </button>
    </div>
  );
}
