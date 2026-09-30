/* Testes das regras de negócio com casos fixos.
   Os resultados esperados vieram do site ORIGINAL (HTML), gravados na Fase 3:
   se algum destes quebrar, o comportamento mudou em relação ao original.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import type { Cardapio, Product } from '../src/types/cardapio';
import { linePrice, isValid, groupError, montarLinha, alternarOpcao } from '../src/lib/pricing';
import { calcularTotais, validarCupom, montarMensagem, linkWhatsApp, numeroWhatsApp } from '../src/lib/checkout';
import { statusLoja } from '../src/lib/hours';
import { entradasDaCategoria, partirTitulo } from '../src/lib/menu';

const D = dados as unknown as Cardapio;
const produto = (id: string): Product => {
  const p = D.menu.flatMap((c) => c.products).find((x) => x.id === id);
  if (!p) throw new Error('produto não encontrado: ' + id);
  return p;
};
const bairro = (id: string) => D.bairros.find((b) => b.id === id)!;
const cupom = (codigo: string) => D.cupons.find((c) => c.codigo === codigo)!;
/* O real formatado usa espaço não separável (U+00A0) depois de "R$", no original e aqui.
   As mensagens esperadas foram capturadas com innerText, que troca esse espaço por um comum. */
const semNbsp = (s: string) => s.replace(/\u00a0/g, ' ');

test('meio a meio cobra o tamanho + o sabor mais caro + adicionais', () => {
  const p = produto('trad-g');
  const sel = { 'gt-t': ['grande'], 'gt-s': ['atum', 'americana'], 'gt-e': ['cobertura'] };
  assert.equal(linePrice(p, sel), 63);          // 56 (grande) + 0 (sabores) + 7 (cobertura)
  assert.equal(isValid(p, sel), true);
});

test('validação dos grupos: mínimo, máximo e mensagens', () => {
  const p = produto('trad-g');
  const tamanho = p.groups![0];
  assert.equal(groupError(tamanho, []), 'Escolha 1');
  const sabores = p.groups![1];
  assert.equal(groupError(sabores, ['a', 'b', 'c']), 'No máximo 2');
  assert.equal(isValid(p, { 'gt-s': ['atum'] }), false);   // falta o tamanho
});

test('não deixa passar do máximo de sabores (toggle do modal)', () => {
  const g = produto('trad-g').groups![1];
  let sel = {};
  sel = alternarOpcao(sel, g, 'atum');
  sel = alternarOpcao(sel, g, 'americana');
  sel = alternarOpcao(sel, g, 'caipira');                 // 3º sabor é ignorado
  assert.deepEqual(sel, { 'gt-s': ['atum', 'americana'] });
  sel = alternarOpcao(sel, g, 'atum');                    // desmarcar
  assert.deepEqual(sel, { 'gt-s': ['americana'] });
});

test('pedido de ENTREGA idêntico ao do site original (Fase 3)', () => {
  const lines = [
    montarLinha(produto('combo-1'), { 'c1-p1': ['frango-catupiry', 'bauru'], 'c1-b': ['coca'] }, 2, ''),
    montarLinha(produto('trad-g'), { 'gt-t': ['grande'], 'gt-s': ['atum', 'americana'], 'gt-e': ['cobertura'] }, 2, 'sem cebola'),
  ];
  const regiao = bairro('r2');
  const c = cupom('PIZZA20');
  const totais = calcularTotais({ lines, modo: 'delivery', regiao, cupom: c, cfg: D.loja });
  assert.equal(totais.total.toFixed(2), '197.77');
  const msg = montarMensagem({ lines, totais, cupom: c, modo: 'delivery', regiao, nome: 'Cliente Teste',
    endereco: 'Rua das Flores, 123', pagamento: 'dinheiro', troco: 'R$ 300,00', cfg: D.loja });
  assert.equal(semNbsp(msg), '*Pedido — Pizzaria Chefe Paulista*\n\n2x Combo 1 — R$ 109,98\n   • 1/2 01 · Frango c/ Catupiry\n   • 1/2 02 · Bauru\n   • Coca-Cola 1,5 L\n2x Pizza Tradicional — R$ 126,00\n   • Grande — 8 pedaços\n   • 1/2 17 · Atum\n   • 1/2 18 · Americana\n   • Cobertura extra\n   obs: sem cebola\n\nSubtotal: R$ 235,98\nDesconto (PIZZA20): -R$ 47,20\nEntrega (Alto Boa Vista): R$ 8,00\nTaxa de serviço: R$ 0,99\n*Total: R$ 197,77*\n\nCliente: Cliente Teste\nEndereço: Rua das Flores, 123, Alto Boa Vista\nPagamento: Dinheiro (troco para R$ 300,00)');
  assert.ok(linkWhatsApp(numeroWhatsApp(D.loja.whatsapp), msg).startsWith('https://wa.me/5527998442939?text=*Pedido%20%E2%80%94%20Pizzaria%20Chefe%20Paulis'));
});

test('pedido de RETIRADA idêntico ao do site original (Fase 3)', () => {
  const lines = [montarLinha(produto('trad-g'), { 'gt-s': ['caipira'], 'gt-t': ['broto'] }, 1, '')];
  const c = cupom('WELCOME5');
  const totais = calcularTotais({ lines, modo: 'retirada', regiao: null, cupom: c, cfg: D.loja });
  const msg = montarMensagem({ lines, totais, cupom: c, modo: 'retirada', regiao: null, nome: 'Retira Teste',
    endereco: '', pagamento: 'pix', troco: '', cfg: D.loja });
  assert.equal(semNbsp(msg), '*Pedido — Pizzaria Chefe Paulista*\n\n1x Pizza Tradicional — R$ 38,00\n   • Broto — 4 pedaços\n   • 20 · Caipira\n\nSubtotal: R$ 38,00\nDesconto (WELCOME5): -R$ 5,00\nRetirada no balcão\nTaxa de serviço: R$ 0,99\n*Total: R$ 33,99*\n\nCliente: Retira Teste\nPagamento: PIX');
});

test('cupons: minúsculas, frete só na entrega, inexistente', () => {
  const r = validarCupom('pizza20', D.cupons, 'delivery');
  assert.ok(r && r.ok && r.cupom.codigo === 'PIZZA20');
  assert.deepEqual(validarCupom('FRETEGRATIS', D.cupons, 'retirada'), { ok: false, erro: 'Este cupom só vale para entrega.', limpar: false });
  assert.deepEqual(validarCupom('NAOEXISTE', D.cupons, 'delivery'), { ok: false, erro: 'Cupom não encontrado ou expirado.', limpar: true });
  assert.equal(validarCupom('   ', D.cupons, 'delivery'), null);
});

test('pedido mínimo e taxa de serviço', () => {
  const lines = [montarLinha(produto('b1'), {}, 1, '')];      // Coca lata R$ 7
  const t = calcularTotais({ lines, modo: 'retirada', cfg: D.loja });
  assert.equal(t.falta, 8);                                    // mínimo R$ 15
  assert.equal(t.servico, 0.99);
  assert.equal(calcularTotais({ lines: [], modo: 'retirada', cfg: D.loja }).servico, 0);
});

test('horário da loja (18:00–23:30, fuso de São Paulo)', () => {
  assert.deepEqual(statusLoja(D.loja, new Date('2026-09-26T20:00:00-03:00')), { aberta: true, texto: 'Aberta até 23h30' });
  assert.deepEqual(statusLoja(D.loja, new Date('2026-09-30T04:50:00-03:00')), { aberta: false, texto: 'Abre hoje às 18h' });
  assert.deepEqual(statusLoja(D.loja, new Date('2026-09-30T23:45:00-03:00')), { aberta: false, texto: 'Abre amanhã às 18h' });
});

test('cardápio: categorias de um produto viram grade de sabores', () => {
  const trad = D.menu.find((c) => c.id === 'tradicionais')!;
  const es = entradasDaCategoria(trad);
  assert.equal(es.length, 14);
  assert.deepEqual(es[0].inicial, { 'gt-s': [es[0].id.split(':')[1]] });
  assert.equal(es[0].aPartirDe, true);
  const promo = D.menu.find((c) => c.id === 'promocoes')!;
  assert.equal(entradasDaCategoria(promo).length, 4);
  assert.deepEqual(partirTitulo('07 · Calabresa'), { num: '07', nome: 'Calabresa' });
});

test('Pizza Tradicional com seleção vazia não é válida', () => {
  const p = produto('trad-g');
  const sel = {};
  assert.equal(isValid(p, sel), false);
});

test('entrada de sabor traz inicial com gt-s, válida com tamanho Grande', () => {
  const trad = D.menu.find((c) => c.id === 'tradicionais')!;
  const es = entradasDaCategoria(trad);
  const entrada = es[0];
  const saborId = entrada.id.split(':')[1];

  assert.ok(entrada.inicial);
  assert.deepEqual(entrada.inicial, { 'gt-s': [saborId] });

  const p = produto('trad-g');
  const selComInicial = { ...entrada.inicial };
  assert.equal(isValid(p, selComInicial), false);

  const selComTamanho = { ...entrada.inicial, 'gt-t': ['grande'] };
  assert.equal(isValid(p, selComTamanho), true);
});
