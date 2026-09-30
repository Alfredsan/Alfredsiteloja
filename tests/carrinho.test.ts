import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarUid, adicionar, alterarQuantidade, remover, carregarDoStorage, salvarNoStorage } from '../src/lib/carrinho';
import type { LinhaCarrinho } from '../src/types/cardapio';

function criarLinha(overrides?: Partial<LinhaCarrinho>): LinhaCarrinho {
  return {
    productId: 'pizza-001',
    title: 'Pizza Margherita',
    imageId: 'img-001',
    qty: 1,
    unitPrice: 35.0,
    note: '',
    choices: [],
    ...overrides,
  };
}

test('adicionar cria linha nova com uid único', () => {
  const carrinho: LinhaCarrinho[] = [];
  const linha = criarLinha();
  const resultado = adicionar(carrinho, linha);

  assert.equal(resultado.length, 1);
  assert.ok(resultado[0].uid, 'linha sem uid');
  assert.equal(resultado[0].title, 'Pizza Margherita');
});

test('adicionar o mesmo item duas vezes cria linhas separadas', () => {
  const carrinho: LinhaCarrinho[] = [];
  const linha = criarLinha();

  const resultado1 = adicionar(carrinho, linha);
  const resultado2 = adicionar(resultado1, linha);

  assert.equal(resultado2.length, 2);
  assert.notEqual(resultado2[0].uid, resultado2[1].uid, 'uids iguais');
  assert.equal(resultado2[0].title, resultado2[1].title);
});

test('alterarQuantidade muda a quantidade', () => {
  const linha = criarLinha({ qty: 1 });
  linha.uid = 'uid-001';
  const carrinho = [linha];

  const resultado = alterarQuantidade(carrinho, 'uid-001', 5);

  assert.equal(resultado[0].qty, 5);
  assert.equal(resultado[0].uid, 'uid-001');
});

test('alterarQuantidade com qtd < 1 define mínimo 1', () => {
  const linha = criarLinha({ qty: 1 });
  linha.uid = 'uid-001';
  const carrinho = [linha];

  const resultado = alterarQuantidade(carrinho, 'uid-001', 0);

  assert.equal(resultado[0].qty, 1);
});

test('remover tira a linha do carrinho', () => {
  const linha1 = criarLinha({ productId: 'pizza-001', title: 'Margherita' });
  linha1.uid = 'uid-001';
  const linha2 = criarLinha({ productId: 'pizza-002', title: 'Calabresa' });
  linha2.uid = 'uid-002';
  const carrinho = [linha1, linha2];

  const resultado = remover(carrinho, 'uid-001');

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].uid, 'uid-002');
});

test('gerarUid gera strings únicas', () => {
  const uid1 = gerarUid();
  const uid2 = gerarUid();

  assert.ok(uid1);
  assert.ok(uid2);
  assert.notEqual(uid1, uid2);
});

// Testes de storage com mock do window e localStorage
test('carregarDoStorage com JSON inválido retorna []', () => {
  const mockStorage: Record<string, string> = {
    'chefepaulista/cart/v1': '{"invalid": "json"}',
  };
  const mockWindow = {
    localStorage: {
      getItem: (key: string) => mockStorage[key] || null,
    },
  };

  // Mock global.window
  const originalWindow = global.window;
  Object.defineProperty(global, 'window', {
    value: mockWindow,
    writable: true,
  });

  try {
    const resultado = carregarDoStorage();
    assert.deepEqual(resultado, [], 'deve retornar [] para JSON que não é array');
  } finally {
    Object.defineProperty(global, 'window', { value: originalWindow });
  }
});


test('carregarDoStorage com null retorna []', () => {
  const mockWindow = {
    localStorage: {
      getItem: () => null,
    },
  };

  const originalWindow = global.window;
  Object.defineProperty(global, 'window', {
    value: mockWindow,
    writable: true,
  });

  try {
    const resultado = carregarDoStorage();
    assert.deepEqual(resultado, []);
  } finally {
    Object.defineProperty(global, 'window', { value: originalWindow });
  }
});

test('carregarDoStorage com localStorage indisponível não quebra', () => {
  const mockWindow = {
    localStorage: {
      getItem: () => {
        throw new Error('localStorage blocked');
      },
    },
  };

  const originalWindow = global.window;
  Object.defineProperty(global, 'window', {
    value: mockWindow,
    writable: true,
  });

  try {
    const resultado = carregarDoStorage();
    assert.deepEqual(resultado, [], 'deve retornar [] quando localStorage lança erro');
  } finally {
    Object.defineProperty(global, 'window', { value: originalWindow });
  }
});
