/* Camada de dados — o ÚNICO lugar que sabe de onde vem o cardápio.
   Hoje lê o JSON extraído do HTML original. No Sprint 4 passa a ler do
   Supabase, e só este arquivo muda: páginas e componentes continuam
   chamando carregarCardapio() do mesmo jeito. */
import dados from '../data/cardapio.json';
import type { Cardapio } from '../types/cardapio';

export async function carregarCardapio(): Promise<Cardapio> {
  return dados as unknown as Cardapio;
}
