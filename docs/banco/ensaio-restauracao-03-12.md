# Ensaio de restauração do backup de 03/12 (RASCUNHO, NÃO EXECUTAR)

> **Estado:** rascunho de roteiro, só documento. **Nada foi executado.** Pedido pelo Alfredo em 10/12 (madrugada).
> **Depende de:** OK explícito do Alfredo **e** acesso à pasta do backup de 03/12, que hoje não está nesta máquina
> (plano da PROD-01, `supabase/producao/plano-fase-producao.md`, item S1 da seção 9.2, no PR #95).
> **Relação com o plano da PROD-01:**
> - é o item **S1** (o "lado backup" do inventário, seção 4.1) e um primeiro exercício do ensaio da seção 7.2;
> - **não substitui** o ensaio da 7.2. Aquele restaura o dump da **fase**, que ainda não existe, e é condição para
>   qualquer escrita. Este restaura o backup de **03/12**.

## 1. O que o ensaio prova e o que não prova

- **Prova:** que o backup de 03/12 (`roles.sql`, `schema.sql`, `data.sql` e, se existir, `schema-supabase-internos.sql`)
  volta num Postgres limpo da mesma versão major, e quantas linhas cada tabela tem depois disso.
- **Dá:** a saída do `inventario.sql` (#95) sobre o restaurado, para comparar depois com a produção ao vivo.
- **Não prova:**
  - que um projeto Supabase volta a funcionar (Auth, Storage, API, configurações; ADR-066 do cofre);
  - nada sobre o estado da produção **hoje**: o backup é de 03/12.

## 2. Regras

- **Sem dado em lugar nenhum fora do container.** Nenhuma linha de dado aparece em log, commit, PR, cofre ou chat. Saem
  só **nomes de tabela, contagens e hashes** (SHA-256).
- **Sem conexão com a produção nem com a homologação.**
  - O roteiro não lê `.env*`, não usa URL remota e não chama o Supabase.
  - O container não tem rede para fora (`--network none`).
- **Porta só em `127.0.0.1`**, e só se for preciso; o padrão é **nenhuma porta publicada** (tudo por `docker exec`).
- **Descartável:** container e volumes são apagados no fim, inclusive se o roteiro falhar (`trap`), e o roteiro confere
  que sumiram.
- **Nenhum erro engolido.**
  - O `rodar-etapa4.sh` de 03/12 manda a saída do `psql` para `/dev/null` e segue em erro. Aqui não:
    `ON_ERROR_STOP=1`, e qualquer erro aborta o ensaio.
  - A mensagem de erro do Postgres pode citar um valor de linha (por exemplo, `Key (id)=(...)`). Por isso o `stderr` do
    `psql` **não** vai para a tela nem para o log. O log recebe só a fase em que parou e o código `SQLSTATE`.
- **Os arquivos do backup** ficam montados **só leitura** no container e **nunca** são copiados para o repositório, o
  scratchpad ou o cofre.

## 3. Passos

### 3.0 Antes de começar (Alfredo)

1. OK explícito para rodar.
2. A pasta do backup de 03/12 acessível nesta máquina, no caminho que o Alfredo indicar (por exemplo, `D:\...`).
3. A **lista de hashes** do backup, se existir uma da época. O cofre não tem os hashes do backup de 03/12. Se não houver
   lista da época, o primeiro passo **gera** a lista e o Alfredo a registra no cofre. Nesse caso, o hash prova só que os
   arquivos não mudam **daqui em diante**, não que são os de 03/12.

### 3.1 Hash do backup conferido

- `sha256sum` de cada arquivo da pasta, comparado com a lista da época. Diferença ou arquivo faltando: **para**.
- Sai: nome, bytes e SHA-256 de cada arquivo.

### 3.2 Versão major

- O roteiro lê **só** a linha de cabeçalho `-- Dumped from database version NN.x` do `schema.sql` (`grep -m1`, sem ler
  o resto).
- A imagem é `postgres:NN`, com o mesmo major. O plano da PROD-01 registra Postgres 17.
- Sem a linha, ou com major diferente do registrado, o roteiro **para** e pergunta ao Alfredo.

### 3.3 Postgres descartável

- Comando: `docker run -d --name ensaio-0312 --network none -e POSTGRES_PASSWORD=<aleatória, gerada na hora e não
  impressa> -v <backup>:/b:ro postgres:NN`. Sem `-p`.
- Volume de dados anônimo, apagado no fim com `docker rm -v`.
- Espera o `pg_isready`.

### 3.4 Restauração, nesta ordem, cada etapa com `ON_ERROR_STOP=1`

1. **`roles.sql`.** Roles sem senha. Uma role que já existe no Postgres puro (`postgres`) é o único erro previsto. Ele
   sai antes, por uma lista de omitidos **versionada e aprovada por PR**, como na seção 7.2 do plano, e não por "erro
   esperado".
2. Extensões que o schema exige (`extensions`, `pgcrypto`, `uuid-ossp`), como no `rodar-etapa4.sh`.
3. **`schema-supabase-internos.sql`** (se existir) e **`schema.sql`.**
4. **`data.sql`**, com `session_replication_role = replica`, como no `rodar-etapa4.sh`.
5. Qualquer erro aborta. Sai só a etapa e o `SQLSTATE`.

### 3.5 Contagens por tabela

- `count(*)` de **toda** tabela de `public` (e de `auth` e `supabase_migrations`, se vierem no backup), em ordem
  `collate "C"`.
- Sai: `schema.tabela|contagem`. Nenhuma coluna, nenhum valor.

### 3.6 Inventário do #95 sobre o restaurado

- `supabase/producao/inventario.sql` do **commit do #95** (o SHA-256 do arquivo vai para a evidência), rodado com
  `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s'`, igual à produção ao vivo.
- Sai: a saída do inventário, que só tem catálogo, contagens e hashes, e um **SHA-256 por seção**.
- Se o `#95` ainda não estiver na `main`, o arquivo é lido do commit auditado (`git show <commit>:...`), nunca de uma
  cópia editada.

### 3.7 Destruição

- `docker rm -f -v ensaio-0312`, e depois a conferência de que não sobrou container nem volume com o nome do ensaio
  (`docker ps -a`, `docker volume ls`).
- Roda pelo `trap EXIT`: também em erro e em Ctrl+C.

### 3.8 Evidência

Pasta **fora do repositório**, só com:
- o hash de cada arquivo do backup (3.1);
- a versão (3.2);
- as contagens (3.5);
- o inventário e os hashes por seção (3.6);
- o commit do roteiro e o do `inventario.sql`.

Vai para o cofre um **resumo** (contagens e hashes) e o veredito. **Nenhuma linha de dado.**

## 4. Critérios de parada

| Situação | O que acontece |
|---|---|
| Hash diferente ou arquivo faltando | Para antes de subir o container |
| Linha de versão ausente ou major diferente | Para antes de subir o container |
| Erro em qualquer etapa da restauração | Para, apaga tudo e registra a etapa e o `SQLSTATE` |
| Inventário falha | Para e apaga tudo; as contagens já obtidas ficam na evidência |
| Container ou volume sobrando depois do `trap` | Avisa e reprova o ensaio, até o Alfredo conferir |

## 5. Testes do roteiro (antes de rodar com o backup de verdade)

O roteiro é testado como os outros wrappers do banco: `docker` falso e Postgres descartável com um backup **sintético**,
sem dado real. Casos:
1. backup sintético certo: restaura, conta e apaga;
2. hash trocado: para antes do `docker run`;
3. `schema.sql` sem linha de versão, ou com major diferente: para;
4. `data.sql` que viola uma constraint: reprova, e a saída **não** contém o valor da linha (só o `SQLSTATE`);
5. depois de cada caso, nenhum container nem volume sobra;
6. a saída nunca contém um valor-canário posto no `data.sql` sintético.

## 6. Próximo passo

1. Revisão deste rascunho (ChatGPT, GOV-01).
2. PR com o roteiro e os testes da seção 5, **sem rodar** com o backup de verdade.
3. OK do Alfredo e a pasta do backup montada.
4. Ensaio de verdade e resumo no cofre.
