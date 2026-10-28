# INF-04 — Painel Kanban atualizado automaticamente (piloto do Plandex)

**Executor:** Plandex (piloto). **Revisor:** Claude Code. **Merge:** só o Alfredo, pelo GitHub.
**Branch:** `plandex/inf-04-kanban-auto`, a partir da `main`.

## Objetivo

Hoje o `painel-kanban.html` só é regenerado quando alguém roda `npm run kanban`. Ele fica
desatualizado quando o `KANBAN.md` muda ou quando se troca de branch. Esta tarefa automatiza a
regeneração **sem nenhuma dependência nova**.

## O que fazer

1. **Modo de observação.** No `package.json`, criar o script `kanban:watch`, que regenera o
   painel sempre que o `KANBAN.md` for salvo, usando o recurso embutido do Node
   (`node --watch-path=./KANBAN.md <script gerador>`). Descobrir qual é o script gerador lendo o
   script `kanban` que já existe no `package.json`. Não criar outro gerador.
2. **Ganchos do git, versionados.** Criar a pasta `.githooks/` com dois ganchos:
   - `post-checkout`: regenera o painel só quando a troca é de branch (terceiro argumento = `1`).
   - `post-merge`: regenera o painel depois de `git pull` e `git merge`.
   Os dois devem começar com `#!/bin/sh`, rodar o mesmo gerador do `npm run kanban` e
   **sempre terminar com sucesso (exit 0)**. Se a geração falhar, só imprimem um aviso
   ("[kanban] não consegui regenerar o painel: …"). Um gancho nunca pode travar um checkout,
   pull ou merge.
3. **Ativação explícita.** No `package.json`, criar o script `hooks:instalar`, que roda
   `git config core.hooksPath .githooks`. Nada é ativado sozinho (sem `prepare`/`postinstall`).
   Antes, conferir se o repositório já usa `core.hooksPath` ou ganchos em `.git/hooks`; se usar,
   parar e avisar, sem sobrescrever nada.
4. **Documentação curta.** Uma seção "Painel Kanban automático" no `README.md`: como ligar
   (`npm run hooks:instalar`), como usar o `npm run kanban:watch` e como desligar
   (`git config --unset core.hooksPath`).

## Proibido

- Instalar qualquer pacote (o `dependencies` e o `devDependencies` não mudam).
- Mexer em `src/`, `tests/`, `tools/`, `scripts/` (exceto ler o gerador), no conteúdo do
  `KANBAN.md`, no `CLAUDE.md` e no `AGENTS.md`.
- Ler ou citar arquivos `.env*`.
- Commit na `main`, merge, push forçado.

## Critérios de aceite (o Claude Code confere um por um)

1. Com `npm run kanban:watch` rodando, salvar o `KANBAN.md` regenera o `painel-kanban.html` em
   até 3 segundos. Ctrl+C encerra.
2. Depois de `npm run hooks:instalar`: `git checkout <outra branch>` e `git pull` regeneram o
   painel sozinhos. `git checkout -- <arquivo>` (troca de arquivo, não de branch) não regenera.
3. Se o gerador falhar (por exemplo, `KANBAN.md` temporariamente renomeado), o checkout
   continua funcionando e aparece só o aviso.
4. Funciona no Git do Windows (PowerShell) e no WSL.
5. `package.json`: só os dois scripts novos; nenhuma dependência nova.
6. `npm run typecheck`, `npm test` e `npm run build` continuam passando, e o CI fica verde.

## Entrega

- Commits pequenos, em português. No fim de cada mensagem de commit, uma linha
  `Modelo: <nome do modelo que gerou o código>`.
- Push da branch e um PR para a `main`, sem merge.

## Métricas do piloto (o Claude Code anota no card do KANBAN)

Tempo total · número de idas e voltas com o Plandex · correções que o Claude Code precisou
fazer · CI verde na primeira tentativa (sim/não) · modelo(s) usado(s).
