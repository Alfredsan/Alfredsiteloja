# Ensaio de restauração do backup de 03/12

> **Quem executa (GOVERNANCE v3.2, seção 0, item 3(c)):** toda escrita e todo dump em banco remoto são executados **só pelo
> Alfredo**, em terminal próprio, sem agente na sessão, um OK por etapa. Onde este documento sugerir outra coisa, vale a
> GOVERNANCE.

> **Atualização de 11/12, ~09h (parecer do ChatGPT sobre `5ee08fb`, condições 2 a 5; NÃO executar):** a leitura do
> despejo ao vivo passou para um **passo elevado só de leitura**, separado (`ensaio-leitura-elevada.ps1`), e o roteiro
> roda **sem** elevação; os metadados das pastas trazem o `LastWriteTimeUtc` dos arquivos; relatório de **cobertura**;
> **preflight** depois de reiniciar; e o contador do `data-supabase-internos.sql` para em formato não suportado.
> Detalhes na seção 14.
>
> **Atualização de 11/12, ~06h30 (parecer do ChatGPT: `91cc524` NÃO liberado; decisão [B] do Alfredo; NÃO executar):**
> despejo AO VIVO do kernel conferido (e as pastas dele antes e depois, só nomes e tamanhos), container sem core dump,
> com raiz só leitura e sem swap, limite do `CODEOWNERS` registrado, contador do `data-supabase-internos.sql` (só nomes
> e contagens; NÃO rodado no arquivo real) e rótulo "restauração PARCIAL". Detalhes na seção 13.
>
> **Atualização de 11/12, manhã (parecer do ChatGPT: `a05fdde` NÃO liberado; NÃO executar):** despejo de memória do
> Windows conferido, aceite digitado removido (falha fechada), `CODEOWNERS` e número de trios fixado, e o roteiro lê o
> `MANIFEST.txt`. Detalhes na seção 12.
>
> **Atualização de 11/12 (parecer do ChatGPT: `e157a42` e variante `1ac653c` NÃO liberados; correção no mesmo head da
> variante, para uma auditoria só; NÃO executar):**
> - **Sintético reconhecido por hash, não por comentário** (seção 11). O marcador `-- ENSAIO-SINTETICO-SEM-DADO-REAL`
>   deixou de valer: qualquer um o acrescenta a um dump. Agora os *stubs* só valem se o trio de SHA-256 (`roles.sql`,
>   `schema.sql`, `data.sql`) estiver na lista fixa `scripts/banco-local/ensaio-sinteticos.sha256`, **lida do commit**
>   (`git show HEAD:`), não da cópia de trabalho. As fixtures são geradas pelo próprio teste, de forma determinística, e
>   conferidas contra a lista (caso 12). Dump com o comentário acrescentado e fixture alterada em 1 byte são recusados
>   (negativos). O rótulo "ENSAIO DE TESTE" continua, mas deixou de ser o freio.
> - **Paginação conferida** (variante em memória): nenhum arquivo de paginação em uso **neste boot**
>   (`Win32_PageFileUsage`), nenhum configurado e sem gerência automática. Em uso neste boot com a configuração já
>   desligada = o Windows ainda não reiniciou: para. O último boot vai para a evidência.
> - **Aceite do Alfredo (11/12), para o ensaio do backup de 03/12:** ele declarou ter removido o arquivo de paginação de
>   C:, desligado a hibernação (`powercfg -h off`), posto `swap=0` no `.wslconfig` e rodado `wsl --shutdown`, e **aceita
>   os riscos da remoção da paginação**. Notas: o arquivo de paginação só some depois de reiniciar o Windows; sem
>   paginação, o Windows não grava despejo de falha (e falta de memória vira encerramento de programas, não paginação).
> - **Leituras reais desta máquina, 11/12 (não a declaração):**
>   - paginação: **desligada** (nenhum arquivo em uso desde o boot de 11/12/2026 01:02, nenhum configurado, gerência
>     automática desligada, `PagingFiles` vazio, sem `C:\pagefile.sys`);
>   - hibernação: **desligada** (sem `C:\hiberfil.sys`, `HibernateEnabled` = 0);
>   - **swap do WSL: AINDA LIGADO**, `SwapTotal` = 4194304 kB lido de dentro de um container. Motivo: o arquivo foi
>     salvo como `.wslconfig.txt`, e o WSL só lê `.wslconfig` (sem extensão). O conteúdo está certo (`[wsl2]`,
>     `swap=0`). Falta renomear e rodar `wsl --shutdown` de novo. O roteiro pararia na etapa 3;
>   - B: **não estava montado**. O Alfredo vai recriar o volume em NTFS; depois do aviso dele, todas as leituras são
>     refeitas antes de qualquer execução.
> - **Cópia na nuvem** do zip cifrado do dump: **Google Drive** (OneDrive fica só como risco fechado; ADR-066).
> - **Testes: 49/49.**

> **Atualização de 10/12, noite (escolha A do Alfredo: variante em memória implementada; NÃO auditada; NÃO executar):**
> - **Variante em memória implementada** (`--memoria`, seção 10). Os bloqueios do `e157a42` continuam todos, no modo
>   normal e na variante.
> - **Onde estão os arquivos:** o Alfredo moveu os arquivos abertos do dump de 03/12 para um volume VeraCrypt, na
>   unidade B:, em `B:\chefe-paulista-2026-12-03`. O roteiro não guarda esse caminho; ele é passado na execução.
> - **Conferido nesta máquina em 10/12, noite, sem abrir a pasta do backup:**
>   - o Windows diz que B: é `\Device\VeraCryptVolumeB` (`QueryDosDevice`);
>   - **B: está em FAT32.** FAT32 não tem ACL, então a variante **para na etapa 0** até o volume ser recriado em NTFS. É
>     a falha fechada do `e157a42`, agora com uma mensagem própria;
>   - a **hibernação está ligada** (`C:\hiberfil.sys` existe), e o **swap do WSL** está no padrão (ligado), porque não há
>     `.wslconfig`. O Alfredo disse que vai desligar os dois.
> - **Repositório:** o Alfredo disse que atualizou "referências no projeto" para o caminho novo. O `git status` da `main`
>   estava limpo, e nenhum arquivo versionado cita `B:`. O único que cita a pasta de 03/12,
>   `docs/arquitetura/estado-atual.md`, ainda traz o caminho antigo, sem mudança desde 03/12. Ou seja, nada mudou no
>   repositório; se ele mudou referências, foi fora dele.
> - **Antes de executar, todas juntas:**
>   1. parecer do ChatGPT sobre o `e157a42` e sobre esta variante (head novo);
>   2. aceite por escrito do Alfredo, no chat, do resíduo do arquivo de paginação e dos despejos de memória em C:, só para
>      este ensaio;
>   3. hibernação e swap do WSL desligados (o roteiro confere os dois e para se não estiverem);
>   4. volume B: em NTFS (o roteiro confere);
>   5. novo OK do Alfredo.
>
>   Na execução, pedir acesso **só de leitura** à pasta do backup e **escrita só na pasta de evidência**, ambas em B:.

> **Atualização de 10/12, tarde (parecer do ChatGPT: #99 `799e385` NÃO liberado; correções no script e no roteiro):**
> - **Ainda NÃO executar.** As condições continuam as quatro de baixo, e o head novo precisa de nova auditoria.
> - **(1) Stub de disco só com backup sintético.** `ENSAIO_DISCO_CMD` (e `ENSAIO_ICACLS`) só valem se a 1ª linha de
>   `roles.sql`, `schema.sql` e `data.sql` for o marcador `-- ENSAIO-SINTETICO-SEM-DADO-REAL`. Com qualquer outro
>   backup, o roteiro recusa na etapa 0, antes de copiar qualquer arquivo. Com o backup sintético, a rodada sai sempre
>   como "ENSAIO DE TESTE", nunca "APROVADO".
>
>   Pôr o marcador no dump real muda o hash dele, que deixa de bater com o hash anotado no KeePass do Alfredo. E o
>   veredito sai "de teste" do mesmo jeito.
> - **(2) Local dos dados do Docker conferido pelo Docker.** `ENSAIO_DOCKER_DADOS` é recusada. O roteiro exige, e
>   confere pelo próprio Docker:
>   - Docker Desktop com WSL2 (`docker info`), sem `DOCKER_HOST`;
>   - disco no local padrão (`docker_data.vhdx`), sem local trocado nas configurações;
>   - esse disco cifrado.
>
>   Depois de subir, confere pelo `docker inspect` e pelo `show data_directory` que o PGDATA está no volume do ensaio.
>   Para a variante em memória, a conferência equivalente (PGDATA em `tmpfs`) fica só na especificação (seção 9.3).
> - **(3) ACL positiva, com falha fechada.** O roteiro aplica à cópia temporária **e à evidência** uma ACL só do usuário
>   atual, sem herança, e confere a lista: só pode haver a entrada do usuário. Para sem copiar nada se:
>   - o `icacls` estiver ausente ou falhar;
>   - a lista tiver outra entrada;
>   - a saída não der para conferir.
>
>   O teste com o `%TEMP%` desta máquina mostrou por que a checagem antiga, que só procurava `Todos`/`Usuários`, não
>   bastava: a pasta herdava `Modificar` para um grupo `CodexSandboxUsers` e para um SID sem nome.
> - **(4) Hash não é anonimização.** O hash de campo de baixa entropia (nome de bairro, taxa, preço) pode ser confirmado
>   por palpite. A evidência é **restrita** e não deve ser tratada como livre de informação inferível (seções 2 e 8, e
>   uma linha no veredito).
> - **Testes: 28/28**, com 9 casos negativos que provam que os contornos não funcionam (seção 7).
> - **Disco:** esta máquina não tem criptografia do dispositivo (provavelmente por ser Windows Home). O Alfredo ainda
>   decide entre:
>   - **(A)** volume VeraCrypt com a variante em memória, aceitando por escrito o resíduo da paginação, e com a
>     hibernação e o swap do WSL desligados;
>   - **(B)** adiar o ensaio para a fase de produção.
>
>   A variante continua **só especificação**.

> **Atualização de 10/12, tarde (respostas do Alfredo; nada novo implementado, o ensaio continua parado):**
> - **Pacote do dump de 03/12 (declarado pelo Alfredo):**
>   - cifrado com 7-Zip (zip AES-256), e a cópia aberta foi apagada;
>   - o SHA-256 do pacote cifrado é idêntico entre `C:\Projetos\backups-supabase\chefe-paulista-2026-12-03` e o
>     pendrive, e está anotado no KeePass dele (não repetido aqui);
>   - extração de teste feita, e a pasta temporária apagada.
> - **Limitação:** não existem hashes da época dos arquivos abertos (`roles`/`schema`/`data`). O roteiro calcula os hashes
>   na execução, e eles valem como ensaio do pacote recebido (seção 3.0).
> - **Schema `auth`:** quando o ensaio rodar, o relatório diz se o `data.sql` traz tabelas do schema `auth`, **só com
>   nomes e contagens**, sem valores. Serve para decidir se a senha do admin de produção deve ser trocada. O roteiro já
>   conta as tabelas de `auth` que vierem no backup (seção 3.5); não foi preciso mudar o script.
> - **Variante em memória (seção 9):** só com decisão do Alfredo por escrito. O roteiro continua exigindo disco cifrado,
>   ainda sem confirmação de criptografia do dispositivo.
> - **OneDrive:** risco aberto até o Alfredo conferir pelo navegador (arquivos e lixeira) se o dump esteve sincronizado em
>   claro.

> **Atualização de 10/12, manhã (respostas do Alfredo):**
> - **Condições para rodar o ensaio, todas juntas:**
>   1. parecer do ChatGPT sobre o head novo deste PR;
>   2. disco ou volume cifrado confirmado;
>   3. caminho exato da pasta informado pelo Alfredo;
>   4. novo OK dele no chat.
> - **Exigência de disco cifrado mantida.** O Alfredo vai tentar ligar a criptografia do dispositivo ou criar um volume
>   cifrado. A seção 9 avalia uma **variante só documentada**: PGDATA em memória (`tmpfs`), com o backup lido só leitura
>   de um volume cifrado montado, e os resíduos que ainda sobram. O roteiro **não** foi mudado para ela.
> - **Google Drive:** o dump que estava lá foi removido pelo Alfredo (declarado).
> - **Pendrive:** continua pendente o teste da cópia cifrada do dump:
>   - descriptografar;
>   - comparar o SHA-256 com o arquivo em Documentos;
>   - anotar o hash no cofre dele.
> - **Documentos está dentro do OneDrive.** Nesta máquina, a pasta Documentos do usuário aponta para
>   `OneDrive\Documentos` (`User Shell Folders`, lido em 10/12; nenhum arquivo foi listado nem aberto). Se o dump de 03/12
>   está ali, ele pode estar sincronizado em claro com a nuvem do OneDrive. **A conferir pelo Alfredo.**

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
  - confere **pelo próprio Docker** onde ficam os dados (seção 7, "Etapa 0"); nenhuma variável escolhe esse local;
  - aplica à cópia temporária e à evidência uma ACL **só do usuário atual**, sem herança, e confere que a lista tem só
    essa entrada. `icacls` ausente, que falha, ou saída que não dá para conferir: **para** (falha fechada);
  - recusa começar se houver **restos** de um ensaio anterior (container, volume ou pasta `ensaio-0312-*`), com saída 3.
- **Hash não é anonimização (10/12, tarde).** Os hashes da reconciliação (seção 8) e do inventário servem para comparar,
  não para esconder. Num campo de baixa entropia, como nome de bairro, taxa ou preço, dá para confirmar um palpite
  recalculando o hash. A evidência é **restrita**: fica na pasta com ACL só do usuário, e vai para o cofre só o resumo.
  Não deve ser tratada como livre de informação inferível.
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
| Disco da cópia temporária ou do Docker sem cifragem confirmada | Para na etapa 0, antes de copiar qualquer arquivo |
| Docker que não é o Docker Desktop com WSL2, `DOCKER_HOST` definido, disco do Docker fora do local padrão, ou `ENSAIO_DOCKER_DADOS` definida | Para na etapa 0 |
| `ENSAIO_DISCO_CMD` ou `ENSAIO_ICACLS` com backup que não é o sintético | Para na etapa 0 |
| ACL da cópia temporária ou da evidência não aplicada, com outra entrada, ou impossível de conferir (`icacls` ausente ou com falha) | Para na etapa 0 (falha fechada) |
| PGDATA fora do volume do ensaio (`docker inspect`, `show data_directory`) | Para e apaga tudo |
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
2. **Disco ou volume cifrado** confirmado na máquina (hoje a leitura dá `BitLockerProtection = 0` em C: e D:). Se for a
   variante da seção 9, o roteiro precisa de mudança antes, com nova auditoria.
3. O Alfredo informa o **caminho exato** da pasta.
4. O Alfredo **confirma de novo no chat**.
5. A pasta: listar nome e tamanho, pedir acesso só de leitura; mais de um conjunto, parar e perguntar.
6. Ensaio de verdade e resumo no cofre (só contagens e hashes). O resumo diz também se o `data.sql` traz tabelas do
   schema `auth`, com nomes e contagens, sem valores (pedido do Alfredo em 10/12, à tarde).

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

**Etapa 0 depois do parecer de 10/12, tarde:**
- **Modo de teste:** o backup sintético tem o marcador na 1ª linha dos três arquivos. Só com ele valem os *stubs*
  `ENSAIO_DISCO_CMD` (que recebe o caminho Windows) e `ENSAIO_ICACLS`.
- **Dados do Docker:**
  - `docker info` precisa dizer `docker-desktop`, `Docker Desktop` e kernel WSL2, sem `DOCKER_HOST`;
  - o `settings-store.json` do Docker Desktop não pode ter `CustomWslDistroDir`. O roteiro só procura o nome da
    chave, sem ler nem mostrar valores;
  - o disco é `%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`, e o roteiro confere a cifragem dele.
- **ACL:**
  - `icacls /inheritance:r /grant:r DOMÍNIO\usuário:(OI)(CI)F`, com o `icacls` do `System32`;
  - a releitura só pode listar esse usuário. O usuário vem do `whoami` do Windows, porque o do Git Bash não traz o
    domínio.

**Teste com backup sintético (28/28, 10/12, tarde):**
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
- restos de um ensaio anterior: para na etapa 0, com saída 3;
- no caso certo, a evidência fica com ACL só do usuário (conferida por fora, pelo próprio teste). O local do Docker
  sai do Docker, o PGDATA está no volume, e o veredito traz o aviso de baixa entropia;
- **negativos (os contornos não funcionam)**, todos parando na etapa 0, sem copiar nada e sem sobra:
  - `ENSAIO_DISCO_CMD` que devolve 1, com backup sem o marcador;
  - `ENSAIO_DISCO_CMD` com o marcador só no `data.sql`;
  - `ENSAIO_ICACLS` com backup sem o marcador;
  - `ENSAIO_DOCKER_DADOS` definida;
  - disco dos dados do Docker sem cifragem, com o da cópia temporária cifrado;
  - `icacls` ausente;
  - `icacls` que falha;
  - ACL com outra entrada (`Todos`);
  - saída do `icacls` que não dá para conferir.

Nos testes, a conferência de cifragem é trocada por um *stub* (`ENSAIO_DISCO_CMD`), **só com o backup sintético**. A
rodada sai marcada como **"ENSAIO DE TESTE"**, nunca como "ENSAIO APROVADO".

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
`tabela|coluna|hash backup|hash export`). **Hash não é anonimização (seção 2):** coluna de baixa entropia (nome de
bairro, taxa, preço) pode ser confirmada por palpite. A evidência fica restrita (ACL só do usuário) e não deve ser
tratada como livre de informação inferível. **Não vai:** nenhuma linha, nenhum valor, nenhum código de cupom, nada de
`admins` além da contagem.

## 9. Variante documentada: PGDATA em memória e backup num volume cifrado (10/12, só avaliação)

**Estado (10/12, noite):** escolhida pelo Alfredo (opção A) e **implementada** na seção 10. Não executada. Esta seção
fica como a avaliação que levou à escolha.

### 9.1 Como seria

- **PGDATA em memória.** O container sobe com `--tmpfs /var/lib/postgresql/data:rw,size=<limite>,mode=0700` em vez do
  volume com nome. Os dados restaurados ficam na memória da máquina virtual do WSL2, que o Docker Desktop usa, e não no
  `docker_data.vhdx`. Somem quando o container para.
- **Backup só leitura de um volume cifrado montado.** Os arquivos de 03/12 ficam num volume cifrado, por exemplo:
  - um container do VeraCrypt;
  - um pendrive com BitLocker To Go.

  O volume é montado como unidade, e a pasta vai para o container com `:ro`.
- **Sem cópia em disco sem cifra.** Hoje o roteiro copia os arquivos para a pasta temporária (`ENSAIO_TMP`). Na
  variante, essa pasta também fica no volume cifrado, junto com:
  - as tabelas do export de 06/12 reescritas para a reconciliação;
  - a evidência.
- **Log do container desligado** (`--log-driver none`). Hoje o log do Postgres vai para um arquivo dentro do
  `docker_data.vhdx`, e uma mensagem de erro pode citar um valor de linha (`Key (id)=(...)`).

### 9.2 Resíduos que ainda sobrariam

| Resíduo | Por quê | Como reduzir | Sobra mesmo assim? |
|---|---|---|---|
| Swap do WSL2 (`swap.vhdx`, no `%TEMP%` do usuário, em C:) | O `tmpfs` vive na memória da máquina virtual, e ela pode mandar páginas para o swap. Nesta máquina não há `.wslconfig`, então vale o padrão: swap ligado | `.wslconfig` com `swap=0` e `wsl --shutdown` antes do ensaio (mexe na configuração da máquina: decisão do Alfredo) | Não, com `swap=0` |
| Arquivo de paginação do Windows (`pagefile.sys`, em C:) | A memória da máquina virtual é memória do Windows, que pode paginá-la para o disco | Mais RAM livre durante o ensaio; limpeza na hora de desligar (`ClearPageFileAtShutdown`, pede administrador) | **Sim, enquanto a máquina estiver ligada.** C: e D: não têm cifragem, e o Windows não deixa pôr o arquivo de paginação num volume do VeraCrypt |
| Hibernação (`hiberfil.sys`, em C:) | Hibernar grava a RAM inteira no disco. Nesta máquina, Hibernar e Inicialização Rápida estão disponíveis (`powercfg /a`, 10/12) | Não hibernar nem suspender durante o ensaio; `powercfg /h off` desliga as duas (pede administrador) | Não, com a hibernação desligada |
| Despejo de memória de falha (`MEMORY.DMP`, despejos do Docker e do WSL) | Uma tela azul ou o travamento de um processo pode gravar a memória no disco | Não há controle prático no ensaio | **Sim, se houver falha** |
| Índice de busca do Windows (`Windows.edb`, em C:) | Se o volume cifrado for indexado, pedaços do texto dos `.sql` vão para o índice | Tirar o volume da indexação antes de copiar os arquivos | Não, sem indexação |
| Arquivo do volume cifrado dentro do OneDrive | Se o container do VeraCrypt ficar numa pasta sincronizada, vai para a nuvem (cifrado, mas fora da máquina) | Pôr o arquivo do volume fora do OneDrive | Não |

### 9.3 Avaliação

- A variante **tira o dado restaurado do `docker_data.vhdx`**, que é o maior resíduo de hoje.
- Mas **não chega ao mesmo nível do disco cifrado.** O arquivo de paginação e os despejos de falha ficam em C:, sem
  cifra, e nenhum dos dois é controlável dentro do ensaio.
- **Recomendação: ligar a criptografia do dispositivo** em C:, se o hardware aceitar; no Windows 11 Home ela fica em
  Configurações > Privacidade e segurança. Com C: cifrado, swap, paginação, hibernação e despejos ficam todos cifrados.
- A variante só faz sentido se a criptografia do dispositivo não estiver disponível, e com o resíduo da paginação
  **aceito por escrito** pelo Alfredo.
- **Estado (10/12, tarde):** esta máquina não tem criptografia do dispositivo. O Alfredo decide entre (A) VeraCrypt com
  esta variante e (B) adiar o ensaio para a fase de produção. Até a decisão **por escrito**, a variante é só
  especificação.
- Se ela for escolhida, o roteiro muda antes do ensaio, numa alteração própria com testes (negativos incluídos) e nova
  auditoria do ChatGPT:
  - etapa 0 aceitando o volume cifrado só depois de conferi-lo: montado, do VeraCrypt ou do BitLocker To Go, nunca
    "por palavra";
  - `--tmpfs` no lugar do volume, com a conferência **pelo Docker** de que o PGDATA é `tmpfs`:
    - `docker inspect` com o destino em `.HostConfig.Tmpfs`;
    - o tipo `tmpfs` do ponto de montagem visto de dentro do container;
    - `show data_directory` sob ele;
  - `--log-driver none`;
  - conferência de `swap=0` e da hibernação desligada.

## 10. Variante em memória implementada (10/12, noite; NÃO auditada; NÃO executar)

Escolha A do Alfredo. Uso, com o volume B: montado **antes** de iniciar o Docker:

```bash
ENSAIO_TMP=B:/ensaio-tmp scripts/banco-local/ensaio-restauracao.sh --memoria \
  B:/chefe-paulista-2026-12-03 B:/ensaio-evidencia [<pasta do export de 06/12>]
```

### 10.1 O que a etapa 0 confere (antes de copiar qualquer arquivo)

- Os bloqueios do `e157a42` continuam iguais nos dois modos:
  - os *stubs* só valem com o backup sintético;
  - `ENSAIO_DOCKER_DADOS` é recusada;
  - Docker Desktop com WSL2, sem `DOCKER_HOST`;
  - ACL só do usuário, aplicada e conferida, com falha fechada;
  - restos de um ensaio anterior param o ensaio.
- **Mesmo volume para tudo:** backup, cópia temporária (`ENSAIO_TMP`, obrigatória na variante) e evidência ficam na
  mesma unidade. Se não ficarem, o roteiro para.
- **Volume do VeraCrypt, conferido pelo Windows:** o `QueryDosDevice` da unidade precisa responder
  `\Device\VeraCryptVolume<letra>`.
  - Outro dispositivo: para.
  - Se não der para saber, o roteiro pede no terminal um aceite digitado
    (`ACEITO: B: é o volume cifrado do VeraCrypt do ensaio`) e o grava na evidência. Sem terminal, para.
  - **Nenhuma variável de ambiente substitui o aceite** (teste negativo).
- **NTFS:** um volume FAT ou exFAT para o ensaio, porque não tem ACL. Esta conferência só é pulada com o backup
  sintético dos testes, que fica em C:.
- **Hibernação desligada:** se o `hiberfil.sys` existir em C:, ou se o registro disser que a hibernação está ligada, o
  roteiro para.
- **O disco cifrado do Docker** (`docker_data.vhdx`) deixa de ser exigido nesta variante, porque o dado restaurado não vai
  para ele.

### 10.2 O que a etapa 3 confere (antes de restaurar, sem dado nenhum no banco)

- **PGDATA em tmpfs**, montado no lugar do volume que a imagem declara (`docker image inspect`), com o PGDATA na raiz do
  tmpfs. Conferido assim:
  - `.HostConfig.Tmpfs` no `docker inspect`;
  - **nenhum** volume em `.Mounts`;
  - `stat -f` = `tmpfs` de dentro do container;
  - `show data_directory` sob o tmpfs.
- **Log do container desligado** (`--log-driver none`), conferido pelo `docker inspect`. A espera pelo Postgres deixou
  de ler o log: o roteiro espera o `listen_addresses` = `*`, que só o servidor definitivo tem. Isso vale nos dois modos.
- **Swap do WSL zerado:** `SwapTotal` = 0 no `/proc/meminfo` da máquina virtual, lido de dentro do container. Se não for
  zero, para e pede `swap=0` no `.wslconfig`, `wsl --shutdown` e Docker de novo.
- **O container vê a cópia em B::** o hash de cada arquivo, lido de dentro do container, precisa bater com o da cópia. O
  WSL só enxerga unidades montadas antes de o Docker iniciar.

### 10.3 O que a variante não resolve

- ~~O arquivo de paginação e um eventual despejo de memória de falha ficam em C:, sem cifra.~~ **11/12:** a paginação
  passou a ser conferida desligada neste boot (seção 11), e sem paginação o Windows não grava despejo de falha. Aceite
  do Alfredo (11/12) dos riscos da remoção, só para este ensaio.
- A leitura do export de 06/12 continua no lugar onde ele estiver. A cópia reescrita dele vai para a cópia temporária,
  em B:.

### 10.4 Testes (caso 11 de `testar-ensaio-restauracao.sh`)

Tudo com o backup sintético. Os *stubs* de volume, hibernação e swap só valem com ele.

- **Positivo:** restaura com o PGDATA num tmpfs **de verdade**, sem volume e com o log desligado (conferidos pelo Docker),
  sem vazar o canário, e não sobra nada.
- **Negativos (o ensaio para, e nada é criado fora do volume):**
  - `ENSAIO_VOLUME_CMD`, `ENSAIO_HIBERNACAO_CMD` ou `ENSAIO_SWAP_CMD` com backup sem o marcador;
  - volume que não é do VeraCrypt;
  - volume que não dá para conferir, sem terminal, mesmo com variáveis inventadas de "aceite" definidas;
  - evidência ou cópia temporária fora do volume do backup;
  - `ENSAIO_TMP` ausente;
  - hibernação ligada;
  - swap ligado (para na etapa 3, antes de restaurar);
  - `ENSAIO_DOCKER_DADOS` e `icacls` que falha também param na variante.
- **Sem teste automático:** o B: em FAT32 (a ACL falha fechada, já testada) e a unidade que o container não enxerga (o
  hash na etapa 3 cobre esse caso; simulá-lo exigiria desmontar uma unidade com o Docker ligado).

## 11. Sintético por hash e paginação conferida (11/12, parecer do ChatGPT; NÃO auditado; NÃO executar)

### 11.1 Por que o marcador caiu

O `sintetico()` do `e157a42` confiava na 1ª linha dos três arquivos (`-- ENSAIO-SINTETICO-SEM-DADO-REAL`). Um
comentário é editável: acrescentado a um dump real, ele liberava os *stubs* de disco, ACL, volume, hibernação e swap. O
rótulo "ENSAIO DE TESTE" no fim era o único freio.

### 11.2 Como ficou

- **Lista fixa e versionada:** `scripts/banco-local/ensaio-sinteticos.sha256`, uma linha por fixture:
  `<sha roles.sql> <sha schema.sql> <sha data.sql> <nome>`. Hoje são 4: `base`, `caso2-hash-trocado`,
  `caso3-sem-versao` e `caso4-constraint`.
- **O roteiro lê a lista do commit** (`git show HEAD:…`), não da cópia de trabalho: mudar a lista sem commit não libera
  nada. Mudar a lista com commit fica no histórico e passa pela revisão do PR.
- **O trio precisa bater inteiro** com uma linha da lista. Com o 4º arquivo (`schema-supabase-internos.sql`) na pasta, o
  backup não é sintético (as fixtures não o têm).
- **Depois da cópia** (etapa 1), o trio da cópia temporária é conferido de novo com o da lista: se o arquivo mudar entre
  a etapa 0 e a cópia, para.
- **Fixtures determinísticas:** geradas pelo `testar-ensaio-restauracao.sh` a partir de `supabase/seed.sql` e de três
  migrations, com o fim de linha normalizado (o checkout do Windows traz CRLF), sem data, caminho ou nada da máquina.
  `testar-ensaio-restauracao.sh --hashes` imprime a lista (sem Docker); duas rodadas deram o mesmo resultado byte a byte.
  Se o seed ou as migrations mudarem, o caso 12 reprova até a lista ser revisada e commitada.

### 11.3 Paginação (variante em memória)

- `Win32_PageFileUsage` vazio: nenhum arquivo de paginação **em uso neste boot**. É isso que prova o reinício: o
  arquivo só sai de uso depois de reiniciar.
- `Win32_PageFileSetting` vazio, `AutomaticManagedPagefile` = falso e `PagingFiles` vazio no registro: nada volta no
  próximo boot.
- Qualquer outra resposta, ou nenhuma resposta (sem `powershell.exe`, erro de CIM): para na etapa 0 (falha fechada).
- O último boot é gravado em `variante-memoria.txt` e no veredito.
- *Stub* de teste: `ENSAIO_PAGINACAO_CMD`, só com backup da lista fixa.

### 11.4 Testes: 49/49

- **Caso 12:** as 4 fixtures geradas batem com a lista do commit, e a lista não tem mudança local.
- **Negativos novos** (param na etapa 0, sem copiar nada e sem sobra):
  - dump fora da lista com `ENSAIO_DISCO_CMD`;
  - **dump com o antigo comentário de marcador acrescentado** nos três arquivos;
  - **fixture `base` alterada em 1 byte** (o teste confere que a diferença é de exatamente 1 byte);
  - `ENSAIO_ICACLS` com backup fora da lista;
  - na variante: os stubs com o comentário acrescentado, `ENSAIO_PAGINACAO_CMD` fora da lista e paginação "desligada
    na configuração mas ainda em uso" (Windows sem reiniciar).
- Os negativos que já existiam continuam (seções 7 e 10.4), agora com "backup fora da lista fixa" no lugar de "backup
  sem o marcador".
- **Sem teste automático:** a lista mudada na cópia de trabalho (o caso 12 só confere que não há mudança local; o
  roteiro lê do commit).

## 12. Despejo de memória, falha fechada no VeraCrypt, CODEOWNERS e MANIFEST.txt (11/12, manhã; NÃO auditado; NÃO executar)

Parecer do ChatGPT sobre `a05fdde`: não liberado. Correções, todas com teste (`testar-ensaio-restauracao.sh`: **64/64**):

1. **Despejo de memória do Windows (variante em memória).** O roteiro lê `HKLM\SYSTEM\CurrentControlSet\Control\CrashControl`
   (`CrashDumpEnabled`, `DedicatedDumpFile`, `DumpFile`, `MinidumpDir`) e a chave `LocalDumps` do Windows Error Reporting
   (também a visão de 32 bits, `WOW6432Node`). Só segue com `CrashDumpEnabled = 0` ("(Nenhum)"), sem `DedicatedDumpFile` e
   sem `LocalDumps`. Qualquer destino configurado é recusado, **mesmo no VeraCrypt** (o volume não está montado no boot).
   Leitura que falha = para. `DumpFile` e `MinidumpDir` vão para a evidência (não decidem nada, porque só valem com o
   despejo ligado). Negativos: despejo ligado, arquivo dedicado, `LocalDumps`, leitura impossível; e a injeção
   (`ENSAIO_DESPEJO_CMD`) recusada com dump fora da lista, com o antigo marcador e com a fixture alterada em 1 byte
   (a mesma semente das fixtures, sem contorno novo).
2. **Sem aceite digitado.** Se não der para saber se o volume é do VeraCrypt, o roteiro **para** (falha fechada), sem
   perguntar nada. Teste: com o aceite antigo no stdin, sai com erro e nenhuma pergunta aparece; e o roteiro não tem
   mais nenhum `read` de confirmação.
3. **`.github/CODEOWNERS`** cobre a lista de hashes, o gerador das fixtures (o teste), o roteiro e o próprio
   `CODEOWNERS`. O teste fixa **4 trios** (`QTD_SINT=4`) e confere as entradas do `CODEOWNERS`. **Efeito no merge:** sem
   proteção de branch com "Require review from Code Owners", o `CODEOWNERS` só **pede** a revisão; como os PRs são abertos
   na conta do próprio dono, o GitHub nem pede (o autor não revisa o próprio PR), e o merge do Alfredo não muda. A
   proteção **não** foi ligada: ligá-la com o único dono sendo o autor travaria o merge dos PRs que tocam esses arquivos
   (ele não pode aprovar o próprio PR), a não ser que ele use o "bypass" de administrador.
4. **`MANIFEST.txt`** (o do backup de 03/12, aberto com o OK do Alfredo; só texto e hashes): cabeçalho, ordem de
   restauração e uma seção `SHA-256:` no formato do `sha256sum` (`<hash> *<arquivo>`), com os 5 arquivos `.sql`. O
   roteiro procurava só arquivos com `sha256`, `hashes` ou `checksum` no nome, então o manifesto ficava de fora
   (integridade "NÃO validada"). Agora, sem lista pelo nome, o roteiro usa o `MANIFEST.txt` se ele tiver linhas de hash,
   e só essas linhas contam (o texto, que cita os nomes dos arquivos, não). O arquivo não foi renomeado nem reescrito.
   Com o backup real, a integridade sai "validada pela lista da época" **se** os hashes baterem; o roteiro confere
   `roles.sql`, `schema-supabase-internos.sql`, `schema.sql` e `data.sql`. O `data-supabase-internos.sql`, que está no
   manifesto e na ordem de restauração dele, **não é restaurado nem conferido** pelo roteiro (decisão a registrar).
   **Os hashes dos arquivos reais não foram calculados** (seria ler `data.sql`). Rodar o ensaio assim é decisão do
   ChatGPT e do Alfredo.

## 13. Despejo ao vivo, controles do container, CODEOWNERS e data-supabase-internos.sql (11/12, ~06h30; NÃO auditado; NÃO executar)

Parecer do ChatGPT sobre o `91cc524` (NÃO liberado) e decisão [B] do Alfredo. **O ensaio e o inventário de produção
continuam sem execução**; nada aqui rodou com o backup real.

### 13.1 Despejo AO VIVO do kernel (variante em memória, etapa 0)

- **Fonte:** Microsoft Learn, "WER Settings" (Win32, atualizada em 15/04/2025), seções `FullLiveKernelReports` e
  `LiveKernelReports`, sob `HKLM\SYSTEM\CurrentControlSet\Control\CrashControl` (Windows 10 1703 e depois):
  - `FullLiveReportsMax` (REG_DWORD): "The maximum number of full live dumps that may be on disk at any given time. The
    default is 1. On Windows 10 1803, Windows Server 2019, and later, setting this value to zero (0) will disable the
    live dump feature.";
  - `LiveKernelReportsPath` (REG_SZ): pasta desviada; "The default location is %systemroot%\LiveKernelReports".
  - E "Generate Live Kernel Dumps Using Task Manager" (atualizada em 07/11/2025): o Gerenciador de Tarefas cria, como
    administrador, despejo ao vivo do kernel (inclusive com páginas do hipervisor e de usuário), salvo por padrão em
    `%LocalAppData%\Microsoft\Windows\TaskManager\LiveKernelDumps`. A página **não** diz se o `FullLiveReportsMax`
    vale para esses, nem traz um jeito de desligá-los.
- **O que o roteiro exige:** `FullLiveReportsMax = 0` (REG_DWORD), `LiveKernelReportsPath` não definido e build
  >= 17134 (1803). Sem a chave, o padrão é 1 (ligado) e o roteiro **para**. Não deu para ler = para.
- **Controle documentado (para o Alfredo, como administrador, antes do ensaio):** criar
  `HKLM\SYSTEM\CurrentControlSet\Control\CrashControl\FullLiveKernelReports` com `FullLiveReportsMax` = 0 (REG_DWORD), sem
  `LiveKernelReportsPath`, e **não** usar "Criar arquivo de despejo de memória do kernel ao vivo" do Gerenciador de
  Tarefas durante o ensaio (procedimento: não há chave documentada que o desligue).
- **Antes e depois (só metadados):** na etapa 0 e de novo na limpeza, o roteiro lista **nomes e tamanhos** de
  `%SystemRoot%\LiveKernelReports` e da `LiveKernelDumps` do Gerenciador de Tarefas (`despejo-vivo-antes.txt` e
  `-depois.txt` na evidência). Não deu para ler (antes ou depois) = para; qualquer mudança = saída 3.
- **Nesta máquina (leitura de 11/12, só metadados, sem administrador):** a chave `FullLiveKernelReports` **não existe**
  (padrão 1: despejo ao vivo **ligado**); `LiveKernelReports` existe só com `DeleteLiveMiniDumps = 0`, sem
  `LiveKernelReportsPath`; a pasta `C:\Windows\LiveKernelReports` **não é legível** sem administrador
  (`UnauthorizedAccessException`); a `LiveKernelDumps` do Gerenciador de Tarefas não existe; build 26300. **Hoje o
  roteiro pararia na etapa 0** (como pedido). Para o ensaio: chave criada pelo Alfredo e o roteiro rodado num terminal
  de administrador (ou parar).

### 13.2 Container (variante em memória, etapa 3, antes de restaurar)

- `--ulimit core=0`, conferido pelo `docker inspect` (`core=0:0`) e por `/proc/1/limits` dentro do container. O
  `core_pattern` da máquina virtual precisa ser arquivo (hoje `core`), não pipe: com pipe, o kernel ignora o limite.
- `--read-only`: raiz do container só leitura, conferida pelo `docker inspect` (`ReadonlyRootfs`) e por uma escrita na
  raiz, que tem de falhar. Escrevem só os tmpfs: PGDATA, `/var/run/postgresql` (16 MB) e `/tmp` (64 MB). Assim a camada
  gravável do container (no `docker_data.vhdx`) não recebe dado.
- `--memory-swap` igual a `--memory` (padrão 3 GB, `ENSAIO_MEMORIA_TAM`): sem swap do container, conferido pelo
  `docker inspect`. O swap do WSL continua conferido (SwapTotal 0).
- **Negativos** (só com a fixture, por `ENSAIO_SEM_CONTROLE=core|ro|swap`, que sobe o container sem aquele controle):
  cada um para na etapa 3, antes de restaurar. A variável com backup fora da lista é recusada na etapa 0.

### 13.3 CODEOWNERS: controle de procedimento (registrado também no ADR-066)

Aceito pelo ChatGPT como **controle de procedimento**, com os itens do parecer:
- **(a)** cada revisão confere o **commit** e os **hashes concretos** da lista (`ensaio-sinteticos.sha256` e
  `data-internos-sinteticos.sha256`) contra as fixtures geradas pelo teste (`--hashes`);
- **(b)** o `CODEOWNERS` **não protege** contra uma alteração combinada da lista e do gerador das fixtures no mesmo PR:
  quem muda os dois faz o teste passar. Só a revisão humana do diff pega isso;
- **(c)** sem proteção de branch com "Require review from Code Owners", ele só **pede** revisão; o PR é aberto na conta
  do próprio dono, e o merge continua sendo do Alfredo.

### 13.4 data-supabase-internos.sql (decisão [B] do Alfredo)

- O ensaio **não restaura** esse arquivo. Todo relatório diz **"restauração PARCIAL: não cobre
  data-supabase-internos.sql"** (no `veredito.txt` e na linha final, nas duas variantes; caso 14 dos testes).
- `scripts/banco-local/contar-data-internos.py`: lê o arquivo **só em leitura** (`rb`, em fluxo), não copia nem grava
  nada, e imprime **apenas** `schema.tabela|linhas` e uma linha de total. Conta as tuplas dos `INSERT ... VALUES` e as
  linhas dos `COPY ... FROM stdin`; ignora `SET`, `setval` e as linhas `\restrict`/`\connect` sem imprimir nada delas.
  Falha fechada (saída 3, sem contagem) com aspas abertas, `COPY` sem `\.`, `INSERT` sem `VALUES` ou texto que não é
  UTF-8. Sem `--real`, só aceita a fixture cujo SHA-256 está em `scripts/banco-local/data-internos-sinteticos.sha256`
  (do commit).
- Testes (`scripts/banco-local/testar-contar-data-internos.sh`, sem Docker): fixture sintética determinística protegida
  pela lista; saída exata; **negativo**: nenhum canário (e-mails, tokens, códigos, o valor do `setval`, o `\restrict`) na
  saída nem no erro, e toda linha é nome|número; só leitura (hash e data da fixture iguais, nenhuma pasta ganha arquivo,
  o código não escreve nem usa rede); fora da lista sem `--real` é recusado; quatro casos de falha fechada; `CODEOWNERS`.
- **NÃO foi rodado no arquivo real.** Espera o parecer do ChatGPT e um novo OK do Alfredo.

### 13.5 Antes do ensaio (registrado)

1. Reiniciar o Windows (a paginação só sai de uso depois de reiniciar).
2. Montar o volume B: (VeraCrypt, NTFS) **antes** de iniciar o Docker Desktop (o WSL só enxerga unidades montadas antes).
3. Reler tudo: este documento, o roteiro e os testes no head liberado, e as leituras da máquina (hibernação, paginação,
   despejo, despejo ao vivo, swap do WSL).

### 13.6 Testes

- `testar-ensaio-restauracao.sh`: **80/80** (eram 64), com o caso 14 (rótulo PARCIAL) e os novos do caso 11 (despejo ao
  vivo ligado, desviado e ilegível; pastas ilegíveis antes e depois e mudadas durante; container sem core, sem
  `--read-only` e com swap; e as injeções novas recusadas fora da fixture).
- `testar-contar-data-internos.sh`: **18/18** (sem Docker). Prova de mutação: um "contador" que imprime uma linha do arquivo reprova os casos 3 e 4.

## 14. Passo elevado só de leitura, cobertura, preflight e formato do contador (11/12, ~09h; NÃO auditado; NÃO executar)

Condições 2 a 5 do parecer do ChatGPT sobre `5ee08fb`, mais o pedido sobre o contador. Nada foi executado no backup real
nem no `data-supabase-internos.sql`.

### 14.1 Passo elevado SÓ de leitura (condição 2)

- **Script novo:** `scripts/banco-local/ensaio-leitura-elevada.ps1`. O Alfredo roda num PowerShell de **administrador**,
  antes e depois do ensaio. Ele lê só:
  - `FullLiveReportsMax`, com o tipo, e a **data da última escrita** da chave `FullLiveKernelReports` (`RegQueryInfoKey`);
  - `LiveKernelReportsPath`, o build, a hora do último boot e o usuário;
  - **só metadados** de `%SystemRoot%\LiveKernelReports` e de `%LOCALAPPDATA%\Microsoft\Windows\TaskManager\LiveKernelDumps`.
- **O que ele grava:** só o arquivo `-Saida`, que não pode existir. Não muda registro, não apaga, não cria pasta, não chama o
  Docker. Para ler a data da chave, compila um auxiliar pequeno (`Add-Type`) na pasta temporária do usuário, como todo
  `Add-Type`.
- **Falha fechada:** sem administrador, sai com 2; com qualquer erro de leitura, sai com 3 sem gravar nada.
- **O resto roda sem elevação:**
  - o `ensaio-restauracao.sh` **recusa** rodar elevado;
  - na variante em memória, exige `ENSAIO_ELEVADA`, a pasta no volume do backup com o `antes.txt`;
  - no fim, mostra o comando do `depois` e **espera** o arquivo (`ENSAIO_ESPERA_DEPOIS`, padrão 30 minutos). Sem o
    arquivo, o ensaio é reprovado (saída 3).
- **O roteiro confere, no `antes`:**
  - leitura feita como administrador, pelo mesmo usuário, **neste boot**, com no máximo 2 horas;
  - `FullLiveReportsMax = 0`, do tipo REG_DWORD;
  - **a chave escrita antes do último boot**, o que prova que o Windows já reiniciou com ela;
  - sem `LiveKernelReportsPath`;
  - build 17134 ou posterior.
- **No `depois`:** as mesmas condições, mais:
  - leitura posterior ao fim do ensaio;
  - mesmo boot e mesma data da chave;
  - metadados **iguais** aos do `antes`.
- **Leitura desta máquina hoje:** a chave não existe, então o passo `antes` daria `FullLiveReportsMax=ausente` e o
  roteiro pararia na etapa 0. Nada foi gravado no registro.
- **Comando para criar a chave (NÃO agora; só quando o Alfredo decidir), num prompt de ADMINISTRADOR:**
  ```
  reg add "HKLM\SYSTEM\CurrentControlSet\Control\CrashControl\FullLiveKernelReports" /v FullLiveReportsMax /t REG_DWORD /d 0 /f
  ```
  Depois, **reiniciar o Windows**. O roteiro recusa a chave escrita depois do último boot.
- **Limite (controle de procedimento):** o arquivo do passo elevado fica numa pasta que o usuário comum também pode
  editar. O roteiro confere o formato e a coerência (boot, usuário, horários, fase), mas não prova que o arquivo não foi
  editado à mão entre o passo e o roteiro. O arquivo vai inteiro para a evidência (`leitura-elevada-antes.txt` e
  `leitura-elevada-depois.txt`).

### 14.2 Metadados com LastWriteTimeUtc (condição 3)

- **Arquivo:** a linha traz nome relativo, tamanho e `LastWriteTimeUtc`. Um arquivo trocado com o **mesmo tamanho** muda
  a data, e o ensaio é reprovado (há teste).
- **Pasta:** a linha traz só o nome. Medido aqui: o NTFS atualiza com atraso (2 ms) a data da pasta depois de criar um
  arquivo dentro dela, o que dava falso alarme. Um arquivo novo ou apagado muda a lista do mesmo jeito.

### 14.3 Relatório de cobertura (condição 4)

O `cobertura.txt`, nas duas variantes, traz só nomes:
- os arquivos com hash conferido pela lista da época (`roles.sql`, `schema.sql`, `data.sql` e, se houver,
  `schema-supabase-internos.sql`), ou "sem lista" quando ela falta;
- o que foi restaurado e o que foi reconciliado;
- as **exclusões**:
  - `data-supabase-internos.sql` sem hash conferido, não copiado, não restaurado, não reconciliado (o relatório diz se
    o arquivo estava na pasta);
  - schemas e tabelas do contador: só metadados;
  - serviços do Supabase que uma restauração local não valida: Auth, API (PostgREST, chaves, RLS vista pela API),
    Storage, Realtime e Edge Functions.

Nenhum valor de dado nem hash aparece no relatório (há teste). No teste, o `data-supabase-internos.sql` com um canário
fica na pasta do backup, e o canário não aparece em lugar nenhum.

### 14.4 Preflight depois de reiniciar (condição 5)

`ensaio-restauracao.sh --memoria --preflight <backup> <evidência>` faz:
- a etapa 0 completa: sem elevação, leitura elevada `antes`, VeraCrypt e NTFS, hibernação, paginação, despejo de memória,
  ACL só do usuário e nenhum resto de ensaio anterior;
- o swap do WSL;
- a **visão do volume pelo Docker**: um container descartável `postgres:17`, sem rede e com a raiz só leitura, lê uma
  marca aleatória da pasta temporária em B:. Isso prova que o B: foi montado antes do Docker.

Depois sai, sem copiar nem restaurar nada, e grava o `preflight.txt`.

**Ordem no dia (NÃO agora):**
1. Criar a chave e reiniciar.
2. Montar o B:.
3. Num PowerShell de administrador, rodar o `antes`.
4. Iniciar o Docker Desktop.
5. Num Git Bash comum, rodar o `--preflight`.
6. Só com o preflight OK e o OK do Alfredo, o ensaio.

### 14.5 Contador: formato não suportado para (pedido do Alfredo)

O `contar-data-internos.py` passou a parar (saída 3, sem contagem, sem nome de tabela e sem conteúdo) quando encontra:
- um arquivo do formato custom do `pg_dump` (`PGDMP`);
- um arquivo comprimido (gzip);
- `COPY` com opções (CSV, BINARY...);
- **qualquer** instrução fora da lista fechada: `SET`, `RESET`, `BEGIN`, `COMMIT`, `SELECT pg_catalog.setval(...)` e
  `SELECT pg_catalog.set_config(...)`.

Antes, a instrução desconhecida era só ignorada. **Não rodado no arquivo real**: depende de novo OK do Alfredo.

### 14.6 Testes

- **`testar-ensaio-restauracao.sh`: 108/108** (eram 80; 102 em 11/12). O `.ps1` de verdade roda no modo de teste, com pastas e registro
  simulados e a saída marcada `teste=sim`, que só vale com a fixture. Os casos novos:
  - **no `antes`:** `FullLiveReportsMax` ausente ou 1; chave escrita depois do boot; desvio da pasta; outro boot; outro
    usuário; fase errada; sem `antes.txt`; `ENSAIO_ELEVADA` ausente ou fora do volume; leitura velha; limite afrouxado;
    `depois.txt` antigo na pasta; leitura de teste com dump fora da lista; roteiro elevado;
  - **no `depois`:** arquivo trocado com o mesmo tamanho; `depois` que não aparece (com stub e esperando de verdade);
    data da chave diferente; fase errada;
  - cobertura nas duas variantes; preflight positivo e com swap ligado.
- **`testar-contar-data-internos.sh`: 24/24** (eram 18), com o caso 8 (formato não suportado em 6 variantes).
  - Prova de mutação: sem as checagens novas, um arquivo `PGDMP` era contado (saída 0), e gzip, COPY CSV, DDL, UPDATE
    e SELECT reprovam o teste.
- **Veredito só depois da limpeza e da coleta posterior (12/12, pedido do Alfredo):** o `veredito.txt` nasce com
  `== VEREDITO PROVISÓRIO: REPROVADO` e só ganha a linha de aprovado no fim do `limpar()`, depois da limpeza conferida e,
  na variante em memória, da leitura elevada DEPOIS igual à de antes. Coleta posterior ausente, atrasada ou divergente,
  ou sobra de limpeza: `== ENSAIO REPROVADO: <motivo>` e saída 3 (caso 17, 6 testes). Os relatórios dizem
  "hashes conferidos contra o manifesto recebido" (o roteiro não confere a data do manifesto).
- **Prova de mutação do ensaio:** numa cópia do roteiro sem o `LastWriteTimeUtc` dos arquivos e sem a regra "chave
  escrita antes do boot", 3 testes reprovam:
  - o arquivo trocado com o mesmo tamanho passa a ser aprovado (saída 0);
  - a chave escrita depois do boot deixa de parar o ensaio;
  - o formato da evidência muda.

## 15. Primeira rodada real parou na etapa 4: superusuário e lista fechada de omissões (14/12; NÃO auditado; NÃO executar)

- **A rodada:** o Alfredo rodou o ensaio uma vez. Hashes conferidos contra o `MANIFEST.txt`, major 17, controles de
  ambiente OK, limpeza conferida e leitura "depois" feita. Parou na etapa 4 com `psql:/b/roles.sql:28`, SQLSTATE 42710.
  Nenhum dado foi exposto.
- **Causa:** a linha 28 é `CREATE ROLE postgres`. O container nascia com o superusuário padrão da imagem, `postgres`.
  - A linha 29 rebaixa `postgres` a NOSUPERUSER, então pular só o CREATE não bastava.
  - Os 22 `GRANT ... GRANTED BY supabase_admin` só valem (Postgres 16+) se o grantor for o superusuário do bootstrap.
    Senão dão 42501.
- **Superusuário:** o cluster nasce com `supabase_admin` (`POSTGRES_USER`), como no Supabase, e `POSTGRES_DB=postgres`.
  - A única linha do `roles.sql` que não roda é `CREATE ROLE supabase_admin;`. Ela precisa aparecer exatamente uma vez;
    senão a etapa 4 para.
  - Ela vira comentário numa cópia derivada (`roles-ensaio.sql`, na cópia temporária, com o mesmo número de linhas).
  - O `roles.sql` com hash conferido não muda.
- **Lista fechada (opção B do Alfredo):** `scripts/banco-local/ensaio-omissoes.conf`, lida do commit e no CODEOWNERS.
  Tem 24 comandos, cada um com arquivo, SQLSTATE e contagem exata:
  - `CREATE EXTENSION supabase_vault` (0A000) e o comentário dela (42704);
  - 10 GRANT no schema `vault` (3F000);
  - 6 `CREATE EVENT TRIGGER` para funções de `extensions` que não estão no dump (42883) e os 6 `ALTER EVENT TRIGGER ... OWNER` (42704).
- **Como a lista funciona:**
  - Cada comando listado roda numa cópia derivada (`schema-ensaio.sql`, mesmas linhas), dentro de um `DO` que só aceita
    o SQLSTATE da lista. Se passar, dá ENS02; com outro SQLSTATE, o erro sobe.
  - O `ON_ERROR_STOP` continua valendo, então qualquer erro fora da lista para a etapa 4.
  - Contagem diferente da lista também para, antes de restaurar. Depois, o número de avisos ENS01 tem de bater com a lista.
  - `ENSAIO_OMISSOES` troca a lista só com o backup sintético.
- **Relatórios:**
  - O rótulo passa a ser "restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os
    event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin)".
  - A cobertura lista a linha omitida do `roles.sql` e os 24 comandos, com o texto entre aspas trocado por `<texto>`.
- **Opção A (imagem `supabase/postgres`), avaliada e não adotada:**
  - Existe para o major 17 (tags 17.11 e 17.12), mas nasce com todas as roles e schemas do Supabase. O `roles.sql` e o
    `schema-supabase-internos.sql` colidiriam em massa (42710).
  - Ela escreve configuração e chave fora do PGDATA e sobe workers (pg_net, pg_cron), o que bate de frente com raiz só
    leitura e sem rede.
- **Testes:** 121/121.
  - Fixtures sintéticas no formato do Supabase: `roles.sql` do pg_dumpall 17; `schema.sql` com `auth` e `storage`
    mínimos, vault, grants e event triggers.
  - Casos 4b e 4c. Mutações que reprovam: comando extra fora da lista, lista incompleta, contagem errada, SQLSTATE
    errado, comando da lista que passa, comando da lista ausente do dump e `ENSAIO_OMISSOES` fora do sintético.
  - O roteiro anterior reprova com a fixture nova (`roles.sql:22`, 42710).
- **Achado esperado (registrado em 15/12, a pedido do Alfredo):** a view `public.vw_bairros_web` **não existe no backup
  de 03/12**. Na comparação do restaurado com o estado atual, ela aparece como diferença **"ausente no backup"**:
  é prevista e **não é falha da restauração**.
  - Motivo: a view vem da migration `20261203200003_vw_bairros_web.sql`. Pelo nome, ela é de 03/12 às 20h; os arquivos
    do backup são de 03/12 às 12h15.
  - Como ler: só essa ausência é esperada. Qualquer outra diferença de objeto continua sendo investigada.

## 16. Contador do data-supabase-internos.sql direto do zip (15/12; NÃO auditado; NÃO executar no arquivo real)

Decisão do Alfredo (15/12): o contador lê o arquivo **de dentro do zip cifrado, sem extrair**. Só roda no arquivo real
depois do parecer do ChatGPT e de um OK separado do Alfredo.

- `contar-data-internos.py --real -` lê a entrada padrão (`sys.stdin.buffer`), sem `seek`. Sem `--real`, o `-` é
  recusado (o modo sem `--real` continua só para a fixture sintética, por caminho de arquivo).
- `scripts/banco-local/contar-data-internos-zip.sh --real <zip> <entrada>` roda `7z x -so | contador --real -`:
  - a senha é digitada no terminal e lida pelo próprio 7-Zip; nada de `-p` na linha de comando;
  - a entrada precisa existir **exatamente uma vez** no zip, senão para antes de pedir a senha. O `7z x -so` com um nome
    que não existe sai com 0 e não manda nada, e o contador diria "0 tabelas";
  - a contagem só é impressa se o 7-Zip **e** o contador saírem com 0 (`pipefail` e `PIPESTATUS`). Senha errada, zip
    corrompido ou leitura interrompida: `PAROU`, nenhuma contagem, saída 4;
  - nada é gravado em disco; a lista do zip não é impressa;
  - sem 7z no PATH, para com mensagem clara (saída 2); `CONTAR_7Z` aponta o executável quando ele não está no PATH;
  - **parecer do ChatGPT (17/12):** o caminho **achado** no zip (com a pasta, quando se pede só o nome do arquivo) é o
    que vai literal ao 7-Zip, então ele também é conferido: curinga (`*`, `?`, `[`) ou parte que começa com `@` ou `-`
    para antes de extrair. E a unicidade vale para esse caminho literal como o 7-Zip o casaria (sem diferenciar
    maiúsculas, `\` igual a `/`, e também numa pasta mais funda): mais de uma entrada, para (saída 4, sem nomes);
  - **17/12 (decisões do Alfredo depois do teste manual):** o caminho achado precisa ser **arquivo** com **tamanho maior
    que zero** pelo listing do 7-Zip (`Folder = -`, `Size` > 0); pasta, arquivo vazio ou lista sem esses campos: para.
    E a **senha sem eco**: no teste manual de 17/12 a senha digitada apareceu na tela e o aviso do 7-Zip não apareceu.
    Com a entrada num terminal, o invólucro imprime o próprio aviso no stderr ("digite a senha do zip e Enter; ela não
    aparece na tela"), desliga o eco (`stty -echo`), confere que desligou (`stty -a`) e só então chama o 7-Zip; o estado
    volta (`stty <estado salvo>`) em qualquer saída por `trap` (EXIT, INT, TERM). Se não der para salvar o estado,
    desligar o eco ou se ele continuar ligado: para **sem pedir a senha**. Sem terminal, nada muda.
- **Testes** (`testar-contar-data-internos.sh`, casos 9 e 10): **63/63** (49 em f94bd00, 40 em 15/12, 24 antes).
  17/12, à tarde: entrada que é pasta, pasta com tamanho, arquivo vazio ou sem `Folder`/`Size` (com o 7z falso, que agora
  lista como o de verdade) e, com o 7-Zip de verdade, um zip só com a pasta e outro com o arquivo vazio; caso 10 com um
  `stty` falso. Corrigido também: em `f94bd00` a checagem "o 7z nunca recebe `-p`" passou a olhar um registro zerado;
  agora olha o registro acumulado de todas as chamadas do 7z falso e exige que ele não esteja vazio. Mutações que reprovam: tirar a checagem de arquivo (6 casos), só `Folder` (1), só o tamanho (2), o
  `stty -echo` (3), a conferência do eco (2), o trap de EXIT (2), a detecção do terminal (7), o aviso (1). O trap de
  TERM e o de INT sozinhos não são pegos: o bash roda o trap de EXIT também ao morrer por TERM (sem EXIT e sem TERM, o
  teste do TERM reprova); INT não é testável aqui (processo em segundo plano ignora INT).
  Em `f94bd00` (17/12, manhã): pastas `b*k`,
  `pasta?`, `[a]`, `@lista`, `-r` e `x/@y` no caminho achado, caminho repetido só por maiúsculas ou numa pasta mais
  funda, e com o 7-Zip de verdade um zip com a pasta `@lista`. Mutações que reprovam: tirar a checagem do caminho
  achado (7 casos), desligar a unicidade literal (2), tirar só as maiúsculas (1) ou só a pasta mais funda (1). Com um 7z falso que manda o arquivo
  inteiro e sai com 2, o contador sozinho daria a contagem e o invólucro para: é a prova da checagem. Também: corte numa
  fronteira de instrução com 7z 1, entrada ausente ou repetida, sem `-p`, sem gravação, e com o 7-Zip de verdade (se
  houver) um zip AES-256 sintético com senha certa e errada; sem 7z no PATH, e `CONTAR_7Z` inexistente ou válido. Mutações que reprovam (3 casos cada): tirar a checagem do
  código do 7-Zip, ou ler só o código do contador.
- **NÃO testado:** o pedido de senha interativo (os testes mandam a senha pelo pipe) nem o `stty` num terminal de
  verdade: se o eco some de fato para o 7-Zip, o Ctrl+C com o terminal restaurado e o aviso na tela. O Alfredo confere à
  mão com um zip sintético fora do repositório antes de usar no arquivo real.
- **Execução no arquivo real:** só depois do merge, a partir da `main` atualizada (não da branch). Rodar no Git Bash dentro do
  Windows Terminal, não na janela mintty, para a senha não aparecer.
