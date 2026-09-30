/** Formata em reais, igual ao brl() do original. */
export const brl = (n: unknown): string =>
  (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
