/* P1b: escolherDestaques (o useMemo do Destaques da v5 nova, linhas 5051-5061) e o campo semFundo das
   entradas (v5, linhas 1514 e 1524). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { entradasDaCategoria, escolherDestaques } from '@/lib/menu';
import type { Category, Product } from '@/types/cardapio';

const prod = (id: string, extra: Partial<Product> = {}): Product => ({ id, title: id, basePrice: 10, fromPrice: 0, ...extra });
const cat = (id: string, products: Product[]): Category => ({ id, order: 1, title: id, products });
const ids = (m: Category[]) => escolherDestaques(m).map((e) => e.id);

describe('semFundo nas entradas', () => {
  it('produto simples: !!p.semFundo', () => {
    const [a, b] = entradasDaCategoria(cat('c', [prod('a', { semFundo: true }), prod('b')]));
    assert.equal(a.semFundo, true);
    assert.equal(b.semFundo, false);
  });

  it('grade de sabores: vem de cada opção, não do produto', () => {
    const p = prod('pizza', {
      semFundo: true,
      groups: [{
        id: 'g', title: 'Sabores', min: 1, max: 2, priceModel: 'max', fractional: true,
        options: [
          { id: 'x', title: 'X', price: 0, semFundo: true },
          { id: 'y', title: 'Y', price: 0 },
        ],
      }],
    });
    const [x, y] = entradasDaCategoria(cat('c', [p]));
    assert.equal(x.semFundo, true);
    assert.equal(y.semFundo, false);
  });
});

describe('escolherDestaques', () => {
  it('menu vazio: lista vazia', () => {
    assert.deepEqual(escolherDestaques([]), []);
  });

  it('combos primeiro, depois um de cada categoria por rodada, até 5', () => {
    const menu = [
      cat('promo', [prod('combo-1', { tag: 'Combo' }), prod('combo-2', { tag: 'Combo' })]),
      cat('a', [prod('a1'), prod('a2')]),
      cat('b', [prod('b1'), prod('b2')]),
    ];
    // combos (2); rodada 0: promo[0] já está, a1, b1 (total 4); rodada 1: promo[1] já está, a2 (total 5)
    assert.deepEqual(ids(menu), ['combo-1', 'combo-2', 'a1', 'b1', 'a2']);
  });

  it('a tag "combo" vale sem diferença de maiúscula e com espaços', () => {
    const menu = [cat('a', [prod('x', { tag: '  COMBO ' }), prod('y')])];
    assert.deepEqual(ids(menu), ['x', 'y']);
  });

  it('esgotados ficam de fora, inclusive os combos', () => {
    const menu = [
      cat('a', [prod('c1', { tag: 'Combo', soldOut: true }), prod('a1', { soldOut: true }), prod('a2')]),
    ];
    assert.deepEqual(ids(menu), ['a2']);
  });

  it('para em 5 mesmo com mais combos', () => {
    const combos = Array.from({ length: 7 }, (_, i) => prod('c' + i, { tag: 'Combo' }));
    assert.deepEqual(ids([cat('a', combos)]), ['c0', 'c1', 'c2', 'c3', 'c4']);
  });

  it('uma categoria só rende uma entrada por rodada, no máximo 4 rodadas', () => {
    const menu = [cat('a', Array.from({ length: 10 }, (_, i) => prod('a' + i)))];
    assert.deepEqual(ids(menu), ['a0', 'a1', 'a2', 'a3']);
  });

  it('rodadas: a 2ª pega o segundo de cada categoria, e para nas 4 rodadas', () => {
    const menu = [
      cat('a', [prod('a0'), prod('a1'), prod('a2'), prod('a3'), prod('a4')]),
      cat('b', [prod('b0')]),
    ];
    // rodada 0: a0, b0; rodada 1: a1; rodada 2: a2; rodada 3: a3 → 5 pelas rodadas; a4 nunca entra
    assert.deepEqual(ids(menu), ['a0', 'b0', 'a1', 'a2', 'a3']);
  });

  it('não repete entrada', () => {
    const menu = [cat('a', [prod('c1', { tag: 'Combo' }), prod('a1')])];
    const r = ids(menu);
    assert.equal(new Set(r).size, r.length);
    assert.deepEqual(r, ['c1', 'a1']);
  });

  it('produto com grupo de sabores entra pelos sabores, e o esgotado sai', () => {
    const p = prod('pizza', {
      groups: [{
        id: 'g', title: 'Sabores', min: 1, max: 2, priceModel: 'max', fractional: true,
        options: [
          { id: 's1', title: 'Sabor 1', price: 0, soldOut: true },
          { id: 's2', title: 'Sabor 2', price: 0 },
          { id: 's3', title: 'Sabor 3', price: 0 },
        ],
      }],
    });
    assert.deepEqual(ids([cat('c', [p])]), ['pizza:s2', 'pizza:s3']);
  });
});
