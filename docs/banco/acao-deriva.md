# Ação `deriva` do `supabase-alvo.sh`: desenho pronto para implementar (SEG-03, ADR-064)

Estado: **desenho, não implementado** (05/12/2026). A implementação vem em PR próprio, com os testes da seção 8,
e só entra com o OK do Alfredo. Nada aqui escreve no banco: a `deriva` é só leitura.

## 1. Para que serve

Detectar qualquer mudança de catálogo e privilégio feita fora de PR e do wrapper, como os GRANTs manuais de 04/12
(ADR-064). A ação compara o estado do alvo com uma **referência versionada no git**. Qualquer diferença **para a fase**.
Ela não corrige nada.

## 2. Referência

- **Arquivo:** `supabase/conferencia/referencia-<alvo>.txt`. A primeira é `referencia-homolog.txt` (PR #82, 05/12,
  SHA-256 `e15cd1d73e4546fb2a218cc59c2738fd2fd86df3bfa9985dbf33d480c67aec6e`). É a saída do `conferir` depois da correção
  da deriva, idêntica byte a byte à conferência aprovada de depois da re-carga `298343d`.
- **Hash registrado:** em `supabase/conferencia/SHA256SUMS`, uma linha `<sha256> *referencia-<alvo>.txt`. LF forçado pelo
  `.gitattributes`.
- **Normalização** (a mesma para gerar e para comparar): a saída do psql do `conferir` (só o stdout do `docker run`,
  sem o cabeçalho do wrapper), **sem as linhas exatamente iguais** a `BEGIN`, `ROLLBACK` e `DO`. Nada mais muda: não se
  ordena (o `conferir` já ordena tudo), não se tira espaço, não se tira seção.
  - Implementação: `grep -v -x -E 'BEGIN|ROLLBACK|DO'`. Saída vazia ou sem a linha `3e veredito: OK` = falha (seção 5).
- **Determinismo:** a mesma conferência rodada em 04/12 (r2) e em 05/12 deu a mesma saída, byte a byte. Toda consulta
  do `pos-aplicacao.sql` tem `order by`, e isso é exigido (teste T12).
- **A referência só muda por PR** (seção 6). Nunca se "atualiza a referência" para aceitar uma deriva.

## 3. Comando

```
scripts/banco/supabase-alvo.sh homolog deriva [--simular]
```

- `producao deriva` é **recusado** até existir o `conferir` da produção (vem com o ADR do push da produção, PROD-01).
- Só leitura: roda o mesmo `pos-aplicacao.sql` do `conferir` (`READ ONLY` + `ROLLBACK`). **Não pede ref digitado.**
- Valem as mesmas travas de alvo do `conferir`: `HOMOLOG_REF`, a URL presa ao ref e o ref da produção em nenhum valor.

## 4. Passos, em ordem (qualquer recusa = código 9, antes de conectar)

1. **Referência:** arquivo regular (não link), rastreado no git (`git ls-files --error-unmatch`) e **sem mudança local**
   (`git diff --quiet HEAD -- <arquivo>`).
   - O SHA-256 tem de bater com a linha única do `SHA256SUMS`, que também tem de estar no git e sem mudança local.
   - Sem CR.
2. **Registro:** o mesmo `REGISTRO_CORRECOES` do `corrigir` (padrão `C:\projetos\backups-supabase\registro-correcoes.log`),
   gravável. Senão, recusa.
3. **Imprime:** alvo, ref, commit do HEAD, o arquivo e o SHA-256 da referência, e o SHA-256 do wrapper. `--simular` para aqui.
4. **Roda o `conferir`** com a saída num arquivo `deriva-<alvo>-<AAAAMMDDTHHMMSSZ>.txt` ao lado do registro. Se o psql
   sair com código diferente de 0, para com esse código e não declara nada (nem "nenhuma", nem "deriva").
5. **Normaliza** (seção 2) e compara com `diff -u <referência> <normalizada>`.
6. **Registra** uma linha:
   `<UTC> deriva alvo=<alvo> commit=<HEAD> referencia_sha256=<sha> saida=<arquivo> saida_sha256=<sha> resultado=nenhuma|DERIVA`.

## 5. Resultado e códigos de saída

| Situação | Impressão | Código |
|---|---|---|
| Igual à referência | `deriva: nenhuma (referência <sha12>, commit <sha12>)` | 0 |
| Qualquer diferença | `DERIVA DETECTADA: a fase para.` + o `diff -u` completo (só catálogo e privilégio; o `conferir` não tem dado nem segredo) | **10** |
| Saída vazia ou sem `3e veredito: OK` | `conferir incompleto` (o 3e já para com erro quando falha) | 10 |
| psql falhou (conexão, erro SQL) | a mensagem do psql | o código do psql (1, 2 ou 3) |
| Recusa antes de conectar | `RECUSADO: …` | 9 |

O 10 é próprio da deriva, para nenhum roteiro confundi-lo com recusa (9) ou com erro do psql.

## 6. Como a referência muda (só por PR)

- **PR que muda o contrato** (migration, carga que mexe em privilégio, correção que não volta à referência): traz a
  referência nova, gerada no Postgres local do roteiro e conferida na homologação depois da aplicação.
- **Antes de aplicar,** a homologação está no estado da **referência anterior**. O wrapper a pega no git:
  - o último commit que mudou `referencia-<alvo>.txt` antes do HEAD (`git log -2 --format=%H -- <arquivo>`);
  - `git show <commit>:<arquivo>`, com o hash conferido contra o `SHA256SUMS` **daquele** commit.
- **Pré-condição de `push` e `carga`:**
  - igual à anterior = segue;
  - igual à atual = recusa ("já aplicado?");
  - outra coisa = DERIVA, código 10.
- **Pós-condição de `push` e `carga`:** a `deriva` contra a atual. Diferente = DERIVA, e o roteiro manda trazer o diff
  ao Alfredo.
- **`corrigir`:** a pré-condição é o literal do próprio script de correção, que é mais estrito. A pós-condição deixa de ser
  o aviso impresso de hoje ("compare … com a referência") e passa a ser a `deriva` automática contra a atual.
- **PR só de referência** (como o #82): permitido quando a referência registra um estado já conferido. A descrição traz
  a comparação e as evidências.

## 7. Onde a fase para

- **`homolog push`, `homolog carga`:** rodam a `deriva` (pré, seção 6) antes de pedir o ref. Deriva = não pede o ref.
- **`homolog corrigir`:** `deriva` depois da correção, no lugar do aviso impresso.
- **E2E da homologação (`npm run test:e2e:homolog`):** o lançador não tem acesso ao banco (só chave pública), então lê o
  registro.
  - Exige uma linha `deriva alvo=homolog … resultado=nenhuma` **do mesmo dia (UTC)**.
  - A linha tem de ter `commit` igual ao HEAD e `referencia_sha256` igual ao do `SHA256SUMS`.
  - Sem isso, recusa (código 2 do lançador) e diz para rodar `supabase-alvo.sh homolog deriva`.
  - É uma trava de procedimento, não de segurança: o registro é um arquivo local.
- **Produção:** cada etapa do plano PROD-01 começa pela `deriva` da produção, quando o `conferir` da produção existir.

## 8. Testes (no estilo do `testar-supabase-alvo.sh`: docker falso, sem rede, TAP)

| # | Caso | Esperado |
|---|---|---|
| T1 | psql falso devolve a referência + `BEGIN`/`DO`/`ROLLBACK` | 0, `deriva: nenhuma`, linha no registro |
| T2 | uma linha a mais (ex.: `2b … anon SELECT` no `catalogo`) | 10, diff com `+` |
| T3 | uma linha a menos | 10, diff com `-` |
| T4 | `2d` diferente (privilégio padrão) | 10 |
| T5 | saída vazia / sem `3e veredito: OK` | 10, "conferir incompleto" |
| T6 | psql falso sai com 2 | 2, sem "nenhuma" nem "DERIVA" no registro |
| T7 | referência ausente / link / fora do git / modificada localmente | 9, docker não chamado |
| T8 | hash diferente do `SHA256SUMS` / `SHA256SUMS` com duas linhas / referência em CRLF | 9 |
| T9 | `producao deriva` | 9 |
| T10 | registro sem pasta gravável | 9 antes de conectar |
| T11 | `--simular` | mostra referência e hash, não chama docker, não grava registro |
| T12 | `pos-aplicacao.sql`: toda consulta que lista linhas tem `order by` (teste estático) | passa |
| T13 | pré-condição do `push`: estado = anterior / = atual / outro | segue / 9 "já aplicado?" / 10 |
| T14 | lançador do E2E: sem linha do dia, linha de outro commit, de outra referência, `resultado=DERIVA` | recusa; linha certa = segue |
| T15 | nenhum segredo (senha da URL, chave) na saída, no registro ou nos argumentos | passa |

## 9. Fora do escopo

- Corrigir deriva automaticamente: nunca. Deriva = parar e levar ao Alfredo. A correção, se houver, segue o caminho
  do `corrigir` (script revisado, PR, OK).
- Dados (contagens do cardápio): a `deriva` é de catálogo e privilégio. Dados continuam com as conferências da carga.
