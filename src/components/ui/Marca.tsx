import { dividirNomeMarca } from '@/lib/marca';
import { fotoUrl } from '@/lib/fotos';

interface MarcaProps {
  nome: string;
  logoId?: string;
}

export function Marca({ nome, logoId }: MarcaProps) {
  if (logoId) {
    return (
      <img src={fotoUrl(logoId)} alt={nome} className="h-11 w-auto sm:h-12" />
    );
  }

  const { linha1, linha2 } = dividirNomeMarca(nome);

  return (
    <>
      <span className="block font-display text-xl uppercase tracking-tight text-ink">{linha1}</span>
      {linha2 && <span className="block font-cond text-[10px] uppercase tracking-[.3em] text-accent">{linha2}</span>}
    </>
  );
}
