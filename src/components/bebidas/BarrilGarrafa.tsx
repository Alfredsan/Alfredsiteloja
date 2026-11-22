'use client';

/* Garrafa do Barril 3D, celular (BarrilGarrafa da v5 nova, linhas 1823–1842), porte literal: sem cartão e leve. Só
   transform + opacidade (GPU) por garrafa: escala 1 → .65 → .45 → .32 por distância ao centro, interpolada enquanto o
   barril gira. Sem filtro animado, sem blur, sem sombra recalculada.
   Trocas do porte: `foto` é a 1ª etapa da pré-carga. A v5 escreve na foto um drop-shadow-[0_8px_8px_…] que NÃO vale na
   tela dela (o .foto-sem-fundo vem depois no CSS gerado e fica com drop-shadow(0 6px 10px)); o app copia o que a v5
   mostra e não escreve o drop-shadow (medido pelo estilo computado, como o anel do 2,5 L). O `will-change` fica nas 12 garrafas como na v5 (restringir às 3 da frente só depois de medir, decisão do
   Alfredo). Fora da frente: aria-hidden, sem nada focável dentro (ver BarrilFace). */
import { motion, useTransform } from 'framer-motion';
import { partirTitulo } from '@/lib/menu';
import {
  DISTANCIAS_DA_GARRAFA, ESCALAS_DA_GARRAFA, OPACIDADES_DA_GARRAFA, anguloDaFace, distanciaDaGarrafa, toqueDaGarrafa,
} from '@/lib/barril';
import { Foto } from '@/components/product/Foto';
import { teclaDaFrente, type PropsDaFace } from './BarrilFace';

export function BarrilGarrafa({ e, i, passo, raio, w, h, rot, frente, foto, onTap }: PropsDaFace) {
  const dist = useTransform(rot, (r) => distanciaDaGarrafa(anguloDaFace(i, passo, r), passo));   // 0 = de frente
  const scale = useTransform(dist, [...DISTANCIAS_DA_GARRAFA], [...ESCALAS_DA_GARRAFA]);
  const opacity = useTransform(dist, [...DISTANCIAS_DA_GARRAFA], [...OPACIDADES_DA_GARRAFA]);
  const toque = useTransform(dist, toqueDaGarrafa);
  const { nome } = partirTitulo(e.title);
  return (
    <div className="absolute left-1/2 top-1/2"
         style={{ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, transformStyle: 'preserve-3d',
                  transform: `rotateY(${i * passo}deg) translateZ(${raio}px)` }}>
      <motion.div role="group" aria-roledescription="garrafa" aria-label={nome} aria-hidden={frente ? undefined : true}
                  tabIndex={frente ? 0 : undefined} onClick={() => onTap()} onKeyDown={frente ? teclaDaFrente(onTap) : undefined} style={{ scale, opacity, pointerEvents: toque, willChange: 'transform, opacity' }}
                  className="h-full w-full cursor-pointer select-none outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        {foto && <Foto item={e} size={150} eager className="pointer-events-none origin-center scale-[1.55]" />}
      </motion.div>
    </div>
  );
}
