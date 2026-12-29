# Tarefas da equipe — Pizzaria Chefe Paulista

Sequência de trabalho do que falta no projeto, na ordem do `tasks/plan.md`. A tarefa **001** (README de teste) é do piloto e fica na branch `deepseek/001`.

## Como usar

1. Faça as tarefas **em ordem**. Só comece uma quando as dependências estiverem com merge na `main`.
2. **DeepSeek** (OpenCode): `Leia o AGENTS.md e execute tarefas/NNN-....md` na branch `deepseek/NNN`.
3. **Claude Code**: tarefas de banco, login, regras de negócio e julgamento visual, na branch `claude/NNN`, sempre com OK do Alfredo para mexer no Supabase; em banco remoto, quem executa escrita e dump é só o Alfredo (`GOVERNANCE.md`, seção 0, item 3(c)).
4. O Claude Code revisa o diff das tarefas do DeepSeek; o Alfredo faz todos os merges.
5. Tarefas de tela que dependem do servidor usam **só** as assinaturas que o Claude Code documentou no fim da tarefa anterior.

## Sequência

| Nº | Tarefa | Executor | Depende de |
|---|---|---|---|
| [002](002-temas-tokens.md) | Tokens de cor e os dois temas (claro e noturno) | DeepSeek | nenhuma (V1 já feita) |
| [003](003-trava-rolagem-modal.md) | Janela do produto da v5 e trava de rolagem | DeepSeek | 002 |
| [004](004-animacoes.md) | Animações da v5 no app (framer-motion) | DeepSeek | 003 |
| [005](005-comparacao-v5.md) | Comparações visuais contra a v5 nos dois temas | Claude Code | 002, 003, 004 |
| [005a-1](005a-1-regras-da-gaveta.md) | Regras da gaveta (pedido mínimo, sugestão de bebida, arrastar para remover) | Claude Code | 005 |
| [005a-2](005a-2-tela-gaveta-v5.md) | Telas da referência nova (índice das quatro abaixo) | — | — |
| [005a-2a](005a-2a-gaveta.md) | Gaveta do carrinho (etapa itens) | DeepSeek | 005a-1 |
| [005a-2b](005a-2b-checkout.md) | Etapas entrega, pagamento e pronto | Claude Code | 005a-2a |
| [005a-2c](005a-2c-modal-combo.md) | Modal do combo | Claude Code | PEN-14 decidida |
| [005a-2d](005a-2d-cabecalho-grade.md) | Cabeçalho e grade | DeepSeek | — |
| [006](006-supabase-loja-no-pc.md) | Aplicar a migração da loja e conferir T17–T19 no PC | Claude Code | 005 |
| [007](007-tema-banco-servidor.md) | Tema salvo no banco (parte do servidor) | Claude Code | 002, 006 |
| [008](008-tema-painel-cores.md) | Aba Cores no painel (tela) | DeepSeek | 007 |
| [009](009-cardapio-servidor.md) | Gravar categorias, produtos e grupos (parte do servidor) | Claude Code | 006 |
| [010](010-cardapio-painel.md) | Painel de categorias e produtos (tela) | DeepSeek | 009 |
| [011](011-grupos-painel.md) | Editor de grupos de opções (tela) | DeepSeek | 010 |
| [012](012-fotos-storage.md) | Armazenamento das fotos (parte do servidor) | Claude Code | 009 |
| [013](013-fotos-painel.md) | Envio de foto no painel (tela) | DeepSeek | 012 |
| [014](014-bairros-cupons-servidor.md) | Gravar bairros e cupons (parte do servidor) | Claude Code | 006 |
| [015](015-bairros-cupons-painel.md) | Painel de bairros e cupons (tela) | DeepSeek | 014 |
| [016](016-revisao-seguranca.md) | Revisão de segurança do painel (Checkpoint 5) | Claude Code | 008, 011, 013, 015 |
| [017](017-next-image.md) | Fotos com `next/image` | DeepSeek | 016 |
| [018](018-folha-sprites.md) | Reduzir a folha de sprites da montagem | DeepSeek | 017 |
| [019](019-pedido-mesa.md) | Pedido na mesa pelo QR code (`?mesa=N`) | Claude Code | 005 |
| [020](020-publicar-vercel.md) | Publicar na Vercel | Claude Code | 016, 018, 019 |
| [021](021-qrcodes-documentacao.md) | QR codes das mesas e plano de volta atrás | DeepSeek | 020 |

## Lista proibida padrão do DeepSeek

Toda tarefa do DeepSeek repete esta lista, com as exceções escritas nela:

- `.env`, `.env.*` e qualquer arquivo com chaves — segredos (área proibida)
- `supabase/**` (migrations e `seed.sql`) — banco de dados (área proibida)
- `src/middleware.ts` e `src/lib/supabase/**` — sessão e conexão (autenticação)
- `src/app/admin/login/**`, `src/app/admin/acoes.ts`, `src/app/admin/exigirAdmin.ts` — login do painel (autenticação)
- qualquer `acoes.ts` dentro de `src/app/admin/**` — ações que gravam no banco (são do Claude Code)
- `src/lib/cardapioSupabase.ts` e `src/lib/dados.ts` — leitura do banco
- `src/lib/pricing.ts`, `checkout.ts`, `carrinho.ts`, `hours.ts`, `menu.ts`, `validarLoja.ts` — regras de negócio já provadas iguais ao original
- `src/data/cardapio.json` e `src/types/cardapio.ts` — dados e tipos do cardápio
- testes que já existem em `tests/**` (você pode **criar** testes novos) — regra 3 do CLAUDE.md
- `package.json` e `package-lock.json` — nenhuma dependência nova sem autorização na tarefa
- `scripts/**`, `tools/**` e a pasta `SITE_ORIGEM` (referência, backup, migration) — são a referência e as ferramentas de verificação
- `next.config.mjs`, `tailwind.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano (só o Claude Code atualiza o todo)
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **desta** tarefa) — histórico da equipe

## Fora desta sequência

A Fase 7 (pedidos no banco, relatórios e assistente com IA, Tasks 27–30) fica para depois do lançamento.
