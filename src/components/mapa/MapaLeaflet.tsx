'use client';

/* Motor do mapa (Onda 2): porte da versão MAPA da v5 (referencia.html 4054–4482)
   para React + Leaflet instalado. Diferenças conscientes:
   - sem chave Mapbox no cliente (regra de credenciais): tiles sempre OSM,
     geocodificação Nominatim e rota OSRM (lib/mapa/provedores), com a mesma
     aparência de pinos, popups e linha animada da v5;
   - coordenadas da loja: tenta geocodificar o endereço real (loja.endereco) e usa
     a coordenada de referência da v5 como reserva (pedido de lat/lng no contrato
     segue com o Claude Code);
   - textos vindos do banco (nome/endereço da loja) são escapados antes de virar
     HTML do popup.
   O componente nunca é importado no servidor: entra só via wrapper com
   next/dynamic ssr:false (MapaLoja/MapaEntrega/MapaRetirada). */
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { BBOX_ENTREGA, CIDADES_ENTREGA, LOJA_REFERENCIA, semAcento } from '@/lib/mapa/geo';
import {
  enderecoPorCoordenadas, ErroLocalizacao, geocodificarTexto, localizarDestino, tracarRota, type Ponto,
} from '@/lib/mapa/provedores';

const escapar = (s: string) =>
  String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface EnderecoEncontrado {
  rua?: string; numero?: string; bairro?: string; cidade?: string; uf?: string; cep?: string;
}

interface MapaLeafletProps {
  className?: string;
  label: string;
  /** Busca de entrega: 'cep|rua|numero' (formato da v5). */
  destino?: string;
  bairroDestino?: string;
  cidadeDestino?: string;
  ufDestino?: string;
  /** Só o pino da loja (seção da loja e retirada): sem busca de endereço. */
  fixo?: boolean;
  /** Retirada: n muda -> geolocalização + rota até a loja. */
  rotaSolicitada?: number;
  /** Entrega: n muda -> geolocalização preenche o endereço (callbacks acima). */
  localizacaoSolicitada?: number;
  aoAtualizarRota?: (status: string) => void;
  aoEncontrarEndereco?: (info: EnderecoEncontrado) => void;
  nomeLoja?: string;
  enderecoLoja?: string;
}

const LOJA = { lat: LOJA_REFERENCIA.lat, lng: LOJA_REFERENCIA.lng } as const satisfies Ponto;

const MOVIMENTO_REDUZIDO = () =>
  typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function animarLinha(map: L.Map) {
  if (MOVIMENTO_REDUZIDO()) return;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    map.getPanes().overlayPane.querySelectorAll('path.rota-entrega-animada').forEach((el) => {
      const linha = el as SVGPathElement;
      const tamanho = linha.getTotalLength();
      linha.style.setProperty('--rota-length', `${tamanho}px`);
      linha.style.animation = 'none';
      void linha.getBoundingClientRect().width;
      requestAnimationFrame(() => { linha.style.animation = ''; });
    });
  }));
}

export function MapaLeaflet({
  className = '', label, destino = '', bairroDestino = '', cidadeDestino = '', ufDestino = 'ES',
  fixo = false, rotaSolicitada = 0, localizacaoSolicitada = 0, aoAtualizarRota, aoEncontrarEndereco,
  nomeLoja = 'Pizzaria Chefe Paulista', enderecoLoja = '',
}: MapaLeafletProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  /* Callbacks sempre frescos nos efeitos de longa duração (rota/geolocalização). */
  const aoAtualizarRotaRef = useRef(aoAtualizarRota);
  aoAtualizarRotaRef.current = aoAtualizarRota;
  const aoEncontrarEnderecoRef = useRef(aoEncontrarEndereco);
  aoEncontrarEnderecoRef.current = aoEncontrarEndereco;
  const notificar = (m: string) => aoAtualizarRotaRef.current?.(m);
  const lojaMarkerRef = useRef<L.Marker | null>(null);
  const clienteMarkerRef = useRef<L.Marker | null>(null);
  const rotaRef = useRef<L.Polyline | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef(0);

  /* ── Montagem do mapa (pino da loja, tiles OSM, popup) ── */
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const limites = L.latLngBounds([BBOX_ENTREGA[1], BBOX_ENTREGA[0]], [BBOX_ENTREGA[3], BBOX_ENTREGA[2]]);
    const map = L.map(el, { scrollWheelZoom: false, zoomControl: true, maxBounds: limites, maxBoundsViscosity: 1.0 })
      .setView([LOJA.lat, LOJA.lng], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    mapRef.current = map;

    const iconeLoja = L.divIcon({
      className: 'mapa-div-icon',
      html: '<div class="mapa-pino" aria-hidden="true"><span>&#127829;</span></div>',
      iconSize: [40, 46], iconAnchor: [20, 43], popupAnchor: [0, -40],
    });
    const nomeLimpo = escapar(nomeLoja) || 'Pizzaria Chefe Paulista';
    let popupHtml = `<div class="mapa-popup"><strong>${nomeLimpo}</strong>`;
    const enderecoLimpo = escapar(enderecoLoja);
    if (enderecoLimpo) {
      const consultaMaps = encodeURIComponent([nomeLoja, enderecoLoja].filter(Boolean).join(' '));
      popupHtml += `<br>${enderecoLimpo}<br><a href="https://www.google.com/maps/search/?api=1&amp;query=${consultaMaps}" target="_blank" rel="noopener noreferrer">Abrir no Google Maps</a>`;
    }
    popupHtml += '</div>';
    lojaMarkerRef.current = L.marker([LOJA.lat, LOJA.lng], { icon: iconeLoja }).addTo(map);
    lojaMarkerRef.current.bindPopup(popupHtml);
    if (fixo) lojaMarkerRef.current.openPopup();

    /* Endereço real da loja: geocodifica uma vez; sem sucesso fica a referência. */
    let vivo = true;
    if (enderecoLoja) {
      geocodificarTexto(`${enderecoLoja}, Brasil`, { exigirArea: false })
        .then((ponto) => { if (vivo && ponto && mapRef.current === map) map.setView([ponto.lat, ponto.lng], 16); })
        .catch(() => undefined);
    }

    let frame = 0;
    const corrigirTamanho = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => requestAnimationFrame(() => {
        const alvo = elRef.current;
        if (alvo && alvo.clientWidth > 0 && alvo.clientHeight > 0 && mapRef.current === map) map.invalidateSize({ pan: false });
      }));
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(corrigirTamanho) : null;
    observer?.observe(el);
    window.addEventListener('resize', corrigirTamanho);
    const timer = setTimeout(corrigirTamanho, 0);

    return () => {
      vivo = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', corrigirTamanho);
      map.remove();
      mapRef.current = null;
      lojaMarkerRef.current = null;
      clienteMarkerRef.current = null;
      rotaRef.current = null;
    };
  }, [fixo, nomeLoja, enderecoLoja]);

  /* ── Limpeza do destino anterior (marcador e rota do cliente) ── */
  const limparDestino = () => {
    const map = mapRef.current;
    requestRef.current += 1;
    if (!map) return;
    if (rotaRef.current) { map.removeLayer(rotaRef.current); rotaRef.current = null; }
    if (clienteMarkerRef.current) { map.removeLayer(clienteMarkerRef.current); clienteMarkerRef.current = null; }
  };

  /* ── Entrega: endereço (CEP/rua/bairro) -> pino + rota ── */
  useEffect(() => {
    if (fixo) return;
    const map = mapRef.current;
    if (!map) return;
    const agendar = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      limparDestino();
      const requestId = requestRef.current;
      debounceRef.current = setTimeout(async () => {
        const [cep, rua, numero] = (destino || '').split('|').map((p) => (p || '').trim());
        const cidadeInformada = String(cidadeDestino || '').trim();
        const cidadeNormalizada = semAcento(cidadeInformada);
        const ufNormalizada = semAcento(ufDestino);
        const temReferenciaDestino = Boolean(rua || bairroDestino || cep.length === 8);
        const semDados = (cep.length > 0 && cep.length !== 8) || (cep.length === 0 && !bairroDestino)
          || !temReferenciaDestino || !cidadeInformada;
        if (semDados) {
          notificar('');
          map.setView([LOJA.lat, LOJA.lng], 16);
          return;
        }
        if (!CIDADES_ENTREGA.includes(cidadeNormalizada) || (ufNormalizada && ufNormalizada !== 'es')) {
          notificar('Entregamos apenas em Cariacica, Vila Velha e Vitória.');
          map.setView([LOJA.lat, LOJA.lng], 16);
          return;
        }
        try {
          notificar('Localizando o endereço e calculando a rota…');
          const destinoLoc = await localizarDestino({ rua, numero, bairro: bairroDestino, cidade: cidadeInformada, uf: ufDestino });
          if (requestId !== requestRef.current || mapRef.current !== map) return;
          const coordsCliente = [destinoLoc.ponto.lat, destinoLoc.ponto.lng] as [number, number];
          const iconeCliente = L.divIcon({
            className: 'mapa-cliente-div-icon',
            html: '<div class="mapa-cliente-pin" aria-hidden="true"><span>&#8962;</span></div>',
            iconSize: [34, 40], iconAnchor: [17, 37], popupAnchor: [0, -34],
          });
          clienteMarkerRef.current = L.marker(coordsCliente, { icon: iconeCliente })
            .bindPopup(`<div class="mapa-popup"><strong>${destinoLoc.tipo === 'exata' ? 'Endereço de entrega' : 'Ponto aproximado do endereço'}</strong></div>`)
            .addTo(map);
          const rota = await tracarRota({ lat: LOJA.lat, lng: LOJA.lng }, destinoLoc.ponto);
          if (requestId !== requestRef.current || mapRef.current !== map) return;
          const pontos = rota.pontos.map((p) => [p.lat, p.lng] as [number, number]);
          rotaRef.current = L.polyline(pontos, { color: '#DC2626', opacity: 0.9, weight: 5, className: 'rota-entrega-animada' }).addTo(map);
          animarLinha(map);
          const bounds = (rotaRef.current as L.Polyline).getBounds().extend([LOJA.lat, LOJA.lng]).extend(coordsCliente);
          map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
          const detalhePonto = destinoLoc.tipo === 'exata' ? '' : ` · destino aproximado por ${destinoLoc.tipo === 'rua' ? 'rua' : 'bairro/CEP'}`;
          const detalheRota = rota.direta ? ' · linha direta aproximada (serviço de rotas indisponível)' : '';
          const km = (rota.distanciaMetros / 1000).toFixed(1).replace('.', ',');
          const mins = Math.max(15, Math.round(rota.duracaoSeg / 60) + 20);
          notificar(`Rota calculada${detalhePonto}${detalheRota} · ${km} km · estimativa ${mins} min.`);
        } catch (erro) {
          if (requestId !== requestRef.current || mapRef.current !== map) return;
          if (erro instanceof ErroLocalizacao && erro.codigo === 'fora-da-area') {
            notificar('Entregamos apenas em Cariacica, Vila Velha e Vitória.');
          } else if (erro instanceof ErroLocalizacao) {
            notificar('Não localizei coordenadas para este CEP/rua/bairro. Confira o endereço ou tente novamente.');
          } else {
            notificar('Não foi possível calcular a rota agora. Confira o endereço e a conexão.');
          }
          map.setView([LOJA.lat, LOJA.lng], 16);
        }
      }, 600);
    };
    agendar();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      limparDestino();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destino, bairroDestino, cidadeDestino, ufDestino, fixo]);

  /* ── Geolocalização: entrega (preenche endereço) e retirada (só rota) ── */
  useEffect(() => {
    const pedidoLocalizacao = !fixo && localizacaoSolicitada > 0;
    const pedidoRotaRetirada = fixo && rotaSolicitada > 0;
    if (!pedidoLocalizacao && !pedidoRotaRetirada) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notificar('Este navegador não disponibiliza sua localização.');
      return;
    }
    let vivo = true;
    notificar(pedidoRotaRetirada ? 'Obtendo sua localização…' : 'Localização encontrada. Buscando seu endereço…');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (!vivo || !mapRef.current) return;
      const map = mapRef.current;
      try {
        const coordsCliente: [number, number] = [coords.latitude, coords.longitude];
        const estaNaArea = coords.longitude >= BBOX_ENTREGA[0] && coords.longitude <= BBOX_ENTREGA[2]
          && coords.latitude >= BBOX_ENTREGA[1] && coords.latitude <= BBOX_ENTREGA[3];
        if (!estaNaArea) {
          notificar('Sua localização está fora da área de entrega. Informe um CEP atendido.');
          return;
        }
        if (pedidoLocalizacao) {
          const info = await enderecoPorCoordenadas(coords.latitude, coords.longitude);
          if (info) {
            if ((info.cidade && !CIDADES_ENTREGA.includes(semAcento(info.cidade)))
              || (info.uf && !['es', 'espirito santo'].includes(semAcento(info.uf)))) {
              notificar('Sua localização está fora da área de entrega. Informe um CEP atendido.');
              return;
            }
            aoEncontrarEnderecoRef.current?.(info);
          }
        }
        const rota = await tracarRota({ lat: LOJA.lat, lng: LOJA.lng }, { lat: coords.latitude, lng: coords.longitude });
        if (!vivo || mapRef.current !== map) return;
        if (clienteMarkerRef.current) map.removeLayer(clienteMarkerRef.current);
        if (rotaRef.current) map.removeLayer(rotaRef.current);
        clienteMarkerRef.current = L.marker(coordsCliente, {
          icon: L.divIcon({
            className: 'mapa-cliente-div-icon',
            html: '<div class="mapa-cliente-pin" aria-hidden="true"><span>&#8962;</span></div>',
            iconSize: [34, 40], iconAnchor: [17, 37], popupAnchor: [0, -34],
          }),
        }).addTo(map).bindPopup('<div class="mapa-popup"><strong>Sua localização</strong></div>');
        rotaRef.current = L.polyline(rota.pontos.map((p) => [p.lat, p.lng] as [number, number]), {
          color: '#DC2626', opacity: 0.9, weight: 5,
        }).addTo(map);
        const bounds = (rotaRef.current as L.Polyline).getBounds().extend([LOJA.lat, LOJA.lng]).extend(coordsCliente);
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
        const km = (rota.distanciaMetros / 1000).toFixed(1).replace('.', ',');
        const mins = Math.max(15, Math.round(rota.duracaoSeg / 60) + 20);
        notificar(`Rota até a pizzaria${rota.direta ? ' · linha direta aproximada' : ''} · ${km} km · estimativa ${mins} min.`);
      } catch {
        if (vivo) notificar('Não foi possível calcular a rota agora. Tente novamente.');
      }
    }, () => {
      if (vivo) notificar(pedidoRotaRetirada
        ? 'Permita o acesso à localização para calcular a rota.'
        : 'Localização não autorizada. Informe CEP ou endereço manualmente.');
    }, { enableHighAccuracy: true, timeout: 12000 });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixo, rotaSolicitada, localizacaoSolicitada]);

  return <div ref={elRef} role="application" aria-label={label} className={`mapa-leaflet ${className}`} />;
}
