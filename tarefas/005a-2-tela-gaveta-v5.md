# 005a-2 — Telas da referência nova (índice)

**Status:** em 25/10 a 005a-2 foi dividida em quatro tarefas, depois da troca da referência por PODE ATUALIZAR
e da auditoria da `claude/ui-polimento` (itens NÃO EXISTE e PARCIAL de cada área). A versão anterior desta
tarefa (causas C1–C7 da v5 de 16/10) está no histórico do git.

| Tarefa | Área | Executor | Depende de | Trava |
|---|---|---|---|---|
| [005a-2a](005a-2a-gaveta.md) | Gaveta do carrinho (etapa itens) | DeepSeek (só tela, `src/components/cart/`) | 005a-1 com merge | etapa carrinho do `verificar` APROVADA |
| [005a-2b](005a-2b-checkout.md) | Etapas entrega, pagamento e pronto | Claude Code | 005a-2a com merge | etapa checkout APROVADA; teste do link do WhatsApp sem alteração; taxa de `calcularTotais` |
| [005a-2c](005a-2c-modal-combo.md) | Modal do combo | Claude Code | decisão da PEN-14 | etapa modal APROVADA; `isValid` não muda |
| [005a-2d](005a-2d-cabecalho-grade.md) | Cabeçalho e grade | DeepSeek | — | etapas cabecalho e visual APROVADAS |

## Vale para as quatro

- Porte literal da referência nova (`SITE_ORIGEM\referencia\pizzaria-referencia.html`): JSX, classes e animações.
- Só cores do tema (bg, surface, surface2, line, ink, muted, accent, hot, hot2, ok, closed); movimento reduzido respeitado.
- `npm run typecheck`, `npm test`, `npm run build`, e2e e CI verdes.
- Nenhum teste existente removido ou enfraquecido.
- **A seleção de bairro continua isolada num componente** (dentro de `src/components/cart/`). **O valor da entrega vem de uma única função de `src/lib`** (hoje `calcularTotais`, `src/lib/checkout.ts`), para trocar a regra depois sem mexer na tela (prepara a EPI-01). Se for preciso extrair uma função nova em `src/lib`, quem faz é o 🧠, com teste e sem mudar o resultado.
- Merge só com OK do Alfredo.

## 7. Lista proibida do DeepSeek (vale para a 005a-2a e a 005a-2d)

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
- `scripts/**`, `tools/**` e a pasta `SITE_ORIGEM` (referência e backup) — são a referência e as ferramentas de verificação
- `next.config.mjs`, `tailwind.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **da sua** tarefa) — histórico da equipe
