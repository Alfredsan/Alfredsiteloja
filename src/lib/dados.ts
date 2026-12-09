/* Camada de dados — o ÚNICO lugar que sabe de onde vem o cardápio.
   Desde o T17 lê do Supabase. Se o Supabase não estiver configurado (.env.local)
   ou não responder, usa o cardápio salvo no projeto (cardapio.json), para o site
   nunca ficar sem cardápio. Páginas e componentes só chamam carregarCardapio(). */
import dados from '../data/cardapio.json';
import type { Cardapio } from '../types/cardapio';
import { buscarCardapioSupabase } from './cardapioSupabase';
import { supabaseEnv } from './supabase/env';

export const CARDAPIO_SALVO = dados as unknown as Cardapio;

export async function carregarCardapio(): Promise<Cardapio> {
  const env = supabaseEnv();
  if (!env) return CARDAPIO_SALVO;
  try {
    return await buscarCardapioSupabase(env.url, env.chave);
  } catch (erro) {
    /* A mensagem do erro já traz o status, a tabela e, quando o PostgREST manda, o código e a mensagem dele
       (ex.: "Supabase respondeu 401 em loja (42501: permission denied for table loja)"); nunca a chave nem dados. */
    console.error('[cardápio] Supabase indisponível, usando o cardápio salvo:', (erro as Error)?.message ?? String(erro));
    /* Só em desenvolvimento: 400 do PostgREST quase sempre é coluna que o select pede e o banco não tem (esquema
       atrasado, ex.: migração do ARQ-03 não aplicada neste banco). Avisa em claro, para a queda não passar despercebida. */
    if (process.env.NODE_ENV === 'development' && (erro as { status?: number })?.status === 400) {
      console.warn('[cardápio] O Supabase respondeu 400: o esquema do banco parece atrasado em relação ao app (coluna ausente?). '
        + 'O site está usando o cardápio salvo (cardapio.json), não o banco. Confira se as migrações em supabase/migrations foram aplicadas '
        + '(ex.: ARQ-03, colunas imagem_id_nova e sem_fundo). Detalhe: ' + (erro as Error).message);
    }
    return CARDAPIO_SALVO;
  }
}
