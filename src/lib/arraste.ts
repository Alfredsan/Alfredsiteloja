/* Arrastar a linha do carrinho para remover (005a-1, 3.3). Mesmo limiar da v5 (onDragEnd):
   solta com mais de 110 px para a esquerda, ou com arraste rápido para a esquerda. */

export const LIMITE_ARRASTE_PX = 110;
export const VELOCIDADE_ARRASTE = 600;

export function deveRemoverNoArraste(deslocamentoX: number, velocidadeX: number): boolean {
  return deslocamentoX < -LIMITE_ARRASTE_PX || velocidadeX < -VELOCIDADE_ARRASTE;
}
