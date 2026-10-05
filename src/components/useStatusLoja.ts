'use client';

/* Status aberto/fechado recalculado a cada minuto, como o `tick` do App original.
   Só existe no navegador (null no servidor), para não divergir na hidratação. */
import { useEffect, useState } from 'react';
import type { Loja } from '@/types/cardapio';
import { statusLoja, horaLoja, type StatusLoja } from '@/lib/hours';

export function useStatusLoja(loja: Loja): { status: StatusLoja | null; hoje: number | null } {
  const [estado, setEstado] = useState<{ status: StatusLoja | null; hoje: number | null }>({ status: null, hoje: null });
  useEffect(() => {
    const atualizar = () => {
      const agora = new Date();
      setEstado({ status: statusLoja(loja, agora), hoje: horaLoja(loja.fuso, agora).dia });
    };
    atualizar();
    const t = setInterval(atualizar, 60000);
    return () => clearInterval(t);
  }, [loja]);
  return estado;
}
