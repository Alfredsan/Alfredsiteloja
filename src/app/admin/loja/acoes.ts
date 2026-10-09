'use server';

/* T19 — grava a loja e os horários. Valida de novo no servidor (não confia no
   navegador), grava tudo numa transação (função salvar_loja no banco) e avisa
   o Next.js para buscar o cardápio de novo, para o site mostrar na hora. */
import { revalidatePath, revalidateTag } from 'next/cache';
import type { Loja } from '@/types/cardapio';
import { lojaParaBanco, validarLoja, type ErrosLoja } from '@/lib/validarLoja';
import { exigirLogin } from '../exigirAdmin';

export type RespostaSalvarLoja = { ok: true; loja: Loja } | { ok: false; erros?: ErrosLoja; erro?: string };

export async function salvarLoja(entrada: Loja): Promise<RespostaSalvarLoja> {
  const { supabase, ehAdmin } = await exigirLogin();
  if (!ehAdmin) return { ok: false, erro: 'Esta conta não tem permissão para editar a loja.' };

  const r = validarLoja(entrada);
  if (!r.ok) return { ok: false, erros: r.erros, erro: 'Corrija os campos marcados em vermelho.' };

  const { loja, horarios } = lojaParaBanco(r.loja);
  const { error } = await supabase.rpc('salvar_loja', { dados: loja, faixas: horarios });
  if (error) {
    console.error('[admin/loja] erro ao salvar:', error.code, error.message);
    return { ok: false, erro: 'Não foi possível salvar agora. Nada foi alterado — tente de novo.' };
  }

  revalidateTag('cardapio');
  revalidatePath('/');
  return { ok: true, loja: r.loja };
}
