/* BUG-02 (reprodução, sem correção): link do WhatsApp do pedido agendado com a loja fechada.
   A parte de horário (qual "próxima abertura") deve passar: o defeito, se houver, está no texto.
   A parte do texto compara com o que o verificar (sprint2_checkout) espera: o cabeçalho
   "*PEDIDO AGENDADO para <quando> às 18h* (enviado com a loja fechada)" antes do título.
   Hoje o código monta "*PEDIDO AGENDADO: retirada <quando> às 18h*" depois do título
   (decisão de 03/10, também nos testes agendamento.test.ts e pedido.spec.ts). FALHA de propósito. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import type { Cardapio } from '../src/types/cardapio';
import { proximaAbertura, hhmm } from '../src/lib/hours';
import { calcularTotais, montarMensagem } from '../src/lib/checkout';

const D = dados as unknown as Cardapio;
const linhas = [
  { uid: 'p1', productId: 'p1', title: 'Pizza Tradicional', art: 'pizza', imageId: '', qty: 1, unitPrice: 38, note: '', choices: [] },
];

const casos: [string, string, string][] = [
  ['16h (antes de abrir)', '2026-09-26T16:00:00-03:00', 'hoje'],
  ['23:45 (depois de fechar)', '2026-09-26T23:45:00-03:00', 'amanhã'],
  ['02h (madrugada)', '2026-09-27T02:00:00-03:00', 'hoje'],
];

for (const [nome, iso, quandoEsperado] of casos) {
  test(`${nome}: próxima abertura certa (passa)`, () => {
    const ab = proximaAbertura(D.loja, new Date(iso));
    assert.equal(ab?.quando, quandoEsperado);
    assert.equal(ab?.inicio, '18:00');
  });

  test(`${nome}: cabeçalho do agendamento igual ao do original (FALHA)`, () => {
    const ab = proximaAbertura(D.loja, new Date(iso));
    assert.ok(ab, 'a loja tem que estar fechada neste horário');
    const q = `${ab.quando} às ${hhmm(ab.inicio)}`;
    const totais = calcularTotais({ lines: linhas, modo: 'retirada', cfg: D.loja });
    const msg = montarMensagem({
      lines: linhas, totais, modo: 'retirada', regiao: null, nome: 'Cliente', endereco: '',
      pagamento: 'pix', troco: '', cfg: D.loja, agendamento: { quando: ab.quando, horario: ab.inicio },
    });
    const L = msg.split('\n');
    // como o original + linha de agendamento, conforme o sprint2_checkout
    assert.equal(L[0], `*PEDIDO AGENDADO para ${q}* (enviado com a loja fechada)`);
    assert.equal(L[1], '');
    assert.equal(L[2], `*Pedido — ${D.loja.nome}*`);
  });
}
