# 005a-2 — Tela da gaveta da v5 (porte literal)

**Executor:** DeepSeek (OpenCode)
**Revisão:** 🧠 (Claude Code revisa o diff antes do merge)
**Branch:** `deepseek/005a-2` (a partir da `main`, **depois da 005a-1 com merge**)
**Origem:** fichas da 005 (`tools/fichas-005.html`), causas C1, C2, C3 (parte visual), C5, C6, C7; medição de fonte da 005a, seção 6b (arquivo original no histórico, commit `28f42e7`)
**Dependências:** 005a-1 (regras da gaveta com merge na `main`)
**Status:** criada em 16/10. **Não começada.**

> Leia o `AGENTS.md` antes de começar.
>
> **Exceção escrita nesta tarefa:** o `AGENTS.md` proíbe ao DeepSeek a área de "checkout". Aqui o checkout é
> **só a interface** (textos, passos, layout, cores e fontes). Não é lógica de pagamento. Pode mexer em
> `src/components/cart/CartDrawer.tsx` e subcomponentes da pasta `src/components/cart/`. **Continua proibido:**
> `src/lib/checkout.ts`, mensagem do WhatsApp, regras de preço, cupom e horário.

## 1. Objetivo

Trazer a gaveta do carrinho e as etapas do checkout (itens, entrega, pagamento, pronto) para o mesmo texto,
estrutura e layout da v5. **Porte literal:** copie o JSX e as classes Tailwind da v5 (referência local em
`referencia\pizzaria-referencia-local.html`); troque só `brl`, `useCart` e as funções de `src/lib`.

## 2. O que mudar (das fichas da 005, tema claro, celular)

| Causa | O que a v5 mostra | O que o nosso site mostra | Itens (claro + noturno) |
|---|---|---|---|
| C1 — cabeçalho e passos | Título "PIZZARIA CHEFE PAULISTA", contagem "4 ITENS" / "1 ITEM" / "3 ITENS", passos "ITENS · ENTREGA · PAGAMENTO" sem número | Passos numerados "1. ITENS · 2. ENTREGA · 3. PAGAMENTO", sem contagem de itens | 52 (carrinho 16 + checkout 36) |
| C2 — resumo do pedido | Resumo colapsado: "TOTAL ▾ R$ 38,99" (abre ao tocar) | Resumo aberto: subtotal, taxa de serviço e total | 16 |
| C3 — tela de agendamento (parte visual) | Mesmo layout da entrega, com o aviso de loja fechada na linha de agendamento | Layout de resumo e aviso diferentes | 12 |
| C5 — passo "pronto" | "PEDIDO PRONTO!" + "Abra no WhatsApp com o texto já preenchido e toque em enviar." + resumo "4 ITENS · ENTREGA R$ … VER A MENSAGEM ▾"; botões: ENVIAR NO WHATSAPP, COPIAR MENSAGEM, ← VOLTAR E EDITAR | "PEDIDO MONTADO" + "Toque em “Enviar no WhatsApp”…"; botões em outra ordem (VER A MENSAGEM no meio) | 8 |
| C6 — passo "pagamento" | Título "FORMA DE PAGAMENTO" + "O pagamento é feito na entrega ou pelo WhatsApp." | Sem o título e sem a frase | 8 |
| C7 — seletor de bairro | Seletor fechado com o bairro escolhido: "Alto Boa Vista — R$ 8,00 ▾" | Lista aberta com "Selecione o bairro" e todos os bairros | 4 |

**Fontes (medidas em 16/10, tema claro, um item na gaveta):**

| Elemento | Na v5 | No nosso site hoje | Ajuste |
|---|---|---|---|
| TOTAL | Anton | Barlow 700 | **Anton** |
| Preço | Barlow 600 | Barlow 400 | **Barlow 600** |
| SEU PEDIDO, nome do produto, CONTINUAR | Anton | Anton | já batem; não mexer |

## 3. Arquivos envolvidos

- `src/components/cart/CartDrawer.tsx` — gaveta, passos, resumo, seletor de bairro, pagamento, pronto.
- `src/components/cart/` — subcomponentes que o CartDrawer usar (conferir no início).
- `tests/e2e/pedido.spec.ts` — pode mudar **só o texto esperado** das etapas, com o mesmo método do BUG-02, sem remover nenhuma asserção.
- **Não mexer** em `src/lib/checkout.ts`, `src/lib/pricing.ts`, `src/lib/carrinho.ts` nem em `src/lib/sugestoes.ts` (esta última é da 005a-1).

## 4. Passos

1. Confirmar que a 005a-1 está na `main`. Se não estiver, **pare** e escreva isto no fim da tarefa.
2. Criar a branch `deepseek/005a-2` a partir da `main`.
3. Porte da gaveta e das etapas (C1, C2, C3 visual, C5, C6, C7) a partir do JSX da v5, sem mudar lógica.
4. Ajustar as fontes do TOTAL (Anton) e do preço (Barlow 600).
5. Rodar `npm test`, `npm run typecheck`, `npm run build`.
6. Rodar `SITE_ORIGEM\tools` `npm run verificar` (ou `sprint2_carrinho` e `sprint2_checkout`, uma etapa por vez). Ver os `*-diferenca.png` das diferenças que sobrarem.
7. Confirmar que o link do WhatsApp continua idêntico (`sprint2_checkout`, linhas "link do WhatsApp").
8. Parar e avisar o Claude Code para revisar o diff. **Não faça merge.**

## 5. Critério de pronto

- Na comparação de `sprint2_carrinho` e `sprint2_checkout` (tema claro e noturno, celular), **C1, C2, C3 (visual), C5, C6 e C7 deixam de aparecer**.
- TOTAL em Anton e preço em Barlow 600, medidos como na tabela da seção 2.
- Nenhuma diferença **nova** frente à linha de base de 16/10.
- O link do WhatsApp é idêntico.
- O teste do link do WhatsApp passa sem nenhuma alteração.
- `npm test`, `npm run typecheck` e `npm run build` passam (com a saída no relatório).
- Nenhum teste existente removido ou enfraquecido. Só o texto esperado de `pedido.spec.ts` pode mudar.
- Nenhuma cor fora do tema (bg, surface, surface2, line, ink, muted, accent, hot, hot2, ok, closed).
- **Seleção de bairro portada literalmente da referência, mas isolada em um componente** (dentro de `src/components/cart/`). **O valor da entrega vem de uma única função de `src/lib`**, para trocar a regra depois sem mexer na tela (prepara a EPI-01, taxa por CEP). Hoje essa conta está em `calcularTotais` (`src/lib/checkout.ts`, `freteBase`); a tela não calcula a taxa por conta própria. Se for preciso extrair uma função nova em `src/lib`, quem faz é o 🧠 (área proibida do DeepSeek), com teste e sem mudar o resultado. *(Critério incluído em 25/10.)*

## 6. Não faz parte desta tarefa

- **Regras de negócio** (pedido mínimo, sugestão de bebida, arrastar para remover): são da 005a-1.
- **Texto do agendamento** (C3, parte de texto): depende de atualizar a v5 por PODE ATUALIZAR, decisão do Alfredo.
- Mudar a referência, o gerador, o `verificar` ou `--limite`.
- Cabeçalho do site (PEN-11 é da 005, não desta tarefa).

## 7. Lista proibida do DeepSeek (repetida nesta tarefa)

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
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **desta** tarefa) — histórico da equipe
