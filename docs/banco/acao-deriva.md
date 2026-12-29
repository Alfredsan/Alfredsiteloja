# Ação `deriva` do `supabase-alvo.sh`: desenho para implementar (SEG-03, ADR-064)

> **Quem executa (GOVERNANCE v3.2, seção 0, item 3(c)):** toda escrita e todo dump em banco remoto são executados **só pelo
> Alfredo**, em terminal próprio, sem agente na sessão, um OK por etapa. Onde este documento sugerir outra coisa, vale a
> GOVERNANCE.

Estado: **desenho v5 + fatia 1 implementada (08/12), sem merge.** A versão 5 é de 07/12/2026 (noite), com o parecer v4 do
ChatGPT (GOV-01) sobre o PR #83. A v4, do mesmo dia, aplicou o parecer v3; a v3 aplicou o v2; e a v2, de 06/12, o primeiro.
Em 08/12, o Alfredo autorizou implementar a ação `deriva` **neste PR, sem merge, só com testes locais e sem tocar em banco
real**. O que entrou e o que fica para as próximas fatias está na seção 12. Nada aqui escreve no banco: a `deriva` é só
leitura. O **modo `inventario`** do roteiro da produção (PR #78) **não** entra: só depois do #78 aprovado.

**O que mudou da v4 para a v5 (parecer v4 do ChatGPT, 07/12, noite):**
- **V7:** os vínculos comparam também `inherit_option` e `set_option` (além de `admin_option` e de quem concedeu). Cada
  opção tem um teste que a altera (T31);
- **V3:** caso de `proconfig` **nulo** definido. Uma `SECURITY DEFINER` sem `proconfig`, ou sem `search_path` dentro
  dele, dá `DIFERENTE`. O nulo aparece na saída como `<nulo>`, distinto de vazio. Os testes estão no T30;
- **`nao_se_aplica` uniforme:** uma regra só, igual para V1 a V8 e para toda fase (seção 2.1, "Regra única do
  `nao_se_aplica`"), testada no T32.

**O que mudou da v3 para a v4 (parecer v3 do ChatGPT, 07/12):**
- seção 2.1: **critérios objetivos** de V1 a V8, cada um com o gabarito e a regra de comparação (inclusive V2, V6 e V7). A
  V8 inclui a conferência do painel da seção 2;
- seção 2.1: validação do gate endurecida. O wrapper **recalcula** o hash do arquivo de evidência, a linha tem de ser da
  mesma fase, alvo e commit, e gate duplicado ou `ERRO` recusam. `nao_se_aplica` só vale com a decisão prevista no PR;
- seção 9: o `mkdir` só impede concorrência **na mesma máquina**, e o congelamento manual é o controle para os outros
  casos. Trava abandonada depois de encerramento abrupto **falha fechada**, exige resolução registrada e nunca é removida
  automaticamente;
- seção 10: T28 ampliado, T17 alinhado ao `--first-parent` e teste novo T29 (trava abandonada).

**O que mudou da v2 para a v3 (parecer v2 do ChatGPT, 07/12):**
- seção 2.1: as verificações independentes viram **gate obrigatório por fase**, com resultado, data, alvo e evidência;
- seção 3: a ACL completa (4d) cobre também o `public` (esquema e relações, com concedente e *grant option*), e a seção nova 4f
  verifica de forma reproduzível dono, `reloptions`, definição e ACL de **cada** view do ADR-060;
- seção 5: o `origin` tem de ser a URL oficial, o `fetch` tem de dar certo e o `origin/main` local tem de bater com o remoto;
- seção 8: a referência anterior é achada pelo formato **real** de merge do repositório (`--first-parent` da `main`);
- seção 9: "fecha a janela" vira "**reduz a janela; não oferece atomicidade**", com congelamento de outros escritores,
  exclusividade do operador e conferência logo depois da escrita; a ficha do E2E é reivindicada por renomeação atômica;
- seção 10: T18 exige exatamente o código 11; testes novos T23 a T28.

**O que mudou da v1 para a v2:**
- seção 2: o escopo real e o que a ação **não** cobre;
- seção 3: a ampliação da conferência, em PR separado, com linha de base nova;
- seção 5: exige `main` igual ao `origin/main` e árvore limpa;
- seção 8: PR só de referência exige evidência contra a anterior;
- seção 9: `deriva` de novo depois do ref digitado, logo antes da escrita, e registro do E2E com validade curta e uso único;
- seção 10: testes T16 a T22, e T12 trocado por um teste de determinismo de verdade.

## 1. Para que serve

Detectar mudança de **privilégio efetivo** e de **catálogo coberto pela conferência** (seção 2) feita fora de PR e do
wrapper, como os GRANTs manuais de 04/12 (ADR-064).
- A ação compara o estado do alvo com uma **referência versionada no git**.
- Qualquer diferença **para a fase**. Ela não corrige nada.
- **Ela não prova que o projeto está igual ao do repositório:** prova só que a parte medida pela conferência não mudou.

## 2. Escopo real: o que a `deriva` cobre e o que não cobre

A `deriva` é exatamente o `conferir` (`supabase/conferencia/pos-aplicacao.sql`) comparado com a referência. Ela cobre o que
ele mede, e nada mais.

**Cobre** (conferência atual, linha de base `referencia-homolog.txt`):
| Seção | O que mede |
|---|---|
| 1 | `pgrst.db_schemas` gravado na role `authenticator`, **se** estiver no banco (no Supabase o valor de verdade fica no painel; ver abaixo) |
| 2a | `USAGE` e `CREATE` de `anon` e `authenticated` nos esquemas `public` e `catalogo` |
| 2b | Privilégio **efetivo** (`has_table_privilege`/`has_any_column_privilege`) de `anon` e `authenticated` em tabelas, views, views materializadas e tabelas externas de `public` e `catalogo`, e a flag `relrowsecurity` (RLS ligada) |
| 2c | Funções de `public` e `catalogo` que `anon` e `authenticated` podem executar |
| 2d | Privilégios padrão (`pg_default_acl`) para objetos futuros em `public`, `catalogo` e globais |
| 3a–3e | `vw_bairros_web` (dono, opções, ACL) e a role `vw_bairros_web_dono` (atributos, vínculos, privilégios, políticas que a citam, veredito) |

**Não cobre** (cada ponto com a verificação independente que vale até a ampliação da seção 3):
| Ponto fora | Risco | Verificação independente, hoje (gate da seção 2.1) |
|---|---|---|
| **Definição das políticas RLS** (`pg_policies`: comando, papéis, `USING`, `WITH CHECK`, permissiva ou restritiva), exceto as que citam a `vw_bairros_web_dono` | Política trocada para `using (true)` não muda a seção 2b | Consulta só de leitura a `pg_policies` comparada com as migrations; pgTAP local das políticas |
| **FORCE RLS** (`relforcerowsecurity`) | O dono da tabela passa pela RLS | Leitura de `pg_class` |
| **Funções:** dono, `SECURITY DEFINER`, `search_path` (`proconfig`) e ACL completa (`proacl`), inclusive `service_role` | Uma `SECURITY DEFINER` sem `search_path` fixo, ou com dono trocado, não muda a 2c | Leitura de `pg_proc`; pgTAP da `fn_cotar_pedido` (`search_path` fixo, `EXECUTE` só `service_role`) |
| **ACL completa do `public` e do `catalogo`** com concedente (*grantor*) e *grant option* (`nspacl` do esquema e `relacl` de cada relação, em aclitems) | A 2b mostra o efeito, não quem concedeu nem se pode repassar (`WITH GRANT OPTION`) | O retrato do script de correção v2 do SEG-03 (aclitem com grantor e grant option), rodado nos **dois** esquemas |
| **Views do ADR-060 além do que a 3a–3e mede** (hoje só a `vw_bairros_web`; depois, as views novas da cotação, PR #87): definição | View trocada por outra definição com o mesmo dono e a mesma ACL | Verificação reproduzível da seção 2.1, item V5 |
| **Sequências** (`relkind = 'S'`: `USAGE`, `SELECT`, `UPDATE`) | A 2b exclui sequências | Leitura de `pg_class` + `has_sequence_privilege` |
| Papéis além de `anon` e `authenticated` (`service_role`, `authenticator`, `postgres`, membros) | Privilégio a mais para outro papel | Leitura de `pg_roles` e `pg_auth_members` |
| Outros esquemas (`auth`, `storage`, `graphql_public`, `extensions`, `realtime`, `supabase_migrations`) | Deriva fora de `public`/`catalogo` | Advisors do Supabase (segurança e desempenho), só leitura |
| **Estrutura** (colunas, tipos, restrições, índices, gatilhos, definição de views que não a `vw_bairros_web`) | Coluna ou restrição trocada à mão | `supabase migration list` (histórico) + `pg_dump --schema-only` comparado com o gabarito local |
| Extensões e o estado do `pg_graphql` | Catálogo exposto pelo GraphQL | Inventário (ADR-062): extensão, `USAGE` em `graphql_public` e introspecção `/graphql/v1` com a chave pública |
| **Configuração do painel e da API:** esquemas expostos (Settings → API), restrições de rede, SSL obrigatório, *Data API* ligada ou não | Esquema `catalogo` exposto pelo painel sem mudar o banco | Chamadas HTTP do checklist (`catalogo` → 406 `PGRST106`); conferência visual do painel registrada com data |
| **Auth:** Site URL, URLs de redirecionamento, provedores, SMTP, limites, confirmação de e-mail, proteção de senha vazada (SEG-01) | Por exemplo, o redirecionamento para a prévia da Vercel de 05/12 (ADR-064) | `GET /auth/v1/settings` (parte pública) + conferência do painel registrada; recargas de configuração aparecem no log do Auth |
| Storage (buckets, políticas), Realtime (publicações), Edge Functions, cron, webhooks, Vault | Fora do banco-alvo da Fase 1 | Painel e advisors, só leitura |
| Chaves de API (revogação, chave nova) | Chave antiga ainda válida | Painel (API Keys) |
| **Dados** (contagens do cardápio) | Fora do propósito | Conferências da carga |

### 2.1 Gate obrigatório por fase: as verificações independentes

Enquanto a ampliação da seção 3 não entra, cada ponto da tabela "não cobre" que tenha verificação independente vira um
**gate obrigatório** de cada fase (cada `push`, `carga`, `corrigir` e cada etapa da PROD-01), **antes** da escrita.

**Critério objetivo de cada verificação (v4).** Toda verificação tem:
- uma **consulta versionada** (`supabase/conferencia/gates/V<n>.sql` ou `V8.sh`), com saída ordenada por `collate "C"`;
- um **gabarito versionado** por alvo (`supabase/conferencia/gates/V<n>-gabarito-<alvo>.txt`, com hash no `SHA256SUMS`),
  que só muda por PR, como a referência (seção 8);
- uma **regra de comparação** fixa.

`ok` só quando a regra passa. Qualquer diferença dá `DIFERENTE`, e falha de execução ou de comparação dá `ERRO`.

| # | Verificação | Gabarito (de onde vem o esperado) | Comparação (quando é `ok`) |
|---|---|---|---|
| V1 | Políticas RLS de `public` e `catalogo`: esquema, tabela, nome, permissiva ou restritiva, comando, papéis ordenados, `pg_get_expr` do `USING` e do `WITH CHECK` | Saída da mesma consulta no Postgres local com as migrations do `origin/main` aplicadas, gerada e revisada no PR | Saída do alvo **idêntica byte a byte** ao gabarito (`diff` código 0). Política a mais, a menos ou com texto diferente = `DIFERENTE` |
| V2 | `relrowsecurity` e `relforcerowsecurity` de **toda** tabela de `public` e `catalogo` | Idem V1 (Postgres local) | Idêntica byte a byte, **e** a regra fixa: toda tabela (`relkind` `r` ou `p`) de `public` e `catalogo` tem `relrowsecurity = true`. Uma tabela com RLS desligada dá `DIFERENTE` mesmo que o gabarito esteja errado |
| V3 | Funções de `public` e `catalogo`: assinatura, dono, `prosecdef`, `provolatile`, `proconfig`, `proacl` explodido | Idem V1 | Idêntica byte a byte, **e** a regra fixa: toda `SECURITY DEFINER` tem `search_path` em `proconfig` terminando em `pg_temp` ou vazio, e nenhuma tem `EXECUTE` para `PUBLIC` sem estar na lista do gabarito. **`proconfig` nulo (v5):** a consulta escreve `<nulo>` (nunca a string vazia). Assim, "sem nenhuma configuração" fica distinto de "`search_path` vazio". Para `SECURITY DEFINER`, dá `DIFERENTE`: (a) `proconfig` nulo; (b) `proconfig` sem entrada `search_path=`; (c) `search_path` com `pg_temp` fora do fim. "Vazio" aqui é só `search_path=""` (a string vazia, que tira todos os esquemas). Para função comum (`SECURITY INVOKER`), o nulo é permitido e comparado byte a byte com o gabarito |
| V4 | ACL completa de `public` e `catalogo`: `nspacl` e `relacl` explodidos (concedente, beneficiário, privilégio, `is_grantable`) | Retrato do alvo aprovado no último PR de referência (o `aclexplode` do SEG-03 v2), porque o concedente depende da plataforma e o local não o reproduz | Idêntica byte a byte |
| V5 | **Cada view do ADR-060** (lista fechada na consulta): dono, `reloptions`, SHA-256 do `pg_get_viewdef(oid, true)`, ACL explodida | Idem V1 para a definição e o dono; ACL como na V4 | Idêntica byte a byte, **e** a regra fixa: `security_invoker=false`, `security_barrier=true`, dono = a role dedicada da view, `NOLOGIN` e sem `BYPASSRLS` |
| V6 | Sequências de `public` e `catalogo`: dono, `relacl` explodido, `has_sequence_privilege` de `anon` e `authenticated` (`USAGE`, `SELECT`, `UPDATE`) | Retrato do alvo aprovado no último PR (como V4) | Idêntica byte a byte, **e** a regra fixa: `anon` e `authenticated` sem nenhum dos três privilégios em sequência do `catalogo` |
| V7 | Papéis e vínculos: para cada role **não** listada em `gates/roles-plataforma.txt` (a lista fechada das roles internas do Supabase, versionada) e para `anon`, `authenticated`, `service_role`, `authenticator` e `postgres`: `rolsuper`, `rolbypassrls`, `rolcanlogin`, `rolinherit`, `rolcreaterole`, `rolcreatedb`, `rolreplication`, e os vínculos (`pg_auth_members`: membro, papel, concedente (`grantor`), `admin_option`, **`inherit_option` e `set_option`**, v5) | Retrato do alvo aprovado no último PR | Idêntica byte a byte. **Role nova** fora da lista da plataforma e fora do gabarito = `DIFERENTE`. As colunas `inherit_option` e `set_option` só existem a partir do Postgres 16. A consulta grava também o `server_version_num`. Num servidor anterior ao 16, as duas saem como `<sem_coluna>`, e o gabarito daquele alvo tem de dizer o mesmo. Isso **não** é `nao_se_aplica`: é o valor esperado, comparado como os outros. A troca de versão do servidor muda a saída e, por isso, exige gabarito novo por PR |
| V8 | Esquemas expostos, `pg_graphql` e **a conferência do painel da seção 2** | Gabarito do alvo: respostas HTTP esperadas e a **ficha do painel** esperada (`V8-painel-<alvo>.txt`) | Todas as condições: (1) `GET /rest/v1/<tabela>` com `Accept-Profile: catalogo` e a chave pública dá **406** com `code = PGRST106`; (2) introspecção `/graphql/v1` com a chave pública não tem nenhum tipo da lista fechada do `catalogo`; (3) **ficha do painel** (Settings → API e Database) preenchida pelo Alfredo na fase, com data UTC: esquemas expostos, *Data API* ligada ou não, restrições de rede e SSL obrigatório. A ficha tem de ser **idêntica** ao gabarito, e a captura de tela vai como evidência, com hash |

- **Registro da fase** (o mesmo `REGISTRO_CORRECOES`), uma linha por verificação:
  `<UTC> gate fase=<push|carga|corrigir|PROD-etapa-N> alvo=<alvo> verificacao=<V1…V8> resultado=ok|DIFERENTE|ERRO|nao_se_aplica commit=<HEAD> consulta_sha256=<sha> gabarito_sha256=<sha> evidencia=<arquivo> evidencia_sha256=<sha> [decisao=<PR #N>]`.
- **Validação do gate pelo wrapper (v4), antes da escrita.** Recusa (9), e nada é escrito, se qualquer um destes falhar:
  1. existe **exatamente uma** linha por verificação V1 a V8 para **esta** fase. Duas linhas da mesma verificação na
     mesma fase (gate duplicado) recusam, mesmo que as duas digam `ok`;
  2. `fase`, `alvo` e `commit` da linha são **iguais** aos da execução atual. Linha de outra fase, de outro alvo ou de
     outro commit não vale;
  3. `resultado=ok`. `DIFERENTE` **e `ERRO`** recusam;
  4. o arquivo de `evidencia` existe, é arquivo regular (não link), fica na pasta do registro, e o wrapper
     **recalcula** o SHA-256 dele, que tem de bater com o `evidencia_sha256` da linha. Hash diferente ou arquivo
     inexistente recusam;
  5. `consulta_sha256` e `gabarito_sha256` batem com os arquivos do `origin/main` (que já entram no hash conferido pelo
     wrapper);
  6. **`nao_se_aplica`** segue a **regra única** abaixo. Fora dela, recusa igual a `DIFERENTE`.
- **Regra única do `nao_se_aplica` (v5).** Vale igual para V1 a V8, para todo alvo e para toda fase (`push`, `carga`,
  `corrigir`, `PROD-etapa-N`). Não há exceção em outra seção deste documento nem no plano da produção (#78).
  1. Um `nao_se_aplica` só é aceito se existir uma entrada em `supabase/conferencia/gates/nao-se-aplica.txt`
     (versionado) com **verificação, alvo, fase, PR que decidiu e motivo**. Os campos `verificacao`, `alvo`, `fase` e
     `decisao=` da linha do registro têm de bater com a entrada. Curinga não é aceito: uma entrada vale para uma
     verificação, um alvo e uma fase.
  2. A entrada só entra no arquivo por PR, com o OK do Alfredo. O wrapper e a `deriva` **nunca** escrevem
     `nao_se_aplica` sozinhos.
  3. A linha leva evidência como qualquer outra: um arquivo com o motivo e a saída que mostra por que não se aplica, com o
     hash recalculado pelo wrapper (item 4).
  4. **Consulta vazia não é `nao_se_aplica`.** Se o objeto não existe no alvo (por exemplo, nenhuma sequência no
     `catalogo`), a saída vazia é comparada com o gabarito como qualquer saída: vazio igual dá `ok`, e diferente dá
     `DIFERENTE`. O mesmo vale para a coluna que o servidor não tem (V7): é um valor esperado.
  5. Um `nao_se_aplica` aceito não "pula" a verificação nas próximas fases. Cada fase precisa da própria entrada.
- Não existe "pular" um gate.
- Quando a ampliação da seção 3 cobrir uma verificação, o gate dela sai **no mesmo PR** que a põe na referência.
- A V5 tem o resultado gravado **no registro da fase** (dono, `reloptions`, hash da definição e hash da ACL por view),
  não só "ok", para a próxima fase comparar.

## 3. Ampliação da conferência (PR separado, com linha de base nova)

Não entra neste desenho nem no PR da implementação da `deriva`. Vem num **PR próprio**, que muda o `pos-aplicacao.sql` e,
por isso, a referência (seção 8). Seções novas, todas só leitura e com `order by ... collate "C"`:

| Seção nova | Conteúdo |
|---|---|
| 4a | Políticas RLS de `public` e `catalogo`: esquema, tabela, nome, permissiva ou restritiva, comando, papéis (ordenados), `pg_get_expr` do `USING` e do `WITH CHECK` |
| 4b | `relrowsecurity` e `relforcerowsecurity` de toda tabela de `public` e `catalogo` |
| 4c | Funções de `public` e `catalogo`: assinatura, dono, `prosecdef`, `provolatile`, `proconfig` (com o `search_path`) e `proacl` |
| 4d | ACL completa de **`public` e `catalogo`**: `nspacl` de cada esquema e `relacl` de cada relação, em aclitems explodidos (`aclexplode`: concedente, beneficiário, privilégio, `is_grantable`) |
| 4e | Sequências de `public` e `catalogo`: dono, `relacl` explodido e `has_sequence_privilege` de `anon`/`authenticated` (`USAGE`, `SELECT`, `UPDATE`) |
| 4f | **Cada view do ADR-060** (lista fechada na própria consulta: hoje `vw_bairros_web`; depois as da cotação): dono, `reloptions`, SHA-256 do `pg_get_viewdef(oid, true)` e ACL explodida. View nova do padrão entra na lista **no mesmo PR** da migration que a cria |

**Como entra a linha de base nova:**
1. Rodar no Postgres local do roteiro: gera o gabarito.
2. Rodar na homologação com o `conferir` antigo e com o novo, no mesmo momento.
3. **O PR traz a prova** de que as seções antigas, 1 a 3e, saíram **byte a byte iguais** à referência anterior. Só as seções
   novas aparecem como acréscimo.
4. Cada linha nova é explicada, ou conferida contra as migrations.
5. A referência nova e o `SHA256SUMS` mudam no mesmo PR, com auditoria do ChatGPT e OK do Alfredo.

## 4. Referência

- **Arquivo:** `supabase/conferencia/referencia-<alvo>.txt`. A primeira é `referencia-homolog.txt` (PR #82, 05/12,
  SHA-256 `e15cd1d73e4546fb2a218cc59c2738fd2fd86df3bfa9985dbf33d480c67aec6e`).
  - É a saída do `conferir` depois da correção da deriva, idêntica byte a byte à conferência aprovada de depois da re-carga
    `298343d`.
- **Hash registrado:** em `supabase/conferencia/SHA256SUMS`, uma linha `<sha256> *referencia-<alvo>.txt`. LF forçado pelo
  `.gitattributes`.
- **Normalização** (a mesma para gerar e para comparar):
  - a saída do psql do `conferir` (só o stdout do `docker run`, sem o cabeçalho do wrapper), **sem as linhas exatamente
    iguais** a `BEGIN`, `ROLLBACK` e `DO`;
  - nada mais muda: não se ordena, não se tira espaço, não se tira seção;
  - implementação: `grep -v -x -E 'BEGIN|ROLLBACK|DO'`. O código 1 do `grep` (nenhuma linha sobrou) é tratado como **saída
    vazia** e dá falha. Saída sem a linha `3e veredito: OK` também falha (seção 7).
- **Determinismo:** exigido e **provado por teste** (T12, seção 10).
  - Não basta ter `order by`: a ordenação de texto depende da *collation* do banco.
  - Toda ordenação de texto do `pos-aplicacao.sql` passa a usar `collate "C"`. Isso é feito no PR da ampliação (seção 3) e
    vale também para as seções antigas, com a prova de que a saída não mudou.
- **A referência só muda por PR** (seção 8). Nunca se "atualiza a referência" para aceitar uma deriva.

## 5. Comando e travas de repositório

```
scripts/banco/supabase-alvo.sh homolog deriva [--simular] [--para-e2e]
```

- `producao deriva` é **recusado** até existir o `conferir` da produção. Ele vem com o ADR do `push` da produção (PROD-01).
- É só leitura: roda o mesmo `pos-aplicacao.sql` do `conferir` (`READ ONLY` + `ROLLBACK`). **Não pede ref digitado.**
- Valem as mesmas travas de alvo do `conferir`: `HOMOLOG_REF`, a URL presa ao ref e o ref da produção em nenhum valor.
- **Novo na v2, as mesmas travas do `corrigir`:**
  - a branch é `main`;
  - `git fetch` feito, e `HEAD` igual ao `origin/main` (`git rev-parse HEAD` = `git rev-parse origin/main`);
  - **árvore limpa:** `git status --porcelain` vazio, sem arquivo modificado, novo ou não rastreado;
  - **por quê:** referência e conferência de uma branch local ou de um commit não revisado poderiam esconder uma deriva. Só
    vale o que está no `origin/main`.
- **Novo na v3, o `origin` é o oficial e está em dia:**
  - `git remote get-url origin` é **exatamente** `https://github.com/Alfredsan/Alfredsiteloja.git` (constante no script; um
    `origin` apontando para outro repositório, um espelho local ou um fork = recusa 9);
  - o `git fetch origin main` tem de **dar certo** (código 0). Falha de rede ou de autenticação = recusa 9, nunca "segue com
    o `origin/main` que já estava aqui";
  - depois do fetch, `git ls-remote origin refs/heads/main` tem de ser igual ao `git rev-parse origin/main` (o `origin/main`
    local não pode estar desatualizado em relação ao remoto).

## 6. Passos, em ordem (qualquer recusa dá código 9, antes de conectar)

1. **Repositório:** as travas da seção 5.
2. **Referência:**
   - arquivo regular (não link), rastreado no git (`git ls-files --error-unmatch`) e sem mudança local;
   - o SHA-256 tem de bater com a linha única do `SHA256SUMS`, que também está no git;
   - sem CR.
3. **Registro:** o mesmo `REGISTRO_CORRECOES` do `corrigir` (padrão `C:\projetos\backups-supabase\registro-correcoes.log`),
   gravável. Senão, recusa.
4. **Imprime:**
   - alvo, ref e commit do HEAD;
   - o arquivo e o SHA-256 da referência;
   - o SHA-256 do wrapper e o do `pos-aplicacao.sql`.
   - `--simular` para aqui.
5. **Roda o `conferir`** com a saída num arquivo `deriva-<alvo>-<AAAAMMDDTHHMMSSZ>.txt` ao lado do registro. Se o psql sair com
   código diferente de 0, para com esse código e não declara nada: nem "nenhuma", nem "deriva".
6. **Normaliza** (seção 4) e compara com `diff -u <referência> <normalizada>`.
   - **Só o código 0 do `diff` é "nenhuma"; só o 1 é "deriva".** Qualquer outro, como o 2 (arquivo ilegível ou erro), dá o
     código 11, `erro na comparação`, sem declarar nada.
   - O script roda com `set -euo pipefail`. A comparação não pode estar num `if diff …` que confunda o 2 com o 1.
7. **Registra** uma linha:
   `<UTC> deriva alvo=<alvo> commit=<HEAD> referencia_sha256=<sha> conferencia_sha256=<sha do pos-aplicacao.sql> saida=<arquivo> saida_sha256=<sha> resultado=nenhuma|DERIVA|ERRO`.
8. **Com `--para-e2e` e resultado `nenhuma`:** grava a **ficha do E2E** (seção 9).

## 7. Resultado e códigos de saída

| Situação | Impressão | Código |
|---|---|---|
| Igual à referência | `deriva: nenhuma (referência <sha12>, commit <sha12>)` | 0 |
| Qualquer diferença | `DERIVA DETECTADA: a fase para.` + o `diff -u` completo (só catálogo e privilégio; o `conferir` não tem dado nem segredo) | **10** |
| Saída vazia ou sem `3e veredito: OK` | `conferir incompleto` | 10 |
| Erro do `diff`, da normalização ou do cálculo de hash | `erro na comparação: nada foi declarado` | **11** |
| psql falhou (conexão, erro SQL) | a mensagem do psql | o código do psql (1, 2 ou 3) |
| Recusa antes de conectar | `RECUSADO: …` | 9 |

O 10 e o 11 são próprios da deriva, para nenhum roteiro confundi-los com recusa (9) ou com erro do psql. **Nenhum erro vira
sucesso:** um roteiro só segue com o código 0 **e** com a linha `resultado=nenhuma` gravada pela mesma execução.

## 8. Como a referência muda (só por PR)

- **PR que muda o contrato** (migration, carga que mexe em privilégio, correção que não volta à referência, ampliação da
  conferência): traz a referência nova, gerada no Postgres local e conferida na homologação depois da aplicação.
- **Antes de aplicar,** a homologação está no estado da **referência anterior**. O wrapper a pega no git, pelo formato
  **real** de merge do repositório:
  - na `main`, os PRs entram por commit de merge ("Merge pull request #N …", sem *fast-forward*) e, às vezes, por *squash*
    (um commit só, "… (#N)"). O caminho que conta é o **primeiro pai** da `main`: `git log --first-parent --format=%H
    origin/main -- <arquivo>` lista os commits **da `main`** (merges e squashes) que mudaram a referência, e **não** os commits
    internos de uma branch;
  - a referência atual é a do primeiro desses commits; a **anterior** é a do segundo;
  - `git show <commit>:<arquivo>` e `git show <commit>:supabase/conferencia/SHA256SUMS`, os dois **no mesmo commit da `main`**,
    com o hash conferido;
  - **por quê:** o `git log -2 -- <arquivo>` sem `--first-parent` pode devolver um commit interno da branch do PR (anterior ao
    merge, com um `SHA256SUMS` de rascunho), ou pular o merge por simplificação de histórico.
- **Pré-condição de `push` e `carga`:** igual à anterior, segue; igual à atual, recusa ("já aplicado?"); outra coisa, DERIVA
  (10).
- **Pós-condição de `push` e `carga`:** a `deriva` contra a atual. Diferente dá DERIVA, e o roteiro manda trazer o diff ao
  Alfredo.
- **`corrigir`:**
  - a pré-condição é o literal do próprio script de correção, que é mais estrito;
  - a pós-condição deixa de ser o aviso impresso de hoje e passa a ser a `deriva` automática contra a atual.
- **PR que altera só a referência** (como o #82): permitido só quando a referência registra um estado **já conferido**.
  Evidência obrigatória na descrição:
  1. o `diff -u` da referência **anterior** para a nova, com cada linha explicada (qual PR, migration ou correção a causou);
  2. o SHA-256 das duas, e o da saída do `conferir` que gerou a nova, com data, commit e alvo;
  3. a prova de que a nova saiu do `conferir` do `origin/main` da época (linha do registro);
  4. se a nova não tiver nenhuma diferença da anterior, o PR não tem motivo e é recusado.
- **Não existe referência "aceitando" deriva:** se o estado medido diverge e ninguém sabe por quê, a referência não muda. A
  resposta é o caminho do `corrigir` (ADR-064).

## 9. Onde a fase para

### `homolog push` e `homolog carga` (escrita)

1. `deriva` **pré** (seção 8), antes de pedir o ref. Deriva = não pede o ref.
2. O Alfredo digita o ref.
3. **`deriva` de novo, depois do ref digitado e imediatamente antes da escrita** (novo na v2). **Reduz a janela; não oferece
   atomicidade.** Entre a segunda deriva e a escrita ainda passa tempo, e o banco não fica trancado: uma mudança nesse intervalo
   não é vista. Por isso a escrita exige também (v3):
   - **congelamento de outros escritores** durante a fase, anotado no registro com hora de início e de fim: ninguém no painel
     do Supabase nem no SQL Editor, nenhum outro agente com acesso de escrita, nenhum CI ou automação escrevendo, nenhum
     deploy em andamento;
   - **exclusividade do operador:** uma fase por vez, por um operador só. O wrapper pega uma trava local (diretório criado com
     `mkdir`, atômico) ao lado do registro e recusa (9) se ela existir. Dentro dela, grava um arquivo `dono` com a hora UTC,
     o PID, a máquina e a fase. A trava sai no fim, inclusive em erro tratado (`trap … EXIT INT TERM`);
   - **limite declarado (v4):** o `mkdir` só impede duas execuções **na mesma máquina** e na mesma pasta de registro. Não
     vê outra máquina, outro clone, alguém no painel do Supabase, um CI ou outro agente. **Para esses casos, o controle
     é o congelamento manual** acima, anotado no registro. A trava não substitui o congelamento;
   - **trava abandonada (v4):** se o wrapper morrer sem passar pelo `trap` (finalização do processo, queda de energia,
     terminal fechado), a trava fica. A próxima execução **falha fechada**: recusa (9), mostra o conteúdo do `dono` e não
     a remove. **Nunca há remoção automática**, nem por idade nem por PID morto. Para liberar, o Alfredo:
     1. confere o que a execução abandonada fez, pelo registro e pela `deriva`;
     2. grava uma linha de resolução, `<UTC> trava resolvida fase=<…> dono=<conteúdo do dono> motivo=<texto> deriva=<arquivo
        da deriva feita depois>`;
     3. remove a trava com o subcomando `supabase-alvo.sh homolog liberar-trava`, que só remove se a linha de resolução da
        mesma trava existir e se a `deriva` citada nela der `nenhuma`. Esse subcomando pede o ref digitado.
   - **conferência logo depois da escrita** (passo 5), sem nada no meio: é ela que pega uma mudança que entrou na janela.
   - Se a segunda deriva der diferente da primeira, ou houver qualquer erro, não escreve.
4. A escrita (`push` ou carga).
5. `conferir` e `deriva` **pós**, contra a referência atual. O resultado vai para o registro.

### `homolog corrigir`

`deriva` depois da correção, no lugar do aviso impresso.

### E2E da homologação (`npm run test:e2e:homolog`)

O lançador não tem acesso ao banco (só a chave pública), então depende de uma prova gerada pela `deriva`.
- **v1 (substituída):** uma linha do registro "do mesmo dia (UTC)". É frouxa demais: uma deriva das 10h passaria por uma
  conferência das 0h.
- **v2: ficha do E2E, com validade curta e uso único, gerada no mesmo fluxo:**
  - `supabase-alvo.sh homolog deriva --para-e2e`, com resultado `nenhuma`, grava a ficha
    `deriva-e2e-<id>.ficha` ao lado do registro. Ela contém: `id` (aleatório), `criada_utc`, `expira_utc` (**criada + 30
    min**), `commit`, `referencia_sha256` e `saida_sha256`.
  - O lançador do E2E exige **uma ficha válida:**
    - dentro do prazo;
    - `commit` igual ao HEAD dele, que também tem de estar igual ao `origin/main` e com a árvore limpa;
    - `referencia_sha256` igual ao do `SHA256SUMS`;
    - a linha correspondente (mesmo `id`) no registro, com `resultado=nenhuma`.
  - **Uso único, atômico (v3; meio trocado na fatia 2, ver seção 13):** o lançador **reivindica** a ficha criando
    `deriva-e2e-<id>.ficha.usada` como **link exclusivo** da `deriva-e2e-<id>.ficha` e apagando a original (o desenho
    dizia `rename`, que no Windows deu sucesso a dois lançadores no T27), **antes** de validar o resto e de subir o
    servidor. Só segue quem conseguiu renomear; se o arquivo de origem já não existir (outro lançador chegou antes), recusa.
    Com dois lançadores ao mesmo tempo, **no máximo um** segue. Uma segunda rodada pede uma deriva nova. Ficha reivindicada e
    depois reprovada na validação continua `.usada` (não volta).
  - Sem ficha válida, recusa (código 2 do lançador) e mostra o comando.
  - **Por que 30 minutos:** cabe a rodada completa, com o build, com folga (medir na implementação; se não couber, o prazo muda por PR), e é curto o bastante para não valer
    para uma sessão inteira. Ajustável só por PR.
  - **Limite declarado:** continua sendo trava de **procedimento**, não de segurança. A ficha é um arquivo local que quem tem
    acesso à máquina pode forjar. O que ela impede é rodar o E2E esquecendo a deriva, ou com uma deriva velha.

### Produção

Cada etapa do plano PROD-01 começa pela `deriva` da produção, quando o `conferir` da produção existir. Nas escritas, a
sequência é a do `push` acima: pré, ref, deriva de novo, escrita, pós.

## 10. Testes (no estilo do `testar-supabase-alvo.sh`: docker falso, git num repositório temporário, sem rede, TAP)

| # | Caso | Esperado |
|---|---|---|
| T1 | psql falso devolve a referência + `BEGIN`/`DO`/`ROLLBACK` | 0, `deriva: nenhuma`, linha `resultado=nenhuma` no registro |
| T2 | uma linha a mais (ex.: `2b … anon SELECT` no `catalogo`) | 10, diff com `+` |
| T3 | uma linha a menos | 10, diff com `-` |
| T4 | `2d` diferente (privilégio padrão) | 10 |
| T5 | saída vazia, só `BEGIN`/`ROLLBACK`, ou sem `3e veredito: OK` | 10, "conferir incompleto" |
| T6 | psql falso sai com 2 | 2, sem "nenhuma" nem "DERIVA" no registro |
| T7 | referência ausente, link, fora do git ou modificada localmente | 9, docker não chamado |
| T8 | hash diferente do `SHA256SUMS`, `SHA256SUMS` com duas linhas, referência em CRLF | 9 |
| T9 | `producao deriva` | 9 |
| T10 | registro sem pasta gravável | 9 antes de conectar |
| T11 | `--simular` | mostra referência e hashes, não chama docker, não grava registro |
| **T12** | **Determinismo de verdade** (substitui o teste estático): o `pos-aplicacao.sql` roda **duas vezes** em dois Postgres locais descartáveis com o mesmo esquema, criados com os objetos em **ordem diferente** e com *collations* diferentes (`C` e `pt_BR.UTF-8`/`en_US.UTF-8`), depois de um `VACUUM FULL` num deles. As duas saídas normalizadas têm de ser **idênticas byte a byte**. Mais o estático: toda ordenação de texto usa `collate "C"` | passa |
| T13 | pré-condição do `push`: estado = anterior / = atual / outro | segue / 9 "já aplicado?" / 10 |
| T14 | lançador do E2E: sem ficha, ficha vencida (31 min), ficha de outro commit, de outra referência, sem a linha do registro, linha com `resultado=DERIVA`, ficha já `.usada` | recusa em todos; ficha certa = segue e marca `.usada` |
| T15 | nenhum segredo (senha da URL, chave) na saída, no registro, na ficha ou nos argumentos | passa |
| **T16** | **Referência alterada não mascara deriva:** num commit local (não no `origin/main`) a referência é trocada pelo estado com deriva | 9 (HEAD ≠ `origin/main`); com a referência alterada só na árvore, 9 (árvore suja); nunca 0 |
| **T17** | **Referência anterior num commit de atualização:** repositório temporário com dois commits da `main` que mudam a referência; o estado = anterior | a pré-condição acha a anterior pelo `git log --first-parent` (seção 8) e o `SHA256SUMS` daquele commit; segue. Com o `SHA256SUMS` antigo adulterado: 9 |
| **T18** | **Erro do diff nunca vira sucesso:** `diff` falso sai com 2; `sha256sum` falso falha; `grep` da normalização falha com 2 | **exatamente 11** nos três casos (nunca o código da ferramenta), registro com `resultado=ERRO`, nunca "nenhuma", e nenhuma ficha do E2E |
| **T19** | Travas de repositório: branch ≠ `main`, HEAD ≠ `origin/main`, arquivo não rastreado, arquivo modificado | 9, docker não chamado |
| **T20** | `push`: a segunda deriva (depois do ref) dá diferente da primeira (psql falso muda a saída entre as chamadas) | não escreve; código 10; o `supabase db push` falso não é chamado |
| **T21** | `push`: o psql falha na segunda deriva | não escreve; código do psql |
| **T22** | PR só de referência: o verificador do PR (script de CI ou local) recusa referência nova sem `diff` contra a anterior na descrição ou idêntica à anterior | recusa |
| **T23** | `carga`: a segunda deriva (depois do ref) dá diferente da primeira; e, noutro caso, o psql falha na segunda deriva (equivalentes do T20 e do T21 para a carga) | não carrega; código 10 no primeiro caso e o do psql no segundo; o `psql` da carga falso não é chamado |
| **T24** | `origin` com URL diferente da oficial (outro repositório, espelho local `file://`, fork) | 9, docker não chamado |
| **T25** | `git fetch` falso falha (rede ou autenticação); e `origin/main` local desatualizado (o `ls-remote` falso devolve outro commit) | 9 nos dois, docker não chamado |
| **T26** | **Referência anterior com o formato real de merge:** repositório temporário com a `main` recebendo dois PRs por merge `--no-ff` (mensagem "Merge pull request #N …") que mudam a referência, um deles com um commit interno na branch que tem um `SHA256SUMS` de rascunho; e um terceiro PR por *squash* | a anterior é a do segundo commit do `--first-parent` da `main`, com o `SHA256SUMS` daquele merge; o commit interno nunca é escolhido; no caso do squash, idem |
| **T27** | **Ficha usada ao mesmo tempo:** dois lançadores falsos disputam a mesma ficha em paralelo (50 repetições) | em cada repetição, **no máximo um** segue; o outro recusa; sobra só a `.usada` |
| **T28** | **Gate por fase**, um subcaso por linha (v4): (a) falta a linha de uma verificação V1–V8; (b) `resultado=DIFERENTE`; (c) `resultado=ERRO`; (d) evidência sem hash na linha; (e) **hash de evidência incorreto** (o arquivo foi alterado depois do registro: o wrapper recalcula e não bate); (f) **evidência inexistente** ou link; (g) linha de **outro alvo**; (h) de **outra fase**; (i) de **outro commit**; (j) **gate duplicado** (duas linhas da mesma verificação na mesma fase, inclusive duas `ok`); (k) `nao_se_aplica` **sem** entrada no `nao-se-aplica.txt` ou com `decisao=` de outro PR; (l) `consulta_sha256` ou `gabarito_sha256` diferente do `origin/main`. Controle: as oito linhas certas, com evidências íntegras, e um `nao_se_aplica` previsto no arquivo com o PR certo | (a) a (l): a fase não começa (9), nada é escrito, e o `push`, a `carga` ou o `corrigir` falso não é chamado. Controle: segue |
| **T29** | **Trava abandonada** (v4): o wrapper é morto com `kill -9` no meio de um `push` simulado, depois da trava e antes do `trap`; nova execução; depois `liberar-trava` sem linha de resolução, com linha de resolução mas `deriva` com diferença, e com linha e `deriva` `nenhuma` | a nova execução recusa (9), mostra o `dono` e **não** remove a trava (nem por idade nem por PID morto); `liberar-trava` recusa nos dois primeiros casos e só remove no terceiro, com a linha no registro |

| **T30** | **V3, `proconfig` (v5)**, no Postgres local, uma função de teste por caso: (a) `SECURITY DEFINER` sem `SET` nenhum (`proconfig` nulo); (b) `SECURITY DEFINER` com `SET work_mem` e sem `search_path`; (c) `SECURITY DEFINER` com `search_path = pg_temp, public` (`pg_temp` fora do fim); (d) `SECURITY DEFINER` com `search_path = ''`; (e) `SECURITY DEFINER` com `search_path = public, pg_temp`; (f) função comum com `proconfig` nulo, igual ao gabarito | (a), (b) e (c): `DIFERENTE`. (d), (e) e (f): `ok`. A saída de (a) e (f) mostra `<nulo>`, e a de (d) mostra `search_path=""`: os dois casos ficam distintos |
| **T31** | **V7, opções do vínculo (v5)**, Postgres 17 local, partindo do gabarito: (a) `grant r to m with admin true`; (b) `with inherit false`; (c) `with set false`; (d) o mesmo vínculo, concedido por outra role; (e) `alter role m noinherit` (o `rolinherit`); (f) controle: o mesmo estado do gabarito; (g) a consulta rodada contra um Postgres 15, se houver no CI, gera `<sem_coluna>` | (a) a (e): `DIFERENTE`, cada um mostrando a coluna que mudou. (f): `ok`. (g): igual ao gabarito do alvo PG15; contra o gabarito do PG17, dá `DIFERENTE` |
| **T32** | **`nao_se_aplica` uniforme (v5)**: (a) entrada com a verificação e o alvo certos, mas outra fase; (b) entrada com curinga (`*`); (c) entrada certa, com `decisao=` de outro PR; (d) linha `nao_se_aplica` sem evidência ou com hash errado; (e) consulta vazia gravada como `nao_se_aplica` (deveria ser `ok` ou `DIFERENTE`); (f) a mesma entrada aproveitada na fase seguinte; (g) controle: a entrada certa, com fase, PR e evidência íntegra | (a) a (f): a fase não começa (9), nada é escrito. (g): segue |

## 11. Fora do escopo

- Corrigir deriva automaticamente: nunca. Deriva = parar e levar ao Alfredo. A correção, se houver, segue o caminho do
  `corrigir` (script revisado, PR, OK).
- Os pontos da tabela "não cobre" (seção 2) até a ampliação da seção 3. Enquanto isso, valem as verificações independentes
  listadas lá, registradas com data em cada fase.
- Dados (contagens do cardápio): continuam com as conferências da carga.

## 12. Implementação: fatia 1 (08/12/2026, sem merge)

**Autorização do Alfredo (08/12):** implementar a ação `deriva` da v5, em PR sem merge, só com testes locais, sem tocar em
banco real. Nenhum comando foi rodado contra a homologação nem contra a produção.

**O que entrou** (`scripts/banco/supabase-alvo.sh`, ação nova `homolog deriva [--simular] [--para-e2e]`):
- `producao deriva` recusa (9) antes de ler qualquer variável;
- seção 5: travas de repositório. Ramo `main`; `origin` igual à constante `ORIGEM_OFICIAL`, conferido na URL **gravada** e
  na **expandida** (um `url.<x>.insteadOf` que redirecione o fetch recusa); `git fetch origin main` que dá certo;
  `ls-remote` igual ao `origin/main`; `HEAD` igual ao `origin/main`; árvore limpa;
- seção 6, passos 2 a 4: referência regular, sem link, no git, sem mudança local e sem CR; SHA-256 igual à **única** linha
  dela no `SHA256SUMS`; registro gravável; tudo antes de conectar. O SHA-256 do `pos-aplicacao.sql` é o do conteúdo
  **versionado** (`git show HEAD:…`), igual em qualquer máquina (a cópia de trabalho no Windows pode estar em CRLF);
- seção 6, passos 5 a 7, e seção 7: o `conferir` roda pelo mesmo comando do `homolog conferir`. Depois, a normalização
  (`grep -v -x -E 'BEGIN|ROLLBACK|DO'`) e a comparação por `diff -u`. Os códigos são os da seção 7: **0** = nenhuma;
  **10** = DERIVA ou conferir incompleto; **11** = erro do diff, da normalização ou do hash, sem declarar nada; o código
  do psql se ele falhar. Uma linha no registro por execução, com `resultado=nenhuma|DERIVA|ERRO` (e `motivo=` ou
  `psql_codigo=` quando cabe);
- seção 9 (E2E), **só a gravação da ficha:** com `--para-e2e` e resultado `nenhuma`, a ficha
  `deriva-e2e-<id>.ficha` (id aleatório de 24 hex, `criada_utc`, `expira_utc` = criada + 30 min, `commit`,
  `referencia_sha256`, `saida_sha256`) é escrita à parte e renomeada no fim. O mesmo id vai na linha do registro
  (`ficha=<id>`). Com deriva, erro ou psql falhando, não há ficha.

**Testes** (`scripts/banco/testar-deriva.sh`, TAP, sem rede: docker falso, git de verdade num repositório temporário com
`origin` local, e `ls-remote`, `sha256sum`, `grep` e `diff` falsos só quando o caso pede): **43/43** em 08/12. Cobre
T1 a T11, T15, T16, T18, T19, T24, T25 e a gravação da ficha. O caso de link simbólico do T7 fica `SKIP` no Windows sem
permissão de link. **Prova de que o teste pega erro:** com duas mutações no wrapper (o `diff` com código 2 virando
"deriva"; a trava `HEAD = origin/main` desligada), 3 casos reprovaram (T16, T18 DIFF, T19). Os 66 testes do
`testar-supabase-alvo.sh` continuam passando (o `corrigir` não mudou).

**Cobertura da fatia 1 contra T1 a T32 (pedido do Alfredo, 08/12, tarde):**

| Teste | Fatia 1 | Casos no `testar-deriva.sh` |
|---|---|---|
| T1 a T6 | **coberto** | 1 a 9 |
| T7 | **coberto**, menos o caso do link simbólico (`SKIP` no Windows sem permissão de link; roda no Linux) | 10 a 13 |
| T8 a T11 | **coberto** | 14 a 19 |
| T12 | não: fatia 6 (determinismo em dois Postgres) | — |
| T13 | não: fatia 3 (`push`) | — |
| T14 | **parcial:** só a **gravação** da ficha (prazo, commit, referência, saída, id no registro; nenhuma ficha com deriva ou erro). A **exigência e o consumo** pelo lançador do E2E são da fatia 2 | 23 a 25 |
| T15 | **coberto** para saída, registro, ficha e argumentos | 22 |
| T16 | **coberto** | 26, 27 |
| T17 | não: fatia 3 | — |
| T18, T19 | **coberto** | 28 a 35 |
| T20, T21 | não: fatia 3 | — |
| T22 | não: fatia 6 | — |
| T23 | não: fatia 3 (`carga`) | — |
| T24, T25 | **coberto** | 36 a 40 |
| T26 | não: fatia 3 | — |
| T27 | não: fatia 2 | — |
| T28 a T32 | não: fatia 5 | — |

Além disso: argumento desconhecido e `--simular` repetido recusam (20, 21); controle do estado limpo (41); o wrapper não
usa `eval` (42); o wrapper de verdade fixa o `origin` oficial (43). **Resumo:** 17 dos 32 cobertos por inteiro (T1 a
T11, T15, T16, T18, T19, T24, T25; o T7 com um caso em `SKIP` no Windows), 1 parcial (T14), 14 para as fatias 2, 3, 5 e 6.

**Nenhum banco real foi tocado (conferido em 08/12):**
- o teste põe um `docker` **falso** na frente do `PATH` (`$BIN/docker`): ele só grava os argumentos num log e devolve a
  saída de um arquivo do próprio teste. Nenhum `psql` roda, e nenhuma conexão é aberta;
- o arquivo de ambiente do teste é **gerado** por ele, com senha `x` de mentira; o `.env` e o KeePassXC não são lidos;
- o `origin` é um repositório local temporário (`ORIGEM_OFICIAL` trocado na **cópia** do wrapper); o caso 43 confere que o
  wrapper de verdade continua com o `origin` oficial;
- o wrapper de verdade **não foi executado** contra a homologação nem contra a produção nesta fatia.

**Ordem (decisão do Alfredo, 08/12, tarde):** as fatias 2 a 6 **não** começam antes da **auditoria da fatia 1**.

**08/12 (noite), decisões do Alfredo:**
- **`--para-e2e` marcado como trava NÃO efetiva** até a fatia 2 integrar a ficha ao lançador do E2E: o cabeçalho do comando,
  a linha de plano e a saída dizem *"a ficha ainda NÃO é trava efetiva: o lançador do E2E não a exige até a fatia 2"*, e a
  ficha leva `trava_efetiva=nao`. Coberto pelo caso 23.
- **CI (Linux):** a etapa "Testes dos roteiros do banco" roda o `testar-supabase-alvo.sh` e o `testar-deriva.sh` e
  **reprova se algum caso ficar em `SKIP`**. Assim o caso do link simbólico do T7 roda de verdade no CI.
- As fatias 2 a 6 continuam paradas até a **reauditoria**.

**Fica para as próximas fatias** (cada uma com PR e OK próprios, depois da auditoria da fatia 1):
| Fatia | O que é | Testes |
|---|---|---|
| 2 | O lançador do E2E (`scripts/e2e-homolog.mjs`) **exige e consome** a ficha (rename atômico para `.usada`, prazo, commit, referência, linha do registro). Hoje ele não exige: o E2E roda como em 08/12 (127/127) | T14, T27 |
| 3 | `push` e `carga` com a deriva **pré**, o ref, a deriva **de novo** e a **pós**, e a referência anterior pelo `--first-parent` (seção 8) | T13, T17, T20, T21, T23, T26 |
| 4 | `corrigir` com a deriva automática no lugar do aviso impresso | — |
| 5 | Gates V1 a V8 (seção 2.1), `nao-se-aplica.txt`, trava local e `liberar-trava` (seção 9) | T28 a T32 |
| 6 | Ampliação da conferência (seção 3), com `collate "C"` e o teste de determinismo em dois Postgres | T12, T22 |
| — | Modo `inventario` do roteiro da produção | só depois do PR #78 aprovado |

## 13. Implementação: fatia 2 (10/12/2026, sem merge)

Liberada pelo Alfredo em 10/12, depois do merge do #89. PR próprio, a partir da `main` `2320cac`.

**O que mudou:**
- `scripts/ficha-e2e.mjs` (novo):
  - `exigirFicha` reivindica a ficha mais recente da pasta do registro (`REGISTRO_CORRECOES`, o mesmo do wrapper,
    padrão `C:/projetos/backups-supabase/registro-correcoes.log`);
  - **depois** da reivindicação, valida:
    - id igual ao do nome e `trava_efetiva=sim`;
    - prazo de no máximo 30 minutos, não vencido e não criado no futuro;
    - `HEAD` = `origin/main` local, árvore limpa (inclui arquivo não rastreado) e `commit` da ficha = `HEAD`;
    - `referencia_sha256` igual à do `SHA256SUMS` **do HEAD**;
    - **uma** linha do registro com `ficha=<id>`, `alvo=homolog`, `resultado=nenhuma` e o mesmo commit, referência e
      `saida_sha256`;
  - as recusas não trazem o conteúdo do registro.
- `scripts/e2e-homolog.mjs`:
  - a rodada de verdade chama `exigirFicha` **depois** das travas das Notes, da URL, da chave viva e da porta, e **antes**
    de subir o servidor. Assim, uma recusa dessas travas não queima a ficha;
  - sem ficha válida, recusa com 2 e mostra o comando;
  - o `--so-travas` **não** consome ficha.
- `scripts/banco/supabase-alvo.sh`:
  - a ficha sai com `trava_efetiva=sim`;
  - saem os avisos "a ficha ainda NÃO é trava efetiva";
  - a ficha antiga (`=nao`) é recusada pelo lançador.

**Desvio do desenho (meio da reivindicação):**
- o desenho v3 dizia `rename`;
- no T27, no Windows, dois `rename` da mesma ficha ao mesmo tempo deram **sucesso aos dois** lançadores (repetição 25 de
  50, em 10/12);
- a reivindicação passou a ser `fs.linkSync(ficha, ficha.usada)`, que falha com `EEXIST` se a `.usada` já existir e com
  `ENOENT` se a original já tiver saído, seguida da remoção da original;
- depois disso, 150 disputas seguidas (3 × 50) sem nenhum caso de dois seguindo;
- o resultado pedido pelo desenho não muda (no máximo um segue; sobra só a `.usada`).

**Limites:**
- continua sendo trava de **procedimento**, não de segurança: a ficha é um arquivo local;
- o `origin/main` é o **local**: o lançador não faz `git fetch`. A ficha já exige que o commit seja o da deriva, e a
  deriva faz `fetch` e `ls-remote`;
- a árvore tem de estar limpa, **inclusive** de arquivos não rastreados, como no wrapper;
- a fatia 2 não muda o CI: o E2E do CI não passa pelo lançador local.

**Testes:**

| Teste | Onde | Casos |
|---|---|---|
| T14 | `tests/ficha-e2e.test.ts` | ficha certa segue e vira `.usada`; sem ficha; vencida (31 min, continua `.usada`); outro commit; `HEAD` fora do `origin/main`; árvore suja; outra referência; sem a linha do registro; linha com `DERIVA`; outra saída; ficha já usada; prazo forjado (24 h); `trava_efetiva=nao`; id trocado; mensagem sem o conteúdo do registro |
| T14 (lançador) | `tests/e2e-homolog-travas.test.ts` | rodada de verdade sem ficha: 2, comando mostrado, nada sobe; `--so-travas` não consome a ficha |
| T27 | `tests/ficha-e2e.test.ts` | dois processos disputam a mesma ficha, 50 repetições: no máximo um segue, sobra só a `.usada` |
| Compatibilidade | `scripts/banco/testar-deriva.sh`, caso 24 | a ficha gravada pelo wrapper de verdade é aceita pelo `ficha-e2e.mjs` e vira `.usada` |

**Cobertura:**
- **T14 e T27 passam a coberto por inteiro.**
- Somando a fatia 1: 19 dos 32 cobertos.
- Ficam para as fatias 3, 5 e 6: T12, T13, T17, T20 a T23, T26 e T28 a T32.
- **Nada foi executado contra a homologação nem contra a produção:** nenhum banco foi tocado, e o lançador de verdade
  não rodou.
