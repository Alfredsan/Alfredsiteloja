'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/* Movimento reduzido só vale depois de montar: no HTML do servidor não há como saber
   a preferência, então o primeiro render do cliente usa o mesmo estado do servidor. */
export function useReducedMovimentoDepoisDeMontar() {
  const reduzido = useReducedMotion();
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  return montado && reduzido === true;
}
