# Ação `deriva` do `supabase-alvo.sh`: desenho para implementar (SEG-03, ADR-064)

Estado: **desenho, não implementado**. Versão 2, de 06/12/2026, com o parecer do ChatGPT (GOV-01) sobre o PR #83. A
implementação vem em PR próprio, com os testes da seção 10, e só entra com o OK do Alfredo. Nada aqui escreve no banco: a
`deriva` é só leitura.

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
| Ponto fora | Risco | Verificação independente, hoje |
|---|---|---|
| **Definição das políticas RLS** (`pg_policies`: comando, papéis, `USING`, `WITH CHECK`, permissiva ou restritiva), exceto as que citam a `vw_bairros_web_dono` | Política trocada para `using (true)` não muda a seção 2b | Consulta só de leitura a `pg_policies` comparada com as migrations; pgTAP local das políticas |
| **FORCE RLS** (`relforcerowsecurity`) | O dono da tabela passa pela RLS | Leitura de `pg_class` |
| **Funções:** dono, `SECURITY DEFINER`, `search_path` (`proconfig`) e ACL completa (`proacl`), inclusive `service_role` | Uma `SECURITY DEFINER` sem `search_path` fixo, ou com dono trocado, não muda a 2c | Leitura de `pg_proc`; pgTAP da `fn_cotar_pedido` (`search_path` fixo, `EXECUTE` só `service_role`) |
| **ACL completa do `catalogo`** com concedente (*grantor*) e *grant option* (`relacl`, `nspacl` em aclitems) | A 2b mostra o efeito, não quem concedeu nem se pode repassar (`WITH GRANT OPTION`) | O retrato do script de correção v2 do SEG-03 (aclitem com grantor e grant option) |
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

## 3. Ampliação da conferência (PR separado, com linha de base nova)

Não entra neste desenho nem no PR da implementação da `deriva`. Vem num **PR próprio**, que muda o `pos-aplicacao.sql` e,
por isso, a referência (seção 8). Seções novas, todas só leitura e com `order by ... collate "C"`:

| Seção nova | Conteúdo |
|---|---|
| 4a | Políticas RLS de `public` e `catalogo`: esquema, tabela, nome, permissiva ou restritiva, comando, papéis (ordenados), `pg_get_expr` do `USING` e do `WITH CHECK` |
| 4b | `relrowsecurity` e `relforcerowsecurity` de toda tabela de `public` e `catalogo` |
| 4c | Funções de `public` e `catalogo`: assinatura, dono, `prosecdef`, `provolatile`, `proconfig` (com o `search_path`) e `proacl` |
| 4d | ACL completa do `catalogo`: `nspacl` do esquema e `relacl` de cada relação, em aclitems explodidos (`aclexplode`: concedente, beneficiário, privilégio, `is_grantable`) |
| 4e | Sequências de `public` e `catalogo`: dono, `relacl` explodido e `has_sequence_privilege` de `anon`/`authenticated` (`USAGE`, `SELECT`, `UPDATE`) |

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
- **Antes de aplicar,** a homologação está no estado da **referência anterior**. O wrapper a pega no git:
  - o último commit que mudou `referencia-<alvo>.txt` antes do HEAD (`git log -2 --format=%H -- <arquivo>`);
  - `git show <commit>:<arquivo>`, com o hash conferido contra o `SHA256SUMS` **daquele** commit.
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
3. **`deriva` de novo, depois do ref digitado e imediatamente antes da escrita** (novo na v2). Fecha a janela entre a primeira
   conferência e a escrita: o tempo de digitar, ou uma mudança no painel nesse intervalo.
   - Se der diferente da primeira, ou houver qualquer erro, não escreve.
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
  - **Uso único:** ao aceitar, o lançador renomeia a ficha para `.usada`, antes de subir o servidor. Uma segunda rodada pede
    uma deriva nova.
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
| **T17** | **Referência anterior num commit de atualização:** repositório temporário com dois commits que mudam a referência; o estado = anterior | a pré-condição acha a anterior pelo `git log -2` e o `SHA256SUMS` daquele commit; segue. Com o `SHA256SUMS` antigo adulterado: 9 |
| **T18** | **Erro do diff nunca vira sucesso:** `diff` falso sai com 2; `sha256sum` falso falha; `grep` da normalização falha com 2 | 11 (ou o código da falha), registro com `resultado=ERRO`, nunca "nenhuma", e nenhuma ficha do E2E |
| **T19** | Travas de repositório: branch ≠ `main`, HEAD ≠ `origin/main`, arquivo não rastreado, arquivo modificado | 9, docker não chamado |
| **T20** | `push`: a segunda deriva (depois do ref) dá diferente da primeira (psql falso muda a saída entre as chamadas) | não escreve; código 10; o `supabase db push` falso não é chamado |
| **T21** | `push`: o psql falha na segunda deriva | não escreve; código do psql |
| **T22** | PR só de referência: o verificador do PR (script de CI ou local) recusa referência nova sem `diff` contra a anterior na descrição ou idêntica à anterior | recusa |

## 11. Fora do escopo

- Corrigir deriva automaticamente: nunca. Deriva = parar e levar ao Alfredo. A correção, se houver, segue o caminho do
  `corrigir` (script revisado, PR, OK).
- Os pontos da tabela "não cobre" (seção 2) até a ampliação da seção 3. Enquanto isso, valem as verificações independentes
  listadas lá, registradas com data em cada fase.
- Dados (contagens do cardápio): continuam com as conferências da carga.
