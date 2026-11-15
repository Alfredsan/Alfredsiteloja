'use client';

/* Celular (v5 nova, linhas 439-449): largura até 767 px. A v5 lê o matchMedia já no primeiro render; aqui isso quebraria a
   hidratação (o servidor não tem matchMedia, o primeiro render do navegador sairia diferente). Por isso o valor começa
   false e só muda depois de montar, num efeito de layout (antes da pintura, no mesmo lote do `montado` da grade).
   Componentes criados DEPOIS desse primeiro efeito (a grade troca de árvore ao montar; os cards são recriados) já
   nascem com o valor medido, para o fade do celular valer desde o primeiro render deles. O primeiro render de quem
   hidrata continua false. */
import { useLayoutEffect, useState } from 'react';

const MQ_CELULAR = '(max-width: 767px)';

/* Último valor medido; só vale depois de algum efeito ter rodado no navegador. */
let medido: boolean | null = null;

export function useCelular(): boolean {
  const [m, setM] = useState<boolean>(() => medido === true);
  useLayoutEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia(MQ_CELULAR);
    const f = () => { medido = q.matches; setM(q.matches); };
    f();
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, []);
  return m;
}
