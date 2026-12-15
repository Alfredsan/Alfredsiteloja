'use client';

/* Coração do card (Onda 1, D2: favoritos locais por dispositivo, sem login).
   O card inteiro já é um <button>, então este é um <span role="button"> como na
   referência: Enter/Espaço alternam e o clique não abre o produto. */
import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { alternarFavorito, useFavoritos } from '@/lib/local/favoritos';
import { Coracao } from './Coracao';

interface BotaoFavoritoProps {
  chave: string;
  className?: string;
  /** Avisa quem usa o card (a lista de favoritos usa para oferecer "Desfazer"). */
  aoMudar?: (chave: string, favorito: boolean) => void;
}

export function BotaoFavorito({ chave, className = '', aoMudar }: BotaoFavoritoProps) {
  const { itens } = useFavoritos();
  const favorito = Boolean(itens[chave]);
  const [erro, setErro] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const alternar = (e: MouseEvent | KeyboardEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (timerRef.current) clearTimeout(timerRef.current);
    setErro(false);
    const r = alternarFavorito(chave);
    if (!r.gravou) {
      setErro(true);
      timerRef.current = setTimeout(() => setErro(false), 2200);
      return;
    }
    aoMudar?.(chave, r.favorito);
  };

  return (
    <span role="button" tabIndex={0} aria-pressed={favorito}
          aria-label={favorito ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
          title={erro ? 'Não deu para salvar agora' : undefined}
          onClick={alternar}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') alternar(e); }}
          className={`group/fav absolute z-10 grid h-11 w-11 cursor-pointer place-items-center ${className}`}>
      <span className={`grid h-9 w-9 place-items-center rounded-pill border backdrop-blur transition-colors ${
              erro ? 'border-closed bg-closed/15 text-closed'
              : favorito ? 'border-accent/50 bg-bg/85 text-accent' : 'border-line bg-bg/80 text-muted group-hover/fav:text-accent'}`}>
        <motion.span key={favorito ? 'on' : 'off'} initial={{ scale: favorito ? 0.4 : 1 }} animate={{ scale: 1 }}
                     transition={{ type: 'spring', stiffness: 500, damping: 14 }} className="grid place-items-center">
          <Coracao cheio={favorito} size={18} />
        </motion.span>
      </span>
    </span>
  );
}
