/* Geocodificação e roteamento no cliente (Onda 2). Só serviços públicos e sem
   chave: Nominatim (busca e reversa) e OSRM (rota de carro), com linha direta
   calculada como último recurso. Sem tokens no JavaScript — a v5 priorizava o
   Mapbox quando havia chave; aqui, sem credencial no cliente, o caminho é
   sempre o público (mesmo visual de pinos, rota e mensagens da referência). */
import { BBOX_ENTREGA, CIDADES_ENTREGA, distanciaEmMetros, pontoDentroDaArea, semAcento } from './geo';
import { fetchJsonProvedor, type FetchProvedor } from './cep';

export interface Ponto { lat: number; lng: number }

interface ItemNominatim {
  lat: string; lon: string; type: string; name?: string; display_name?: string; address?: Record<string, string>;
}

/** Busca de texto livre (loja, bairro): primeiro resultado válido dentro da área. */
export async function geocodificarTexto(
  consulta: string,
  opcoes: { fetchImpl?: FetchProvedor; exigirArea?: boolean; prazoMs?: number } = {},
): Promise<Ponto | null> {
  const fetchImpl = opcoes.fetchImpl || ((u, i) => fetch(u, i));
  const exigirArea = opcoes.exigirArea !== false;
  const q = new URLSearchParams({
    format: 'jsonv2', limit: '10', countrycodes: 'br', addressdetails: '1',
    ...(exigirArea ? { viewbox: `${BBOX_ENTREGA[0]},${BBOX_ENTREGA[3]},${BBOX_ENTREGA[2]},${BBOX_ENTREGA[1]}`, bounded: '1' } : {}),
    q: consulta,
  });
  const r = await fetchJsonProvedor('https://nominatim.openstreetmap.org/search?' + q.toString(), { headers: { Accept: 'application/json' } }, fetchImpl, opcoes.prazoMs ?? 8000);
  if (!r.ok) return null;
  const itens = (await r.json()) as ItemNominatim[];
  for (const item of itens || []) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (exigirArea && !pontoDentroDaArea([lng, lat])) continue;
    return { lat, lng };
  }
  return null;
}

export type TipoPrecisao = 'exata' | 'rua' | 'bairro';

export interface DestinoLocalizado { ponto: Ponto; tipo: TipoPrecisao }

export class ErroLocalizacao extends Error {
  constructor(public codigo: 'fora-da-area' | 'nao-encontrado', mensagem: string) { super(mensagem); }
}

function cidadeDe(item: ItemNominatim): string {
  const a = item.address || {};
  return a.city || a.town || a.municipality || a.village || a.city_district || '';
}
function estadoDe(item: ItemNominatim): string {
  const a = item.address || {};
  return a.state || a['ISO3166-2-lvl4'] || '';
}

/** Busca pelo endereço de entrega com o mesmo casamento em três níveis da v5:
   número exato na rua, rua, e bairro. Coordenadas fora da área de entrega
   nunca passam: o erro 'fora-da-area' vira a mensagem de cidades atendidas. */
export async function localizarDestino(
  refs: { rua: string; numero: string; bairro: string; cidade: string; uf: string },
  opcoes: { fetchImpl?: FetchProvedor; prazoMs?: number } = {},
): Promise<DestinoLocalizado> {
  const fetchImpl = opcoes.fetchImpl || ((u, i) => fetch(u, i));
  const prazoMs = opcoes.prazoMs ?? 8000;
  const buscar = async (consulta: string, exigirArea: boolean): Promise<ItemNominatim[]> => {
    const q = new URLSearchParams({
      format: 'jsonv2', limit: '10', countrycodes: 'br', addressdetails: '1',
      ...(exigirArea ? { viewbox: `${BBOX_ENTREGA[0]},${BBOX_ENTREGA[3]},${BBOX_ENTREGA[2]},${BBOX_ENTREGA[1]}`, bounded: '1' } : {}),
      q: consulta,
    });
    const r = await fetchJsonProvedor('https://nominatim.openstreetmap.org/search?' + q.toString(), { headers: { Accept: 'application/json' } }, fetchImpl, prazoMs);
    if (!r.ok) return [];
    const itens = ((await r.json()) as ItemNominatim[]) || [];
    return itens.filter((item) => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon)));
  };
  const valida = (item: ItemNominatim): Ponto | null => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!CIDADES_ENTREGA.includes(semAcento(cidadeDe(item)))) return null;
    if (!['espirito santo', 'es'].includes(semAcento(estadoDe(item)))) return null;
    const pais = semAcento(item.address?.country_code || item.address?.country || '');
    if (!['br', 'brasil'].includes(pais)) return null;
    if (!pontoDentroDaArea([lng, lat])) return null;
    return { lat, lng };
  };

  const ruaRef = semAcento(refs.rua);
  const numeroRef = String(refs.numero || '').trim().toLowerCase();
  const temRua = ruaRef.length > 0;
  const cidadeRef = refs.cidade.trim();

  /* 1. endereço completo (rua + número + bairro + cidade + Estado). */
  const cheia = [[refs.rua, refs.numero].filter(Boolean).join(' '), refs.bairro, cidadeRef, 'Espírito Santo'].filter(Boolean).join(', ');
  const resultados = await buscar(cheia, true);
  const exata = resultados.find((item) => {
    const a = item.address || {};
    return temRua && numeroRef
      && (a.house_number || '').trim().toLowerCase() === numeroRef
      && semAcento(a.road || a.pedestrian || '') === ruaRef
      && valida(item);
  });
  if (exata) return { ponto: valida(exata) as Ponto, tipo: 'exata' };

  /* 2. rua (sem número e sem bairro). */
  if (temRua) {
    const consultaRua = [refs.rua, cidadeRef, 'Espírito Santo'].filter(Boolean).join(', ');
    const itens = await buscar(consultaRua, true);
    const porRua = itens.find((item) => {
      const a = item.address || {};
      const ruaItem = semAcento(a.road || a.pedestrian || a.residential || item.name || '');
      return ruaItem === ruaRef && valida(item);
    });
    if (porRua) return { ponto: valida(porRua) as Ponto, tipo: 'rua' };
  }

  /* 3. bairro (última tentativa: aproximação pelo bairro). */
  if (refs.bairro) {
    const consultaBairro = [refs.bairro, cidadeRef, 'Espírito Santo', 'Brasil'].filter(Boolean).join(', ');
    const itens = await buscar(consultaBairro, true);
    const porBairro = itens.find((item) => valida(item));
    if (porBairro) return { ponto: valida(porBairro) as Ponto, tipo: 'bairro' };
  }

  /* Distingue fora da área de um simples não encontrado revisando sem o recorte. */
  const semRecorte = await buscar(cheia, false);
  const fora = semRecorte.some((item) => {
    const cidadeItem = semAcento(cidadeDe(item));
    const regiaoItem = semAcento(estadoDe(item));
    return cidadeItem && (!CIDADES_ENTREGA.includes(cidadeItem) || regiaoItem === 'es');
  });
  if (fora) throw new ErroLocalizacao('fora-da-area', 'fora');
  throw new ErroLocalizacao('nao-encontrado', 'nao-achou');
}

export interface Rota { pontos: Ponto[]; distanciaMetros: number; duracaoSeg: number; direta: boolean }

/** Rota de carro: OSRM público, linha direta se o serviço não responder. */
export async function tracarRota(
  origem: Ponto, destino: Ponto, opcoes: { fetchImpl?: FetchProvedor; prazoMs?: number } = {},
): Promise<Rota> {
  const fetchImpl = opcoes.fetchImpl || ((u, i) => fetch(u, i));
  const url = `https://router.project-osrm.org/route/v1/driving/${origem.lng},${origem.lat};${destino.lng},${destino.lat}?overview=full&geometries=geojson`;
  try {
    const r = await fetchJsonProvedor(url, { headers: { Accept: 'application/json' } }, fetchImpl, opcoes.prazoMs ?? 9000);
    if (r.ok) {
      const d = await r.json();
      const rota = d && d.routes && d.routes[0];
      if (rota && Array.isArray(rota.geometry?.coordinates) && rota.geometry.coordinates.length >= 2) {
        return {
          pontos: rota.geometry.coordinates.map(([lng, lat]: [number, number]) => ({ lat, lng })),
          distanciaMetros: Number(rota.distance) || 0,
          duracaoSeg: Number(rota.duration) || 0,
          direta: false,
        };
      }
    }
  } catch {
    /* cai para a linha direta */
  }
  const distancia = distanciaEmMetros([origem.lat, origem.lng], [destino.lat, destino.lng]);
  return { pontos: [origem, destino], distanciaMetros: distancia, duracaoSeg: distancia / (20 / 3.6), direta: true };
}

export interface EnderecoReverso { rua: string; numero: string; bairro: string; cidade: string; uf: string; cep: string }

/** Reverso (coordenadas -> endereço) pelo Nominatim, para o botão "Usar minha
   localização". Devolve null quando nada é encontrado. */
export async function enderecoPorCoordenadas(
  lat: number, lng: number, opcoes: { fetchImpl?: FetchProvedor; prazoMs?: number } = {},
): Promise<EnderecoReverso | null> {
  const fetchImpl = opcoes.fetchImpl || ((u, i) => fetch(u, i));
  const r = await fetchJsonProvedor(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`,
    { headers: { Accept: 'application/json' } }, fetchImpl, opcoes.prazoMs ?? 8000,
  );
  if (!r.ok) return null;
  const d = await r.json();
  const a = d && d.address ? d.address : null;
  if (!a) return null;
  return {
    rua: a.road || a.pedestrian || a.residential || '',
    numero: a.house_number || '',
    bairro: a.suburb || a.neighbourhood || a.neighborhood || '',
    cidade: a.city || a.town || a.municipality || a.village || '',
    uf: semAcento(a.state || '') === 'espirito santo' ? 'ES' : a.state || '',
    cep: a.postcode || '',
  };
}
