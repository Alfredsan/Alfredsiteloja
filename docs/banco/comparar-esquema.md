# Comparação de esquema: banco limpo × homologação (somente leitura)

Ferramenta do card DRIFT-HOM-01 (PR 0 da regularização, 18/12). Responde se a homologação é **equivalente** ao que as
migrations do repositório produzem num banco limpo, por **nome** e por **comportamento**, sem ler dados.

## Arquivos

| Arquivo | Papel |
|---|---|
| `scripts/banco-local/comparar-esquema-onda.sh` | orquestra: banco local descartável, catálogo, leitura da homologação, relatórios |
| `scripts/banco-local/esquema-catalogo.sql` | extrai o catálogo normalizado (colunas, constraints, índices, funções, políticas, grants efetivos, privilégios padrão, papéis) |
| `scripts/banco-local/comparar-esquema.py` | compara dois catálogos (saída 0 = iguais, 1 = diferenças, 2 = erro de entrada) |
| `scripts/banco-local/comparar-migrations.py` | compara o histórico registrado (`supabase_migrations.schema_migrations`) com os arquivos e, opcionalmente, a equivalência entre duas versões |
| `scripts/banco-local/testar-comparar-esquema.sh` | testes sintéticos (sem banco, sem rede, sem Docker) |

## Como roda

```bash
bash scripts/banco-local/testar-comparar-esquema.sh      # testes sintéticos
bash scripts/banco-local/comparar-esquema-onda.sh         # Docker Desktop ligado; homologação só com HOMOLOG_DB_URL na sessão
```

- **Parte local (sempre):** Postgres da imagem da plataforma, já baixada, `--network none`, sem porta publicada; aplica
  as migrations de `origin/main` e as da branch indicada no script, como `postgres` (sem superusuário), e tira o catálogo.
  A única linha plantada é uma loja sintética que uma validação de migration exige; não entra no catálogo comparado.
- **Parte da homologação (opcional):** só com `HOMOLOG_DB_URL` no ambiente da sessão (o script não lê `.env*`).

## Garantias

- **Somente leitura em três camadas:** `PGOPTIONS` (conexão direta) e um `psqlrc` com
  `set default_transaction_read_only = on` em cada sessão (o Session pooler não repassa `PGOPTIONS`); a guarda lê
  `show default_transaction_read_only` e **para** se não for `on`; toda consulta abre `begin transaction read only`.
- **A URL nunca é impressa** nem passada na linha de comando: vai ao cliente descartável por `docker run -e HOMOLOG_DB_URL`.
  O formato é conferido antes de ligar qualquer coisa.
- **Erros mascarados:** URL, senha, host, usuário `postgres.<ref>`, a ref e endereços IP saem trocados por marcadores.
- **Sem dados:** os relatórios trazem nomes de objetos e atributos; código sai como "difere" (hash interno, não impresso);
  textos entre aspas e números dos comandos registrados saem como marcadores. O conteúdo do histórico fica numa pasta
  temporária apagada no fim.

## Leitura do resultado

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
