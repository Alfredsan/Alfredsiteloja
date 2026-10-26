/* Sugestão de bebida no carrinho (005a-1, 3.2; regra trocada pela da v5 em 26/10). "É bebida" = o critério
   da v5: produto com arte de lata/garrafa, ou categoria com refrigerante/bebida/suco no título. */
import type { Category, LinhaCarrinho, Product } from '@/types/cardapio';

export const LIMITE_SUGESTOES = 6;

const ARTES_DE_BEBIDA = new Set(['can', 'bottle']);
const CATEGORIA_DE_BEBIDA = /refrigerante|bebida|suco/i;

const ehBebida = (categoria: Category, produto: Product): boolean =>
  ARTES_DE_BEBIDA.has(String(produto.art)) || CATEGORIA_DE_BEBIDA.test(categoria.title || '');

export function bebidasDoCardapio(menu: Category[]): Product[] {
  return menu.flatMap((c) => (c.products || []).filter((p) => ehBebida(c, p)));
}

/* Regra da referência v5: entra a bebida que dá para adicionar com um toque (não esgotada, sem opções
   para escolher, com preço); sempre sugere as que não estão no pedido, na ordem do cardápio, até 6. */
const sugerivel = (p: Product): boolean => !p.soldOut && !(p.groups || []).length && Number(p.basePrice) > 0;

export function sugerirBebidas(menu: Category[], carrinho: LinhaCarrinho[]): Product[] {
  const noPedido = new Set(carrinho.map((l) => l.productId));
  return bebidasDoCardapio(menu).filter((b) => sugerivel(b) && !noPedido.has(b.id)).slice(0, LIMITE_SUGESTOES);
}
