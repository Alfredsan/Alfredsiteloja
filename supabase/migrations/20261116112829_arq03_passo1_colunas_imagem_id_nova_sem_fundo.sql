-- ARQ-03, opção B (expandir/contrair), PASSO 1. Aplicado no Supabase em 16/11/2026 (versão 20261116112829 no histórico), com OK do Alfredo.
-- Só colunas novas, anuláveis, sem default (não reescreve linhas). O app antigo usa select com colunas explícitas e as ignora.
-- Contagens antes e depois: produtos 23, opcoes 278; as 4 colunas novas todas vazias (0 preenchidas).
alter table public.produtos add column if not exists imagem_id_nova text;
alter table public.produtos add column if not exists sem_fundo boolean;
alter table public.opcoes   add column if not exists imagem_id_nova text;
alter table public.opcoes   add column if not exists sem_fundo boolean;

-- REVERSÃO (não executar sem OK):
-- alter table public.produtos drop column if exists imagem_id_nova, drop column if exists sem_fundo;
-- alter table public.opcoes   drop column if exists imagem_id_nova, drop column if exists sem_fundo;
