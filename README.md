# Pizzaria Chefe Paulista

Cardápio e pedidos da Pizzaria Chefe Paulista — migração do HTML para Next.js.

## Painel Kanban automático

O painel Kanban (`painel-kanban.html`) é gerado a partir do `KANBAN.md` e pode ser regenerado automaticamente de duas formas:

### Modo de observação

Regenera o painel sempre que o `KANBAN.md` for salvo:

```bash
npm run kanban:watch
```

Pressione `Ctrl+C` para encerrar.

### Ganchos do Git

Após instalar os ganchos, o painel é regenerado automaticamente ao trocar de branch (`git checkout`) ou após `git pull` / `git merge`.

#### Ativar

```bash
npm run hooks:instalar
```

Este script configura `core.hooksPath` para apontar para `.githooks/`. Se o repositório já usar `core.hooksPath` ou já tiver ganchos em `.git/hooks`, o script avisa e não sobrescreve nada.

#### Desativar

```bash
git config --unset core.hooksPath
```

### Scripts disponíveis

- `npm run kanban` — gera o painel uma vez
- `npm run kanban:watch` — regenera o painel ao salvar `KANBAN.md`
- `npm run hooks:instalar` — ativa os ganchos do Git para regeneração automática
