/* Ícones de traço da v5 (ICONES e Icone), copiados da referência. Decorativos:
   quem usa dá o nome acessível no botão. */
import type { ReactNode } from 'react';

const ICONES: Record<string, ReactNode> = {
  fogo: <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.6 1.2 2.5 2 2.5-.5-3 0-5.5 1-8z" />,
  loja: <path d="M4 10h16M5 10l1.5-5h11L19 10M6 10v9h12v-9M10 19v-5h4v5" />,
  moto: <><circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" /><path d="M9 17h6l-3-7h4l2 7M12 10h-2" /></>,
  cartao: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></>,
  relogio: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  pino: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  zap: <path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18.2L5 19zM9.5 9.5c.3 2.2 2.6 4.5 5 5l1-1.4-1.8-1-.9.8c-1-.5-1.8-1.3-2.2-2.2l.8-.9-1-1.8-1 .5z" />,
  pizza: <><path d="M12 3l9 16H3z" /><circle cx="11" cy="12" r="1.2" /><circle cx="14" cy="15.5" r="1.2" /><circle cx="9" cy="16" r="1.2" /></>,
  sacola: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  lixo: <><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /><path d="M10 11v5M14 11v5" /></>,
  pix: <><path d="M12 3l9 9-9 9-9-9z" /><path d="M8 12l2.5-2.5L12 11l1.5-1.5L16 12l-2.5 2.5L12 13l-1.5 1.5z" /></>,
  dinheiro: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9v.01M18 15v.01" /></>,
  celular: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M11 18h2" /></>,
};

export function Icone({ nome, size = 20, className = '' }: { nome: string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {ICONES[nome]}
    </svg>
  );
}
