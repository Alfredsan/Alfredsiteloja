/* Testes unitários de pricing.ts — cálculo de preços, validação e montagem de linha do carrinho.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupPrice, linePrice, groupError, isValid, alternarOpcao, montarLinha } from '../src/lib/pricing';
import type { OptionGroup, Product, Selecao } from '../src/types/cardapio';

// Fixtures
const mockGroup = (overrides?: Partial<OptionGroup>): OptionGroup => ({
  id: 'g1',
  title: 'Tamanho',
  min: 1,
  max: 1,
  priceModel: 'max',
  fractional: false,
  options: [
    { id: 'opt1', title: 'P', price: 10 },
    { id: 'opt2', title: 'M', price: 15 },
    { id: 'opt3', title: 'G', price: 20 },
  ],
  ...overrides,
});

const mockProduct = (overrides?: Partial<Product>): Product => ({
  id: 'prod1',
  title: 'Pizza',
  art: 'Pizza clássica',
  imageId: 'img1',
  basePrice: 25,
  fromPrice: 25,
  groups: [mockGroup()],
  ...overrides,
});

test('groupPrice com modelo max', () => {
  assert.equal(groupPrice([10, 20, 15], 'max'), 20);
  assert.equal(groupPrice([5], 'max'), 5);
  assert.equal(groupPrice([], 'max'), 0);
});

test('groupPrice com modelo avg', () => {
  assert.equal(groupPrice([10, 20], 'avg'), 15);
  assert.equal(groupPrice([10], 'avg'), 10);
  assert.equal(groupPrice([], 'avg'), 0);
});

test('groupPrice com modelo sum', () => {
  assert.equal(groupPrice([10, 20, 5], 'sum'), 35);
  assert.equal(groupPrice([10], 'sum'), 10);
  assert.equal(groupPrice([], 'sum'), 0);
});

test('linePrice sem grupos', () => {
  const p = mockProduct({ groups: undefined, basePrice: 25 });
  assert.equal(linePrice(p, {}), 25);
});

test('linePrice com grupo preço max', () => {
  const p = mockProduct();
  const sel: Selecao = { g1: ['opt3'] }; // Escolhe G (20)
  assert.equal(linePrice(p, sel), 45); // 25 (base) + 20 (opção)
});

test('linePrice com múltiplos grupos', () => {
  const g2 = mockGroup({ id: 'g2', title: 'Cobertura', priceModel: 'sum' });
  const p = mockProduct({ groups: [mockGroup(), g2] });
  const sel: Selecao = { g1: ['opt2'], g2: ['opt1', 'opt3'] }; // M + cobertura
  assert.equal(linePrice(p, sel), 70); // 25 (base) + 15 (M) + (10 + 20) cobertura
});

test('linePrice ignora opção não encontrada', () => {
  const p = mockProduct();
  const sel: Selecao = { g1: ['inexistente'] };
  assert.equal(linePrice(p, sel), 25); // só base
});

test('linePrice trata basePrice inválido ou ausente', () => {
  const p = mockProduct({ basePrice: undefined as any });
  assert.equal(linePrice(p, {}), 0);
});

test('groupError: falta de seleção', () => {
  const g = mockGroup({ min: 1, max: 1 });
  assert.equal(groupError(g, []), 'Escolha 1');
});

test('groupError: min === max', () => {
  const g = mockGroup({ min: 2, max: 2 });
  assert.equal(groupError(g, []), 'Escolha 2');
  assert.equal(groupError(g, ['a', 'b']), null);
});

test('groupError: min < max', () => {
  const g = mockGroup({ min: 1, max: 3 });
  assert.equal(groupError(g, []), 'Escolha ao menos 1');
  assert.equal(groupError(g, ['a']), null);
  assert.equal(groupError(g, ['a', 'b', 'c']), null);
});

test('groupError: ultrapassa max', () => {
  const g = mockGroup({ min: 1, max: 2 });
  assert.equal(groupError(g, ['a', 'b', 'c']), 'No máximo 2');
});

test('isValid retorna true se todos os grupos são válidos', () => {
  const p = mockProduct();
  const sel: Selecao = { g1: ['opt1'] };
  assert.equal(isValid(p, sel), true);
});

test('isValid retorna false se algum grupo é inválido', () => {
  const p = mockProduct();
  const sel: Selecao = { g1: [] }; // Vazio, mas min=1
  assert.equal(isValid(p, sel), false);
});

test('isValid trata produto sem grupos', () => {
  const p = mockProduct({ groups: undefined });
  assert.equal(isValid(p, {}), true);
});

test('alternarOpcao: remove se já selecionada', () => {
  const g = mockGroup();
  const sel: Selecao = { g1: ['opt1'] };
  const result = alternarOpcao(sel, g, 'opt1');
  assert.deepEqual(result.g1, []);
});

test('alternarOpcao: adiciona se não está selecionada (max=1)', () => {
  const g = mockGroup({ max: 1 });
  const sel: Selecao = { g1: ['opt1'] };
  const result = alternarOpcao(sel, g, 'opt2');
  assert.deepEqual(result.g1, ['opt2']); // Substitui
});

test('alternarOpcao: adiciona sem ultrapassar max (max > 1)', () => {
  const g = mockGroup({ max: 2 });
  const sel: Selecao = { g1: ['opt1'] };
  const result = alternarOpcao(sel, g, 'opt2');
  assert.deepEqual(result.g1, ['opt1', 'opt2']);
});

test('alternarOpcao: não adiciona se já está no max', () => {
  const g = mockGroup({ max: 2 });
  const sel: Selecao = { g1: ['opt1', 'opt2'] };
  const result = alternarOpcao(sel, g, 'opt3');
  assert.deepEqual(result.g1, ['opt1', 'opt2']); // Sem mudança
});

test('alternarOpcao com grupo vazio', () => {
  const g = mockGroup();
  const sel: Selecao = {};
  const result = alternarOpcao(sel, g, 'opt1');
  assert.deepEqual(result.g1, ['opt1']);
});

test('montarLinha cria estrutura correta', () => {
  const p = mockProduct();
  const sel: Selecao = { g1: ['opt2'] };
  const linha = montarLinha(p, sel, 2, 'sem cebola');

  assert.equal(linha.productId, 'prod1');
  assert.equal(linha.title, 'Pizza');
  assert.equal(linha.imageId, 'img1');
  assert.equal(linha.qty, 2);
  assert.equal(linha.note, 'sem cebola');
  assert.equal(linha.unitPrice, 40); // 25 + 15
});

test('montarLinha com imageId ausente usa vazio', () => {
  const p = mockProduct({ imageId: undefined as any });
  const linha = montarLinha(p, {}, 1, '');
  assert.equal(linha.imageId, '');
});

test('montarLinha monta choices corretamente', () => {
  const g = mockGroup();
  const p = mockProduct({ groups: [g] });
  const sel: Selecao = { g1: ['opt1', 'opt3'] };
  const linha = montarLinha(p, sel, 1, '');

  assert.equal(linha.choices.length, 2);
  assert.equal(linha.choices[0].groupId, 'g1');
  assert.equal(linha.choices[0].title, 'P');
  assert.equal(linha.choices[1].title, 'G');
});

test('montarLinha com grupo fractional', () => {
  const g = mockGroup({ fractional: true });
  const p = mockProduct({ groups: [g] });
  const sel: Selecao = { g1: ['opt1', 'opt2'] };
  const linha = montarLinha(p, sel, 1, '');

  assert.equal(linha.choices[0].fraction, '1/2 P');
  assert.equal(linha.choices[1].fraction, '1/2 M');
});

test('montarLinha com grupo fractional e uma opção não usa fração', () => {
  const g = mockGroup({ fractional: true });
  const p = mockProduct({ groups: [g] });
  const sel: Selecao = { g1: ['opt1'] };
  const linha = montarLinha(p, sel, 1, '');

  assert.equal(linha.choices[0].fraction, null);
});
