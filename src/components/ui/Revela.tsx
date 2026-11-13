'use client';

/* Palavra por palavra, subindo de trás de uma máscara. Porte da v5 nova (linhas 1311–1325).
   Movimento reduzido: as palavras aparecem no lugar na hora (duração 0). O initial é o mesmo no
   servidor e no navegador, para a hidratação não divergir (useReducedMotion é null no servidor).
   Entre as palavras vai um espaço não separável (U+00A0), como na v5 (linha 1322): o espaço comum
   no fim do inline-block some e as palavras ficavam coladas ("CHEFEPAULISTA"). */
import { motion, useReducedMotion } from 'framer-motion';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface RevelaProps {
  texto: string;
  className?: string;
  classePalavra?: string;
  atraso?: number;
}

export function Revela({ texto, className = '', classePalavra = '', atraso = 0 }: RevelaProps) {
  const reduzido = useReducedMotion();
  const palavras = String(texto || '').split(/\s+/).filter(Boolean);
  return (
    <span className={`block ${className}`}>
      {palavras.map((p, i) => (
        <span key={i} className="inline-block overflow-hidden pb-[.08em] align-bottom">
          <motion.span className={`inline-block ${classePalavra}`}
                       initial={{ y: '110%' }} animate={{ y: 0 }}
                       transition={reduzido ? { duration: 0 } : { duration: 0.8, ease: EASE, delay: atraso + i * 0.08 }}>
            {p}
          </motion.span>
          {i < palavras.length - 1 && ' '}
        </span>
      ))}
    </span>
  );
}
