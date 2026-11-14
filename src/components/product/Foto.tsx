'use client';

/* Foto do produto quando existe; senão, a ilustração desenhada. Porte da Foto da v5 nova (linhas 970-1012):
   - semFundo (marca do dado, ou os 4 cantos transparentes da própria foto): 'object-contain p-[3%] foto-sem-fundo',
     a pizza inteira com uma sombra leve; senão 'object-cover'.
   - A checagem dos cantos usa canvas e só roda no navegador, depois de a foto carregar (onLoad ou, se ela já tinha
     carregado antes de hidratar, no efeito). O HTML do servidor e o primeiro render do navegador saem iguais.
   - Aberto por file:// o navegador bloqueia a leitura dos pixels (canvas tainted): a detecção não roda, e só vale a
     marca semFundo do dado. Por isso o cardapio.json marca as fotos recortadas explicitamente.
   - loading="lazy" por padrão; "eager" só para o que está acima da dobra (Barril, P2d).
   Ainda usa <img> comum: next/image é a tarefa 017. */
import { useEffect, useRef, useState } from 'react';
import { Art } from '@/components/ui/Arte';
import { fotoUrl } from '@/lib/fotos';
import { cantosTransparentes, LADO_AMOSTRA, precisaDetectar, semFundoInicial } from '@/lib/foto';

/* Resultado da checagem de cantos por imageId (v5: _transparencia). */
const transparencia = new Map<string, boolean>();

function cantosDaImagem(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = LADO_AMOSTRA; c.height = LADO_AMOSTRA;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, LADO_AMOSTRA, LADO_AMOSTRA);
    return cantosTransparentes(ctx.getImageData(0, 0, LADO_AMOSTRA, LADO_AMOSTRA).data);
  } catch { return false; }
}

export function Foto({ item, size, className = '', eager = false }: {
  item?: { imageId?: string; art?: string; semFundo?: boolean } | null; size?: number; className?: string; eager?: boolean;
}) {
  const [quebrou, setQuebrou] = useState(false);
  const id = item && item.imageId;
  const marca = item ? item.semFundo : undefined;
  const [semFundo, setSemFundo] = useState(() => semFundoInicial(marca, id ? transparencia.get(id) : undefined));
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setQuebrou(false);
    setSemFundo(semFundoInicial(marca, id ? transparencia.get(id) : undefined));
  }, [id, marca]);

  const aoCarregar = (img: HTMLImageElement) => {
    if (!id || marca) return;
    if (precisaDetectar(marca, transparencia.get(id))) transparencia.set(id, cantosDaImagem(img));
    if (transparencia.get(id)) setSemFundo(true);
  };

  /* Foto que já tinha carregado antes de hidratar não dispara onLoad: confere no efeito. */
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) aoCarregar(img);
  }, [id, marca]);   // aoCarregar só depende de id e marca

  if (id && !quebrou) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img ref={imgRef} src={fotoUrl(id)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async"
           onLoad={(e) => aoCarregar(e.currentTarget)} onError={() => setQuebrou(true)}
           className={`h-full w-full ${semFundo ? 'object-contain p-[3%] foto-sem-fundo' : 'object-cover'} ${className}`} />
    );
  }
  return (
    <div className="grid h-full w-full place-items-center">
      <Art kind={(item && item.art) || 'pizza-classic'} size={size} />
    </div>
  );
}
