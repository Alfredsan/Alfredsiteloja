/* Preço de um item — portado do HTML original (groupPrice, linePrice,
   groupError, isValid e o confirm() do modal). Mesma lógica, com tipos. */
import type { LinhaCarrinho, OptionGroup, PriceModel, Product, Selecao } from '@/types/cardapio';

/** 'max' = meio a meio cobra o sabor mais caro; 'avg' = média; 'sum' = soma. */
export function groupPrice(prices: number[], model: PriceModel): number {
  if (!prices.length) return 0;
  if (model === 'max') return Math.max(...prices);
  if (model === 'avg') return prices.reduce((a, b) => a + b, 0) / prices.length;
  return prices.reduce((a, b) => a + b, 0);
}
/**
 * Módulo de cálculo de preços para os produtos da loja.
 * Fonte original da regra de negócio: Documentação de precificação interna / Requisitos do projeto (Alfredsiloja).
 */
/** Preço unitário do produto com as opções escolhidas. */
export function linePrice(product: Product, sel: Selecao): number {
  return (product.groups || []).reduce((sum, g) => {
    const prices = (sel[g.id] || []).map((id) => {
      const o = g.options.find((x) => x.id === id);
      return o ? o.price : 0;
    });
    return sum + groupPrice(prices, g.priceModel);
  }, product.basePrice || 0);
}

/** Mensagem de erro do grupo, ou null se a escolha está válida. */
export function groupError(g: OptionGroup, chosen: string[]): string | null {
  if (chosen.length < g.min) return g.min === g.max ? `Escolha ${g.min}` : `Escolha ao menos ${g.min}`;
  if (chosen.length > g.max) return `No máximo ${g.max}`;
  return null;
}

export const isValid = (p: Product, sel: Selecao): boolean =>
  (p.groups || []).every((g) => !groupError(g, sel[g.id] || []));

/** Liga/desliga uma opção respeitando o máximo do grupo (toggle do modal). */
export function alternarOpcao(sel: Selecao, g: OptionGroup, id: string): Selecao {
  const cur = sel[g.id] || [];
  if (cur.includes(id)) return { ...sel, [g.id]: cur.filter((x) => x !== id) };
  if (g.max === 1) return { ...sel, [g.id]: [id] };
  if (cur.length >= g.max) return sel;
  return { ...sel, [g.id]: [...cur, id] };
}

/** Monta a linha do carrinho como o botão "Adicionar" do modal original. */
export function montarLinha(product: Product, sel: Selecao, qty: number, note: string): LinhaCarrinho {
  const groups = product.groups || [];
  return {
    productId: product.id, title: product.title, art: product.art,
    imageId: product.imageId ?? '',
    qty, unitPrice: linePrice(product, sel), note,
    choices: groups.flatMap((g) => {
      const escolhidas = (sel[g.id] || [])
        .map((id) => g.options.find((x) => x.id === id))
        .filter((o): o is NonNullable<typeof o> => o !== undefined);
      const n = escolhidas.length;
      return escolhidas.map((o) => ({
        groupId: g.id, groupTitle: g.title, optionId: o.id,
        title: o.title, price: o.price,
        fraction: g.fractional && n > 1 ? `1/${n} ${o.title}` : null,
      }));
    }),
  };
}
