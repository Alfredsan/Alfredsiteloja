/* "Pedir de novo" a partir do histórico local (Onda 1, D2).
   Reconstrói as linhas do carrinho com os preços e opções ATUAIS do cardápio;
   item que saiu do cardápio, esgotou ou teve uma opção removida fica de fora
   e entra na contagem de ignorados. Nada é enviado ao servidor. */
import type { Category, LinhaCarrinho, Product, Selecao } from '@/types/cardapio';
import { isValid, montarLinha } from '../pricing';
import type { PedidoLocal } from './perfil';

export function linhasDoPedidoLocal(
  pedido: Pick<PedidoLocal, 'itens'>,
  menu: Category[],
): { linhas: LinhaCarrinho[]; ignorados: number } {
  const produtos = new Map<string, Product>();
  (menu || []).forEach((c) => (c.products || []).forEach((p) => produtos.set(p.id, p)));

  const linhas: LinhaCarrinho[] = [];
  let ignorados = 0;

  for (const item of pedido.itens || []) {
    const product = produtos.get(item.productId);
    if (!product || product.soldOut) { ignorados++; continue; }

    const sel: Selecao = {};
    let opcaoInvalida = false;
    for (const escolha of item.choices || []) {
      const grupo = (product.groups || []).find((g) => g.id === escolha.groupId);
      const opcao = grupo?.options.find((o) => o.id === escolha.optionId);
      if (!grupo || !opcao || opcao.soldOut) { opcaoInvalida = true; break; }
      if (!sel[grupo.id]) sel[grupo.id] = [];
      if (!sel[grupo.id].includes(opcao.id)) sel[grupo.id].push(opcao.id);
    }
    if (opcaoInvalida || !isValid(product, sel)) { ignorados++; continue; }

    const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
    linhas.push(montarLinha(product, sel, qty, item.note || ''));
  }

  return { linhas, ignorados };
}
