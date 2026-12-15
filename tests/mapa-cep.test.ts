import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bairroDoCep, distanciaEmMetros, formatarCep, montarEndereco, pontoDentroDaArea, semAcento, soDigitos } from '@/lib/mapa/geo';
import { consultarCep, type FetchProvedor } from '@/lib/mapa/cep';

const resposta = (dados: unknown, status: number) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => (dados == null ? dados : JSON.parse(JSON.stringify(dados))) });

describe('mapa/geo', () => {
  it('formatarCep corta em 8 dígitos e põe o hífen', () => {
    assert.equal(formatarCep('29141-620'), '29141-620');
    assert.equal(formatarCep('29141620'), '29141-620');
    assert.equal(formatarCep('2914'), '2914');
    assert.equal(formatarCep('29141620abc9'), '29141-620');
  });
  it('soDigitos e semAcento normalizam', () => {
    assert.equal(soDigitos('29a1-41'), '29141');
    assert.equal(semAcento('Bela Auróra'), 'bela aurora');
    assert.equal(semAcento('CARIACICA'), 'cariacica');
  });
  it('bairroDoCep casa por nome e cidade, aceitando nome único', () => {
    const bairros = [
      { id: 'b1', nome: 'Bela Aurora', cidade: 'Cariacica', taxa: 5 },
      { id: 'b2', nome: 'Bela Aurora', cidade: 'Vila Velha', taxa: 7 },
      { id: 'b3', nome: 'Centro', cidade: 'Cariacica', taxa: 6 },
    ];
    assert.equal(bairroDoCep(bairros, { bairro: 'Bela Aurora', cidade: 'Cariacica' })?.id, 'b1');
    assert.equal(bairroDoCep(bairros, { bairro: 'Centro', cidade: 'Vila Velha' })?.id, 'b3');
    assert.equal(bairroDoCep(bairros, { bairro: '' }), null);
    assert.equal(bairroDoCep(bairros, { bairro: 'Inexistente' }), null);
  });
  it('distanciaEmMetros mede segmentos conhecidos', () => {
    // 1 grau de latitude ≈ 111 km; tolerância larga para o haversine.
    const d = distanciaEmMetros([-20.0, -40.0], [-20.1, -40.0]);
    assert.ok(d > 11_000 && d < 11_200, `esperava ~11.1 km, veio ${d}`);
    assert.equal(distanciaEmMetros([0, 0], [0, 0]), 0);
  });
  it('pontoDentroDaArea respeita a bbox da Grande Vitória', () => {
    assert.equal(pontoDentroDaArea([-40.37, -20.35]), true); // loja
    assert.equal(pontoDentroDaArea([-46.6, -23.5]), false); // São Paulo
  });
  it('montarEndereco junta rua, número e complemento no formato da v5', () => {
    assert.equal(montarEndereco('Rua X', ' 39 ', 'Apto 2'), 'Rua X, 39 — Apto 2');
    assert.equal(montarEndereco('Rua X', '', ''), 'Rua X');
    assert.equal(montarEndereco('Rua X', '39', 'Apto 2\nBloco B'), 'Rua X, 39 — Apto 2 · Bloco B');
  });
});

describe('mapa/cep.consultarCep', () => {
  const viacepOk = {
    ok: true,
    status: 200,
    json: async () => ({ logradouro: 'Rua Castelo Branco', bairro: 'Bela Aurora', localidade: 'Cariacica', uf: 'ES' }),
  };

  it('ViaCEP resolve o endereço', async () => {
    const fetchImpl: FetchProvedor = async () => viacepOk;
    const info = await consultarCep('29141-620', { fetchImpl });
    assert.deepEqual(info, { rua: 'Rua Castelo Branco', bairro: 'Bela Aurora', cidade: 'Cariacica', uf: 'ES' });
  });

  it('CEP inexistente (d.erro) devolve null', async () => {
    const fetchImpl: FetchProvedor = async () => resposta({ erro: true }, 200);
    assert.equal(await consultarCep('00000000', { fetchImpl }), null);
  });

  it('ViaCEP fora do ar cai para a BrasilAPI', async () => {
    const chamadas: string[] = [];
    const fetchImpl: FetchProvedor = async (url) => {
      chamadas.push(url);
      if (url.includes('viacep')) throw new Error('rede');
      return resposta({ street: 'Rua B', neighborhood: 'Centro', city: 'Vitória', state: 'ES' }, 200);
    };
    const info = await consultarCep('29010000', { fetchImpl });
    assert.equal(info?.rua, 'Rua B');
    assert.ok(chamadas.some((u) => u.includes('viacep')), 'consultou a ViaCEP primeiro');
    assert.ok(chamadas.some((u) => u.includes('brasilapi')), 'usou a BrasilAPI como alternativa');
  });

  it('BrasilAPI 404 também é CEP inexistente', async () => {
    const fetchImpl: FetchProvedor = async (url) =>
      url.includes('viacep') ? (() => { throw new Error('fora'); })() : resposta({}, 404);
    assert.equal(await consultarCep('29010222', { fetchImpl }), null);
  });

  it('sem nenhuma fonte responde, lança (a UI volta para a lista manual)', async () => {
    const fetchImpl: FetchProvedor = async () => { throw new Error('sem rede'); };
    await assert.rejects(() => consultarCep('29010333', { fetchImpl }));
  });

  it('CEP malformado não sai da memória do cliente', async () => {
    const fetchImpl: FetchProvedor = async () => { throw new Error('não deveria chamar'); };
    await assert.rejects(() => consultarCep('123', { fetchImpl }));
  });
});
