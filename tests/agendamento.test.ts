/* Pedido agendado com a loja fechada (decisão do Alfredo em 03/10/2026):
   fora do horário o pedido é aceito, marcado como agendado e o cliente escolhe
   o horário dentro da próxima abertura. Com a loja aberta nada muda. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dados from '../src/data/cardapio.json';
import type { Cardapio, Loja } from '../src/types/cardapio';
import { proximaAbertura, horariosAgendamento, rotuloAgendamento, quandoAgendado } from '../src/lib/hours';
import { calcularTotais, montarMensagem } from '../src/lib/checkout';

const D = dados as unknown as Cardapio;
const linhas = [
  { uid: 'b1', productId: 'b1', title: 'Coca-Cola 350', art: 'can', imageId: '', qty: 1, unitPrice: 7, note: '', choices: [] },
];

test('loja aberta: não há agendamento', () => {
  assert.equal(proximaAbertura(D.loja, new Date('2026-09-26T20:00:00-03:00')), null);
});

test('de madrugada/à tarde: agenda para hoje às 18h', () => {
  const ab = proximaAbertura(D.loja, new Date('2026-09-30T15:00:00-03:00'));
  assert.deepEqual(ab, { quando: 'hoje', inicio: '18:00', fim: '23:30' });
});

test('depois do fechamento: agenda para amanhã às 18h', () => {
  const ab = proximaAbertura(D.loja, new Date('2026-09-30T23:45:00-03:00'));
  assert.deepEqual(ab, { quando: 'amanhã', inicio: '18:00', fim: '23:30' });
});

test('horários de 30 em 30 min, da abertura até 30 min antes de fechar', () => {
  const h = horariosAgendamento({ inicio: '18:00', fim: '23:30' });
  assert.equal(h[0], '18:00');
  assert.equal(h[h.length - 1], '23:00');
  assert.equal(h.length, 11);
});

test('faixa que passa da meia-noite gera horários depois das 00h', () => {
  const h = horariosAgendamento({ inicio: '22:00', fim: '01:00' });
  assert.deepEqual(h, ['22:00', '22:30', '23:00', '23:30', '00:00', '00:30']);
});

test('loja sem nenhum horário cadastrado: sem agendamento possível', () => {
  const fechadaSempre = { ...D.loja, semana: {} } as Loja;
  assert.equal(proximaAbertura(fechadaSempre, new Date('2026-09-30T15:00:00-03:00')), undefined);
});

test('rótulo do agendamento', () => {
  assert.equal(rotuloAgendamento({ quando: 'hoje', horario: '18:00' }, 'delivery'), 'entrega hoje às 18h');
  assert.equal(rotuloAgendamento({ quando: 'amanhã', horario: '19:30' }, 'retirada'), 'retirada amanhã às 19h30');
});

test('quando do agendamento, sem o modo (aviso da loja fechada na gaveta, 005a-2b)', () => {
  assert.equal(quandoAgendado({ quando: 'hoje', horario: '18:00' }), 'hoje às 18h');
  assert.equal(quandoAgendado({ quando: 'amanhã', horario: '19:30' }), 'amanhã às 19h30');
});

test('quando do agendamento é o mesmo trecho da marcação na mensagem', () => {
  const totais = calcularTotais({ lines: linhas, modo: 'retirada', cfg: D.loja });
  const ag = { quando: 'sexta', horario: '20:30' };
  const msg = montarMensagem({ lines: linhas, totais, modo: 'retirada', regiao: null, nome: 'Ana', endereco: '', pagamento: 'pix', troco: '', cfg: D.loja, agendamento: ag });
  assert.equal(msg.split('\n')[0], `*PEDIDO AGENDADO para ${quandoAgendado(ag)}* (enviado com a loja fechada)`);
});

test('mensagem do pedido agendado traz a marcação antes do título (formato da v5)', () => {
  const totais = calcularTotais({ lines: linhas, modo: 'retirada', cfg: D.loja });
  const base = { lines: linhas, totais, modo: 'retirada' as const, regiao: null, nome: 'Ana', endereco: '', pagamento: 'pix', troco: '', cfg: D.loja };
  const msg = montarMensagem({ ...base, agendamento: { quando: 'hoje', horario: '18:30' } });
  const L = msg.split('\n');
  assert.equal(L[0], '*PEDIDO AGENDADO para hoje às 18h30* (enviado com a loja fechada)');
  assert.equal(L[1], '');
  assert.equal(L[2], `*Pedido — ${D.loja.nome}*`);
  // sem agendamento a mensagem é exatamente a de antes
  assert.equal(montarMensagem({ ...base, agendamento: null }), montarMensagem(base));
  assert.equal(montarMensagem(base).split('\n')[1], '');
});
