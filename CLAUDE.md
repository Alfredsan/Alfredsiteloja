# Pizzaria Chefe Paulista — app Next.js

Cardápio digital e pedidos pelo WhatsApp da Pizzaria Chefe Paulista (Cariacica - ES).
Migração do site original em HTML para Next.js 15 + TypeScript + Tailwind, **sem refazer o design**.

## Onde está cada coisa

- Plano e tarefas: `tasks/plan.md` e `tasks/todo.md` (siga a ordem; cada tarefa tem critérios de aceite).
- Site original (fonte da verdade do visual e do comportamento):
  `../migration/fase-3/pizzaria-chefe-paulista-optimized.html` — componentes React dentro do `<script type="text/babel">`.
- Regras de negócio: `src/lib/` (pricing, checkout, hours, menu, carrinho, dados). Já provadas iguais ao original.
- Dados: só `src/lib/dados.ts` (`carregarCardapio()`) lê o cardápio. No Sprint 4 passa a ler do Supabase.
- Ferramentas de verificação: `../tools` (ver `../tools/README.md`).
- Skills do projeto: `.claude/skills/` (pacote de engenharia; comece por `using-agent-skills`).

## Comandos

- `npm test` · `npm run typecheck` · `npm run build` · `npm run dev` (http://localhost:3000)
- Em `../tools`: `npm run verificar` = regras de negócio + grade + modal comparados com o original.

## Regras (obrigatórias)

1. **Porte literal.** Ao portar um componente, copie o JSX e as classes Tailwind do original; troque só
   o que já existe no projeto (funções de `src/lib`, `Foto`, `brl`, `useCart`). Não reinvente layout.
2. **Só cores do tema:** bg, surface, surface2, line, ink, muted, accent, hot, hot2, ok, closed.
   Proibido `white`, `gray-*`, `orange-*` ou qualquer cor fora do tema.
3. **Nunca apague ou enfraqueça testes existentes** sem avisar o Alfredo e explicar por quê.
4. **Só marque uma tarefa como feita no `todo.md`** depois que `npm test`, `npm run typecheck`,
   `npm run build` e `../tools npm run verificar` passarem. Mostre a saída desses comandos.
5. Toda tela nova precisa de comparação visual em `../tools` antes de ser dada como pronta.
6. Não mexa no HTML original, em `../backup` nem em `../migration`: são a referência.
7. Nunca coloque chave secreta em variável `NEXT_PUBLIC_*`.
8. Git: um commit por tarefa, mensagem em português dizendo o que mudou, depois `git push`.
9. **Se uma comparação do `../tools` reprovar,** investigue (veja os `*-diferenca.png`) e avise.
   Nunca afrouxe `--limite` nem mexa nas ferramentas para fazer passar.

## Comportamentos do original que já pegaram gente

- Quantidade mínima é 1 (o botão "−" para no 1); o item sai do carrinho pelo botão de remover.
- Cada "adicionar" cria uma linha nova no carrinho (chave `chefepaulista/cart/v1`), sem juntar.
- Produto esgotado não abre o modal: o card já vem desabilitado.
- Pizza com grupos só entra no carrinho com a seleção válida (`isValid`).

## Defeitos do original que NÃO devem ser copiados

- **CategoryRail:** no original chama `scrollIntoView` ao montar e rola a página inteira até o cardápio.
  No porte, role só a barra (com `scrollLeft`) e deixe a página no lugar.
