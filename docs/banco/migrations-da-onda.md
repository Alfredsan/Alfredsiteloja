# Migrations da onda (DRIFT-HOM-01): o que saber antes de aplicar ou revisar

> **Quem executa (GOVERNANCE v3.2, seção 0, item 3(c)):** toda escrita e todo dump em banco remoto são executados **só pelo
> Alfredo**, em terminal próprio, sem agente na sessão, um OK por etapa. Onde este documento sugerir outra coisa, vale a
> GOVERNANCE.

As quatro migrations abaixo já estão no histórico da homologação e entram na `main` por três PRs, nesta ordem. **Migration já
aplicada não se reescreve:** o que precisar mudar vira migration nova. O `scripts/banco-local/testar-onda.sh` confere o
SHA-256 de cada uma.

| PR | Migration | O que faz |
|---|---|---|
| 1 | `20261215090001_arq07_etapa_b_pedidos_pagamentos` | tabelas e funções internas de pedidos e pagamentos, no esquema `catalogo` |
| 2 | `20261215234239_arq07_rpc_ponte_public` | 5 funções-ponte no `public` e a versão final de funções do `catalogo` |
| 3 | `20261216000001_arq07_rpc_ponte_public` | **o mesmo SQL da `20261215234239`** |
| 3 | `20261216000002_validacao_ponte` | conferência; não cria nem altera objeto |

## Conferência com o registro da homologação

Feita em 19/12/2026, só leitura, comando a comando, por hash:

| Migration | Comandos registrados | Resultado |
|---|---|---|
| `20261215090001` | 66 | os 66 idênticos, byte a byte |
| `20261215234239` | 1 | idêntico, menos a quebra de linha no fim (o registro tem duas, uma delas CRLF; o arquivo tem uma) |
| `20261216000001` | 22 | os 22 idênticos, byte a byte |
| `20261216000002` | 1 | idêntico, byte a byte |

O que sobra dos arquivos entre os comandos é só comentário, espaço e `;`. O registro guarda comandos, não o arquivo: a prova é
de cada comando, não do arquivo inteiro.

## Duplicidade intencional: `20261215234239` e `20261216000001`

Os dois arquivos são idênticos (mesmo SHA-256) e os dois têm registro próprio na homologação. Ficam os dois **de propósito**,
para o histórico da `main` ser igual ao do banco. Aplicar a segunda depois da primeira não muda nenhuma função (definição, dono
e ACL); o `testar-onda.sh` confere isso. Não apagar, juntar nem renomear nenhuma das duas.

## Limitação da `20261216000002`

Ela diz conferir se as 5 funções do `catalogo` existem, mas **passa mesmo quando faltam**: o `join` com `pg_namespace` descarta
justamente as linhas das funções ausentes. O sucesso dela **não é prova** de que a sequência está completa. Quem prova é o
`supabase/tests/onda_pontes_acl_test.sql` (PR 3), que reprova se faltar qualquer uma das funções.

## Dependência da carga: `20261215090001`

Ela termina conferindo a taxa de serviço da loja `CP-MATRIZ`, que vem da carga do catálogo, não de migration. Num banco só com
migrations ela para e desfaz tudo. Os testes locais usam uma loja sintética, apagada em seguida. **Na produção não se planta
linha sintética:** a ordem entre carga e migration é definida no planejamento da PROD-01.

## Para restringir depois

Por migration nova, depois da regularização e antes da integração operacional da Etapa B:

- **Leitura ampla:** a `20261215090001` dá ao papel `fn_pedido_repositorio_dono` (sem login) `SELECT` em **todas** as tabelas do
  `catalogo` (`grant select on all tables in schema catalogo`). Trocar por permissão só nas tabelas e colunas usadas.
- **Dono das funções:** as funções da Etapa B e as pontes são `security definer` e pertencem ao `postgres`. Passar para um papel
  dedicado, com o mínimo de permissão.

**Preparado (21/12, ONDA-ACL-01, ainda não aplicado):** a migration `20261221120001_onda_acl_01_dono_dedicado.sql` faz os dois.
O papel `fn_pedido_repositorio_dono` passa a ser dono das 10 funções. Perde o `SELECT` amplo e fica só com as colunas que
as funções usam, mais `id` e `codigo` de `catalogo.lojas`, que as políticas usam. As políticas novas valem só para esse
papel, limitadas à loja `CP-MATRIZ`, e nenhuma é `using(true)`. O `EXECUTE` continua só do `service_role`. Teste:
`supabase/tests/onda_acl_01_test.sql`. No `scripts/banco-local/testar-onda.sh`, o pgTAP de cada migration da
regularização passa a rodar logo depois dela, no estado que ela deixa, porque a ONDA-ACL-01 muda esse estado depois.
