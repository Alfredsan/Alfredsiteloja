'use client';

/* Mapa fixo da loja na seção "A loja" (Onda 2). Leaflet só existe no navegador:
   `ssr: false` deixa o HTML do servidor sem o mapa (um contêiner vazio no lugar,
   mesma altura) e o cliente monta o Leaflet depois da hidratação. */
import dynamic from 'next/dynamic';

const MapaLeafletDinamico = dynamic(() => import('./MapaLeaflet').then((m) => m.MapaLeaflet), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="mapa-leaflet" />,
});

interface MapaLojaProps {
  nomeLoja: string;
  enderecoLoja?: string;
  className?: string;
}

export function MapaLoja({ nomeLoja, enderecoLoja, className }: MapaLojaProps) {
  return <MapaLeafletDinamico fixo label="Localização da Pizzaria Chefe Paulista" nomeLoja={nomeLoja} enderecoLoja={enderecoLoja} className={className ?? ''} />;
}
