'use client';

import { useEffect, useRef, useState } from 'react';

const LOJA: [number, number] = [-20.351463, -40.370671];
type LeafletApi = {
  map: (el: HTMLElement, options?: object) => any;
  tileLayer: (url: string, options: object) => { addTo: (map: any) => any };
  marker: (point: [number, number], options?: object) => { addTo: (map: any) => any; bindPopup: (html: string) => any; setLatLng: (point: [number, number]) => any };
  polyline: (points: [number, number][], options: object) => { addTo: (map: any) => any; setLatLngs: (points: [number, number][]) => any; getBounds: () => any; remove: () => any };
  latLngBounds: (points: [number, number][]) => any;
};
declare global { interface Window { L?: LeafletApi } }
let leafletLoading: Promise<LeafletApi> | null = null;
function carregarLeaflet(): Promise<LeafletApi> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Mapa disponível apenas no navegador.'));
  if (window.L) return Promise.resolve(window.L);
  if (!leafletLoading) leafletLoading = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; link.dataset.leaflet = 'true'; document.head.append(link);
    }
    const script = document.createElement('script'); script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; script.async = true;
    script.onload = () => window.L ? resolve(window.L) : reject(new Error('Leaflet não carregou.'));
    script.onerror = () => reject(new Error('Falha ao carregar o mapa.')); document.head.append(script);
  });
  return leafletLoading;
}

export function MapaEntrega({ endereco, cep, retirada = false, somenteLoja = false }: { endereco?: string; cep?: string; retirada?: boolean; somenteLoja?: boolean }) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const destinationMarker = useRef<any>(null);
  const routeRef = useRef<any>(null);
  const [info, setInfo] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const consulta = [endereco, cep].filter(Boolean).join(', ');

  useEffect(() => {
    let cancelado = false;
    carregarLeaflet().then((L) => {
      if (cancelado || !elRef.current || mapRef.current) return;
      const map = L.map(elRef.current, { zoomControl: true, maxBounds: [[-20.48, -40.55], [-20.23, -40.24]], maxBoundsViscosity: 1 });
      mapRef.current = map;
      setMapReady(true);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
      L.marker(LOJA).addTo(map).bindPopup('<strong>Pizzaria Chefe Paulista</strong><br/>Bela Aurora, Cariacica - ES');
      map.setView(LOJA, 14);
      window.setTimeout(() => map.invalidateSize(), 100);
    }).catch(() => setInfo('Não foi possível carregar o mapa agora.'));
    return () => { cancelado = true; };
  }, []);

  useEffect(() => {
    let cancelado = false;
    if (somenteLoja || !consulta || !mapReady || !mapRef.current) return;
    (async () => {
      try {
        const map = mapRef.current;
        const L = await carregarLeaflet();
        const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
        const query = `${consulta}, Grande Vitória, ES, Brasil`;
        let destino: [number, number] | null = null;
        if (token) {
          try {
            const response = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?country=br&proximity=-40.370671,-20.351463&access_token=${encodeURIComponent(token)}`);
            const data = await response.json(); const center = data.features?.[0]?.center;
            if (center) destino = [center[1], center[0]];
          } catch { /* usa Nominatim como fallback */ }
        }
        if (!destino) {
          const alternativas = [query, `${endereco || ''}, Cariacica, ES, Brasil`, `${cep || ''}, Grande Vitória, ES, Brasil`].filter((item) => item.trim().length > 8);
          for (const alternativa of alternativas) {
            try {
              const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&country=Brazil&q=${encodeURIComponent(alternativa)}`);
              const data = await response.json();
              if (data[0]) { destino = [Number(data[0].lat), Number(data[0].lon)]; break; }
            } catch { /* tenta o próximo formato de endereço */ }
          }
        }
        if (!destino || cancelado) { if (!cancelado) setInfo('Não localizamos o endereço; confira CEP, rua e número.'); return; }
        if (destino[0] < -20.48 || destino[0] > -20.23 || destino[1] < -40.55 || destino[1] > -40.24) { setInfo('Endereço fora da área atendida.'); return; }
        setInfo('Calculando rota…');
        let pontos: [number, number][] = [LOJA, destino]; let metros = 0;
        try {
          let dados: any = null;
          if (token) { try { const rotaMapbox = await fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${LOJA[1]},${LOJA[0]};${destino[1]},${destino[0]}?overview=full&geometries=geojson&access_token=${encodeURIComponent(token)}`); if (rotaMapbox.ok) dados = await rotaMapbox.json(); } catch { /* OSRM permanece como fallback */ } }
          if (dados?.routes?.[0]) { const rota = dados.routes[0]; metros = rota.distance; pontos = rota.geometry.coordinates.map((p: [number, number]) => [p[1], p[0]]); }
          else { const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${LOJA[1]},${LOJA[0]};${destino[1]},${destino[0]}?overview=full&geometries=geojson`); dados = await r.json(); if (dados.routes?.[0]) { const rota = dados.routes[0]; metros = rota.distance; pontos = rota.geometry.coordinates.map((p: [number, number]) => [p[1], p[0]]); } }
        } catch { /* mantém a linha direta como fallback visual e informa que a distância é aproximada */ }
        if (cancelado) return;
        if (destinationMarker.current) destinationMarker.current.setLatLng(destino);
        else destinationMarker.current = L.marker(destino).addTo(map).bindPopup('Endereço informado');
        if (routeRef.current) routeRef.current.remove();
        routeRef.current = L.polyline(pontos, { color: '#c83228', weight: 5, opacity: 0.9, dashArray: '10 7', className: 'rota-leaflet' }).addTo(map);
        map.fitBounds(L.latLngBounds([LOJA, destino]), { padding: [34, 34], maxZoom: 15, animate: true });
        const km = metros ? metros / 1000 : 0;
        const minutos = Math.max(15, Math.round((metros ? metros / 1000 / 25 : 0.7) * 60 + 10));
        setInfo(metros ? `${km.toFixed(1).replace('.', ',')} km · estimativa de ${minutos} min` : 'Rota aproximada · estimativa de 25 a 40 min');
      } catch { if (!cancelado) setInfo('Rota indisponível no momento; confirme o endereço com a loja.'); }
    })();
    return () => { cancelado = true; };
  }, [consulta, retirada, somenteLoja, mapReady]);

  useEffect(() => {
    if (retirada && mapReady && navigator.geolocation && mapRef.current) navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords.longitude},${coords.latitude};${LOJA[1]},${LOJA[0]}?overview=full&geometries=geojson`);
        const data = await response.json(); const points = data.routes?.[0]?.geometry.coordinates.map((p: [number, number]) => [p[1], p[0]]);
        if (!points || !mapRef.current) return;
        const L = await carregarLeaflet(); if (routeRef.current) routeRef.current.remove(); routeRef.current = L.polyline(points, { color: '#c83228', weight: 5, dashArray: '10 7', className: 'rota-leaflet' }).addTo(mapRef.current);
        mapRef.current.fitBounds(L.latLngBounds([[coords.latitude, coords.longitude], LOJA]), { padding: [34, 34] }); const metros = Number(data.routes[0].distance || 0); const minutos = Math.max(10, Math.round(metros / 1000 / 25 * 60)); setInfo(`${(metros / 1000).toFixed(1).replace('.', ',')} km · ${minutos} min até a loja`);
      } catch { setInfo('Loja marcada no mapa.'); }
    }, () => setInfo('Loja marcada no mapa.'));
  }, [retirada, mapReady]);

  return <div className="mt-4 overflow-hidden rounded-[var(--r-md)] border border-line"><div ref={elRef} className="mapa-leaflet" aria-label="Mapa da Pizzaria Chefe Paulista" />{info && <p className="border-t border-line bg-surface px-3 py-2 text-xs text-muted" aria-live="polite">{info}</p>}{somenteLoja && <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('Pizzaria Chefe Paulista, Bela Aurora, Cariacica - ES')}`} target="_blank" rel="noopener noreferrer" className="block border-t border-line bg-surface px-3 py-2 text-xs font-semibold text-accent hover:underline">Abrir rota no Google Maps →</a>}</div>;
}
