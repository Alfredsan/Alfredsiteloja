'use client';

import { useActionState } from 'react';
import { entrar, type EstadoLogin } from '../acoes';

export function FormLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, { erro: '' });
  return (
    <form action={acao} className="mt-6 space-y-4">
      <div>
        <label htmlFor="email" className="font-display text-sm uppercase tracking-wider text-ink">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="username" required
               className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink focus:border-accent focus:outline-none" />
      </div>
      <div>
        <label htmlFor="senha" className="font-display text-sm uppercase tracking-wider text-ink">Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required
               className="mt-2 w-full rounded-[var(--r-sm)] border border-line bg-surface p-3 text-sm text-ink focus:border-accent focus:outline-none" />
      </div>
      {estado.erro && <p role="alert" className="rounded-[var(--r-sm)] bg-closed/15 p-3 text-sm text-closed">{estado.erro}</p>}
      <button type="submit" disabled={enviando}
              className="w-full rounded-pill bg-accent py-3.5 font-display text-sm uppercase tracking-[.1em] text-bg transition hover:brightness-110 disabled:opacity-60">
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
