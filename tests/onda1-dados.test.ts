/* Onda 1, frente de dados: consultas alinhadas ao contrato v1, tipo do cupom e
   caminho padrão das fotos. Não depende de rede: usa as fixtures do Supabase. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONSULTAS, LOJA_ID, montarCardapio } from '../src/lib/cardapioSupabase';
import { fotoUrl } from '../src/lib/fotos';
import type { Cupom } from '../src/types/cardapio';
import respostasApos from './fixtures/supabase-respostas-apos-passo2.json';

const consulta = (nome: keyof typeof CONSULTAS) => CONSULTAS[nome] as string;

test('toda consulta filtra a loja do contrato pelo loja_id', () => {
  for (const nome of Object.keys(CONSULTAS) as (keyof typeof CONSULTAS)[]) {
    assert.ok(consulta(nome).includes(`loja_id=eq.${LOJA_ID}`), `${nome} sem filtro de loja_id`);
  }
  assert.equal(LOJA_ID, '00000000-0000-0000-0000-000000000001');
});

test('listas públicas trazem só ativos e ordenam por posicao', () => {
  for (const nome of ['bairros', 'cupons'] as const) {
    assert.ok(consulta(nome).includes('ativo=eq.true'), `${nome} sem ativo=eq.true`);
    assert.ok(consulta(nome).includes('order=posicao.asc'), `${nome} sem ordem por posicao`);
  }
  assert.ok(consulta('horarios').includes('order=dia.asc,posicao.asc'));
  assert.ok(consulta('categorias').includes('order=posicao.asc'));
  assert.ok(consulta('categorias').includes('produtos.grupos_opcoes.opcoes.order=posicao.asc'));
});

test('a loja é lida pela linha da loja_id, com limit=1', () => {
  assert.ok(consulta('loja').includes(`loja_id=eq.${LOJA_ID}`));
  assert.ok(consulta('loja').includes('limit=1'));
});

test('a categoria recebe a ordem de posicao, não da coluna legada ordem', () => {
  const r = JSON.parse(JSON.stringify(respostasApos));
  r.categorias[0].ordem = 99;
  r.categorias[0].posicao = 0;
  const c = montarCardapio(r);
  assert.equal(c.menu[0].order, 0);
});

test('Cupom.usoUnico é opcional e não vem do banco (a coluna não existe na homologação)', () => {
  const c = montarCardapio(JSON.parse(JSON.stringify(respostasApos)));
  assert.equal(c.cupons.length > 0, true);
  assert.equal(c.cupons[0].usoUnico, undefined);
  const local: Cupom = { codigo: 'UNICO', tipo: 'valor', valor: 5, rotulo: 'R$ 5', usoUnico: true };
  assert.equal(local.usoUnico, true);
});

test('foto padrão vai para /fotos/<id> com extensão, nunca para /_blob', () => {
  assert.equal(fotoUrl('calabresa'), '/fotos/calabresa.webp');       // mapa existente
  assert.equal(fotoUrl('foto-desconhecida'), '/fotos/foto-desconhecida.webp');
  assert.equal(fotoUrl('foto-desconhecida.jpg'), '/fotos/foto-desconhecida.jpg');
  for (const id of ['calabresa', 'foto-desconhecida', 'foto-desconhecida.jpg']) {
    assert.doesNotMatch(fotoUrl(id), /_blob/);
  }
});
