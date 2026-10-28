'use client';

/* Tela "Acendendo o forno" — o mesmo bloco que o App original mostrava enquanto
   lia o cardápio (logotipo pulsando + textos). Aqui os dados já chegam prontos do
   servidor, então ela cobre a página só até o navegador assumir e as fontes
   carregarem (mínimo de 0,6 s para não piscar, máximo de 2,5 s), e some com um fade. */
import { useEffect, useState } from 'react';
import { fotoUrl, LOGOTIPO } from '@/lib/fotos';

export function Carregando({ logoId }: { logoId?: string }) {
  const [fase, setFase] = useState<'visivel' | 'saindo' | 'fora'>('visivel');

  useEffect(() => {
    let feito = false;
    const sair = () => { if (feito) return; feito = true; setFase('saindo'); };
    const minimo = new Promise((r) => setTimeout(r, 600));
    const fontes = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.all([minimo, fontes]).then(sair);
    const maximo = setTimeout(sair, 2500);
    return () => { clearTimeout(maximo); feito = true; };
  }, []);

  /* Segurança: se o transitionend não chegar (transições desligadas), sai mesmo assim.
     Se ele chegar antes, a fase muda e este timer é limpo. */
  useEffect(() => {
    if (fase !== 'saindo') return;
    const seguranca = setTimeout(terminar, 600);
    return () => clearTimeout(seguranca);
  }, [fase]);

  function terminar() { setFase((f) => (f === 'saindo' ? 'fora' : f)); }

  if (fase === 'fora') return null;
  return (
    <div role="status" aria-live="polite" aria-hidden={fase === 'saindo'}
         onTransitionEnd={terminar}
         className={`carregando fixed inset-0 z-[60] grid place-items-center bg-bg px-4 transition-opacity duration-500 ${
           fase === 'saindo' ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
      <div className="text-center">
        <img src={fotoUrl(logoId || LOGOTIPO)} alt="" style={{ width: 240 }}
             className="marca-pulso mx-auto h-auto max-w-full object-contain" />
        <p className="mt-4 font-display text-lg uppercase tracking-wide text-ink">Acendendo o forno</p>
        <p className="mt-1 text-sm text-muted">Carregando o cardápio…</p>
      </div>
    </div>
  );
}
