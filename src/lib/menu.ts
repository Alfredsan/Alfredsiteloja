/* Entradas do cardápio — portado do HTML original (entradasDaCategoria, partirTitulo). */
import type { Category, Product, Selecao } from '@/types/cardapio';

export interface Entrada {
  id: string;
  product: Product;
  inicial: Selecao | null;
  title: string;
  description?: string;
  imageId?: string;
  semFundo: boolean;
  art?: string;
  price: number;
  aPartirDe: boolean;
  soldOut: boolean;
  tag: string;
}

/* Uma categoria com um único produto que tem grupo de sabores vira
   uma grade de sabores; as demais mostram os próprios produtos. */
export function entradasDaCategoria(cat: Category): Entrada[] {
  const produtos = cat.products || [];
  if (produtos.length === 1) {
    const p = produtos[0];
    const g = (p.groups || []).find((x) => x.fractional && x.options && x.options.length > 1);
    if (g) {
      return g.options.map((o) => ({
        id: p.id + ':' + o.id, product: p, inicial: { [g.id]: [o.id] },
        title: o.title, description: o.description,
        imageId: o.imageId, semFundo: !!o.semFundo, art: p.art,
        price: Number(p.fromPrice) || Number(p.basePrice) || 0,
        aPartirDe: true, soldOut: !!o.soldOut || !!p.soldOut,
        tag: '',
      }));
    }
  }
  return produtos.map((p) => ({
    id: p.id, product: p, inicial: null,
    title: p.title, description: p.description,
    imageId: p.imageId, semFundo: !!p.semFundo, art: p.art,
    price: Number(p.fromPrice) || Number(p.basePrice) || 0,
    aPartirDe: Number(p.fromPrice) > 0, soldOut: !!p.soldOut,
    tag: p.tag || '',
  }));
}

/** "01 · Calabresa" → número separado do nome. */
export function partirTitulo(t: string): { num: string; nome: string } {
  const m = String(t || '').match(/^(\d{1,3})\s*·\s*(.+)$/);
  return m ? { num: m[1], nome: m[2] } : { num: '', nome: t };
}

/** Destaques da home em bento (v5 nova, linhas 5051-5061): os combos primeiro (tag "combo"), depois um sabor de cada
    categoria por rodada, até cinco; o primeiro vira o card grande. Esgotados ficam de fora. */
export function escolherDestaques(menu: Category[]): Entrada[] {
  const porCat = menu.map((c) => entradasDaCategoria(c).filter((e) => !e.soldOut));
  const todas = porCat.flat();
  const escolhidas = todas.filter((e) => String(e.tag || '').trim().toLowerCase() === 'combo');
  for (let rodada = 0; escolhidas.length < 5 && rodada < 4; rodada++) {
    porCat.forEach((lista) => {
      const e = lista[rodada];
      if (e && escolhidas.length < 5 && !escolhidas.includes(e)) escolhidas.push(e);
    });
  }
  return escolhidas.slice(0, 5);
}

/** Categorias na ordem do campo `order` (o original usava orderBy('order') do banco). */
export const ordenarCategorias = (menu: Category[]): Category[] =>
  [...menu].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
