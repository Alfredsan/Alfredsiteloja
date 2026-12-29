# Desvio na homologação em 09/12: políticas de leitura do `anon` e o 401 do build da Vercel (proposta, sem executar)

> **Quem executa (GOVERNANCE v3.2, seção 0, item 3(c)):** toda escrita e todo dump em banco remoto são executados **só pelo
> Alfredo**, em terminal próprio, sem agente na sessão, um OK por etapa. Onde este documento sugerir outra coisa, vale a
> GOVERNANCE.

> **Autor:** Claude Code, 09/12/2026, a pedido do Alfredo. **Estado:** proposta. **Nada foi alterado** na homologação, na
> Vercel ou na produção. Os passos que escrevem só rodam com o OK do Alfredo, e os que leem fora da `conferir` também.
>
> **Decisão do Alfredo (09/12, manhã): OPÇÃO A.** Voltar às 4 políticas da migration por script de correção versionado;
> a `conferir` passa a ler políticas, com a referência escrita a partir das migrations. O passo 0 é a lista dos nomes
> das políticas lida pelo Alfredo no painel; o Claude Code compara com a seção 4.1 (sem executar nada). O script de
> correção só é escrito **depois** da auditoria do ChatGPT. A política manual em `public.cupons` não vai para o alvo.
> A Production da Vercel lendo a homologação é **intencional** (seção 6).
>
> **09/12, tarde: SEM DESVIO DE POLÍTICA (leitura feita pelo Alfredo).** O passo 0 foi feito com a saída completa do
> `pg_policies` do `public`, comparada nas 7 colunas (inclusive `roles`, `permissive`, `qual` e `with_check`) com a
> referência montada das migrations: **zero diferenças** (33 políticas). O script de correção da opção A fica **só como
> guarda** (no-op verificado) e **não executa nada**. A leitura pública de `cupons` pelo `anon` continua **gate
> temporário** até a SEG-02. Detalhes na seção 7.

## 1. O que aconteceu (declarado pelo Alfredo, 09/12; só nomes, sem valores)

- **Vercel:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `POSTGRES_*`
  passaram a apontar para a homologação, nos escopos Preview e Production. As duplicatas antigas foram removidas. O
  Alfredo vai apagar as `POSTGRES_*` e as chaves privadas.
- **Homologação:** o Alfredo habilitou `SELECT` para o `anon`, por política, em `public.loja`, `public.categorias`,
  `public.bairros` e `public.cupons`. Foi uma mudança **manual**, fora do caminho do ADR-064.
- **Sintoma:** 401 em `loja` no build da Vercel, e o site caiu no `cardapio.json`.

## 2. Diagnóstico (só leitura)

### 2.1 O que o código lê (só pelos nomes)

- O cardápio (`src/lib/dados.ts` → `src/lib/supabase/env.ts`) lê:
  - a URL de **`NEXT_PUBLIC_SUPABASE_URL`**;
  - a chave de **`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`**, e só se ela estiver vazia, de `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
    **A `PUBLISHABLE` vence a `ANON`.**
- O resto do app lê as mesmas variáveis:
  - `src/lib/supabase/server.ts` e `middleware.ts` (sessão do painel), pelo mesmo `supabaseEnv()`;
  - `src/lib/admin/login.ts`, a `NEXT_PUBLIC_SUPABASE_URL`.
- **`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `POSTGRES_*` não são lidas pelo app.** Elas vêm da integração da Vercel com o
  Supabase; trocá-las não muda o que o site lê.
- **Valores `NEXT_PUBLIC_*` entram no código no build.** Um deploy feito antes da troca continua com os valores antigos
  até um build novo.

**Um valor da produção pode ter sobrado?** Sim, por dois caminhos:
- **(a) A `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` não está na lista do que foi trocado.** A integração da Vercel com o
  Supabase também cria essa variável. Se ela existir com a chave da produção, ela vence a `ANON` trocada, e o build manda
  a URL da homologação com a chave da produção. O Supabase responde **401 "Invalid API key"**. É a hipótese mais
  provável.
- **(b) O deploy que deu 401 pode ser anterior à troca**, ou ser um redeploy de um build antigo.

### 2.2 Por que a política não explica o 401

- **Sem `GRANT`:** o PostgREST responde **401 com `42501`** ("permission denied") para o `anon`. Mas o `GRANT SELECT` ao
  `anon` nas quatro tabelas está lá: está na migration `20261005120000_cardapio.sql` e aparece na `conferir` de hoje
  (seção 2.3).
- **Com RLS ligada e sem política de leitura:** o PostgREST responde **200 com lista vazia**, não 401. No app, isso daria
  "cardápio vazio (sem categorias ou sem dados da loja)", não "respondeu 401".
- **Conclusão:** o 401 aponta para a **chave** (de outro projeto, recusada ou vencida), não para a política. A habilitação
  manual de `SELECT` provavelmente não era necessária. O PR #92 faz o log mostrar o código e a mensagem do PostgREST,
  para o próximo 401 dizer qual dos dois casos é.

### 2.3 `conferir` na homologação (autorizada pelo Alfredo; só leitura; 09/12)

- **Como rodou:** `scripts/banco/supabase-alvo.sh homolog conferir`, na `main` `4b66742`, com a árvore limpa. Saída 0.
- **ACLs iguais à referência:** as linhas numeradas da saída são **idênticas** às de
  `supabase/conferencia/referencia-homolog.txt` (`diff` vazio). O `anon` tem `SELECT` em `public.loja`, `categorias`,
  `bairros` e `cupons`, como a referência espera, e nenhuma ACL mudou.
- **Lacuna:** a `conferir` **não lê as políticas** das tabelas do `public`. Ela só lê as da `vw_bairros_web_dono` (3d).
  Por isso, as políticas criadas em 09/12 não aparecem nela, e não dá para dizer, só com ela, se elas duplicam ou
  substituem a "leitura pública" da migration.

### 2.4 E2E da homologação: o cardápio vem da homologação ou do `cardapio.json`?

- **CI** (o E2E roda contra a homologação desde o #90): nos runs da `main` `48246777018` (06:49 UTC) e do #89
  `48264915236` (08:51 UTC, depois das mudanças manuais da manhã), a linha `[cardápio] Supabase indisponível` **não
  aparece**. Procurei no log do build e no `servidor.log` do artefato. O run de 08:51 passou 126 testes, com 1 pulado.
  **O E2E do CI lê a homologação, não o fallback.**
- **Antes das mudanças manuais (pedido do Alfredo, 09/12):** run `48231250348` do `bfffce7` (#90), 04:48 UTC
  (01:48 em Brasília). A `/` é ISR (revalidação de 1 min), então o cardápio é lido no build e de novo durante o E2E.
  A linha do fallback **não aparece** nem no passo Build nem no `servidor.log` do artefato `playwright-relatorio` (15
  linhas; a única linha de evento é o `admin_login_falhou` esperado do teste "senha errada"). O fallback registra
  **qualquer** falha, inclusive 401 e "cardápio vazio" (o que daria a RLS sem política de leitura). **Conclusão:** antes
  das políticas manuais, o `anon` já lia `categorias`, `loja`, `horarios`, `bairros` e `cupons` na homologação, pela
  "leitura pública" da migration. **As políticas manuais eram desnecessárias** para o cardápio.
  - Observação de método: o log do passo "Subir o site" não traz a saída do servidor (ela vai para `servidor.log`); a
    procura tem de ser no artefato. É o que o TEST-12 automatiza.
- **E2E local** (`npm run test:e2e:homolog`): a saída do servidor vai para o terminal do Alfredo e não fica gravada; não
  foi conferida.
- **Card TEST-12:** aberto em 09/12 por decisão do Alfredo (no `KANBAN.md`, PR do TEST-13): o lançador do E2E grava a
  saída do servidor em `test-results/homolog/` e **reprova a rodada** se aparecer a linha do fallback do cardápio; o CI
  faz um `grep` equivalente no `servidor.log`. Não muda o app.

## 3. Estado esperado e o alvo

- **Esperado hoje** (migrations, até a ARQ-07 e a SEG-02):
  - política **"leitura pública"** `for select to anon, authenticated using (true)` nas 8 tabelas do cardápio do
    `public`, **inclusive `cupons`**;
  - `GRANT SELECT` ao `anon` e ao `authenticated` nas mesmas 8.

  O site de hoje lê os cupons pelo `anon` (`CONSULTAS.cupons`).
- **Alvo (D3 e SEG-02):** os **cupons não podem ficar legíveis pelo `anon`**.
  - A validação do cupom fica só na cotação do servidor (ARQ-07).
  - O site passa a ler as views (ARQ-07, seção 5).
  - Depois, a SEG-02 revoga a leitura pública de `cupons`.
- **Consequência:** a política manual em `public.cupons` **não pode ser levada para o alvo**. E nenhuma leitura de cupons
  pelo `anon` deve nascer no `catalogo`.

## 4. Proposta (cada passo só com o OK do Alfredo)

### 4.1 Lista esperada para o passo 0 (escrita a partir das migrations, não do banco)

Fonte: `supabase/migrations/20261005120000_cardapio.sql` (linhas 142-153). Nenhuma migration posterior cria, altera ou
apaga política em tabela do `public` (as da 200001-200003 são do `catalogo`). As 8 tabelas do cardápio: `categorias`,
`produtos`, `grupos_opcoes`, `opcoes`, `loja`, `horarios`, `bairros`, `cupons`. Em **cada** uma, exatamente:

| Nome | Comando | Roles | Tipo | `USING` (`qual`) | `WITH CHECK` (`with_check`) |
|---|---|---|---|---|---|
| `leitura pública` | SELECT | `anon`, `authenticated` | PERMISSIVE | `true` | — |
| `admin insere` | INSERT | `authenticated` | PERMISSIVE | — | `(select public.is_admin())` |
| `admin altera` | UPDATE | `authenticated` | PERMISSIVE | `(select public.is_admin())` | `(select public.is_admin())` |
| `admin apaga` | DELETE | `authenticated` | PERMISSIVE | `(select public.is_admin())` | — |

A forma exata em que o Postgres escreve cada expressão (`( SELECT is_admin() AS is_admin)` etc.) está na
`supabase/conferencia/referencia-politicas.csv` (seção 7).

Mais `admin vê a própria linha` (SELECT, `authenticated`, `user_id = (select auth.uid())`) em `public.admins`. Todas
permissivas. Total esperado no `public`: 33 políticas (8 × 4 + 1).

**Como comparar:** o Alfredo lista, pelo painel (Authentication → Policies), os **nomes** das políticas de `loja`,
`categorias`, `bairros` e `cupons` (e, se der, das outras 4). Qualquer nome fora da tabela acima é das alterações de
09/12; um nome da tabela que faltar indica troca. O Claude Code só compara, sem executar nada.

**Passo 0. Inventário só de leitura das políticas** (precisa de OK; a `conferir` não cobre):
- consulta `pg_policies` das quatro tabelas: nome, comando, roles e `qual`. Sem dados das linhas;
- pela ação `contar`/`conferir` com SQL versionado e hash, no padrão da `contar-bairros`, ou pelo SQL Editor, pelo
  Alfredo;
- **resultado esperado:**
  - em cada tabela, "leitura pública", "admin insere", "admin altera" e "admin apaga";
  - **mais** as políticas criadas em 09/12, se forem novas;
  - ou com a "leitura pública" **faltando**, se ela tiver sido trocada.

**Opção A, recomendada: voltar ao estado esperado.** Um script de correção versionado
(`supabase/correcoes/<AAAAMMDD>_politicas_anon_0912.sql`, SHA-256 no `SHA256SUMS`, PR revisado, ADR-064) faz, numa
transação:
- **antes:** confere que o `GRANT SELECT` do `anon` está como na referência e lista as políticas de `SELECT` das quatro
  tabelas;
- **se a "leitura pública" existe nas quatro:** apaga **só** as políticas criadas em 09/12, pelo nome levantado no passo
  0, e nada mais;
- **se a "leitura pública" falta numa delas:** recria exatamente a da migration (`for select to anon, authenticated
  using (true)`) e apaga a manual;
- **depois:** em cada tabela, exatamente as 4 políticas da migration; se não, a transação volta;
- **em seguida:** `conferir`, E2E da homologação e a leitura de que o cardápio veio do banco, sem a linha do fallback.

**Opção B: registrar o desvio.** As políticas ficam.
- O ADR-064 registra os nomes, o motivo e a data.
- A referência da `conferir` passa a cobrir políticas (abaixo), com as manuais marcadas como desvio aceito até a SEG-02.
- **Não recomendo:** duplica a regra das migrations, e a política manual em `cupons` é uma segunda porta que a SEG-02
  teria de lembrar de fechar.

**Nas duas opções:**
- **A `conferir` passa a ler as políticas** (seção nova "2e", `pg_policies` das tabelas do `public` e do `catalogo`), e
  a `referencia-homolog.txt` ganha o esperado, **escrito a partir das migrations**, não copiado do banco de hoje (senão o
  desvio vira referência).
- **Não mexer em nada até o 401 estar explicado pela chave** (2.1, a). Primeiro, o Alfredo confere, só pelos nomes, se
  existe `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` na Vercel, em que escopos e para qual projeto. Depois, um build novo com
  o log do PR #92.

## 5. O que fica com o Alfredo

- conferir, só pelos nomes, se a `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` existe na Vercel, em quais escopos e para qual
  projeto;
- dizer qual deployment deu o 401 (id ou URL) e se ele foi feito depois da troca das variáveis;
- escolher a opção A ou B e autorizar o passo 0;
- autorizar o card TEST-12, se quiser.

## 6. Decisões do Alfredo de 09/12, manhã (registradas no ADR-076 do cofre)

- **Opção A** escolhida (seção 4). Ordem: passo 0 (nomes pelo painel, comparação com a 4.1) → auditoria do ChatGPT
  (GOV-01) → script de correção versionado (só então escrito) → OK do Alfredo para aplicar.
- **401:** o Alfredo corrige a `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` na Vercel e refaz o deploy; ele reporta o resultado.
- **Vercel lendo a homologação é intencional:** a Vercel é **visualização e homologação**, sem credencial de produção.
  Condições:
  1. o endereço da Vercel **não vai a clientes**;
  2. a produção real **nunca** põe credencial na Vercel;
  3. enquanto a política manual de `public.cupons` existir, os códigos reais de cupom ficam **legíveis com a chave
     pública** (risco aceito por ele até a correção da opção A; no alvo, SEG-02).

## 7. Passo 0 feito (09/12, tarde): zero diferenças, e as ferramentas que ficam

### 7.1 Resultado

- **Leitura:** o Alfredo rodou no SQL Editor da homologação o `pg_policies` do schema `public`, com as colunas
  `tablename`, `policyname`, `cmd`, `roles`, `permissive`, `qual` e `with_check`, e colou a saída completa. São
  definições de política, sem nenhuma linha de dado. Está guardada em
  `supabase/conferencia/leituras/politicas-public-homolog-20261209.csv`. O ponto final colado depois do último `null`
  foi tratado como resto da cópia.
- **Referência:** montada **das migrations**, não do banco: as 8 migrations do repositório aplicadas num Postgres 17
  local e descartável (Docker), com as roles do Supabase sem senha.
- **Comparação formal**, nas 7 colunas: **zero diferenças**. São 33 políticas, todas PERMISSIVE: 8 tabelas × 4 políticas,
  mais 1 em `admins`. Não há nome extra.
- **Conclusão:** **sem desvio de política em 09/12 (leitura feita pelo Alfredo).** A habilitação manual relatada de
  manhã não deixou política nova nem alterada no `public`.
- **Sem execução:**
  - a opção A não tem o que corrigir;
  - o script de correção fica **só como guarda**, que não executa nada (7.2);
  - nada foi rodado na homologação nem na produção.
- **Continua valendo:** a leitura pública de `cupons` pelo `anon` é **gate temporário** até a SEG-02 (seção 3).

### 7.2 O que este PR passa a ter

- **Inventário:** `supabase/conferencia/politicas.sql`.
  - Lê só o `pg_policies` do `public` e do `catalogo`, com `permissive` e `with_check`.
  - Transação READ ONLY, com `search_path` fixo em `public`.
  - Nenhuma linha de tabela.
- **Referência:** `supabase/conferencia/referencia-politicas.csv`.
  - Gerada por `scripts/banco/testar-politicas.sh --gerar` a partir das migrations.
  - O teste sem `--gerar` reprova se ela ficar desatualizada.
- **Comparador:** `scripts/banco/comparar-politicas.py LEITURA.csv`.
  - Aceita a saída do `politicas.sql` ou a exportação do SQL Editor só do `public`.
  - Compara as 7 colunas e lista FALTA, A MAIS e DIFERE.
  - Imprime "zero diferenças" e sai com 0 só se tudo bater.
  - Não conecta em banco nenhum.
- **Guarda:** `supabase/conferencia/guarda-politicas-public.sql`.
  - Confere as 33 políticas do `public` nas 7 colunas. Se algo diferir, `RAISE EXCEPTION` com as diferenças; senão,
    `NOTICE` "guarda OK".
  - Transação READ ONLY, que termina em ROLLBACK.
  - **Fica fora de `supabase/correcoes/`**, de propósito: a ação `corrigir` do wrapper não a aceita.
  - **Não é executada** na homologação nem na produção.
- **Testes:** `scripts/banco/testar-politicas.sh`, num Postgres local, **19/19**:
  - referência em dia com as migrations;
  - inventário com as 8 colunas e 33 políticas no `public`, sem comando de escrita;
  - leitura de 09/12 com zero diferenças;
  - o comparador aponta política a mais, política faltando, `permissive`, `with_check`, `roles` e `qual` trocados;
  - guarda OK e **no-op**: `pg_policies` igual antes e depois;
  - a guarda falha com política manual a mais em `cupons`, com `with_check` trocado e com RESTRICTIVE no lugar de
    PERMISSIVE.

### 7.3 Fora deste PR

- **A seção "2e" da `conferir`** (políticas dentro do `pos-aplicacao.sql` e da `referencia-homolog.txt`).
  - Ela muda o SHA-256 da referência da `conferir` e o fluxo do wrapper.
  - Fica para uma fatia própria, com auditoria do ChatGPT.
  - Até lá, a leitura é a do `politicas.sql`, rodada pelo Alfredo, e a comparação é a do `comparar-politicas.py`.
- **Políticas do `catalogo` na homologação:** a referência já tem as 21 delas, mas a leitura de 09/12 foi
  só do `public`.
