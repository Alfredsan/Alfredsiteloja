/* Trava da rolagem da página — portada da v5 (pizzaria-referencia.html).
   overflow:hidden no body não segura o iPhone: um dedo arrastado sobre a
   foto do modal ainda rolava o cardápio lá atrás. Prender o body com
   position:fixed (guardando onde a página estava) segura em todo lugar.
   O contador deixa modal, carrinho e painel se empilharem sem um destravar
   o outro antes da hora: só o último a fechar devolve a página ao lugar. */
const trava = { n: 0, y: 0 };

/** Trava a rolagem e devolve a função que destrava (idempotente). */
export function travarRolagem(): () => void {
  if (trava.n++ === 0) {
    trava.y = window.scrollY;
    Object.assign(document.body.style, {
      position: 'fixed', top: `-${trava.y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden',
    });
  }
  let solto = false;
  return () => {
    if (solto) return;
    solto = true;
    if (--trava.n === 0) {
      Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '', overflow: '' });
      window.scrollTo({ top: trava.y, behavior: 'instant' });
    }
  };
}
