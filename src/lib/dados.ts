/* Camada de dados — o ÚNICO lugar que sabe de onde vem o cardápio.
   Desde a Onda 1 lê do Supabase e NÃO cai mais no cardapio.json: se o Supabase
   estiver ausente ou falhar, o erro sobe e a página mostra o estado de erro
   (src/app/error.tsx, do Guardião). Páginas e componentes só chamam
   carregarCardapio(). */
import type { Cardapio } from '../types/cardapio';
import { buscarCardapioSupabase, descreverFalhaCardapio, ErroCardapio } from './cardapioSupabase';
import { supabaseEnv } from './supabase/env';

export async function carregarCardapio(): Promise<Cardapio> {
  const env = supabaseEnv();
  if (!env) {
    /* Sem as variáveis públicas não há de onde ler: falha explícita, sem reserva silenciosa. */
    throw new ErroCardapio('configuracao',
      'Supabase não configurado: faltam NEXT_PUBLIC_SUPABASE_URL e a chave pública');
  }
  try {
    return await buscarCardapioSupabase(env.url, env.chave);
  } catch (erro) {
    /* Só texto estático: status, tabela e o texto do código do PostgREST (ex.: "Supabase respondeu 401 em loja
       (sem código: provável chave inválida)"); nunca o corpo da resposta, a chave nem a mensagem de um erro qualquer. */
    const falha = descreverFalhaCardapio(erro);
    console.error('[cardápio] falha ao ler o Supabase:', falha);
    /* Só em desenvolvimento: 400 do PostgREST quase sempre é coluna que o select pede e o banco não tem (esquema
       atrasado, ex.: migração do ARQ-03 não aplicada neste banco). Avisa em claro, para a falha não passar despercebida. */
    if (process.env.NODE_ENV === 'development' && (erro as { status?: number })?.status === 400) {
      console.warn('[cardápio] O Supabase respondeu 400: o esquema do banco parece atrasado em relação ao app (coluna ausente?). '
        + 'Confira se as migrações em supabase/migrations foram aplicadas (ex.: ARQ-03, colunas imagem_id_nova e sem_fundo). '
        + 'Detalhe: ' + falha);
    }
    throw erro;
  }
}
