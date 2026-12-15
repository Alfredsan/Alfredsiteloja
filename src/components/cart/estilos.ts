/* Estilo comum dos campos do carrinho (Entrega e Pagamento). */
export const campoCls = (erro: string | boolean) =>
  `mt-2 w-full rounded-[12px] border bg-surface p-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:outline-none ${
    erro ? 'border-closed focus:border-closed' : 'border-[rgb(var(--c-field))] focus:border-accent focus:ring-2 focus:ring-accent/30'}`;
