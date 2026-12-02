# GOV-02 — Papel do Codex (proposta, NÃO aplicada)

Pedido do Alfredo em 02/12/2026; só o card e esta proposta. Nada aqui está em vigor até o OK do Alfredo.
O card fica no `KANBAN.md` (GOV-02).

## Por quê

Em 30/11 o Codex mexeu direto na pasta do app, fora do fluxo (mapa, CEP, bairros, pagamento InfinitePay e fotos), sem branch,
sem PR e sem revisão. As mudanças foram levadas sem alteração para a `wip/codex-mapa` (`259d158`, NÃO MERGEAR, sem PR) em 02/12.
O papel dele precisa estar escrito, como o do DeepSeek (tarefas) e o do ChatGPT (GOV-01, auditor).

## Texto proposto para o `CLAUDE.md` (seção nova, depois de "Auditoria externa (ChatGPT)")

```markdown
## Codex: referência visual (GOV-02)

O Codex é o responsável pela **referência visual** (decisão do Alfredo em 02/12).

- **Agora:** edita o HTML da referência a partir de especificações do Alfredo, numa cópia de trabalho fora do repositório do app.
  O Alfredo valida no navegador. A referência só troca no app pelo **PODE ATUALIZAR** (fluxo da seção "Referência v5"): o Claude Code
  lê a versão nova, mostra o que mudou, registra o sha256 no `CHANGELOG.md` da `referencia` e roda `npm run referencia`.
- **Não escreve no repositório do app** (`Alfredsiteloja`), nem no `tools`. Não cria branch, commit nem PR ali.
- **Depois, só com OK do Alfredo:** pode fazer tarefas do app como o DeepSeek: branch própria numa **cópia separada** do repositório,
  PR, revisão do diff pelo Claude Code e `verificar` antes do merge. O merge continua sendo do Alfredo (regra 10).
- **Não é auditor de ADR:** esse papel é do ChatGPT (GOV-01). O que o Codex propõe é opinião e segue as regras deste arquivo.
- Nunca recebe `.env`, chaves ou dados de clientes ou pedidos reais.
- A configuração local dele (`.codex/`) fica fora do git (`.git/info/exclude`).
```

## Linhas propostas para o `.git/info/exclude` (não aplicadas)

```gitignore
# GOV-02: configuração local do Codex (fora do repositório)
.codex/
# Pacotes de skills dos agentes instalados localmente
.agents/skills/
```

Observações:

- `.git/info/exclude` vale só nesta máquina e só para arquivos **não rastreados**. O `.agents/skills/apple-design/SKILL.md` já está
  no git e continua rastreado; a linha só esconde as outras skills, que hoje aparecem como `??` no `git status`.
- O `.vscode/` também aparece como `??`. Não está no pedido; se o Alfredo quiser, entra uma terceira linha (`.vscode/`).
- O arquivo `Claudflere.txt`, na raiz do app, tem cara de credencial. Não deve ir para o git nem para o exclude: o lugar dele é
  fora da pasta do repositório (e, se for token, revogar e gerar outro).
