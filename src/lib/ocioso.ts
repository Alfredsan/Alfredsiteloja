/* "Quando o navegador estiver ocioso" (P2d): roda `fn` com requestIdleCallback; sem ele (Safari não tem), cai num
   setTimeout. Devolve a função que cancela. Usado na 2ª etapa da pré-carga das fotos do Barril 3D: as vizinhas da frente
   vêm logo, o resto só quando a página está parada. */
interface JanelaOciosa {
  requestIdleCallback?: (cb: () => void, opcoes?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
  setTimeout: (cb: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
}

export function agendarOcioso(fn: () => void, janela: JanelaOciosa = window as unknown as JanelaOciosa, espera = 300): () => void {
  if (typeof janela.requestIdleCallback === 'function') {
    const id = janela.requestIdleCallback(fn, { timeout: 2000 });
    return () => janela.cancelIdleCallback?.(id);
  }
  const t = janela.setTimeout(fn, espera);
  return () => janela.clearTimeout(t);
}
