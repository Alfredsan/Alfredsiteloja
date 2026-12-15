'use client';

/* Mapa do ponto de retirada (Onda 2): só o pino da loja, com o botão "Calcular
   rota" que usa a localização do aparelho para traçar o caminho até a pizzaria.
   Só existe no navegador (ssr: false). */
import dynamic from 'next/dynamic';

const MapaLeafletDinamico = dynamic(() => import('./MapaLeaflet').then((m) => m.MapaLeaflet), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="mapa-leaflet" />,
});

interface MapaRetiradaProps {
  className?: string;
  rotaSolicitada: number;
  aoAtualizarRota: (status: string) => void;
}

export function MapaRetirada({ className, rotaSolicitada, aoAtualizarRota }: MapaRetiradaProps) {
  return (
    <MapaLeafletDinamico
      label="Mapa do ponto de retirada"
      className={className ?? ''}
      fixo
      rotaSolicitada={rotaSolicitada}
      aoAtualizarRota={aoAtualizarRota}
    />
  );
}
