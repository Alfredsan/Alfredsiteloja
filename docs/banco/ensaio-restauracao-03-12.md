# Ensaio de restauração do backup de 03/12

> **Atualização de 10/12, ajustes do parecer do ChatGPT (head novo, NÃO auditado):**
> - **NÃO executar** até o ChatGPT liberar a execução **deste head** e o Alfredo **confirmar de novo no chat**. A
>   liberação de 10/12, manhã, vale para o head anterior (`a3d4a2f`), que não foi auditado.
> - **(1) Disco do host.** O volume do Docker e a cópia temporária ficam no disco da máquina, fora do container. O roteiro
>   passa a **exigir disco cifrado** (BitLocker ou criptografia de dispositivo) para os dois e **acesso restrito** à cópia
>   temporária, e documenta que o `trap` **não garante** a limpeza em encerramento forçado ou falha da máquina (seções
>   2 e 3.7). **Nesta máquina, em 10/12, a leitura de cifragem dá `BitLockerProtection = 0` para C: e D:**, ou seja,
>   sem cifragem confirmada: do jeito que está, o roteiro **para na etapa 0**.
> - **(2) Hash sem lista da época.** O hash calculado agora vale como **ensaio do pacote recebido**, não como validação da
>   integridade histórica (seção 3.0 e veredito).
> - **(3) Reconciliação segura por tabela** contra o export de 06/12 (seção 8). Compara as contagens e o hash das colunas
>   não pessoais, separa as diferenças esperadas das não explicadas e, em `admins`, só conta as linhas.
> - **Onde estão os arquivos de 03/12:** o Alfredo disse que estão em Documentos (C:), sem o caminho exato. Na hora de
>   executar:
>   - listar só nome e tamanho;
>   - pedir acesso só de leitura pelo fluxo de permissão do app;
>   - se houver mais de um conjunto `roles`/`schema`/`data`, **parar e perguntar**.
>
>   Há também uma cópia cifrada no pendrive (declarada) e algo no Google Drive (aberto ou cifrado, o Alfredo vai dizer).
> - **Pacote cifrado do ADR-066** (a chave Ed25519, não o banco): verificado pelo Alfredo pelo SHA-256 contra o registro
>   do KeePassXC (10/12). Item fechado.

> **Atualização de 10/12, manhã:**
> - **Liberado pelo Alfredo.** O roteiro existe e foi testado com backup **sintético** (seção 7). O ensaio de verdade
>   espera o Alfredo informar a pasta dos arquivos de 03/12.
> - **Correção do Alfredo: o dump de 03/12 é a ÚNICA cópia da produção.** O Supabase **não** gerencia backups da
>   produção: o plano é Free, sem backup da plataforma (ADR-066 do cofre). O dump só existe no disco local do Alfredo.
>   - **Risco:** perder esse disco perde a única cópia. Os arquivos têm dados reais, inclusive e-mails de admin.
>   - **Recomendação:** fazer uma cópia **cifrada** fora da máquina **antes** de subir qualquer coisa ao Drive (nunca os
>     `.sql` em claro), e conferir o hash do pacote baixado de volta.
> - **Versão major:** sai da linha `Dumped from database version` do próprio `schema.sql`, que foi gerado pela
>   produção. O inventário do #95 **nunca rodou na produção**, então não há leitura do `server_version` dela. O
>   inventário roda sobre o restaurado e registra a versão local (seção `09`).
>
> **Estado original (10/12, madrugada):** rascunho de roteiro, só documento; nada executado.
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
- **Disco do host cifrado e acesso restrito (10/12, parecer do ChatGPT).** O container não guarda nada "dentro de si":
  - o volume do Postgres fica no disco virtual do Docker Desktop (`%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`);
  - a cópia temporária fica no `%TEMP%` do usuário.

  Apagar um arquivo não apaga os blocos: o dado pode ficar no espaço livre do NTFS e do disco virtual até ser
  sobrescrito. Por isso, a etapa 0 do roteiro, **antes de copiar qualquer arquivo**:
  - exige `BitLockerProtection = 1` (cifragem ligada) no disco da cópia temporária e no disco dos dados do Docker;
  - exige que a cópia temporária não seja legível por outros usuários (`icacls`, sem `Todos`/`Everyone` nem `Usuários`);
  - recusa começar se houver **restos** de um ensaio anterior (container, volume ou pasta `ensaio-0312-*`), com saída 3.
- **Limite do `trap`:** ele cobre o fim normal, os erros, o Ctrl+C e o fechamento do terminal (`INT`, `TERM`, `HUP`).
  **Não cobre** `kill -9`, queda de energia, travamento do Windows ou do Docker Desktop. Nesses casos, sobram o
  container, o volume ou a cópia temporária, e o próximo ensaio recusa começar até alguém apagá-los à mão. O disco
  cifrado é o que protege o dado nesse intervalo.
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
   lista da época, o primeiro passo **gera** a lista e o Alfredo a registra no cofre. Nesse caso, o hash vale como
   **ensaio do pacote recebido** (prova que este pacote não muda daqui em diante), **não** como validação da integridade
   histórica: não prova que são os arquivos gerados em 03/12. O veredito diz isso em linha própria
   (`integridade histórica do backup: NÃO validada`).
4. **Disco cifrado** na máquina do ensaio (BitLocker ou criptografia de dispositivo, em Configurações > Privacidade e
   segurança). Sem isso, o roteiro para na etapa 0.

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
- Volume de dados nomeado (`ensaio-0312-<pid>-dados`), no disco do Docker Desktop, que precisa estar cifrado (seção 2);
  apagado no fim com `docker rm -v` e `docker volume rm`.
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
- Roda pelo `trap EXIT`: também em erro, Ctrl+C e fechamento do terminal. **Não** roda em `kill -9`, queda de energia ou
  travamento da máquina ou do Docker (seção 2); o próximo ensaio recusa começar com restos.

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
| Disco da cópia temporária ou do Docker sem cifragem confirmada; cópia temporária legível por outros | Para na etapa 0, antes de copiar qualquer arquivo |
| Restos de um ensaio anterior | Para na etapa 0, saída 3, com os nomes; apagar à mão e rodar de novo |
| Hash diferente ou arquivo faltando | Para antes de subir o container |
| Hash de um arquivo do export diferente da lista da pasta do export (ADR-062) | Para antes de subir o container |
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

1. Auditoria do ChatGPT (GOV-01) **deste head**, com liberação da execução.
2. **Disco cifrado** confirmado na máquina (hoje a leitura dá `BitLockerProtection = 0` em C: e D:).
3. O Alfredo **confirma de novo no chat**.
4. A pasta: listar nome e tamanho, pedir acesso só de leitura; mais de um conjunto, parar e perguntar.
5. Ensaio de verdade e resumo no cofre (só contagens e hashes).

## 7. Roteiro implementado (10/12, manhã)

**Arquivos:**
- `scripts/banco-local/ensaio-restauracao.sh <backup> <evidência> [<export de 06/12>]`;
- teste: `scripts/banco-local/testar-ensaio-restauracao.sh`.

**O que o roteiro faz, na ordem:**
1. Hash de cada arquivo:
   - procura na pasta uma lista da época (nome com `sha256`, `hashes` ou `checksum`) e confere com ela;
   - sem lista, avisa que os hashes valem "a partir de hoje".
2. Cópia para uma pasta temporária **fora do repositório**, conferida por hash.
3. Leitura do `inventario.sql` do commit do #95 (`git show`).
4. Versão pelo cabeçalho do dump.
5. `postgres:<major>` com `--network none`, **sem porta publicada**, volume nomeado e senha aleatória não impressa.
6. Restauração de `roles.sql`, extensões, `schema-supabase-internos.sql` (se existir), `schema.sql` e `data.sql` (com
   `session_replication_role = replica`):
   - cada etapa com `ON_ERROR_STOP`;
   - o erro sai só como `arquivo:linha:SQLSTATE` (`VERBOSITY=sqlstate`).
7. Contagens de toda tabela (`schema.tabela|linhas`).
8. (Movido para a etapa 7, seção 8: reconciliação com o export de 06/12.)
9. Inventário com `default_transaction_read_only=on`:
   - **só** o SHA-256 por seção e as linhas `nome|hash` e `nome|contagem` das seções 12 e 90 vão para a evidência;
   - a saída completa fica na cópia temporária, que é apagada.
10. `trap` apaga container, volume e cópia temporária e **confere** que sumiram. Se algo sobrar, a saída é 3.

**Etapa 0 (10/12):** disco cifrado, acesso restrito e nenhum resto de ensaio anterior, antes de qualquer cópia (seção 2).

**A pasta de evidência** é recusada dentro do repositório.

**Teste com backup sintético (18/18, 10/12):**
- montagem: roles do Supabase sem senha, migrations antigas, `seed.sql` e um e-mail-canário;
- certo:
  - restaura, conta e compara com um export sintético (com aspas e parênteses dentro de valores);
  - roda o inventário;
- hash trocado: para antes do container;
- sem linha de versão: para;
- constraint violada: para com `23505`, sem o valor;
- nada sobra depois de cada caso;
- o canário não aparece na saída nem na evidência;
- evidência dentro do repositório: recusada;
- reconciliação (seção 8), com um export sintético montado a partir do `seed.sql`:
  - `bairros` igual;
  - `categorias` com um título trocado, listado como esperado;
  - `produtos` NÃO explicado;
  - `cupons` com o `codigo` trocado por um canário: fica igual, porque o `codigo` está fora do hash, e o canário não
    aparece em lugar nenhum;
  - `admins` só com contagem;
- disco sem cifragem: para na etapa 0, sem copiar nada;
- restos de um ensaio anterior: para na etapa 0, com saída 3.

Nos testes, a conferência de cifragem é trocada por um *stub* (`ENSAIO_DISCO_CMD`). A rodada sai marcada como
**"ENSAIO DE TESTE"**, nunca como "ENSAIO APROVADO", e a troca fica registrada no veredito.

## 8. Reconciliação por tabela com o export de 06/12 (10/12, parecer do ChatGPT)

**Objetivo:** dizer, tabela por tabela, se o backup de 03/12 e o export de 06/12 (hashes conferidos no ADR-062) têm o
mesmo conteúdo, e separar as diferenças **esperadas** entre 03/12 e 06/12 das **não explicadas**, sem expor dado pessoal.

**Como (etapa 7 do roteiro, depois do inventário, para não entrar nele):**
1. Os `*_rows.sql` do export são conferidos contra o `hashes_sql_sha256.txt` da própria pasta. Diferença: para.
2. **Contagem** de todas as tabelas do export, por um contador que só conta tuplas (respeita aspas) e não imprime nada.
3. **Hash só das tabelas listadas** em `scripts/banco-local/ensaio-reconciliacao.conf`, que é versionado e muda por PR
   revisado:
   - o export é carregado num schema à parte (`exp0612`) do mesmo container descartável, com as mesmas colunas e tipos
     do backup;
   - para cada tabela sai o SHA-256 do conjunto de linhas (ordenado, `collate "C"`) e o SHA-256 de cada coluna, nos dois
     lados, **só das colunas não excluídas**;
   - excluídas do hash: `loja.endereco`, `telefone`, `whatsapp` e `instagram`; `cupons.codigo` (o código é segredo de
     negócio, SEG-02, e um hash de código curto pode ser adivinhado);
   - **`admins`: só contagem.** O arquivo nunca é carregado; dele sai só o número de linhas;
   - tabela fora da lista: só contagem.
4. **Diferenças esperadas** em `scripts/banco-local/ensaio-diferencas-esperadas.conf` (`tabela|item|motivo`, item =
   `linhas`, uma coluna, `estrutura` ou `*`). Hoje está **vazio**: só entra mudança com motivo registrado (ADR ou
   declaração do Alfredo), por PR revisado.

**Resultado por tabela** (`reconciliacao.txt`, na evidência):

| Resultado | Quando |
|---|---|
| `igual (contagem e hash)` | mesma contagem e mesmo hash das colunas não pessoais |
| `diferente, ESPERADA (motivo)` | tudo o que difere (linhas, colunas) está na lista de esperadas |
| `diferente, NÃO EXPLICADA: itens` | o que difere e não está na lista; dá o nome das colunas, nunca o valor |
| `só contagem (igual/diferente)` | tabela com dado pessoal ou fora da lista |
| `estrutura(SQLSTATE)` | o export tem coluna que o backup não tem (ou outro erro de carga), só com o código |
| `ausente no backup` | a tabela do export não existe no restaurado |

Ao fim sai o resumo `reconciliação: N iguais, N esperadas, N NÃO explicadas, N só contagem`. Diferença não explicada
**não reprova a restauração**; ela é explicada no relatório do ensaio, uma por uma, ou vira item da lista de esperadas
por PR.

**Vai para a evidência:** contagens, nomes de tabela e coluna, e hashes (`reconciliacao-hashes.txt`:
`tabela|coluna|hash backup|hash export`). **Não vai:** nenhuma linha, nenhum valor, nenhum código de cupom, nada de
`admins` além da contagem.

