import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { entradasDaCategoria, partirTitulo } from '@/lib/menu';
import type { Category, Product } from '@/types/cardapio';

describe('menu.ts', () => {
  describe('partirTitulo', () => {
    it('extracts number and name from formatted title "01 · Calabresa"', () => {
      const result = partirTitulo('01 · Calabresa');
      assert.equal(result.num, '01');
      assert.equal(result.nome, 'Calabresa');
    });

    it('handles titles without number prefix', () => {
      const result = partirTitulo('Calabresa');
      assert.equal(result.num, '');
      assert.equal(result.nome, 'Calabresa');
    });

    it('handles empty string input', () => {
      const result = partirTitulo('');
      assert.equal(result.num, '');
      assert.equal(result.nome, '');
    });

    it('handles multi-digit numbers', () => {
      const result = partirTitulo('123 · Produto Especial');
      assert.equal(result.num, '123');
      assert.equal(result.nome, 'Produto Especial');
    });

    it('handles title with extra spaces around separator', () => {
      const result = partirTitulo('02   ·   Mussarela');
      assert.equal(result.num, '02');
      assert.equal(result.nome, 'Mussarela');
    });
  });

  describe('entradasDaCategoria', () => {
    it('returns empty array for category with no products', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries.length, 0);
    });

    it('maps simple products to entries', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [
          {
            id: 'p1',
            title: 'Pizza Calabresa',
            basePrice: 50,
            fromPrice: 0,
          },
          {
            id: 'p2',
            title: 'Pizza Margherita',
            basePrice: 45,
            fromPrice: 0,
          },
        ],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries.length, 2);
      assert.equal(entries[0].id, 'p1');
      assert.equal(entries[0].title, 'Pizza Calabresa');
      assert.equal(entries[0].price, 50);
    });

    it('uses fromPrice when available', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [
          {
            id: 'p1',
            title: 'Pizza',
            fromPrice: 45.50,
            basePrice: 50,
          },
        ],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries[0].price, 45.50);
    });

    it('marks product as aPartirDe when fromPrice is set', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [
          {
            id: 'p1',
            title: 'Pizza',
            fromPrice: 45.50,
            basePrice: 50,
          },
        ],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries[0].aPartirDe, true);
    });

    it('marks product as soldOut when flag is set', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [
          {
            id: 'p1',
            title: 'Pizza',
            basePrice: 50,
            fromPrice: 0,
            soldOut: true,
          },
        ],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries[0].soldOut, true);
    });

    it('expands single product with fractional flavor group into multiple entries', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [
          {
            id: 'pizza-p',
            title: 'Pizza',
            basePrice: 50,
            fromPrice: 0,
            groups: [
              {
                id: 'sabor',
                title: 'Sabor',
                fractional: true,
                min: 1,
                max: 1,
                priceModel: 'max',
                options: [
                  { id: 'calabresa', title: 'Calabresa', price: 0, imageId: 'cal' },
                  { id: 'margherita', title: 'Margherita', price: 0, imageId: 'marg' },
                ],
              },
            ],
          },
        ],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries.length, 2);
      assert.equal(entries[0].id, 'pizza-p:calabresa');
      assert.equal(entries[0].title, 'Calabresa');
      assert.equal(entries[1].id, 'pizza-p:margherita');
      assert.equal(entries[1].title, 'Margherita');
    });

    it('marks flavor options as aPartirDe', () => {
      const category: Category = {
        id: 'test',
        order: 1,
        title: 'Test',
        products: [
          {
            id: 'pizza-p',
            title: 'Pizza',
            basePrice: 50,
            fromPrice: 0,
            groups: [
              {
                id: 'sabor',
                title: 'Sabor',
                fractional: true,
                min: 1,
                max: 1,
                priceModel: 'max',
                options: [
                  { id: 'calabresa', title: 'Calabresa', price: 0 },
                  { id: 'margherita', title: 'Margherita', price: 0 },
                ],
              },
            ],
          },
        ],
      };
      const entries = entradasDaCategoria(category);
      assert.equal(entries[0].aPartirDe, true);
      assert.equal(entries[1].aPartirDe, true);
    });
  });
});
