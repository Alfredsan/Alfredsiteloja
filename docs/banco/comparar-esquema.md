# Comparação de esquema: banco limpo × homologação (somente leitura)

Ferramenta do card DRIFT-HOM-01 (PR 0 da regularização, 18/12). Responde se a homologação é **equivalente** ao que as
migrations do repositório produzem num banco limpo, por **nome** e por **comportamento**, sem ler dados.

## Arquivos

| Arquivo | Papel |
|---|---|
| `scripts/banco-local/comparar-esquema-onda.sh` | orquestra: banco local descartável, catálogo, leitura da homologação, relatórios |
| `scripts/banco-local/alvo-homolog.py` | identifica o alvo da URL antes de conectar; só a homologação conhecida passa |
| `scripts/banco-local/esquema-catalogo.sql` | extrai o catálogo normalizado (namespaces, colunas, constraints, índices, funções, políticas, grants efetivos, ACLs explícitas, privilégios padrão, papéis) |
| `scripts/banco-local/comparar-esquema.py` | compara dois catálogos (saída 0 = iguais, 1 = diferenças, 2 = erro de entrada) |
| `scripts/banco-local/comparar-migrations.py` | compara o histórico registrado (`supabase_migrations.schema_migrations`) com os arquivos e, opcionalmente, a equivalência entre duas versões |
| `scripts/banco-local/testar-comparar-esquema.sh` | testes sintéticos (sem banco, sem rede; o wrapper inteiro roda com um `docker` falso) |
| `scripts/banco-local/testar-esquema-catalogo-pg.sh` | testes do catálogo num Postgres 17 local descartável (Docker, sem rede) |

## Como roda

```bash
bash scripts/banco-local/testar-comparar-esquema.sh      # testes sintéticos
bash scripts/banco-local/testar-esquema-catalogo-pg.sh    # testes do catálogo (Docker Desktop ligado)
bash scripts/banco-local/comparar-esquema-onda.sh         # Docker Desktop ligado; homologação só com HOMOLOG_DB_URL na sessão
bash scripts/banco-local/comparar-esquema-onda.sh --sequencia-main   # depois dos merges da onda: só as migrations da main
```

| Modo | Quando | O que aplica no banco local |
|---|---|---|
| padrão (`onda`) | antes de a onda entrar na `main` | as migrations da `main` e, por cima, as 3 da onda lidas de `origin/feat/onda1-dados` |
| `--sequencia-main` | depois dos merges dos PRs 1 a 3 | só as migrations da `main`, cada uma uma vez e em ordem; a branch da onda não é lida |

No `--sequencia-main` o script para antes de ligar o banco (saída 3) se a `main` não tiver as 4 versões da onda
(`20261215090001`, `20261215234239`, `20261216000001`, `20261216000002`) ou se houver versão repetida. Com a onda já na `main`,
o modo padrão não serve: repetiria alterações.

**Referência usada:** o SHA completo da `main` sai na tela e em `referencia.txt`, na pasta de evidência, com o modo. O script não
faz `git fetch`: rode `git fetch origin` antes e confira o SHA com o do GitHub.

- **Parte local (sempre):** Postgres da imagem da plataforma, já baixada, `--network none`, sem porta publicada; aplica
  as migrations de `origin/main` e as da branch indicada no script, como `postgres` (sem superusuário), e tira o catálogo.
  A única linha plantada é uma loja sintética que uma validação de migration exige; não entra no catálogo comparado.
- **Parte da homologação (opcional):** só com `HOMOLOG_DB_URL` no ambiente da sessão (o script não lê `.env*`).

## Código de saída

A última linha é sempre `RESULTADO: ...`, com o mesmo significado do código:

| Código | Resultado | Significado |
|---|---|---|
| 0 | `IGUAL` | as duas comparações (esquema e histórico) rodaram inteiras, sem nenhuma diferença |
| 1 | `DIFERENTE` | as duas rodaram inteiras e há diferença. As já conhecidas também contam: cada uma pede explicação |
| 2 | `ENTRADA` | argumento, URL, alvo ou pasta de evidência recusados antes de conectar; nada foi lido |
| 3 | `PARCIAL` | não rodou inteira (sem `HOMOLOG_DB_URL`, Docker parado, `main` sem a sequência regularizada, leitura ou comparador que falhou): nada pode ser concluído |

## Garantias

- **Alvo identificado antes de conectar:** a URL tem de ser a da homologação conhecida (a ref vem do
  `scripts/banco/supabase-alvo.sh`), na forma direta ou pelo Session pooler, porta 5432. A produção e qualquer alvo
  desconhecido são recusados antes de ligar o Docker, assim como parâmetro na URL (a libpq aceitaria `?host=` trocando o
  servidor).
- **Somente leitura em três camadas:** `PGOPTIONS` (conexão direta) e um `psqlrc` com
  `set default_transaction_read_only = on` em cada sessão (o Session pooler não repassa `PGOPTIONS`); a guarda lê
  `show default_transaction_read_only` e **para** se não for `on`; toda consulta abre `begin transaction read only`.
- **Senha fora de toda linha de comando:** a URL é separada em partes e o `psql` recebe `PGHOST`, `PGUSER`, `PGPASSWORD`
  etc. pelo ambiente (`docker run -e NOME`, sem valor). **Correção:** a versão anterior deste documento dizia que a URL não
  ia na linha de comando, mas dentro do contêiner ela era argumento do `psql`. Limite que continua: enquanto o contêiner do
  cliente existe (segundos por consulta), quem já controla o Docker desta máquina consegue ver o ambiente dele.
- **Evidência em pasta restrita, fora de repositório:** pasta nova por execução, só com permissão do usuário atual, em
  `%LOCALAPPDATA%/chefe-paulista/evidencias/` (ou em `SAIDA`). Recusada se estiver dentro de um repositório git, no
  OneDrive, se for um link ou se não estiver vazia. Os arquivos intermediários ficam dentro dela, em `.intermediarios`,
  nunca na pasta temporária do sistema, e são apagados no fim.
- **Erros mascarados:** URL, senha, host, usuário `postgres.<ref>`, a ref e endereços IP saem trocados por marcadores.
- **Sem dados:** os relatórios trazem nomes de objetos e atributos; código sai como "difere" (hash interno, não impresso);
  textos entre aspas e números dos comandos registrados saem como marcadores. O conteúdo do histórico fica nos
  intermediários, apagados no fim.
- **Inventário dos dois lados:** cada banco lista os próprios namespaces, sem receber a lista do outro. Esquema que só
  existe de um lado é diferença, seja da aplicação ou da plataforma. **Limite:** dos esquemas da plataforma (lista fechada
  no `esquema-catalogo.sql`) só a existência é comparada, não o conteúdo.
- **Privilégios completos:** os efetivos, com herança, dos papéis da aplicação, incluindo `REFERENCES` e `MAINTAIN`
  (Postgres 17), na tabela e por coluna; e as ACLs explícitas de qualquer papel, inclusive `PUBLIC`, com a opção de repassar.

## Leitura do resultado

- **Seção 0 (namespaces):** o inventário dos dois lados.
- **Seção 1 (por nome):** objeto que só existe de um lado.
- **Seção 2 (por comportamento):** mesmo objeto, atributo diferente (RLS, dono, `security definer`, `search_path`,
  grant efetivo, privilégio padrão, corpo de função…).
- **Histórico:** cada versão registrada contra o arquivo (`IGUAL`, `DIFERENTE`, `NOME DIFERENTE`, `SEM ARQUIVO`).
  `DIFERENTE` só no texto (comentários, espaços) não muda o esquema; a seção 1 e a 2 dizem se mudou.
- O aceite do DRIFT-HOM-01 é **zero diferença sem explicação**; a lista de migrations igual é necessária, mas não basta.

## Regra: grants explícitos (decisão do Alfredo, 18/12)

Do PR 0 em diante:

1. **Cada migration declara os próprios grants e revokes.** Nada depende de privilégio padrão (`pg_default_acl`), que pode
   variar entre bancos e mudar fora das migrations. Depois de criar tabela, sequência, view ou função, a migration revoga
   o que não deve existir (`revoke all ... from public, anon, authenticated`, conforme o objeto) e concede só o que o
   contrato de dados pede.
2. **Os testes não assumem o padrão.** O pgTAP confere os privilégios efetivos de cada papel (`anon`, `authenticated`,
   `service_role`) sobre cada objeto novo, e passa igual num banco com ou sem privilégios padrão.
