import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { enderecoPorCoordenadas, ErroLocalizacao, geocodificarTexto, localizarDestino, tracarRota } from '@/lib/mapa/provedores';
import type { FetchProvedor } from '@/lib/mapa/cep';

const resposta = (dados: unknown, status: number) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => (dados == null ? dados : JSON.parse(JSON.stringify(dados))) });

const nominatim = (item: Record<string, unknown>) => resposta([item], 200);

describe('mapa/provedores.tracarRota', () => {
  it('usa o trajeto do OSRM quando responde', async () => {
    const fetchImpl: FetchProvedor = async () => resposta({ routes: [{ geometry: { coordinates: [[-40.37, -20.35], [-40.36, -20.34], [-40.35, -20.33]] }, distance: 1234.5, duration: 300 }] }, 200);
    const rota = await tracarRota({ lat: -20.35, lng: -40.37 }, { lat: -20.33, lng: -40.35 }, { fetchImpl });
    assert.equal(rota.direta, false);
    assert.equal(rota.distanciaMetros, 1234.5);
    assert.equal(rota.pontos.length, 3);
    assert.deepEqual(rota.pontos[0], { lat: -20.35, lng: -40.37 });
  });

  it('sem OSRM, cai na linha direta com distância haversine', async () => {
    const fetchImpl: FetchProvedor = async () => { throw new Error('sem rede'); };
    const rota = await tracarRota({ lat: -20.35, lng: -40.37 }, { lat: -20.36, lng: -40.37 }, { fetchImpl });
    assert.equal(rota.direta, true);
    assert.equal(rota.pontos.length, 2);
    assert.ok(rota.distanciaMetros > 1000);
  });
});

describe('mapa/provedores.geocodificarTexto', () => {
  it('devolve a primeira coordenada válida da área', async () => {
    const fetchImpl: FetchProvedor = async () => nominatim({ lat: '-20.351', lon: '-40.370' });
    const ponto = await geocodificarTexto('Pizzaria Chefe Paulista', { fetchImpl });
    assert.deepEqual(ponto, { lat: -20.351, lng: -40.37 });
  });

  it('ignora resultados fora da área e devolve null no fim', async () => {
    const fetchImpl: FetchProvedor = async () => nominatim({ lat: '-23.55', lon: '-46.63' });
    assert.equal(await geocodificarTexto('qualquer', { fetchImpl }), null);
  });

  it('resposta vazia devolve null', async () => {
    const fetchImpl: FetchProvedor = async () => resposta([], 200);
    assert.equal(await geocodificarTexto('qualquer', { fetchImpl }), null);
  });
});

describe('mapa/provedores.localizarDestino', () => {
  const refs = { rua: 'Rua Castelo Branco', numero: '39', bairro: 'Bela Aurora', cidade: 'Cariacica', uf: 'ES' };

  it('número exato na rua bate como exata', async () => {
    const fetchImpl: FetchProvedor = async () => nominatim({
      lat: '-20.3451', lon: '-40.3701',
      address: { road: 'Rua Castelo Branco', house_number: '39', suburb: 'Bela Aurora', city: 'Cariacica', state: 'Espírito Santo', country_code: 'br' },
    });
    const r = await localizarDestino(refs, { fetchImpl });
    assert.equal(r.tipo, 'exata');
  });

  it('sem número, bate a rua', async () => {
    const fetchImpl: FetchProvedor = async () => nominatim({
      lat: '-20.3451', lon: '-40.3701',
      address: { road: 'Rua Castelo Branco', suburb: 'Bela Aurora', city: 'Cariacica', state: 'Espírito Santo', country_code: 'br' },
    });
    const r = await localizarDestino({ ...refs, numero: '' }, { fetchImpl });
    assert.equal(r.tipo, 'rua');
  });

  it('sem rua nem número, aproxima pelo bairro', async () => {
    const fetchImpl: FetchProvedor = async () => nominatim({
      lat: '-20.3451', lon: '-40.3701',
      address: { suburb: 'Bela Aurora', city: 'Cariacica', state: 'Espírito Santo', country_code: 'br' },
    });
    const r = await localizarDestino({ ...refs, rua: '', numero: '' }, { fetchImpl });
    assert.equal(r.tipo, 'bairro');
  });

  it('cidade fora da área vira erro fora-da-area', async () => {
    const fetchImpl: FetchProvedor = async () => nominatim({
      lat: '-23.5505', lon: '-46.6333',
      address: { road: 'Av Paulista', city: 'São Paulo', state: 'São Paulo', country_code: 'br' },
    });
    await assert.rejects(
      () => localizarDestino({ ...refs, rua: 'Av Paulista', cidade: 'São Paulo' }, { fetchImpl }),
      (e: unknown) => e instanceof ErroLocalizacao && e.codigo === 'fora-da-area',
    );
  });

  it('sem nenhum resultado, erro nao-encontrado', async () => {
    const fetchImpl: FetchProvedor = async () => resposta([], 200);
    await assert.rejects(
      () => localizarDestino({ ...refs, rua: 'Rua Nenhuma', numero: '999', bairro: 'Bairro Nenhum' }, { fetchImpl }),
      (e: unknown) => e instanceof ErroLocalizacao && e.codigo === 'nao-encontrado',
    );
  });
});

describe('mapa/provedores.enderecoPorCoordenadas', () => {
  it('traduz o reverso do Nominatim', async () => {
    const fetchImpl: FetchProvedor = async () => resposta({
      address: { road: 'Rua Castelo Branco', house_number: '39', suburb: 'Bela Aurora', city: 'Cariacica', state: 'Espírito Santo', postcode: '29141-620' },
    }, 200);
    const info = await enderecoPorCoordenadas(-20.35, -40.37, { fetchImpl });
    assert.equal(info?.rua, 'Rua Castelo Branco');
    assert.equal(info?.numero, '39');
    assert.equal(info?.uf, 'ES');
    assert.equal(info?.cep, '29141-620');
  });

  it('sem endereço na resposta, null', async () => {
    const fetchImpl: FetchProvedor = async () => resposta({}, 200);
    assert.equal(await enderecoPorCoordenadas(-20.33, -40.33, { fetchImpl }), null);
  });
});
