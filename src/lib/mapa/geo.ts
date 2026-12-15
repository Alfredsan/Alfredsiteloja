/* Geografia da área de entrega (Onda 2, referencia.html linhas 4018–4047).
   Geometrias simples de coordenadas, normalização de texto e o contrato das
   cidades atendidas. O cliente só conhece coordenadas da loja e área de
   entrega: nenhuma credencial, nenhuma chamada de rede aqui. */
import type { Bairro } from '@/types/cardapio';

export const CIDADES_ENTREGA = ['cariacica', 'vila velha', 'vitoria'];
/* [oeste, sul, leste, norte] — bbox da Grande Vitória, igual à referência. */
export const BBOX_ENTREGA = [-40.55, -20.48, -40.24, -20.23] as const;
/* Coordenadas e endereço da loja que a v5 usa como referência fixa (linhas 4071–4073),
   até o contrato de dados trazer latitude/longitude próprios (pedido ao Claude Code em
   relatorio-tecnico-claude-code.md). O nome da loja vem dos dados reais (loja.nome). */
export const LOJA_REFERENCIA = { lat: -20.351463, lng: -40.370671 } as const;

export const soDigitos = (s: unknown) => String(s || '').replace(/\D/g, '');

/** "2914162" -> "29141-62"; corta em 8 dígitos. */
export const formatarCep = (s: string) => {
  const d = soDigitos(s).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/** Minúsculas sem acento, usado para casar nomes. */
export const semAcento = (s: unknown) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Haversine em metros entre [lat, lng] e [lat, lng]. */
export function distanciaEmMetros([lat1, lng1]: readonly [number, number], [lat2, lng2]: readonly [number, number]): number {
  const rad = (graus: number) => (graus * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function pontoDentroDaArea([lng, lat]: readonly [number, number]): boolean {
  return lng >= BBOX_ENTREGA[0] && lng <= BBOX_ENTREGA[2] && lat >= BBOX_ENTREGA[1] && lat <= BBOX_ENTREGA[3];
}

export interface InfoDoCep { bairro?: string; cidade?: string; uf?: string }

/** Acha o bairro cadastrado que corresponde ao do CEP: nome igual (sem acento,
 *  sem caixa) e mesma cidade; se a cidade não bater mas o nome for único,
 *  aceita também (regra da referência, linha 4006). */
export function bairroDoCep(bairros: Bairro[], info: InfoDoCep): Bairro | null {
  const nb = semAcento(info && info.bairro);
  if (!nb) return null;
  const nc = semAcento(info.cidade);
  const mesmos = bairros.filter((b) => semAcento(b.nome) === nb);
  return mesmos.find((b) => !b.cidade || semAcento(b.cidade) === nc) || (mesmos.length === 1 ? mesmos[0] : null);
}

/** O endereço completo em uma linha: "rua, número" e o complemento separado
 *  por travessão (formato da v5, linha 4717). */
export const montarEndereco = (rua: string, numero: string, complemento: string) =>
  [[rua.trim(), numero.trim()].filter(Boolean).join(', '), complemento.trim().replace(/\s*\n\s*/g, ' · ')].filter(Boolean).join(' — ');
