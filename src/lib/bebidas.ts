/* Bebidas (P2c) — regras portadas da v5 nova (pizzaria-referencia.html): ehBebida (linha 5363), a troca das
   categorias de bebida por uma seção só (5367–5374), itensBarril (5462), a ordem por volume (1643) e
   TIERS_BEBIDA/tierBebida (1691–1709). Aqui ficam só as regras; as classes de cada faixa ficam no componente e no
   globals.css. Provado igual à v5 por tests/bebidas.test.ts (valores esperados gerados executando o código dela). */
import type { Category } from '@/types/cardapio';
import { entradasDaCategoria, type Entrada } from './menu';

/* "É bebida" pelo título da categoria, como na v5. Renomear a categoria no painel muda o que entra na seção.
   TODO(Supabase): trocar por um campo de tipo na tabela de categorias (ex.: `tipo = 'bebida'`), preenchido no banco
   e no cardapio.json; aí este regex sai. Até lá, o teste trava as categorias reais do JSON e do banco. */
export const ehBebida = (c: { title?: string }): boolean => /refrigerante|bebida|suco/i.test(c.title || '');

export type FaixaId = 'pequena' | 'media' | 'grande' | 'max';

/** Faixas de volume, na ordem da legenda, com o rótulo de cada uma (v5: `rot` de TIERS_BEBIDA). */
export const FAIXAS: Record<FaixaId, { rot: string }> = {
  pequena: { rot: '350 a 600 ml' },
  media:   { rot: '1,5 L' },
  grande:  { rot: '2 L' },
  max:     { rot: '2,5 L' },
};

export interface Tier { id: FaixaId; vol: string; ml: number; rot: string }

/** Faixa de volume lida do título ("350 ml", "1,5 L", "2,5 L"). Sem volume no título: 0 ml, faixa pequena, `vol` vazio. */
export function tierBebida(e: { title?: string }): Tier {
  const m = /(\d+(?:[.,]\d+)?)\s*(ml|l)\b/i.exec(e.title || '');
  let ml = 0;
  if (m) { const v = parseFloat(m[1].replace(',', '.')); ml = m[2].toLowerCase() === 'l' ? v * 1000 : v; }
  const id: FaixaId = ml >= 2400 ? 'max' : ml >= 1900 ? 'grande' : ml >= 1400 ? 'media' : 'pequena';
  const vol = !ml ? '' : ml < 1000 ? `${ml} ml` : `${String(ml / 1000).replace('.', ',')} L`;
  return { id, vol, ml, rot: FAIXAS[id].rot };
}

/** Todas as bebidas do cardápio, na ordem do cardápio (v5: itensBarril). */
export const entradasDeBebida = (menu: Category[]): Entrada[] => menu.filter(ehBebida).flatMap(entradasDaCategoria);

/** Do menor para o maior volume; no mesmo volume fica a ordem do cardápio (sort estável). Não mexe na lista recebida. */
export const ordenarPorVolume = <T extends { title?: string }>(itens: T[]): T[] =>
  [...itens].sort((a, b) => tierBebida(a).ml - tierBebida(b).ml);

/** A entrada única que fica no lugar das categorias de bebida. */
export interface SecaoBebidas { id: 'bebidas'; title: 'Bebidas'; bebidas: true; products: [] }
export type SecaoCardapio = Category | SecaoBebidas;

/** Troca todas as categorias de bebida por UMA seção "Bebidas", na posição da primeira delas. */
export function agruparBebidas(menu: Category[]): SecaoCardapio[] {
  const out: SecaoCardapio[] = [];
  let ja = false;
  for (const c of menu) {
    if (ehBebida(c)) { if (!ja) { out.push({ id: 'bebidas', title: 'Bebidas', bebidas: true, products: [] }); ja = true; } }
    else out.push(c);
  }
  return out;
}
