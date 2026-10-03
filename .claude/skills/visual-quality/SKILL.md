---
name: visual-quality
description: Executa verificação visual contra o original (npm run verificar)
disable-model-invocation: true
---

# Visual Quality Check

Compara o app em desenvolvimento com o original em SITE_ORIGEM/tools.

## Invocação

`/visual-quality` — roda o verificador visual e relata qualquer diferença detectada.

## Critério de Sucesso

Todos os testes passam:
- ✓ Diferenças de pixels = 0
- ✓ Layouts equivalentes
- ✓ Cores válidas (sem cores proibidas)

Se houver diferenças, gera `*-diferenca.png` mostrando o que mudou.

## Como usar

```
/visual-quality
```

Depois marque a tarefa como pronta no `todo.md`.
