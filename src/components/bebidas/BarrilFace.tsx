'use client';

/* Cartão do Barril 3D, desktop (BarrilFace da v5 nova, linhas 1647–1688), porte literal: o cartão fica no círculo e,
   enquanto o barril gira, ganha escala, véu, sombra direcional e um reflexo que desliza pela garrafa (as contas estão em
   src/lib/barril.ts, provadas contra a v5). Trocas do porte:
   - Cores: as da faixa de volume vêm das classes .faixa-* (como no CardBebida) e as sombras do barril, das variáveis
     .barril do globals.css (ADR-021).
   - `foto`: a 1ª etapa da pré-carga (só a frente e as vizinhas); a v5 pede as 12 fotos ao montar.
   - Acessibilidade (decisão do Alfredo, P2d; Fase B, 21/11): o cartão fora da frente continua aria-hidden e NÃO pode
     receber foco. O framer-motion põe tabindex=0 em todo elemento com onTap (na v5 o Tab cai nos cartões escondidos);
     aqui o toque é um onClick (com a trava `moveu` do arraste) e só a frente tem tabIndex={0}, com Enter/Espaço (o Tab
     chega nela; o foco migra para a nova frente ao girar, em BarrilBebidas). Também não vai `inert`,
     que tiraria o toque que traz o cartão do lado para a frente, como na v5. O
   teclado usa as setas, os botões e o botão do nome (tests/e2e/barril.spec.ts). */
import { motion, useTransform, type MotionValue } from 'framer-motion';
import type { Entrada } from '@/lib/menu';
import { partirTitulo } from '@/lib/menu';
import { tierBebida } from '@/lib/bebidas';
import { brl } from '@/lib/format';
import {
  anguloDaFace, escalaDaFace, filtroDaFace, opacidadeDaFace, opacidadeDoReflexo, proximidadeDaFace, reflexoDaFace,
  senoDaFace, sombraDaFace, toqueDaFace,
} from '@/lib/barril';
import { Foto } from '@/components/product/Foto';
import { FUNDO_DA_FAIXA, tomDaFaixa } from './faixas';

export interface PropsDaFace {
  e: Entrada; i: number; passo: number; raio: number; w: number; h: number; rot: MotionValue<number>;
  frente: boolean; foto: boolean; onTap: (porTeclado?: boolean) => void;
}

/** Enter ou Espaço na face da frente abre a bebida (o framer-motion fazia isso nas faces da v5 com `onTap`). */
export const teclaDaFrente = (onTap: (porTeclado?: boolean) => void) => (ev: React.KeyboardEvent) => {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onTap(true); }
};

export function BarrilFace({ e, i, passo, raio, w, h, rot, frente, foto, onTap }: PropsDaFace) {
  const ang = useTransform(rot, (r) => anguloDaFace(i, passo, r));
  const c = useTransform(ang, proximidadeDaFace);
  const sen = useTransform(ang, senoDaFace);
  const t = tierBebida(e);
  const scale = useTransform(c, escalaDaFace);
  const opacity = useTransform(c, opacidadeDaFace);
  const filter = useTransform(c, filtroDaFace);
  const sombra = useTransform(sen, (sn) => sombraDaFace(sn, t.id === 'max'));
  const reflexo = useTransform(sen, reflexoDaFace);
  const reflexoOp = useTransform(c, opacidadeDoReflexo);
  const toque = useTransform(c, toqueDaFace);
  const { nome } = partirTitulo(e.title);
  return (
    <div className="absolute left-1/2 top-1/2"
         style={{ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, transformStyle: 'preserve-3d',
                  transform: `rotateY(${i * passo}deg) translateZ(${raio}px)` }}>
      <motion.div
        role="group" aria-roledescription="cartão" aria-label={nome} aria-hidden={frente ? undefined : true}
        data-faixa={t.id} tabIndex={frente ? 0 : undefined}
        onClick={() => onTap()} onKeyDown={frente ? teclaDaFrente(onTap) : undefined}
        style={{ scale, opacity, filter, boxShadow: sombra, pointerEvents: toque }}
        className={`h-full w-full cursor-pointer select-none overflow-hidden outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent rounded-[var(--r-lg)] border ${FUNDO_DA_FAIXA[t.id]} ${tomDaFaixa(t.id)} faixa-borda`}>
        <span aria-hidden="true" className="faixa-barra absolute inset-x-0 top-0 z-10 h-1.5" />
        <div className="card-foto-fundo relative m-2 overflow-hidden rounded-[calc(var(--r-lg)-6px)]" style={{ height: h * 0.62 }}>
          <div className="pointer-events-none h-full">{foto && <Foto item={e} size={150} eager />}</div>
          {/* reflexo na garrafa: uma faixa de luz que acompanha o giro */}
          <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: reflexo, opacity: reflexoOp, mixBlendMode: 'soft-light' }} />
          {t.vol && <span className="absolute left-2 top-2 z-10 rounded-pill bg-bg/85 px-2 py-0.5 font-cond text-[10px] uppercase tracking-widest text-accent">{t.vol}</span>}
          {e.soldOut && <span className="absolute inset-x-0 bottom-0 bg-bg/85 py-1 text-center font-cond text-[11px] uppercase tracking-widest text-closed">Esgotado</span>}
        </div>
        <div className="px-3 pt-1">
          <h3 className="faixa-titulo clamp2 font-display text-[13px] uppercase leading-tight tracking-wide">{nome}</h3>
          <p className="faixa-preco mt-1 font-display text-base tabular-nums">{brl(e.price)}</p>
        </div>
      </motion.div>
    </div>
  );
}
