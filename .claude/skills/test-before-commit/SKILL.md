---
name: test-before-commit
description: Roda testes, typecheck, build e verificação visual antes de permitir commit
disable-model-invocation: true
---

# Pre-commit Quality Gate

Garante que nenhuma tarefa seja marcada pronta sem passar em todas as verificações obrigatórias.

## Critério de Sucesso

Todos devem passar ✓:
- `npm test` — todos os testes unitários passam
- `npm run typecheck` — sem erros TypeScript
- `npm run build` — build executa sem erro
- `npm run verificar` (em SITE_ORIGEM\tools) — 0 diferenças visuais

Se qualquer um falhar, a tarefa é bloqueada e o erro é reportado.

## Como usar

```
/test-before-commit
```

Repare que o verificador é chamado em `SITE_ORIGEM\tools` (o projeto original).

## Nota

O hook no settings.json roda `npm test` automaticamente após cada Edit. Use `/test-before-commit` para um check manual completo antes de commitar.
