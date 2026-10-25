/* Sugestão de bebida no carrinho (005a-1, 3.2). "É bebida" = o critério da v5:
   produto com arte de lata/garrafa, ou categoria com refrigerante/bebida/suco no título. */
import type { Category, LinhaCarrinho, Product } from '@/types/cardapio';

export const LIMITE_SUGESTOES = 6;

const ARTES_DE_BEBIDA = new Set(['can', 'bottle']);
const CATEGORIA_DE_BEBIDA = /refrigerante|bebida|suco/i;

const ehBebida = (categoria: Category, produto: Product): boolean =>
  ARTES_DE_BEBIDA.has(String(produto.art)) || CATEGORIA_DE_BEBIDA.test(categoria.title || '');

export function bebidasDoCardapio(menu: Category[]): Product[] {
  return menu.flatMap((c) => (c.products || []).filter((p) => ehBebida(c, p)));
}

/* Só sugere quando o pedido não tem nenhuma bebida; nunca repete uma bebida já no pedido. */
export function sugerirBebidas(menu: Category[], carrinho: LinhaCarrinho[]): Product[] {
  const bebidas = bebidasDoCardapio(menu);
  const noPedido = new Set(carrinho.map((l) => l.productId));
  if (bebidas.some((b) => noPedido.has(b.id))) return [];
  return bebidas.filter((b) => !noPedido.has(b.id)).slice(0, LIMITE_SUGESTOES);
}
