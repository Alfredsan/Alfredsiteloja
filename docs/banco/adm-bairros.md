# ADM-BAIRROS: bairros e taxas no painel, mais o script de ativação (só desenho)

> **Quem executa (GOVERNANCE v3.2, seção 0, item 3(c)):** toda escrita e todo dump em banco remoto são executados **só pelo
> Alfredo**, em terminal próprio, sem agente na sessão, um OK por etapa. Onde este documento sugerir outra coisa, vale a
> GOVERNANCE.

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi implementado, nenhuma migration foi
> escrita e nada mudou no Supabase.
>
> **Decisão do Alfredo (07/12):** aprovado o **mínimo** proposto no cofre
> (`10 Produto/especificacoes/bairros-v2.0-comparacao-e-precondicoes.md`, seção da tarde de 07/12):
> - **taxa entre zero e o teto de R$ 50,00**, no banco e no servidor;
> - **histórico de quem mudou e quando**;
> - **bairro nasce inativo**, e a **ativação é uma ação própria, com confirmação**.
>
> A tela entra **depois das fatias da cotação** (ARQ-07, PR #87). Até lá, a ativação dos 33 bairros da expansão é feita
> **pelo Alfredo, por script auditado, a pedido do proprietário** (seção 3, só desenho).
>
> **Decisões do Alfredo (08/12), aplicadas nesta revisão:**
> - **taxa PRÓPRIA e obrigatória (`NOT NULL`)** em todo bairro. A condição de polo sai do `CHECK`, e o **polo fica fora
>   desta fatia** (seção 2.1);
> - a **role dona da tabela de histórico é separada** da role das funções, e um teste prova que a dona não faz `UPDATE`
>   nem `DELETE` (seção 2.1);
> - **controles completos das funções `SECURITY DEFINER`** (seção 2.4);
> - **proposta para fechar o caminho antigo de escrita** em `public.bairros` por `public.admins` (seção 2.5).
>
> **Decisões do Alfredo (08/12, tarde):**
> - **esperar a mudança de leitura do site** (seção 2.5);
> - **trava:** a ativação de bairros (a tela e o script dos 33) **só entra depois que o site ler a `vw_bairros_web`**
>   (seções 2.5 e 3);
> - a pergunta "se os 10 bairros atuais não têm polo, o que a materialização faz?" está respondida na seção 2.1, com o
>   teste B16 (taxa bairro a bairro, antes e depois).
>
> **Decisões do Alfredo (09/12):**
> - **teto da taxa:** limite **duro** de R$ 50,00 no banco (`CHECK` e pré-checagem da migration); na interface, **aviso e
>   confirmação reforçada** para qualquer taxa acima de **R$ 18,00** (a maior taxa atual) (seções 2.1 a 2.3);
> - **gate da reconciliação:** a reconciliação **definitiva** das taxas com a produção é na **releitura congelada do
>   ADR-066** (PROD-01); agora, só a comparação com a exportação de 06/12 (seção 2.1);
> - **trava de ativação dentro do banco:** marco de corte conferido pela `fn_ativar_bairro` (seção 2.5, B17 a B20);
> - **dono ativo na homologação:** passo revisado na seção 2.6, **sem executar**;
> - a **leitura dos logs** continua condição antes de revogar a escrita antiga em `public.bairros` (seção 2.5).
>
> **Decisões do Alfredo (09/12, depois):**
> - **sequência do corte:** a migration do marco `site_le_vw_bairros_web` é um **passo separado**, aplicado só depois
>   que a versão do site que lê a view estiver **publicada e verificada**, com critério de verificação escrito e como
>   desfazer (seção 2.5, "Sequência do corte");
> - **dono na homologação (2.6):** o uid e o OK **não** são pedidos agora; o ChatGPT (GOV-01) audita primeiro o desenho
>   da seção 2.6;
> - o **teto** fica como está implementado no desenho: R$ 50,00 duro no banco; aviso e redigitação acima de R$ 18,00.
>
> **Ajustes do parecer do ChatGPT (09/12, manhã):**
> 1. a ação `contar-bairros` passa a exigir a **`main`**; a rodada de 09/12 (06:22 UTC, ramo `docs/adm-bairros`) fica
>    registrada como **exceção**, com commit e hashes (seção 2.1); teste da recusa de outro ramo;
> 2. **registro fora do checkout:** `REGISTRO_CORRECOES` apontando para dentro do repositório é recusado, na
>    `contar-bairros` e na `corrigir`, com teste;
> 3. **política de `catalogo.marcos`** especificada e testada num protótipo com o Supabase modelado (seção 2.5);
> 4. **§2.6:** lock transacional por loja e teste de concorrência;
> 5. "nenhuma acima de R$ 18,00" descreve o **retrato atual**; não é limite de banco nem gate (seção 2.1).
>
> Continua **só documento**, com duas exceções autorizadas: a ação `contar-bairros` (seção 2.1, rodada na homologação em
> 09/12, só leitura) e o protótipo da trava no Postgres local (`scripts/banco/testar-trava-ativacao-pg.sh`).

## 1. O que existe hoje (lido em 07/12, sem mudar nada)

- **Painel:** não há tela de bairros. A aba "Bairros e taxas" do `CabecalhoAdmin` aparece apagada, e as tarefas 014
  (servidor) e 015 (tela) estão sem código.
- **Banco:**
  - `public.bairros` tem `taxa >= 0` sem teto e `ativo` com default `true`;
  - `catalogo.bairros` não tem nenhum `check` na taxa e também tem `ativo` com default `true`;
  - não há coluna de autoria nem histórico.
- **Quem é admin na homologação** (contagem feita em 07/12, só leitura, **sem e-mails**):

  | Fonte | Linhas | Com usuário do Auth existente |
  |---|---|---|
  | `public.admins` | 1 | 1 |
  | `catalogo.membros_loja` ativos (qualquer papel) | 0 | — |
  | `auth.users` (total) | 1 | — |

  Ou seja, a homologação tem **um** usuário no Auth, e ele é o admin. Pelo `public.admins`, ele pode alterar
  `public.bairros` direto pela API (RLS "admin altera / insere / apaga"). **Nenhum usuário tem papel `dono` no `catalogo`**,
  então a `salvar_loja` e as funções futuras com o padrão dela hoje recusariam todo mundo na homologação. Isso precisa ser
  resolvido (por migration ou seed revisado, com OK) antes do item 2.3.
  A **produção não foi lida.**
- **Bairros:** a homologação tem 10 em cada tabela, todos ativos. Os 33 da expansão (v2.0) **ainda não existem** no banco.

## 2. O mínimo aprovado (vira migration e código só com OK, primeiro na homologação)

### 2.1 Banco (`catalogo.bairros`, o modelo que a cotação lê)

**Taxa própria, obrigatória (decisão de 08/12).**
- Hoje o `catalogo.bairros` tem o `CHECK bairros_taxa_so_no_polo`: o bairro **sem** polo tem taxa, e o **vizinho** (com
  `polo_id`) tem `taxa` nula e herda a do polo. A `vw_bairros_web` faz `coalesce(p.taxa, b.taxa)`, que dá **preferência à
  taxa do polo**.
- A migration nova, numa transação só:
  1. **pré-checagem, sem conserto silencioso:** se algum bairro (ou polo) tiver taxa fora de 0 a 50,00, ela para com
     a lista dos códigos. Nada é cortado para caber;
  2. **materializa a taxa herdada:** cada vizinho com `taxa` nula recebe a taxa **atual** do polo dele (o preço que o
     cliente já vê não muda). Cada linha grava uma entrada no histórico com `origem = 'migration'` e
     `autor = 'migration:<nome do arquivo>'`;
  3. `drop constraint bairros_taxa_so_no_polo`;
  4. `alter column taxa set not null` e `add constraint bairros_taxa_faixa check (taxa >= 0 and taxa <= 50.00)`. O teto
     fica numa constante da migration; mudar o teto é por PR;
  5. `ativo boolean not null default false`. Os bairros que já existem mantêm o valor de hoje;
  6. colunas `atualizado_por uuid` e `atualizado_em timestamptz`, preenchidas **só pelas funções** (2.4).

**E se os 10 bairros atuais não têm polo? (pergunta do Alfredo, 08/12)**
- **Evidência medida 1 (08/12, noite, leitura autorizada pelo Alfredo de um único arquivo local, a exportação
  `bairros_rows.sql` do `public.bairros`, de 06/12):**
  - **colunas:** `id, posicao, cidade, nome, taxa, ativo, loja_id`. **Não há coluna de polo** no `public.bairros`;
  - **10 bairros**, todos `ativo = true`, todos da mesma loja (`…0001`);
  - **taxas** (R$): r1 Bela Aurora 3,00 · r2 Alto Boa Vista 8,00 · r3 Bandeirantes 7,00 · r4 Campo Grande 8,00 · r5 Itacibá
    9,00 (Cariacica); r6 Glória 12,00 · r7 Praia da Costa 15,00 · r8 Itapuã 15,00 (Vila Velha); r9 Jardim da Penha 18,00 ·
    r10 Praia do Canto 18,00 (Vitória). Todas dentro de 0 a 50,00.
  - **Leitura:** a fonte da carga não tem polo, e todos os 10 têm taxa própria. Isso não prova o estado do `catalogo`
    na homologação: para isso, a evidência 2.
- **Evidência medida 2 (ação `contar-bairros`, OK do Alfredo em 09/12):** as contagens no `catalogo.bairros` da
  homologação, pela ação descrita logo abaixo. Resultado na seção "Resultado da contagem (09/12)".
- **Nesse caso, o passo 2 (materializar) não muda nenhuma linha:** o `update … where polo_id is not null and taxa is null`
  afeta 0 linhas e não grava nada no histórico. O passo existe para o caso de haver algum vizinho (por exemplo, se os 33
  da expansão entrarem antes desta migration com polo). Hoje ele é um passo vazio, e isso tem de aparecer no relatório.
- **Passo 0, novo (pré-checagem que informa, dentro da migration):** antes de tudo, a migration conta e mostra:
  quantos bairros há, quantos têm `polo_id`, quantos têm `taxa` nula. Ela **para** se:
  - houver bairro **sem** polo e com `taxa` nula (o `CHECK` atual não deixa, mas a migration não confia nisso);
  - houver vizinho cujo polo tenha `taxa` nula ou esteja em outra loja;
  - a contagem de linhas materializadas no passo 2 for diferente da contagem de vizinhos com `taxa` nula do passo 0.
- **Ação `contar-bairros` (OK do Alfredo em 09/12; v2, versão estendida, rodada UMA vez em 09/12):**
  - `scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]`, **só homologação** (`producao contar-bairros`
    recusa antes de ler qualquer coisa), sem ref digitado (só lê);
  - **travas antes de conectar** (recusa = código 9): `origin` = repositório oficial (as duas formas da URL); HEAD num
    ramo **`main`** (desde 09/12, manhã), igual ao `origin/main` e ao remoto (`git ls-remote`), depois de um
    `git fetch`; árvore limpa; o SQL e o `SHA256SUMS` no git; o SHA-256 do SQL **no commit** igual ao da linha única
    do `SHA256SUMS`; registro gravável e **fora do checkout** (caminho físico, sem diferença de maiúsculas; o registro
    não pode ser link). Outro ramo, mesmo publicado, é recusado;
  - **exceção registrada (parecer do ChatGPT, 09/12):** a rodada de 09/12, 06:22 UTC, foi feita **antes do merge**, no
    ramo `docs/adm-bairros`, com a trava da época (ramo publicado): commit `62380806dd36d11ac8728bc69fcd409d057a5926`,
    SQL `c4d44ef0dffe8cbe366cc7089bf9687bf14341730bcd13b5830d4dceaa99baa1`, wrapper
    `c32c6b9ac1149e016a535e894b532664b3fa851ccdd0c19631834f81f0b858db`. Foi autorizada pelo Alfredo ("rodar uma vez") e
    não se repete fora da `main`. Depois do merge, a ação só roda na `main`;
  - roda uma **cópia tirada do commit** (`git show HEAD:…`), por `psql -X -q -A -t -F '|' -v ON_ERROR_STOP=1`; o próprio
    SQL abre `begin transaction read only`, com `statement_timeout` de 10 s, e termina em `rollback`;
  - **v2 (09/12):** a 1ª linha é `C|com_polo|vizinhos_a_materializar|com_taxa`; as demais, `B|nome|taxa|ativo` (sem id,
    código, cidade nem custo). A tela mostra **só** as contagens, o número de bairros e o SHA-256 do SQL; as linhas
    `nome|taxa|ativo` vão para um arquivo **fora do repositório**, ao lado do registro, para o comparador local
    `scripts/banco/comparar-bairros.py` (chave = nome; compara taxa e ativo; 0 = igual, 1 = diferença, 2 = erro).
    Saída fora do formato = código 11, e nada dela aparece. Uma linha no registro, com o SHA-256 do arquivo do detalhe;
  - **testes:** `scripts/banco/testar-contagem.sh` (docker falso, **43** casos: produção recusada, travas de git (só a
    `main`; outro ramo publicado recusado) e do hash, registro dentro do checkout recusado (raiz, subpasta, `..` e
    maiúsculas trocadas), flags do psql, formatos inválidos, detalhe fora da tela e do registro, senha nunca impressa, comparador) e
    `scripts/banco/testar-contagem-pg.sh` (Postgres 17 **local** e descartável, **6** casos: o arquivo de verdade dá
    `C|0|0|10` e as 10 linhas, e `C|1|1|10` com um vizinho; **INSERT, UPDATE e DELETE dentro da transação do arquivo
    falham** com "cannot execute … in a read-only transaction" e a tabela fica igual; o `statement_timeout` cancela);
  - **SQL versionado v2** (`supabase/conferencia/contar-bairros.sql`, SHA-256
    `c4d44ef0dffe8cbe366cc7089bf9687bf14341730bcd13b5830d4dceaa99baa1`, LF; a v1, de 3 contagens, era `7b436935…`):
    ```sql
    -- =====================================================================================================================
    -- contar-bairros v2 (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12, versão estendida): contagens e nome|taxa|ativo de
    -- catalogo.bairros, SÓ LEITURA.
    -- Roda só por: scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]   ("producao contar-bairros" recusa)
    -- O SHA-256 deste arquivo (com LF) está em supabase/conferencia/SHA256SUMS; o wrapper roda o conteúdo do commit.
    -- psql: -X -q -A -t -F '|' -v ON_ERROR_STOP=1. Saída:
    --   1ª linha  C|com_polo|vizinhos_a_materializar|com_taxa        (esperado em 09/12: C|0|0|10)
    --   demais    B|nome|taxa|ativo  (taxa com 2 casas, "-" se nula; ativo t/f), por nome. Sem id, código, cidade nem custo.
    -- O wrapper mostra só as contagens e grava as linhas B num arquivo fora do repositório, ao lado do registro, para a
    -- comparação local (scripts/banco/comparar-bairros.py) com a exportação de 06/12.
    -- Leitura garantida pelo próprio Postgres: a transação é READ ONLY (escrita dá "cannot execute ... in a read-only
    -- transaction", provado em scripts/banco/testar-contagem-pg.sh) e termina em ROLLBACK.
    -- =====================================================================================================================
    set default_transaction_read_only = on;
    begin transaction read only;
    set local statement_timeout = '10s';
    set local lock_timeout = '2s';
    set local idle_in_transaction_session_timeout = '15s';
    select 'C',
           count(*) filter (where polo_id is not null),
           count(*) filter (where polo_id is not null and taxa is null),
           count(*) filter (where taxa is not null)
      from catalogo.bairros;
    select 'B', nome, coalesce(to_char(taxa, 'FM999990.00'), '-'), case when ativo then 't' else 'f' end
      from catalogo.bairros
     order by nome, id;
    rollback;
    ```
    **Esperado: `0|0|10` e nenhuma diferença de taxa.** Se não, a fase para: relatar e não corrigir nada (09/12).
- O resultado entra no PR e no B16 (abaixo).
- **1ª rodada (09/12, 05:36 UTC, v1): sem contagem.** Parou na **conexão** (`FATAL: password authentication failed`,
  psql código 2); o SQL não rodou. Nada corrigido nem repetido. Registro:
  `20261209T053633Z contar-bairros alvo=homolog … commit=5fec2a97… sql_sha256=7b436935… contagens=- codigo=2`.
- **2ª rodada (09/12, 06:22 UTC, v2, depois do "URL corrigida" do Alfredo; rodada única): `0|0|10`, 10 bairros,
  nenhuma diferença.**
  - Registro: `20261209T062234Z contar-bairros alvo=homolog ramo=docs/adm-bairros
    commit=62380806dd36d11ac8728bc69fcd409d057a5926
    sql_sha256=c4d44ef0dffe8cbe366cc7089bf9687bf14341730bcd13b5830d4dceaa99baa1
    wrapper_sha256=c32c6b9ac1149e016a535e894b532664b3fa851ccdd0c19631834f81f0b858db contagens=0|0|10 linhas=10
    detalhe=…/contar-bairros-homolog-20261209T062234Z.txt
    detalhe_sha256=445a9cd23c536fa8850c60d5d890c74c798d49ea7c34a84b8b172a4ce84188d6 codigo=0`;
  - **comparação local** com a exportação de 06/12 (`bairros_rows.sql`, só esse arquivo, SHA-256
    `abaa997d6eb2105a500d46a007043d2a56180a94ed314227e116727b5d0fe53a`): `bairros: catalogo 10 · exportação 10`,
    **`diferenças: 0`** (nome, taxa e ativo iguais nos 10);
  - **leitura:** nenhum bairro do `catalogo.bairros` da homologação tem polo; os 10 têm taxa própria, iguais às da
    exportação, e todos ativos. O passo 2 da migration (materializar) muda **0 linhas** no retrato de hoje. A maior
    taxa é **R$ 18,00** (Jardim da Penha e Praia do Canto).
- **Gate da reconciliação (09/12, ajuste do parecer do ChatGPT):** esta comparação vale **só** contra a exportação de
  06/12 do `public.bairros`, que alimentou a carga da homologação. Ela **não** é a reconciliação com a produção. A
  reconciliação **definitiva** das taxas com a produção acontece na **releitura congelada do ADR-066** (fase de produção,
  PROD-01), antes de qualquer migration desta fatia na produção. Se a produção divergir da exportação de 06/12, o retrato
  real do B16 é refeito com a releitura congelada, e a migration só entra na produção com o B16 verde nesse retrato.

**Teste B16 (taxa bairro a bairro, antes e depois):** dentro da transação da migration, e no pgTAP local em **dois
cenários**:
- **retrato real (evidências 1 e 2, confirmado em 09/12: `0|0|10`, 0 diferenças):** exatamente os 10 bairros de hoje,
  com os ids, nomes, cidades e taxas listados acima, `polo_id` nulo, todos ativos. Esperado depois da migration: as
  **mesmas 10 taxas**, bairro a bairro, iguais às da lista; **0 linhas materializadas** e **0 linhas no histórico** com
  `origem = 'migration'`; a `vw_bairros_web` com os mesmos 10, mesma taxa; todas as taxas dentro do `CHECK` (0 a 50,00) e
  nenhuma acima do **alerta de R$ 18,00** (a maior é 18,00). **Isto descreve o retrato atual** (esclarecido em 09/12,
  manhã): **não é limite de banco nem gate**. O limite do banco é o `CHECK` de 0 a 50,00; o R$ 18,00 é só o alerta da
  interface (seções 2.2 e 2.3), e uma taxa entre 18,01 e 50,00 é válida. Na produção, o retrato vem da releitura
  congelada do ADR-066 (gate acima);
- **cenário sintético:** os 10 mais um polo e um vizinho plantados, para exercitar a materialização;
- **teto (09/12):** a pré-checagem da migration **para** com o código do bairro se houver taxa acima de 50,00 (cenário
  sintético com um bairro de 50,01: a migration reprova antes do passo 1, nada muda); 50,00 passa. O alerta de 18,00
  **não** existe no banco (é da interface; seção 2.3).

Em cada cenário:
1. antes do passo 1, guardar numa tabela temporária, para **cada** bairro, `(id, codigo, taxa_efetiva)`, onde a taxa
   efetiva é a que a `vw_bairros_web` mostra hoje: `coalesce(p.taxa, b.taxa)`. Bairros fora da view (inativos, ou com
   polo inativo) entram também, com a mesma expressão, sem o filtro de visibilidade;
2. depois do passo 6, comparar com `b.taxa` de cada linha: um `full join` por `id` tem de dar **zero diferenças** e
   **zero linhas sem par**; qualquer diferença faz `raise exception` com o `codigo`, e a transação volta;
3. comparar também a `vw_bairros_web` antes e depois: o mesmo conjunto de `(id, nome, cidade, taxa)`, linha a linha;
4. no pgTAP, um caso negativo: alterar de propósito a taxa de um bairro entre o antes e o depois, e o teste tem de
   reprovar com o código dele.
- **O polo fica fora desta fatia.** A coluna `polo_id` e a FK `bairros_polo_mesma_loja` ficam como estão, mas **não
  decidem mais a taxa**. O que muda junto:
  - a `vw_bairros_web` passa a mostrar `b.taxa` (taxa própria), no lugar do `coalesce`. A condição de visibilidade
    do vizinho (`b.polo_id is null or p.id is not null`) **não muda** nesta fatia;
  - a troca da view muda o contrato do ADR-060. Por isso a migration troca também a referência da `deriva`
    (`referencia-homolog.txt`), no mesmo PR, com a evidência da seção 8 do `acao-deriva.md`;
  - a `fn_cotar_pedido_web` (ARQ-07) lê a taxa própria do bairro, nunca a do polo.
- O `public.bairros` antigo recebe o mesmo teto (`check (taxa >= 0 and taxa <= 50.00)`, com a mesma pré-checagem)
  **enquanto existir**, para as duas tabelas não divergirem.

**Histórico: `catalogo.bairros_historico`, só de inserção, com dona própria (08/12).**
- Colunas: `id`, `bairro_id`, `campo` (`taxa`, `ativo`, `nome`), `valor_antigo`, `valor_novo`, `autor` (uid,
  `script:<nome>` ou `migration:<nome>`), `origem` (`painel`, `script` ou `migration`), `pedido_ref`, `em`. Sem dado
  de cliente. (O `polo_id` sai da lista de campos nesta fatia.)
- **Dona:** a role `bairros_hist_dono` (`NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE
  NOREPLICATION`, vínculo de administração só o do ADR-060). Ela é **separada** das roles das funções (2.4), que
  **não** são donas de nada além da própria função.
- **Por que a dona não consegue `UPDATE` nem `DELETE`** (três camadas, cada uma testada sozinha):
  1. **privilégio:** a migration tira da própria dona `UPDATE`, `DELETE` e `TRUNCATE` (`REVOKE … FROM
     bairros_hist_dono`). A dona de uma tabela pode revogar os próprios privilégios. Ela poderia dar-se de novo, mas é
     `NOLOGIN` e ninguém tem `SET ROLE` para ela (vínculo com `set = false`, como na `vw_bairros_web_dono`);
  2. **RLS com `FORCE`:** a tabela tem `ENABLE` e `FORCE ROW LEVEL SECURITY`, e **não há** política de `UPDATE` nem de
     `DELETE` para ninguém. A única política é de `INSERT`, só para as roles das funções;
  3. **gatilho:** `before update or delete` (por linha) e `before truncate` (por comando) chamam uma função que só
     levanta exceção (`historico é só de inserção`). O gatilho vale também para a dona e para quem receber o privilégio
     de volta. A exceção a esta camada é só quem pode desligar gatilho (`session_replication_role`, que exige
     superusuário; no Supabase, só a própria plataforma). Fica registrado como risco residual.
- Privilégios: `REVOKE ALL … FROM PUBLIC, anon, authenticated, service_role`; `GRANT INSERT` (sem `SELECT`, sem
  `UPDATE`, sem `DELETE`) às duas roles de função da seção 2.4. A leitura do histórico pela tela vem depois, por função
  própria só de leitura.

### 2.2 Servidor
- `validarEntrega.ts` (tarefa 014) recusa taxa negativa, acima de R$ 50,00 ou com mais de 2 casas, com mensagem clara.
- **Teto e alerta (decisão do Alfredo, 09/12):** R$ 50,00 é **limite duro** (`CHECK` no banco, pré-checagem da
  migration, validação da função e do servidor). R$ 18,00 é o **alerta**: a maior taxa atual. Acima dele, a interface
  pede confirmação reforçada (2.3). O alerta fica numa constante do código (`TAXA_ALERTA = 18.00`), não no banco; mudar o
  alerta é por PR. Ele não bloqueia nada no banco: entre 18,01 e 50,00 a taxa é válida, só exige a confirmação.
- Toda escrita passa por **funções `SECURITY DEFINER`** que checam o papel `dono` (no padrão da `salvar_loja`). A escrita
  nunca passa pela RLS de `public.admins`:
  - `fn_salvar_bairro`: cria ou edita nome e taxa (o polo fica fora desta fatia). **Nunca mexe em `ativo`**, e um bairro
    novo nasce inativo;
  - `fn_ativar_bairro(p_bairro, p_taxa_confirmada, p_ativar boolean, p_pedido_ref text)`:
    - ativa ou desativa **um** bairro;
    - recusa se a taxa confirmada for diferente da taxa gravada. Assim, quem ativa viu a taxa certa;
    - grava o histórico na mesma transação.
- Toda mudança de taxa ou de `ativo` entra na `versao_dados` da cotação e invalida o cache do cardápio (ARQ-07).

### 2.3 Tela (card ADM-BAIRROS; entra depois das fatias da cotação)
- Uma lista com nome, taxa e estado (o polo fica fora desta fatia).
- Para editar um bairro, um formulário que **não tem** o campo "ativo".
- O botão **"Ativar"** abre uma confirmação: "Ativar *Bairro X* com taxa *R$ Y*?". Há o mesmo botão para desativar.
- **Taxa acima de R$ 18,00 (09/12):** ao salvar ou ao ativar um bairro com taxa acima do alerta, a tela mostra um aviso
  ("Esta taxa é maior que a maior taxa atual, R$ 18,00") e pede **confirmação reforçada**: digitar de novo o valor da
  taxa, que tem de ser igual ao do formulário. Sem isso, o botão fica desabilitado. Acima de R$ 50,00, a tela recusa
  com mensagem clara (o banco recusa de qualquer jeito). O script dos 33 (seção 3) mostra a mesma marcação no relatório
  de simulação para cada bairro acima de 18,00.
- **Testes da tela (09/12):** unitário de 18,00 (sem aviso), 18,01 (aviso e confirmação exigida), confirmação com valor
  diferente (bloqueia), 50,00 (aceita com confirmação), 50,01 (recusa); E2E de um bairro de R$ 25,00 na homologação.
- Não há ativação em massa.
- O histórico de cada bairro aparece na própria tela.
- É preciso um usuário com papel `dono` na homologação (seção 1).
- Os testes são escritos antes do código:
  - pgTAP do `check`, do default, do histórico só de inserção e da recusa sem papel `dono`;
  - unitários do `validarEntrega.ts`;
  - E2E: criar → nasce inativo → ativar com confirmação → aparece no site → histórico mostra quem e quando.

### 2.4 Controles das funções `SECURITY DEFINER` (08/12)

**Uma role dona por função**, para o banco garantir o que cada uma pode mudar (não só o código da função):
| Função | Dona | Pode no `catalogo.bairros` | No histórico |
|---|---|---|---|
| `catalogo.fn_salvar_bairro` | `fn_salvar_bairro_dono` | `SELECT`; `INSERT` (política: `ativo = false` e taxa de 0 a 50); `UPDATE` **só das colunas** `nome`, `taxa`, `atualizado_por`, `atualizado_em` | `INSERT` |
| `catalogo.fn_ativar_bairro` | `fn_ativar_bairro_dono` | `SELECT`; `UPDATE` **só das colunas** `ativo`, `atualizado_por`, `atualizado_em` | `INSERT` |

- Com isso, "a `fn_salvar_bairro` nunca mexe em `ativo`" e "a `fn_ativar_bairro` nunca mexe na taxa" são garantidos
  pelo **privilégio de coluna**: mesmo com um erro no corpo da função, o `UPDATE` da coluna errada falha.
- **Roles:** as duas com `NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION`, vínculo só
  o do ADR-060, **sem `CREATE`** em schema nenhum depois da migration. O `CREATE` no `catalogo` é dado só durante a
  troca de dono e tirado na mesma transação, como na `20261203200003_vw_bairros_web.sql`. Nenhum `DELETE` em bairro.
- **Leitura de que precisam:** `USAGE` em `catalogo`; `SELECT (user_id, loja_id, papel, ativo)` em
  `catalogo.membros_loja`; `EXECUTE` em `auth.uid()`. Nada mais. O pgTAP lista os privilégios efetivos de cada role e
  compara com esta tabela.
- **Políticas** no `catalogo.bairros`, todas `TO` a role da função (sem política = negado): leitura `USING (true)`;
  inserção `WITH CHECK (ativo = false AND taxa BETWEEN 0 AND 50)`; atualização `USING (true) WITH CHECK (taxa BETWEEN 0
  AND 50)`. No histórico, só `INSERT` com `WITH CHECK (origem = 'painel' OR origem = 'script')` (a `migration` grava
  como dona da migration, antes da troca de dono).
- **Em cada função:**
  - `SECURITY DEFINER`, `VOLATILE`, `PARALLEL UNSAFE`;
  - **`SET search_path = pg_catalog, pg_temp`** (`pg_temp` por último), com **todo** nome qualificado (`catalogo.…`,
    `auth.uid()`);
  - `SET statement_timeout = '2s'` e `SET lock_timeout = '500ms'`;
  - **`EXECUTE` seletivo:** `REVOKE ALL … FROM PUBLIC, anon, service_role`; `GRANT EXECUTE … TO authenticated`. O papel
    é conferido **dentro** da função: `auth.uid()` não nulo e linha ativa com `papel = 'dono'` em
    `catalogo.membros_loja` para a loja do bairro. Senão, `raise exception` com `errcode = '42501'`;
  - **entrada validada:** taxa com no máximo 2 casas, de 0 a 50,00; nome sem espaço nas pontas, de 2 a 60 caracteres;
    `p_pedido_ref` de até 200 caracteres. Entrada fora disso = exceção;
  - a linha do bairro é travada com `select … for update` antes de comparar a taxa confirmada (`fn_ativar_bairro`);
  - sem SQL dinâmico (`execute`), sem `format` com identificador vindo de fora;
  - o histórico é gravado **na mesma transação**; se ele falhar, nada muda;
  - devolve só `{ ok, bairro_id, ativo, taxa }`, nunca dado de outro bairro nem de membro.
- **Testes (pgTAP, Postgres local, escritos antes da migration):**
  | # | Caso | Esperado |
  |---|---|---|
  | B1 | `anon` executa as duas funções | `permission denied` |
  | B2 | `authenticated` sem linha em `membros_loja`, ou com papel diferente de `dono`, ou de outra loja | `42501`, nada gravado, histórico igual |
  | B3 | `dono` salva bairro novo | nasce `ativo = false`; histórico com `origem = 'painel'` e o uid |
  | B4 | `SET ROLE fn_salvar_bairro_dono`: `update … set ativo = true` | `permission denied` (coluna) |
  | B5 | `SET ROLE fn_ativar_bairro_dono`: `update … set taxa = 1` | `permission denied` (coluna) |
  | B6 | `fn_ativar_bairro` com a taxa confirmada diferente da gravada | exceção, nada muda |
  | B7 | Taxa `-0,01`, `50,01`, `10,005`, nula | recusada pelo `CHECK` e pela função |
  | B8 | **Histórico, dona:** `SET ROLE bairros_hist_dono`: `UPDATE`, `DELETE`, `TRUNCATE` | `permission denied` nos três (o privilégio foi revogado da própria dona) |
  | B9 | **Histórico, cada camada sozinha** (o teste age como superusuário no Postgres local): (a) devolve à dona `UPDATE, DELETE, TRUNCATE` → `UPDATE`/`DELETE` como a dona; (b) além disso, cria uma política permissiva temporária de `UPDATE`/`DELETE` → de novo; (c) `TRUNCATE` como a dona | (a) nenhuma linha muda (a RLS com `FORCE` filtra tudo: 0 linhas, sem erro); (b) exceção do gatilho; (c) exceção do gatilho de `TRUNCATE` (o `TRUNCATE` não passa pela RLS). Em todos, a contagem e o hash do histórico ficam iguais |
  | B10 | Histórico: `UPDATE`/`DELETE` como as roles das funções, `authenticated`, `service_role` | todos falham |
  | B11 | `proconfig`, `prosecdef`, dona e `proacl` explodido de cada função | `search_path` termina em `pg_temp`; `EXECUTE` só `authenticated` (e a dona); nenhum `PUBLIC` |
  | B12 | `search_path` sequestrado (`pg_temp.bairros` criado pelo chamador, `search_path = pg_temp, public`) | a função grava no `catalogo.bairros` de verdade |
  | B13 | Roles: atributos, vínculos, `CREATE` em schema | conforme a tabela acima; nenhum `CREATE` |
  | B14 | Migration: vizinho com taxa nula | recebe a taxa atual do polo, com uma linha no histórico (`origem = 'migration'`); polo com taxa acima de 50 faz a migration parar |
  | B15 | `vw_bairros_web` depois da migration | mostra a taxa própria; a visibilidade do vizinho é a de antes |
  | B16 | Taxa bairro a bairro, antes e depois da migration (seção 2.1), no **retrato real** (os 10 das evidências 1 e 2; na produção, o da releitura congelada do ADR-066) e no cenário sintético; teto | zero diferenças e zero linhas sem par; no retrato real, as 10 taxas iguais às da lista; com os 10 de hoje sem polo, o passo 2 muda 0 linhas e o histórico não ganha linhas; o caso negativo reprova com o código; um bairro de 50,01 faz a pré-checagem parar antes do passo 1; 50,00 passa |
| B17 | **Trava no banco, antes do marco:** `authenticated` com papel `dono` chama `fn_ativar_bairro(…, true)` (e `false`) | `P0001` `ativacao_travada`; `ativo` igual; histórico sem linha nova |
| B18 | `anon`, `authenticated`, `service_role` (com `BYPASSRLS`) e a role de cada função: `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` em `catalogo.marcos` (e `SELECT` para os três primeiros); `authenticated`: `UPDATE catalogo.bairros set ativo` direto; dona, RLS forçada, `relacl` exato, políticas exatas e papéis (contrato de `catalogo.marcos`, seção 2.5) | `permission denied` em todos; os atributos iguais à tabela do contrato |
| B19 | Marco com nome fora da lista conhecida, ou evidência vazia | recusado pelo `CHECK` |
| B20 | **Depois do marco** (gravado pela migration de corte): dono ativa com a taxa certa; não dono; taxa confirmada diferente | ativa e grava histórico; `42501`; exceção, nada muda |

### 2.5 Fechar o caminho antigo de escrita em `public.bairros` (proposta, 08/12)

**O que existe:** a migration `20261005120000_cardapio.sql` criou, para as 8 tabelas do cardápio do `public`, as
políticas "admin insere", "admin altera" e "admin apaga" (`using (public.is_admin())`, que olha o `public.admins`) e deu
`insert, update, delete` a `authenticated`. Na homologação, o usuário de teste está no `public.admins`: ele pode mudar
`public.bairros` direto pela API, **sem** teto, sem histórico e sem a regra "nasce inativo".

**Quem usa hoje (lido no código em 08/12):** o app **só lê** `public.bairros` (`src/lib/cardapioSupabase.ts`, o site;
`src/app/admin/page.tsx`, a contagem do painel). Nenhum código do `src/` escreve nela.

**Proposta, em dois passos:**
1. **Na mesma migration do 2.1 (fecha a escrita):**
   - `drop policy "admin insere" | "admin altera" | "admin apaga" on public.bairros`;
   - `revoke insert, update, delete, truncate on public.bairros from authenticated, anon`;
   - a leitura pública fica como está;
   - **antes de aplicar**, uma leitura dos logs da API da homologação (e da produção, na PROD-01) no mesmo dia: nenhum
     `POST`, `PATCH` ou `DELETE` em `/rest/v1/bairros`. Se houver, parar e ver de onde vem;
   - **teste:** com a sessão do admin de teste, `PATCH /rest/v1/bairros` dá `42501` (sem privilégio), na homologação; e
     pgTAP no local.
2. **Leitura do site passa ao `catalogo`** (seção 5 do plano da ARQ-07): o site lê a `vw_bairros_web` no lugar do
   `public.bairros`. Depois disso, o `public.bairros` fica congelado e sai num PR de limpeza próprio.

**Decisão do Alfredo (08/12): esperar a leitura do site pela view.** A escrita é só no `catalogo`, e um bairro ativado
só aparece no site depois do passo 2. Por isso:
- **Dependência:** a ativação de bairros depende do passo 2 (o site lendo a `vw_bairros_web`).
- **Trava:** a **tela de bairros (2.3)** e o **script de ativação dos 33 (seção 3)** só entram **depois** que o site ler a
  view. A trava é conferida de dois jeitos:
  - **no PR:** o PR da tela e o do script citam o PR (mesclado) da troca de leitura; sem ele, o revisor recusa;
  - **na execução:** o script, antes de qualquer escrita, confere que a versão publicada do site lê a view (por exemplo,
    um teste do `src/lib/cardapioSupabase.ts` na `main` que falha se ele ler `public.bairros`) e **para** se não ler.
- Nenhuma função grava em `public.bairros`; o caminho antigo é fechado no passo 1.

**Trava no banco (09/12, ajuste do parecer do ChatGPT): a `fn_ativar_bairro` confere o corte.** As duas travas acima
(PR e script) dependem de gente e de ferramenta; esta vale para qualquer chamador, inclusive a tela e o script:
- **tabela `catalogo.marcos`** (`nome text primary key`, com `CHECK` na lista fechada de marcos conhecidos, hoje só
  `'site_le_vw_bairros_web'`; `registrado_em`; `evidencia text not null`, de 10 a 500 caracteres, com o PR mesclado e o
  commit publicado da troca de leitura). **Ninguém mais escreve**: sem `INSERT`, `UPDATE` ou `DELETE` para
  `authenticated`, `anon`, `service_role` nem as roles das funções; a `fn_ativar_bairro_dono` só tem `SELECT`;
- **contrato de acesso de `catalogo.marcos` (parecer do ChatGPT, 09/12, manhã):**

  | Item | Esperado |
  |---|---|
  | Dona | **`marcos_dono`**, dedicada (`NOLOGIN`, `NOBYPASSRLS`, `NOINHERIT`, não superusuário), no padrão do ADR-060; não é membro de nenhuma role |
  | RLS | `relrowsecurity = true` e **`relforcerowsecurity = true`** (vale também para a dona) |
  | ACL (`relacl`) | exatamente `{marcos_dono=arwdDxtm/marcos_dono,fn_ativar_bairro_dono=r/marcos_dono}`: `REVOKE ALL … FROM PUBLIC, anon, authenticated, service_role` na mesma migration, **sem depender** de o schema não ter privilégio padrão |
  | ACL efetiva | `anon`, `authenticated`, `service_role` e `fn_ativar_bairro_dono`: nenhum `INSERT`, `UPDATE`, `DELETE`, **`TRUNCATE`**, `REFERENCES` nem `TRIGGER`; `SELECT` só para a `fn_ativar_bairro_dono` |
  | Políticas | `marcos_ler` (`SELECT` para `fn_ativar_bairro_dono` e `marcos_dono`, `using (true)`); `marcos_corte` (`INSERT` só para `marcos_dono`, `with check (nome = 'site_le_vw_bairros_web')`); `marcos_reverter` (`DELETE` só para `marcos_dono`, mesmo nome). Nenhuma outra |
  | Papéis | nenhuma de `anon`, `authenticated`, `service_role` e `fn_ativar_bairro_dono` é membro da `marcos_dono`, direto ou herdado (`pg_has_role … 'MEMBER'`) |
  | Quem grava | só a **migration de corte**, com `set local role marcos_dono` (e a de reversão, igual). O `service_role` tem `BYPASSRLS` no Supabase, mas sem `GRANT` não lê nem escreve |

  **Protótipo** (`scripts/banco/testar-trava-ativacao-pg.sh`, **45/45** em 09/12):
  - **modelo do Supabase:** roles `anon`, `authenticated` e `service_role` (esta com `BYPASSRLS`); privilégios padrão
    de tabela do Supabase no `public` e, no pior caso, também no `catalogo`;
  - **confere tudo o que a tabela acima lista,** e tenta escrever na tabela com cada role (incluindo `TRUNCATE`);
  - **corte e reversão:** o corte é feito como `marcos_dono`; o corte repetido para com erro (B21); a reversão volta a
    travar ativar e desativar (B21).
  
  **Achado do protótipo:** com privilégio padrão no schema, uma tabela nova **sem** `revoke` nasce com escrita para
  `anon`, `authenticated` e `service_role`. O teste prova que o modelo está ativo. Por isso, **toda tabela nova do
  `catalogo` desta fatia (`bairros`, histórico, `marcos`) começa com `REVOKE ALL … FROM PUBLIC, anon, authenticated,
  service_role`**, e o pgTAP confere a ACL exata, não só a ausência de um privilégio;
- **quem grava o marco:** uma **migration de corte** própria, aplicada pela fase de produção (homologação primeiro), só
  depois que o PR da troca de leitura estiver mesclado **e** publicado, e o E2E da homologação mostrar o site lendo a
  view. A migration de corte confere, antes de gravar, que a `vw_bairros_web` existe e tem os mesmos bairros ativos do
  `public.bairros` (zero diferenças), senão para;
- **na `fn_ativar_bairro`**, depois da checagem do papel `dono` e antes de comparar a taxa: se não existir o marco,
  `raise exception 'ativacao_travada…' using errcode = 'P0001'`. Vale para **ativar e desativar** (enquanto o site lê
  `public.bairros`, nenhuma das duas aparece no site);
- **testes:** B17 a B20 no pgTAP da migration. O mecanismo já foi **provado num protótipo** no Postgres local
  (`scripts/banco/testar-trava-ativacao-pg.sh`, 12/12 na madrugada de 09/12 e 45/45 de manhã, com o Supabase modelado): antes do marco o dono não ativa nem desativa
  (`ativacao_travada`) e o bairro fica inativo; `authenticated` e a role da função não gravam o marco; `authenticated`
  não muda `ativo` direto; marco fora da lista é recusado; depois do marco o dono ativa, o não dono recebe `42501` e a
  taxa confirmada diferente é recusada; o `CHECK` aceita 50,00 e recusa 50,01 e -0,01.

**Sequência do corte (decisão do Alfredo, 09/12): a migration do marco é um passo SEPARADO.**

Ordem obrigatória, por alvo (homologação primeiro, depois a produção pela PROD-01). Cada passo é um PR ou uma aplicação
própria; **nenhum** passo vai junto com outro:

| # | Passo | Estado da ativação depois do passo |
|---|---|---|
| 1 | Migration do 2.1 (tabelas, funções, `catalogo.marcos` **vazia**) aplicada | travada (`ativacao_travada`) |
| 2 | PR da troca de leitura do site (site **e** contagem do painel em `src/app/admin/page.tsx` passam à `vw_bairros_web`) mesclado pelo Alfredo e **publicado** | travada |
| 3 | **Verificação** pelo critério abaixo, escrita no PR da migration de corte, com data e evidência | travada |
| 4 | **Migration de corte**, só com o `insert` do marco, em PR próprio, aplicada pelo wrapper | liberada |

**Critério de verificação (passo 3).** Todos os itens, por alvo; se **um** falhar, a migration de corte **não** é
aplicada:
- **(a) versão publicada:** o deploy que serve o alvo (Production para a produção; a prévia da homologação para a
  homologação) está pronto e foi feito de um commit que **contém** o merge do PR da troca de leitura
  (`git merge-base --is-ancestor <merge> <commit publicado>`). O commit publicado vem do painel ou da API da hospedagem,
  não da `main`;
- **(b) código:** na `main`, o teste que falha se o site ou o painel lerem `public.bairros` está verde, e não há
  leitura de `bairros` fora da view no `src/`;
- **(c) comportamento no ar:** o E2E (homologação) ou um teste só de leitura (produção) abre o carrinho e confere que a
  lista de bairros e as taxas são iguais às da `vw_bairros_web`, e que a rede mostra a leitura da view e **nenhum**
  pedido a `/rest/v1/bairros`;
- **(d) logs:** os logs da API do alvo, nas 24 horas depois da publicação, têm leituras da `vw_bairros_web` e
  **nenhuma** leitura de `/rest/v1/bairros` vinda do site ou do painel;
- **(e) paridade:** zero diferenças entre os bairros ativos da `vw_bairros_web` e os do `public.bairros` (nome e taxa).
  A própria migration de corte repete esta conferência antes de gravar e para se houver diferença;
- **(f) registro:** o PR da migration de corte cita o PR mesclado da troca de leitura, o commit publicado e a evidência
  de (a) a (e). Sem isso, o revisor recusa.

**Como desfazer.**
- **O corte, antes de qualquer ativação:** uma migration de reversão versionada, em PR próprio, faz
  `delete from catalogo.marcos where nome = 'site_le_vw_bairros_web'` (como `marcos_dono`, pela política `marcos_reverter`; ninguém mais tem
  `DELETE`). A `fn_ativar_bairro` volta a responder `ativacao_travada`. Nada mais muda.
- **A troca de leitura do site, depois do corte:** a ordem é a **inversa**: primeiro a reversão do marco (a ativação
  trava de novo), **depois** o site volta a ler `public.bairros` (revert do PR ou volta do deploy). Nunca o site antes
  do marco, para não haver um intervalo em que se ativa um bairro que o site não mostra.
- **Bairros ativados ou desativados enquanto o marco existiu:** continuam como estão no `catalogo`. A reversão **não**
  os desfaz; ela grava no registro a lista das diferenças entre os ativos do `catalogo` e os do `public.bairros`, e o
  Alfredo decide o que fazer, por script de correção, se for o caso.
- **Teste (B21; provado no protótipo em 09/12, manhã, 45/45; entra no pgTAP da migration):** depois da reversão, o dono volta a receber
  `ativacao_travada` em ativar e desativar; reaplicar o corte com o marco já gravado **para** com erro, sem duplicar.

**Leitura dos logs: condição mantida (09/12).** Antes da migration que revoga a escrita antiga em `public.bairros`
(passo 1), a leitura dos logs da API do mesmo dia, sem nenhum `POST`, `PATCH` ou `DELETE` em `/rest/v1/bairros`, é
**condição**: sem a leitura registrada no PR, a migration não é aplicada. Se aparecer escrita, parar e ver de onde vem.

**As outras 7 tabelas do `public`** (categorias, produtos, opções, loja, horários, cupons) têm o mesmo caminho pelo
`public.admins`. Elas ficam fora desta fatia. O mesmo fechamento vale para cada uma quando a tela dela passar ao
`catalogo`. A `salvar_loja` já escreve no `catalogo` com o papel `dono`.

### 2.6 Provisionar o dono ativo na homologação (passo revisado, 09/12; **não executado**)

Hoje nenhum usuário tem papel `dono` no `catalogo` da homologação (seção 1): a `salvar_loja` e as funções desta fatia
recusam todo mundo. O passo abaixo é o caminho, e **só roda com OK do Alfredo**. **Antes do OK (decisão de 09/12):** o
ChatGPT (GOV-01) audita este desenho; o uid e o OK só são pedidos depois do parecer.
1. **Quem:** o usuário de teste do Auth da homologação (o mesmo do E2E). O Alfredo informa o **uid** dele (não o
   e-mail), lido no painel do Auth da homologação. O uid entra no script versionado; e-mail e senha, nunca.
2. **Como:** um script de correção versionado, `supabase/correcoes/<AAAAMMDD>_dono_homolog.sql`, com SHA-256 no
   `supabase/correcoes/SHA256SUMS`, mesclado na `main` por PR revisado, e rodado por
   `scripts/banco/supabase-alvo.sh homolog corrigir …` (ADR-064: `main` = `origin/main`, árvore limpa, ref digitado,
   registro, `conferir` depois). Na produção, nunca por este caminho.
3. **O que o script faz, numa transação, com asserções antes e depois:**
   - **primeiro, o lock transacional da loja** (parecer do ChatGPT, 09/12, manhã):
     `select pg_advisory_xact_lock(hashtextextended('catalogo.membros_loja:dono:' || '<loja>', 0))`, com
     `lock_timeout` de 10 s. Duas rodadas ao mesmo tempo ficam em fila: a segunda espera a primeira terminar, depois vê o
     dono e para. O lock é **por loja** (lojas diferentes não se bloqueiam) e solta sozinho no `commit` ou no `rollback`;
   - confere que existe **exatamente um** `auth.users` com esse uid, e que a loja `…0001` existe;
   - confere que **não** há `dono` ativo na loja (se houver, para: nada a fazer);
   - `insert into catalogo.membros_loja (loja_id, user_id, papel, ativo) values ('…0001', '<uid>', 'dono', true)`
     (a unicidade `(loja_id, user_id)` impede duplicar; se a linha existir inativa ou como `atendente`, o script para e
     relata, sem mudar);
   - confere depois: **um** `dono` ativo na loja, e o total de linhas de `membros_loja` aumentou de exatamente 1;
   - não toca em `public.admins` nem em nenhuma outra tabela.

   **Teste de concorrência** (`scripts/banco/testar-dono-concorrencia-pg.sh`, Postgres 17 local, **6/6** em 09/12):
   - **controle sem o lock:** duas sessões com uids diferentes criam **2 donos**; a corrida existe e o teste a enxerga;
   - **com o lock:** exatamente **1** dono, e a segunda sessão para com `ja_ha_dono_ativo`;
   - rodada repetida, uid inexistente e usuário já com linha param sem mudar nada;
   - lojas diferentes não se bloqueiam.

   **Restrição única: decidido pelo Alfredo em 09/12, manhã: NÃO haverá restrição única de um dono por loja.** Fica só
   o lock transacional por loja (acima), que serializa o provisionamento. Uma loja pode ter mais de um dono (sócios).
   **Condição registrada:** o fluxo futuro de gestão de membros (painel, DES-45 ou card próprio) **não pode remover nem
   desativar o último dono ativo** de uma loja. A checagem fica na função que desativa ou rebaixa o membro, sob o mesmo
   lock por loja, com pgTAP (último dono → recusa; com dois donos → desativa um e sobra um; duas desativações
   concorrentes dos dois últimos → uma passa e a outra é recusada).
4. **Depois:** o `conferir` e a `deriva` (a referência não muda: `membros_loja` não está na conferência de privilégio);
   E2E da homologação com o "dono entra"; a `salvar_loja` aceita esse usuário (teste manual do Alfredo no `dev:homolog`).
5. **Desfazer:** outro script versionado que faz `update … set ativo = false` nessa linha (sem apagar), pelo mesmo
   caminho.

## 3. Script de ativação dos 33 (só desenho; o Alfredo roda, a pedido do proprietário)

**Por que um script:** a tela só chega depois das fatias da cotação. O proprietário pode pedir a ativação de bairros da
expansão antes disso. **Não há SQL direto no banco** (ADR-064), **não há service role** e **não há "ativar todos"**.

**Pré-requisitos (cada um com OK próprio):**
1. As migrations do item 2.1 e as funções do 2.2, aplicadas na homologação e depois na produção, pela fase de produção
   (PROD-01).
2. Os 33 bairros **inseridos inativos**, com taxa e polo, por migration ou seed revisado. A origem dos dados fica
   registrada: o documento v2.0 e a confirmação do proprietário.
3. O Alfredo com papel `dono` no ambiente em que o script roda.
4. **Trava (decisão de 08/12):** o site lendo os bairros da `vw_bairros_web` (seção 2.5, passo 2), já publicado. Sem
   isso, o script não roda.

**Entrada:** um arquivo `pedidos/bairros/AAAA-MM-DD-ativacao.csv`, guardado fora do repositório do app (pasta
`pedidos/` local, no `.gitignore`). Ele tem **uma linha por bairro**, com estas colunas:
- `codigo`;
- `taxa_confirmada` (em reais, com duas casas);
- `acao` (`ativar` ou `desativar`);
- `pedido_ref`: a referência ao pedido do proprietário, por exemplo "pedido do proprietário de 10/12, mensagem de
  WhatsApp". **Sem telefone e sem conteúdo pessoal.**

Não existe curinga, intervalo nem "todos".

**Como roda (desenho):**
1. `node scripts/bairros/ativar.mjs --arquivo <csv> --projeto homolog|producao`:
   - o ref do projeto vem de uma **lista fechada no script**;
   - para a `producao`, o Alfredo **digita o ref** para confirmar, como no `deriva`.
2. **Login como usuário `dono`:** a senha vem do KeePassXC pelo lançador, no padrão do TEST-4. Ela nunca vai para
   arquivo, argumento ou log. O script usa só a chave pública e a sessão desse usuário: as funções do 2.2 fazem a
   checagem do papel e gravam o histórico. **Sem chave secreta.**
3. **Primeiro, ensaio (o padrão):** o script lê o estado atual de cada bairro do arquivo e imprime uma tabela com o
   código, o nome, a taxa gravada, a taxa confirmada, o estado atual, a ação e o resultado esperado.
   **Recusa o arquivo inteiro** se:
   - um código não existir;
   - um código estiver repetido;
   - uma taxa confirmada for diferente da gravada;
   - uma taxa estiver fora de 0 a 50 ou for nula;
   - um bairro já estiver no estado pedido;
   - o arquivo tiver mais de 33 linhas.
4. **Aplicar:** só com `--aplicar` e com o Alfredo digitando o número de linhas. Cada linha é uma chamada à
   `fn_ativar_bairro`. Se uma falhar, o script para. As linhas já aplicadas ficam no histórico e no relatório; o script
   não desfaz sozinho. Para desfazer, roda um arquivo com `desativar`.
5. **Relatório:** um arquivo `pedidos/bairros/AAAA-MM-DD-resultado.txt` com:
   - o hash SHA-256 do CSV;
   - a hora;
   - o projeto;
   - o resultado de cada linha;
   - uma releitura do estado final.

   Um resumo de uma linha vai para o cofre (30 Decisões ou 60 Entregas), sem dados pessoais.
6. **Ordem:** primeiro na homologação, com os 33 inseridos lá, e depois na produção.

**Testes do script (escritos antes do código):** recusa de arquivo inválido em cada caso do passo 3; o ensaio não
escreve nada (contagem do histórico igual antes e depois); recusa de projeto fora da lista e de ref digitado errado; uma
falha no meio para o script e o relatório mostra o que foi aplicado; nada de senha no relatório nem na saída.

## 4. O que fica aberto
- ~~Se os 33 herdam a taxa por `polo_id` ou têm taxa própria~~ **Decidido em 08/12: taxa própria, obrigatória.** O
  papel do polo (visibilidade, agrupamento) fica para uma fatia própria.
- ~~Evidência 2~~ **Medida em 09/12 (v2):** `0|0|10`, 10 bairros, 0 diferenças contra a exportação de 06/12 (seção
  2.1). A reconciliação definitiva com a produção é na releitura congelada do ADR-066 (gate).
- Como o bairro do cliente é descoberto (lista ou CEP) e onde ficam os polígonos (pendências da v2.0).
- Um usuário `dono` na homologação: passo revisado na seção 2.6, **aguarda a auditoria do ChatGPT** do desenho; o uid e
  o OK do Alfredo vêm depois.
- ~~Restrição única de um dono por loja~~ **Decidido em 09/12: não haverá**; só o lock. O fluxo de gestão futuro não pode
  remover o último dono ativo (seção 2.6).
- Migration de corte (marco `site_le_vw_bairros_web`): passo separado, só depois do site publicado e verificado pelo
  critério da seção 2.5 ("Sequência do corte"), com reversão e B21.
