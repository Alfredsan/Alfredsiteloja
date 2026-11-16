export function deveRecolherFoto(scrollTop: number, recolhida: boolean): boolean {
  if (recolhida) {
    return scrollTop > 16;
  }
  return scrollTop > 72;
}

/* ── P2e: portado da v5 nova (referência: pizzaria-referencia.html) ── */
import type { Option, OptionGroup, Product, Selecao } from '@/types/cardapio';

/** Como cada grupo aparece no modal (v5 linhas 2278-2284):
    - caixas: escolha curta e obrigatória sem fotos (Tamanho, refrigerante do combo), 2 a 4 opções;
    - linhas: adicionais opcionais sem foto;
    - lista: sabores (com foto, ou meio a meio), que viram o carrossel. */
export type FormaDoGrupo = 'caixas' | 'linhas' | 'lista';

export function formaDoGrupo(g: Pick<OptionGroup, 'fractional' | 'min' | 'options'>): FormaDoGrupo {
  const opts = g.options || [];
  const comFoto = opts.some((o) => o.imageId);
  if (!g.fractional && !comFoto && g.min > 0 && opts.length >= 2 && opts.length <= 4) return 'caixas';
  if (!g.fractional && !comFoto && g.min === 0) return 'linhas';
  return 'lista';
}

/** O que a capa do modal mostra (v5 linhas 2466-2480): a foto do primeiro sabor escolhido que tenha foto
    (grupos meio a meio, na ordem dos grupos e da seleção), com a marca semFundo do sabor e a arte do produto;
    sem sabor com foto, o próprio produto. */
export type CapaDoModal = Product | { imageId: string; semFundo: boolean; art: string | undefined };

export function capaDoSabor(product: Product, sel: Selecao): CapaDoModal {
  for (const g of product.groups || []) {
    if (!g.fractional) continue;
    for (const id of sel[g.id] || []) {
      const o: Option | undefined = g.options.find((x) => x.id === id);
      if (o && o.imageId) return { imageId: o.imageId, semFundo: !!o.semFundo, art: product.art };
    }
  }
  return product;
}

const SEM_NUMERO = /^\s*\d+\s*[·.\-–]\s*/;

/** Título do modal (v5 linhas 2482-2492): o nome dos sabores escolhidos, sem o número do cardápio
    ("07 · Calabresa" vira "Calabresa"); meio a meio vira "A / B"; sem sabor escolhido, o nome do produto. */
export function nomeEspecifico(product: Product, sel: Selecao): string {
  const g = (product.groups || []).find((x) => x.fractional && (sel[x.id] || []).length);
  if (!g) return product.title;
  return (sel[g.id] || [])
    .map((id) => g.options.find((o) => o.id === id))
    .filter((o): o is Option => Boolean(o))
    .map((o) => String(o.title).replace(SEM_NUMERO, ''))
    .join(' / ') || product.title;
}

/** Título do grupo no modal (v5 linha ~2559): "Escolha o sabor" ganha a contagem. */
export function tituloDoGrupo(g: Pick<OptionGroup, 'title' | 'max'>): string {
  return /^escolha o sabor$/i.test(String(g.title).trim())
    ? (g.max > 1 ? `Escolha até ${g.max} sabores` : 'Escolha 1 sabor')
    : g.title;
}
