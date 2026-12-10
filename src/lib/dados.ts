/* Camada de dados — o ÚNICO lugar que sabe de onde vem o cardápio.
   Desde o T17 lê do Supabase. Se o Supabase não estiver configurado (.env.local)
   ou não responder, usa o cardápio salvo no projeto (cardapio.json), para o site
   nunca ficar sem cardápio. Páginas e componentes só chamam carregarCardapio(). */
import dados from '../data/cardapio.json';
import type { Cardapio } from '../types/cardapio';
import { buscarCardapioSupabase, descreverFalhaCardapio } from './cardapioSupabase';
import { supabaseEnv } from './supabase/env';

export const CARDAPIO_SALVO = dados as unknown as Cardapio;

export async function carregarCardapio(): Promise<Cardapio> {
  const env = supabaseEnv();
  if (!env) return CARDAPIO_SALVO;
  try {
    return await buscarCardapioSupabase(env.url, env.chave);
  } catch (erro) {
    /* Só texto estático: status, tabela e o texto do código do PostgREST (ex.: "Supabase respondeu 401 em loja
       (sem código: provável chave inválida)"); nunca o corpo da resposta, a chave nem a mensagem de um erro qualquer. */
    const falha = descreverFalhaCardapio(erro);
    console.error('[cardápio] Supabase indisponível, usando o cardápio salvo:', falha);
    /* Só em desenvolvimento: 400 do PostgREST quase sempre é coluna que o select pede e o banco não tem (esquema
       atrasado, ex.: migração do ARQ-03 não aplicada neste banco). Avisa em claro, para a queda não passar despercebida. */
    if (process.env.NODE_ENV === 'development' && (erro as { status?: number })?.status === 400) {
      console.warn('[cardápio] O Supabase respondeu 400: o esquema do banco parece atrasado em relação ao app (coluna ausente?). '
        + 'O site está usando o cardápio salvo (cardapio.json), não o banco. Confira se as migrações em supabase/migrations foram aplicadas '
        + '(ex.: ARQ-03, colunas imagem_id_nova e sem_fundo). Detalhe: ' + falha);
    }
    return CARDAPIO_SALVO;
  }
}
