'use client';

/* Mapa do passo de entrega (Onda 2): pino da loja + pino do endereço informado
   (CEP/rua/bairro) + rota animada, e o botão "Usar minha localização" preenche
   o endereço pelo reverso do Nominatim. Só existe no navegador (ssr: false). */
import dynamic from 'next/dynamic';
import type { EnderecoEncontrado } from './MapaLeaflet';

const MapaLeafletDinamico = dynamic(() => import('./MapaLeaflet').then((m) => m.MapaLeaflet), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="mapa-leaflet" />,
});

interface MapaEntregaProps {
  className?: string;
  destino: string;
  bairroDestino: string;
  cidadeDestino: string;
  ufDestino: string;
  localizacaoSolicitada: number;
  aoAtualizarRota: (status: string) => void;
  aoEncontrarEndereco: (info: EnderecoEncontrado) => void;
}

export function MapaEntrega({
  className, destino, bairroDestino, cidadeDestino, ufDestino, localizacaoSolicitada, aoAtualizarRota, aoEncontrarEndereco,
}: MapaEntregaProps) {
  return (
    <MapaLeafletDinamico
      label="Mapa de entrega"
      className={className ?? ''}
      destino={destino}
      bairroDestino={bairroDestino}
      cidadeDestino={cidadeDestino}
      ufDestino={ufDestino}
      localizacaoSolicitada={localizacaoSolicitada}
      aoAtualizarRota={aoAtualizarRota}
      aoEncontrarEndereco={aoEncontrarEndereco}
    />
  );
}
