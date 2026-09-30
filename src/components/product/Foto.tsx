'use client';

/* Foto do produto quando existe; senão, a ilustração desenhada.
   Igual ao Foto do original, incluindo a troca para a ilustração se a foto falhar.
   Ainda usa <img> comum para ficar idêntico ao original — next/image entra no Sprint 3. */
import { useEffect, useState } from 'react';
import { Art } from '@/components/ui/Arte';
import { fotoUrl } from '@/lib/fotos';

export function Foto({ item, size, className = '' }: {
  item?: { imageId?: string; art?: string } | null; size?: number; className?: string;
}) {
  const [quebrou, setQuebrou] = useState(false);
  useEffect(() => { setQuebrou(false); }, [item && item.imageId]);

  if (item && item.imageId && !quebrou) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={fotoUrl(item.imageId)} alt="" loading="lazy" onError={() => setQuebrou(true)}
           className={`h-full w-full object-cover ${className}`} />
    );
  }
  return (
    <div className="grid h-full w-full place-items-center">
      <Art kind={(item && item.art) || 'pizza-classic'} size={size} />
    </div>
  );
}
