import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveRecolherFoto } from '@/lib/modal';

test('deveRecolherFoto: abre quando scrollTop é zero', () => {
  assert.equal(deveRecolherFoto(0, true), false);
  assert.equal(deveRecolherFoto(0, false), false);
});

test('deveRecolherFoto: recolhe quando passa threshold de 72 e está aberto', () => {
  assert.equal(deveRecolherFoto(72, false), false);
  assert.equal(deveRecolherFoto(73, false), true);
});

test('deveRecolherFoto: mantém recolhido enquanto scrollTop > 16', () => {
  assert.equal(deveRecolherFoto(50, true), true);
  assert.equal(deveRecolherFoto(17, true), true);
});

test('deveRecolherFoto: abre quando scrollTop <= 16 e está recolhido', () => {
  assert.equal(deveRecolherFoto(16, true), false);
  assert.equal(deveRecolherFoto(15, true), false);
});

test('deveRecolherFoto: implementa histerese correta - 72 para fechar, 16 para abrir', () => {
  let recolhida = false;

  recolhida = deveRecolherFoto(70, recolhida);
  assert.equal(recolhida, false);

  recolhida = deveRecolherFoto(73, recolhida);
  assert.equal(recolhida, true);

  recolhida = deveRecolherFoto(50, recolhida);
  assert.equal(recolhida, true);

  recolhida = deveRecolherFoto(16, recolhida);
  assert.equal(recolhida, false);

  recolhida = deveRecolherFoto(72, recolhida);
  assert.equal(recolhida, false);

  recolhida = deveRecolherFoto(73, recolhida);
  assert.equal(recolhida, true);
});

/* ── P2e: formas dos grupos, capa do sabor e nome do modal (v5 nova, linhas 2117-2289 e 2466-2480) ── */
import { formaDoGrupo, capaDoSabor, nomeEspecifico, tituloDoGrupo } from '@/lib/modal';
import type { OptionGroup, Product } from '@/types/cardapio';

const op = (id: string, extra: object = {}) => ({ id, title: id, price: 0, ...extra });
const grupo = (extra: Partial<OptionGroup>, n = 3, comFoto = false): OptionGroup => ({
  id: 'g', title: 'G', min: 1, max: 1, priceModel: 'sum', fractional: false,
  options: Array.from({ length: n }, (_, i) => op(`o${i}`, comFoto ? { imageId: `img${i}` } : {})), ...extra,
});

test('formaDoGrupo: 2 a 4 opções obrigatórias, sem foto e sem fração viram caixas', () => {
  assert.equal(formaDoGrupo(grupo({}, 2)), 'caixas');
  assert.equal(formaDoGrupo(grupo({}, 4)), 'caixas');
  assert.equal(formaDoGrupo(grupo({}, 1)), 'lista');
  assert.equal(formaDoGrupo(grupo({}, 5)), 'lista');
});

test('formaDoGrupo: opcional (min 0) sem foto e sem fração vira linhas, qualquer quantidade', () => {
  assert.equal(formaDoGrupo(grupo({ min: 0, max: 3 }, 1)), 'linhas');
  assert.equal(formaDoGrupo(grupo({ min: 0, max: 3 }, 8)), 'linhas');
});

test('formaDoGrupo: com foto ou meio a meio é sempre lista (carrossel)', () => {
  assert.equal(formaDoGrupo(grupo({}, 3, true)), 'lista');
  assert.equal(formaDoGrupo(grupo({ min: 0 }, 3, true)), 'lista');
  assert.equal(formaDoGrupo(grupo({ fractional: true }, 3)), 'lista');
  assert.equal(formaDoGrupo(grupo({ fractional: true, min: 0 }, 3)), 'lista');
});

test('formaDoGrupo: grupo sem opções cai em lista só se for obrigatório; opcional vazio é linhas', () => {
  assert.equal(formaDoGrupo({ ...grupo({}, 0) }), 'lista');
  assert.equal(formaDoGrupo({ ...grupo({ min: 0 }, 0) }), 'linhas');
  assert.equal(formaDoGrupo({ ...grupo({}, 0), options: undefined as unknown as OptionGroup['options'] }), 'lista');
});

const pizza: Product = {
  id: 'p', title: 'Pizza', basePrice: 0, fromPrice: 0, art: 'pizza-classic', imageId: 'capa-produto', semFundo: false,
  groups: [
    { id: 'tam', title: 'Tamanho', min: 1, max: 1, priceModel: 'sum', fractional: false, options: [op('g', { imageId: 'nao-conta' })] },
    { id: 'sab', title: 'Escolha o sabor', min: 1, max: 2, priceModel: 'max', fractional: true, options: [
      op('s1', { title: '07 · Calabresa', imageId: 'calabresa-sem-fundo', semFundo: true }),
      op('s2', { title: '12 · Bauru', imageId: 'bauru' }),
      op('s3', { title: '20 · Sem foto' }),
    ] },
  ],
};

test('capaDoSabor: sem sabor escolhido fica a foto do produto', () => {
  assert.equal(capaDoSabor(pizza, {}), pizza);
  assert.equal(capaDoSabor(pizza, { sab: [] }), pizza);
});

test('capaDoSabor: o primeiro sabor com foto vira a capa, com a marca semFundo do sabor e a arte do produto', () => {
  assert.deepEqual(capaDoSabor(pizza, { sab: ['s1'] }), { imageId: 'calabresa-sem-fundo', semFundo: true, art: 'pizza-classic' });
  assert.deepEqual(capaDoSabor(pizza, { sab: ['s2'] }), { imageId: 'bauru', semFundo: false, art: 'pizza-classic' });
  assert.deepEqual(capaDoSabor(pizza, { sab: ['s2', 's1'] }), { imageId: 'bauru', semFundo: false, art: 'pizza-classic' });
});

test('capaDoSabor: sabor sem foto é pulado; só grupo meio a meio conta; id desconhecido é ignorado', () => {
  assert.deepEqual(capaDoSabor(pizza, { sab: ['s3', 's1'] }), { imageId: 'calabresa-sem-fundo', semFundo: true, art: 'pizza-classic' });
  assert.equal(capaDoSabor(pizza, { sab: ['s3'] }), pizza);
  assert.equal(capaDoSabor(pizza, { tam: ['g'] }), pizza);
  assert.equal(capaDoSabor(pizza, { sab: ['fantasma'] }), pizza);
});

test('capaDoSabor: produto sem grupos devolve o próprio produto', () => {
  const sem: Product = { id: 'x', title: 'X', basePrice: 1, fromPrice: 1 };
  assert.equal(capaDoSabor(sem, {}), sem);
});

test('nomeEspecifico: sem sabor, o título do produto; com sabores, sem o número e unidos por " / "', () => {
  assert.equal(nomeEspecifico(pizza, {}), 'Pizza');
  assert.equal(nomeEspecifico(pizza, { sab: ['s1'] }), 'Calabresa');
  assert.equal(nomeEspecifico(pizza, { sab: ['s1', 's2'] }), 'Calabresa / Bauru');
  assert.equal(nomeEspecifico(pizza, { sab: ['fantasma'] }), 'Pizza');
});

test('tituloDoGrupo: "Escolha o sabor" ganha a contagem; os outros ficam como estão', () => {
  assert.equal(tituloDoGrupo({ title: 'Escolha o sabor', max: 2 }), 'Escolha até 2 sabores');
  assert.equal(tituloDoGrupo({ title: '  escolha o SABOR ', max: 1 }), 'Escolha 1 sabor');
  assert.equal(tituloDoGrupo({ title: 'Tamanho', max: 1 }), 'Tamanho');
});
