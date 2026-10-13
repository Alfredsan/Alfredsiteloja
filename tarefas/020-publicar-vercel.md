# 020 — Publicar na Vercel

**Executor:** Claude Code  
**Branch:** `claude/020` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 24  
**Dependências:** 016, 018, 019

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Conectar o repositório à Vercel, configurar variáveis de ambiente (a `service_role` só no servidor), domínio e HTTPS.

## Contexto

Perguntas em aberto: domínio próprio ou `.vercel.app` (pergunta 5 do plano). As variáveis são cadastradas pelo Alfredo no painel da Vercel.

## Passos

- Conferir que o build passa sem `public/fotos` (decisão da tarefa 012).
- Orientar o Alfredo a cadastrar as variáveis (sem nunca exibir valores).
- Conferir: push na `main` publica sozinho; PR gera prévia.

## Pode alterar (somente estes)

- configuração na Vercel (com o Alfredo)
- `README.md` (seção de publicação)

## PROIBIDO alterar nesta etapa

- - `.env*` e valores de chaves — o Alfredo cadastra
- - código da aplicação (só correções de build, com aviso)

## Critério de pronto

- Site acessível pelo endereço final com HTTPS.
- Abriu no celular pela rede móvel.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`

## Precisa do Alfredo

Escolha do domínio e cadastro das variáveis na Vercel.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/020`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/020` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
