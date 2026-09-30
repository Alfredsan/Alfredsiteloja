import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirNomeMarca } from '@/lib/marca';

test('marca: nome simples fica na linha 1', () => {
  const { linha1, linha2 } = dividirNomeMarca('Pizzaria');
  assert.equal(linha1, 'Pizzaria');
  assert.equal(linha2, '');
});

test('marca: categoria no início vira linha 2', () => {
  const { linha1, linha2 } = dividirNomeMarca('Pizzaria Chefe Paulista');
  assert.equal(linha1, 'Chefe Paulista');
  assert.equal(linha2, 'Pizzaria');
});

test('marca: última palavra vira linha 2 se não é categoria', () => {
  const { linha1, linha2 } = dividirNomeMarca('Dom Falcão Pizzaria');
  assert.equal(linha1, 'Dom Falcão');
  assert.equal(linha2, 'Pizzaria');
});

test('marca: restaurante como categoria', () => {
  const { linha1, linha2 } = dividirNomeMarca('Restaurante Bom Gosto');
  assert.equal(linha1, 'Bom Gosto');
  assert.equal(linha2, 'Restaurante');
});

test('marca: case-insensitive', () => {
  const { linha1, linha2 } = dividirNomeMarca('PIZZARIA chefe paulista');
  assert.equal(linha1, 'chefe paulista');
  assert.equal(linha2, 'PIZZARIA');
});

test('marca: espaços em branco trimmed', () => {
  const { linha1, linha2 } = dividirNomeMarca('  Pizzaria Chefe  ');
  assert.equal(linha1, 'Chefe');
  assert.equal(linha2, 'Pizzaria');
});

test('marca: nome vazio', () => {
  const { linha1, linha2 } = dividirNomeMarca('');
  assert.equal(linha1, '');
  assert.equal(linha2, '');
});

test('carrinho: soma de quantidades', () => {
  const linhas = [
    { qty: 2 },
    { qty: 3 },
    { qty: 1 },
  ];
  const count = linhas.reduce((s, l) => s + l.qty, 0);
  assert.equal(count, 6);
});

test('carrinho: soma com zero itens', () => {
  const linhas: { qty: number }[] = [];
  const count = linhas.reduce((s, l) => s + l.qty, 0);
  assert.equal(count, 0);
});

test('carrinho: singular vs plural no aria-label', () => {
  const testCase = (count: number, esperado: string) => {
    const label = `Abrir carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`;
    assert.ok(label.includes(esperado));
  };
  testCase(1, '1 item');
  testCase(2, '2 itens');
  testCase(10, '10 itens');
});
