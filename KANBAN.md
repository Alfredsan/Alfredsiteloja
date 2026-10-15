# KANBAN — Pizzaria Chefe Paulista

> **Objetivo final:** cardápio digital no celular (QR code na mesa e delivery) com pedido saindo pelo
> WhatsApp da pizzaria, painel do dono com login para editar o cardápio, visual idêntico à referência v5,
> publicado na Vercel.
>
> **Última atualização:** 15/10/2026 — por Claude Code (PEN-05 em andamento na `claude/pen-05`, aguardando teste com chave e OK do merge).

## Como este quadro funciona

- **Quem atualiza:** o agente que mexe na tarefa (Claude Code ou DeepSeek), no mesmo commit do trabalho.
  - Ao **começar**: mover o cartão de "A Fazer" para "Em Andamento" e preencher `Início` e `Branch`.
  - Ao **terminar** (merge na `main` feito pelo Alfredo): mover para "Concluído" com a data e o commit.
  - Ao descobrir algo novo: criar um cartão em "A Fazer" com a origem.
  - Sempre atualizar a linha **Última atualização** acima.
- Quando uma tarefa marcada com 💎 terminar, o Claude Code registra no cartão o que o Gemini apontou, o que foi aceito e o que foi rejeitado.
- **Detalhes de cada tarefa:** em `tarefas/NNN-*.md`. O plano completo continua em `tasks/plan.md` e `tasks/todo.md`.
- **Legenda:** 🤖 DeepSeek · 🧠 Claude Code · 👤 Alfredo · 💎 Gemini (revisor, chamado pelo Claude Code) · 🔴 prioridade alta · ⏸ aguardando decisão/OK

---

## 🟡 Em Andamento

| ID | Tarefa | Quem | Início | Branch | Situação |
|---|---|---|---|---|---|
| PEN-05 | Recriar a ponte do Gemini (`ai/gemini_bridge.py`), perdida na limpeza | 🧠 | 15/10 | `claude/pen-05` | Código recuperado de `Desktop\skill\ai` (13/10; não está no histórico do git) e ajustado: lê só o `.env.local`, Gemini por padrão, recusa `.env*` com aviso. Atalhos `/gemini-perguntar`, `/gemini-revisar`, `/gemini-validar`. Falta: teste com resposta real (aguarda `GEMINI_API_KEY` no `.env.local`) e OK do Alfredo para o merge. |

---

## 📋 A Fazer

### Agora (antes da 005)

| ID | Tarefa | Quem | Depende de | Observação |
|---|---|---|---|---|
| 🔴 BUG-02 | Divergência do link do WhatsApp no pedido **agendado** (loja fechada) | 🧠 | — | `sprint2_checkout` reprova nos dois temas, celular e desktop: "link do WhatsApp DIFERENTE do esperado (original + linha de agendamento)" (581 caracteres). Já aparece na linha de base de 14/10 e não é regressão da 004. Os links de entrega e retirada conferem. Origem: nota do commit 6d8d56a. Investigar qual dos dois lados está certo antes de mexer no código. **Confirmado pelo `verificar` (sprint2_checkout): WhatsApp de loja fechada diferente do original, já na linha de base.** Só investigar, sem correção, sem OK do Alfredo. |
| 004b | Animação de saída do modal (`AnimatePresence` em `CardapioCliente.tsx`) | 🤖 | 004 | Arquivo estava fora da lista da 004. |
| INF-01 | Unificar as duas pastas `tools` (SITE_ORIGEM e repositório) | 🧠 | — | Sem enfraquecer o teste de `preparar-referencia`. |
| INF-02 | Publicar o repositório `tools` num GitHub privado (`Alfredsiteloja-tools`) | 👤 cria o repo · 🧠 publica | — | Hoje só existe no PC. |

### Fila principal (ordem de `tarefas/README.md`)

| ID | Tarefa | Quem | Depende de |
|---|---|---|---|
| 005 | Comparações visuais contra a v5 nos dois temas (zerar a linha de base de 61 itens) | 🧠 | 004 |
| 006 | Aplicar a migração da loja + conferir T17–T19 no PC + corrigir as 2 falhas do `admin.spec.ts` | 🧠 💎 ⏸ OK do Supabase | 005 · **hoje: 1 falha (senha errada, dois `role=alert`) + 1 pulado (faltam `E2E_ADMIN_EMAIL`/`E2E_ADMIN_SENHA`)** |
| 007 | Tema salvo no banco (servidor) | 🧠 💎 ⏸ | 002, 006 |
| 008 | Aba Cores no painel (tela) | 🤖 | 007 |
| 009 | Gravar categorias, produtos e grupos (servidor) | 🧠 💎 ⏸ | 006 |
| 010 | Painel de categorias e produtos (tela) | 🤖 | 009 |
| 011 | Editor de grupos de opções (tela) | 🤖 | 010 |
| 012 | Armazenamento das fotos (Supabase Storage) | 🧠 💎 ⏸ | 009 |
| 013 | Envio de foto no painel (tela) | 🤖 | 012 |
| 014 | Gravar bairros e cupons (servidor) | 🧠 💎 ⏸ | 006 · 💎 perguntar sobre o esquema do Supabase e validar bairros e cupons |
| 015 | Painel de bairros e cupons (tela) | 🤖 | 014 |
| 016 | Revisão de segurança do painel (+ as 9 vulnerabilidades do `npm audit`) | 🧠 💎 | 008, 011, 013, 015 · 💎 segunda opinião de segurança |
| 017 | Fotos com `next/image` | 🤖 | 016 |
| 018 | Desempenho: folha de sprites, tela "Acendendo o forno", +38 kB do framer-motion | 🤖 | 017 |
| 019 | Pedido na mesa pelo QR code (`?mesa=N`) | 🧠 💎 | 005 · 💎 revisar, mexe em checkout |
| 020 | Publicar na Vercel | 🧠 + 👤 ⏸ domínio e variáveis | 016, 018, 019 |
| 021 | QR codes das mesas e plano de volta atrás | 🤖 + 👤 teste real | 020 |

### Pendências registradas (pequenas, sem data)

| ID | Pendência | Quem | Origem |
|---|---|---|---|
| PEN-01 | `src/lib/modal.ts` sem uso no código (o teste ainda usa) | 🧠 | Revisão da 003 |
| PEN-02 | O prebuild regenera `supabase/seed.sql` com quebra de linha diferente | 🧠 | Revisão da 003 |
| PEN-03 | Ao clicar num produto, um `scrollIntoView` pula a página antes do modal | 🧠 | Teste da trava (003) → conferir na 005 |
| PEN-04 | `sprint2_checkout` no tema claro não abre a gaveta da referência | 🧠 | `verificar` de 14/10 → na 005 · **na 004 a gaveta do tema claro já abre; confirmar e fechar na 005** |
| PEN-06 | Tarefa 001 (README do projeto) nunca foi concluída | 🤖 | Piloto de 12/10 |
| PEN-07 | Modal, COMBO 1: "Falta escolher: sabores da pizza 0/2" aparece na linha de base (nos dois temas), não é regressão da 004 | 🧠 | Linha de base de 14/10 → conferir na 005 |

### Depois do lançamento (Fase 7)

| ID | Tarefa | Quem |
|---|---|---|
| T27 | Gravar o pedido no Supabase | 🧠 |
| T28 | Pedidos no painel (confirmar, cancelar, balcão) | 🧠 + 🤖 |
| T29 | Relatórios no painel (sem IA) | 🧠 |
| T30 | Assistente do dono (chat com IA) | 🧠 |

---

## ✅ Concluído

| ID | Tarefa | Quem | Data | Commit / observação | Gemini |
|---|---|---|---|---|---|
| — | Equipe de IAs organizada (`tarefas/`, `AGENTS.md`, `CLAUDE.md`) | 🧠 | 12/10 | 100d24a | não se aplica |
| 002 | Tokens de cor e os dois temas | 🤖 | 13/10 | d9bf883 · *marcar no todo só após a 005* | não se aplica |
| — | Correção do teste `preparar-referencia` | 🧠 | 13/10 | ceb0d04 | não se aplica |
| 003 | Janela do produto da v5 e trava de rolagem | 🤖 | 14/10 | c72fbd0…231d239 · trava testada no Chrome | não se aplica |
| — | Referência v5 registrada pelo link do Artifact | 🧠 | 14/10 | 28702f1, c91c31e | não se aplica |
| — | Arrumação da pasta (uma pasta só, na `main`) + backup | 🧠 | 14/10 | backup até 21/10 | não se aplica |
| — | Ferramentas (`tools`) recuperadas + linha de base do `verificar` (61 itens) | 👤 + 🧠 | 14/10 | tools 1ae334a, 344542d · main 225d6f7 | não se aplica |
| — | `@supabase/ssr` 0.12.7 declarado no `package.json` | 🧠 | 15/10 | claude/deps-supabase | não se aplica |
| — | `npm audit` levantado (9 itens, nenhum do Supabase) | 🧠 | 15/10 | 23a614e → tarefa 016 | não se aplica |
| 004 | Animações da v5 (grade, modal, carrinho) | 🤖 + 🧠 | 15/10 | merge `547f830` (branch `deepseek/004`) · sem reprovação nova vs linha de base 14/10 · *marcar no todo só após a 005* | — |
| 🔴 BUG-01 | Teste de ENTREGA (`pedido.spec.ts`) que falhava na `main` | 🧠 | 15/10 | não reproduzido (8/8 passou); a falha antiga era timeout do overlay do dev server | — |
| T1–T3, T16, V1 | Fundação, Supabase criado, referência v5 local | 🧠 | até 12/10 | ver `tasks/todo.md` | não se aplica |
