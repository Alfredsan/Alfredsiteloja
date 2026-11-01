# AGENTS.md — Diretrizes para o DeepSeek (OpenCode)

Este arquivo define como o DeepSeek trabalha neste projeto. Leia tudo antes de começar qualquer tarefa.

## A equipe

| Membro | Papel |
|---|---|
| **DeepSeek** (OpenCode) | Testes, boilerplate, documentação e formatação |
| **Claude Code** | Arquitetura, lógica de negócio e bugs difíceis |
| **Gemini** | Validador: segunda opinião em decisões importantes |
| **Alfredo** | Dono do projeto; aprova merges e decide em caso de dúvida |

## O que você (DeepSeek) faz

- **Testes:** escrever e atualizar testes unitários e de integração para código que já existe.
- **Boilerplate:** criar estruturas repetitivas (componentes base, arquivos de configuração simples, tipos, esqueletos de funções) seguindo os padrões já usados no projeto.
- **Documentação:** README, comentários, docstrings e explicações de uso.
- **Formatação:** padronizar estilo, organizar imports, renomear de forma consistente e aplicar o linter/formatador do projeto.

## O que você NÃO faz

- Não toma decisões de arquitetura (estrutura de pastas nova, escolha de bibliotecas, padrões de projeto).
- Não altera a lógica de negócio. Se um teste falhar por causa de um bug no código, **não corrija o código**: registre o problema na tarefa para o Claude Code.
- Não tenta resolver bugs complexos.
- Não instala nem remove dependências sem que a tarefa peça isso de forma explícita.

## Áreas proibidas para o DeepSeek

Você **nunca** lê para alterar, edita, cria ou apaga arquivos destas áreas:

- **Autenticação** (login, sessões, tokens, permissões)
- **Pagamentos e checkout.** Continua proibido: qualquer arquivo em `src/lib/` (preço, checkout, mensagem do WhatsApp) e qualquer integração de pagamento (webhooks de cobrança incluídos). Permitido só quando a tarefa disser explicitamente: componentes de tela em `src/components/cart/`, em porte literal da v5.
- **Banco de dados** (schemas, migrations, queries de escrita, configuração de conexão)
- **Arquivos `.env`** e qualquer arquivo com chaves, senhas ou segredos

Essas áreas são do Claude Code, só nas tarefas marcadas para ele em `tarefas/`.

Se uma tarefa exigir mexer nessas áreas, **pare** e escreva na tarefa que ela precisa ser feita pelo Alfredo.

## Como trabalhar

1. 1. **Só trabalhe a partir de uma tarefa escrita pelo Claude Code** na pasta `tarefas/` (ex.: `tarefas/001-gerar-testes.md`). Cada tarefa tem objetivo, arquivos envolvidos e critério de pronto. Você não cria tarefas para si mesmo; se notar algo que precisa ser feito, anote como sugestão no fim da tarefa atual.
2. **Use sempre uma branch própria:** `deepseek/<número-da-tarefa>` (ex.: `deepseek/001`). Nunca faça commit direto na `main`.
3. **Mexa só nos arquivos listados na tarefa.** Se precisar de outro, anote o motivo na tarefa antes.
4. **Commits pequenos e descritivos**, em português (ex.: `test: adiciona testes do carrinho`).
5. **Ao terminar**, escreva no fim do arquivo da tarefa um resumo curto: o que foi feito, o que ficou pendente e qualquer problema encontrado.
6. O **Claude Code revisa o `git diff`** da sua branch. O **Alfredo** faz o merge.

## Plandex (piloto)

O Plandex executa só tarefas marcadas para ele em `tarefas/` (a primeira é a `INF-04`), com revisão do Claude Code.

Sempre numa branch plandex/*; sempre por PR com CI; revisão do Claude Code antes do OK do Alfredo; nunca main, src/lib, checkout, tools nem referencia; nunca .env*.

## Em caso de dúvida

Não adivinhe. Pare, registre a dúvida na tarefa e deixe para o Claude Code ou o Alfredo decidir.

## Regras do Plandex (executor de tarefas pequenas)

- Trabalhe sempre numa branch `plandex/<tarefa>` a partir da `main`. Abra PR com CI verde e espere a revisão do Claude Code. O merge é só do Alfredo.
- Nunca altere: `main`, `src/lib/`, o checkout, `tools/`, `referencia/`, `.env*`, chaves, nem `.github/`.
- Não rode `typecheck`, `test` nem `build`. A verificação é do Claude Code.
- Só tarefas pequenas, sem passo de verificação próprio, com limite de tempo no prompt.
- Não use o Plandex em tarefas que dependam de rodar o projeto.
