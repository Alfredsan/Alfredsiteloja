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
    console.error('[cardápio] Supabase indisponível, usando o cardápio salvo:', erro);
    return CARDAPIO_SALVO;
  }
}
