'use client';

/* Montagem da pizza — porte literal do MontagemPizza do HTML original.
   A folha de 192 quadros (16 × 12) é varrida pelas animações .montagem
   de globals.css; aqui só se controla quando ela roda. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fotoUrl, FOLHA_MONTAGEM } from '@/lib/fotos';
import { Pizza } from '@/components/ui/Arte';

export function MontagemPizza({ aoFalhar }: { aoFalhar?: () => void }) {
  const [pronta, setPronta] = useState(false);
  const [rodando, setRodando] = useState(false);
  /* aoFalhar chega como função nova a cada render do topo; guardar em ref
     impede que o efeito reinicie o download da folha no meio do caminho.   */
  const falhaRef = useRef(aoFalhar);
  falhaRef.current = aoFalhar;
  const botaoRef = useRef<HTMLButtonElement>(null);
  const naTelaRef = useRef(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setPronta(true);
    img.onerror = () => { if (falhaRef.current) falhaRef.current(); };
    img.src = fotoUrl(FOLHA_MONTAGEM);
    /* Se a folha já estava em cache, onload não dispara: confere na hora. */
    if (img.complete && img.naturalWidth > 0) setPronta(true);
    return () => { img.onload = null; img.onerror = null; };
  }, []);

  /* Tira a classe, deixa dois quadros passarem e devolve: é o que reinicia
     a animação do zero, mesmo quando ela ainda está rodando.               */
  const tocar = useCallback(() => {
    setRodando(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setRodando(true)));
  }, []);

  /* Roda sozinha assim que a pizza aparece na tela, e de novo a cada vez que ela volta. */
  useEffect(() => {
    if (!pronta) return;
    const el = botaoRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { tocar(); return; }
    const obs = new IntersectionObserver((entradas) => {
      const visivel = entradas[0].isIntersecting;
      if (visivel && !naTelaRef.current) tocar();
      naTelaRef.current = visivel;
    }, { threshold: 0.4 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [pronta, tocar]);

  /* O clique para a montagem no meio e a recomeça. */
  const alternar = () => {
    if (!pronta) return;
    if (rodando) setRodando(false); else tocar();
  };

  const legenda = !pronta ? 'carregando…' : (rodando ? 'parar' : 'ver de novo');

  return (
    <button type="button" ref={botaoRef} onClick={alternar} disabled={!pronta}
            aria-label={rodando ? 'Parar a montagem da pizza' : 'Ver a pizza sendo montada'}
            className="group relative grid place-items-center rounded-pill focus-visible:outline-offset-8 disabled:cursor-default">
      <span className="absolute inset-6 -z-10 rounded-pill bg-hot2/25 blur-3xl" aria-hidden="true" />
      <span aria-hidden="true"
            className={`montagem ${rodando ? 'montagem--rodando' : ''} ${pronta ? 'opacity-100' : 'opacity-0'} transition-opacity duration-500`}
            onAnimationEnd={(e) => { if (e.animationName === 'quadro-linha') setRodando(false); }}
            style={{ backgroundImage: `url("${fotoUrl(FOLHA_MONTAGEM)}")` }} />
      {!pronta && (
        <span className="absolute inset-0 grid place-items-center" aria-hidden="true">
          <Pizza variant="pizza-supreme" size={280} />
        </span>
      )}
      <span className="mt-4 font-cond text-[11px] uppercase tracking-[.22em] text-muted transition group-hover:text-accent group-focus-visible:text-accent">
        {legenda}
      </span>
    </button>
  );
}
