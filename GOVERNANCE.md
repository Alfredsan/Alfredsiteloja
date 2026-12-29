# GOVERNANCE.md: protocolo de governança (Pizzaria Chefe Paulista)

> **Versão:** v3.2, 29/12/2026 (vale a partir do merge do PR que a traz; antes dele, vale a v3.1). Muda quem executa em banco
> remoto: só o Alfredo (seção 0, R5 e itens 3 e 5).
> **A cópia do OpenBot deve ser idêntica a esta**, byte a byte, conferida por SHA-256 contra a versão da `main` depois
> do merge. Mudança só por PR neste repositório, com versão e data novas neste cabeçalho.

**Ambiente compartilhado:** Supabase `Chefe Paulista Homologação`.
**Arquitetura:** uma fonte única de verdade no banco de dados, com duas frentes isoladas em contas GitHub/Vercel
distintas.

**Isolamento é de credencial e identidade, não silo:** cada frente usa as próprias contas e chaves, e as duas seguem
vendo o repositório, os PRs, o contrato de dados e o KANBAN. Segredos e registros restritos do cofre ficam fora dessa
visibilidade.

---

## 0. Precedência

1. Este arquivo **não revoga** o `CLAUDE.md`, os ADRs nem as regras permanentes do projeto. Em caso de conflito, valem
   eles, e este arquivo é corrigido.
2. **Nada é aplicado na homologação ou na produção** sem, juntos, os requisitos abaixo (R1 a R5):
   - **R1** OK expresso do Alfredo, dado para aquela aplicação;
   - **R2** migration (ou script de correção) versionada no repositório **e já na `main`, por PR mergeado**;
   - **R3** CI verde no SHA exato que será aplicado;
   - **R4** parecer do ChatGPT (GOV-01);
   - **R5** aplicação **pelo Alfredo**, pelo wrapper com a trava do ref, conforme o item 3(c).
   O único afastamento é a exceção temporária do item 3, e só nos requisitos que ela disser expressamente que dispensa.
3. **SQL e migration, em três situações distintas:**
   - **(a) Banco local descartável, com dados sintéticos:** permitido a **qualquer agente**. Banco criado e apagado na
     própria máquina (por exemplo, Postgres em Docker sem porta publicada), sem backup, dump ou dado real, sem rede para
     banco remoto e sem credencial de banco remoto. Serve para testar migration, pgTAP e consulta antes do PR.
   - **(b) Diagnóstico somente leitura em banco remoto** (homologação, produção ou outro projeto): **o Alfredo**,
     por script versionado, **ou o Claude Code**, com OK do Alfredo para aquela leitura, credencial fornecida por ele numa
     variável da sessão (nunca em arquivo) e sessão com `default_transaction_read_only=on`. Não escreve nada, nem tabela
     temporária. **Dump não é diagnóstico:** segue o item 3(c), embora só leia.
   - **(c) Escrita e dump em banco remoto** (migration, reparo do histórico, carga, script de correção, qualquer outra
     escrita e todo dump), na homologação ou na produção: **só o Alfredo executa**, em terminal próprio, **sem agente na
     sessão**, com os requisitos R1 a R5 do item 2. Em cada etapa:
     - alvo e conteúdo conferidos antes (ref, commit e SHA-256 do arquivo), uma migration por vez;
     - um OK para aquela etapa, que não vale para a seguinte;
     - a confirmação do CLI do Supabase é respondida por ele, na hora. É **vedado** passar `--yes` ao CLI do Supabase,
       definir `SUPABASE_YES` ou automatizar essa confirmação de qualquer outra forma;
     - **parada na primeira divergência**: nada é repetido nem corrigido na hora, e a correção vem por PR.
     A senha do banco fica **sob custódia do Alfredo**. O Claude Code prepara o comando, o resultado esperado e o critério
     de parada, e confere depois a saída já sem dado sensível. **Nenhum agente** executa escrita ou dump em banco remoto
     nem guarda credencial dele (URL de conexão, senha ou chave de serviço), em arquivo, variável ou pasta acessível a ele.
     Fora a leitura do item 3b feita pelo Claude Code, nenhum agente abre conexão direta com banco remoto.
   - **Exceção temporária**, só quando o Alfredo não puder executar pelo wrapper: OK **escrito** do Alfredo, registrado em ADR
     **antes** da mudança, com **escopo** (o que pode mudar, em qual banco), **prazo**, **qual agente** executa e
     **quais requisitos do item 2 ele dispensa, nomeados um a um** (por exemplo: "dispensa R2, R3 e R5"). Requisito não
     nomeado continua valendo; R1 nunca é dispensado, e a vedação de automatizar a confirmação do CLI também não. O que passar do escopo, do prazo ou dos requisitos dispensados é
     deriva (ADR-064). A mudança feita pela exceção entra depois por PR, com CI e parecer GOV-01.
4. **Merge na `main` é só do Alfredo** (regra 10 do `CLAUDE.md`).
5. **Nenhuma alteração direta no banco remoto** fora de PR revisado e do wrapper com a trava do ref (ADR-064): nem SQL
   Editor, nem `psql` à mão, nem painel de tabelas, nem "só para testar". Diagnóstico é só leitura (item 3b). O único
   afastamento é a exceção temporária do item 3, nos requisitos que ela dispensar expressamente. O banco local
   descartável do item 3a não é "banco" para esta regra.
6. **Parecer do GOV-01 por head:** antes de qualquer merge, o ChatGPT dá parecer sobre o head exato do PR. Commit novo
   no PR pede parecer novo.
7. **Nenhum agente lê, imprime ou cola arquivos `.env*`** (nem trechos, nem valores), em nenhuma das frentes.
8. **Cada agente commita com identidade git própria** (nome e e-mail dele), nunca com a do Alfredo nem com a de outro
   agente.

---

## 1. Nomes e papéis

| Nome | Papel |
|---|---|
| **Alfredo** | Responsável pelo projeto. Decide, dá os OKs e faz todos os merges. |
| **Claude Code** | Backend, banco, regras de negócio e consolidação no repositório principal. Guardião do contrato de dados (`docs/contrato-dados.md`). |
| **OpenBot** | Aplicativo (interface) onde os agentes da frente visual operam: laboratório de UI/UX e componentes isolados, em conta GitHub/Vercel própria. |
| **Alfa** | Agente orquestrador do OpenBot: coordena os demais agentes que rodam nele. O nome dele aparece nos relatórios. |
| **ChatGPT (GOV-01)** | Auditor externo de segurança e banco, só leitura. O parecer é opinião, não ordem. |
| **Gemini** | Revisor externo (segunda opinião de código e ideias de design). O parecer é opinião, não ordem. |

**As regras deste arquivo valem para o OpenBot como um todo e para todos os agentes que rodam nele, incluindo o Alfa.**
Os demais agentes (Codex, GOV-02; DeepSeek) seguem o `CLAUDE.md`.

### Claude Code (backend, núcleo e consolidação)
- **Prepara, em PR**, tudo o que muda a fundação. A aplicação segue a seção 0.
  - Tabelas, colunas, índices e migrations no Supabase.
  - Políticas de RLS, Auth e triggers.
  - Regras de negócio: cardápio real, lista completa de bairros e taxas de entrega, fluxo de checkout de pagamento,
    com o gateway definido em ADR.
- Consolida no repositório principal os componentes de UI aprovados, por card e em branch própria.
- Mantém `docs/contrato-dados.md` em dia no mesmo PR de qualquer mudança de schema, RLS ou regra (regra 12).

### OpenBot e seus agentes, incluindo o Alfa (frente visual)
- Constrói e refina telas, layout, espaçamento e tipografia seguindo as referências aprovadas (seção 3).
- Lê o Supabase **só pela chave anon (publishable)**, dentro do que a seção 2 permite.
- **A autonomia do Alfa** (commits, branches e deploys) vale **só no repositório e na Vercel do próprio OpenBot**. Fora
  deles, nenhum agente do OpenBot escreve, publica nem faz deploy.
- **O app do GitHub do OpenBot** tem permissão **só no repositório do OpenBot** ("Only select repositories"). Não tem
  acesso ao repositório principal; mudança nessa permissão só pelo Alfredo, registrada em ADR.
- **Não pode:**
  - criar ou alterar migrations, ou executar migration ou SQL em banco remoto (o banco local descartável do §0, item
    3a, é permitido);
  - alterar políticas de RLS ou regras de autenticação;
  - ter no ambiente dele (arquivos, variáveis ou pastas acessíveis aos agentes) **URL de conexão direta ao banco, chave
    de serviço (`service_role`) ou outra chave secreta do banco, nem token de pagamento de produção**;
  - alterar o cálculo de frete por bairro ou o fluxo de checkout de pagamento (gateway definido em ADR);
  - gravar, sobrescrever ou apagar registros no banco de homologação.
- **O `AGENTS.md` do OpenBot** cita este arquivo e a seção 0, e não a contradiz. Em conflito, vale este arquivo, e o
  `AGENTS.md` é corrigido.

#### Inventário dos agentes do OpenBot

Mantido pelo Alfa: agente novo, ou mudança de ferramenta ou permissão, entra aqui por PR antes de ser usado.

| Agente | Função | Pode (só no repositório e na Vercel do OpenBot) | Não pode |
|---|---|---|---|
| Alfa (orquestrador) | Coordena os demais agentes, consolida as entregas e abre os relatórios técnicos | shell, git (commit, branch, push) e deploy de preview | merge ou push no repositório principal; banco fora da seção 2 |
| Integração de Dados | Camada de leitura do cardápio e do painel | shell e git | escrita no banco; leituras fora do contrato de dados |
| Guardião da Interface | Telas do cardápio e do painel | shell e git | mudar regra de negócio ou o fluxo de pagamento |
| Preview e Entrega | Dependências, previews e testes de fumaça | shell, git e deploy de preview | ler ou imprimir `.env*`; promover para produção |
| Design Artista | Consultoria visual e mockups | só leitura e relatórios | editar código |

---

## 2. O que a chave anon pode fazer

- **Só as leituras listadas no contrato de dados** (`docs/contrato-dados.md`, seção 8): `GET`, com lista explícita de
  campos, filtro por `loja_id` e ordenação por `posicao`.
- **Só as funções do banco aprovadas e registradas no contrato.** Hoje nenhuma: a lista nasce vazia e cada função entra
  por PR, com versão nova do contrato.
- **Nenhuma escrita** (`POST`, `PATCH`, `PUT`, `DELETE`), nem pela API nem por função.
- Consulta fora da lista = pedido de campo ou consulta nova (seção 5), não improviso.

---

## 3. Referências visuais e estrutura das telas

### 3.1 Referências
1. **`Referência Mapa e Rodapé - Seleção/Carrinho`**
   - **Extrair apenas:** a exibição e o posicionamento do **mapa** (localização fixa da pizzaria; provedor de mapa: a decidir) e o desenho
     das barras fixas, na distribuição da seção 3.2.
   - **Descartar:** o layout da home e qualquer lógica de taxas ou bairros desta referência.
2. **`Referência Visual Refinada`**
   - **Extrair apenas:** a direção estética geral (tema claro, espaçamento, tipografia e limpeza visual) para a
     **vitrine da loja** e o **painel administrativo**.
   - **Descartar:** dados mockados ou listas incompletas de bairros.
3. **Aprovação visual:** a direção destas duas referências está aprovada pelo Alfredo para implementação, desde que não
   viole as regras de negócio vigentes nem as regras do `CLAUDE.md` (cores do tema, movimento reduzido, comparação no
   `tools\`).

### 3.2 Estrutura das telas (decisão do Alfredo, 17/12)
- **Globais, em todas as telas, inclusive Favoritos:**
  - barra superior: ícone da loja, botão do WhatsApp e status aberto/fechado;
  - barra de navegação inferior;
  - pílula vermelha do carrinho.
- **Exclusiva do cardápio:** a barra de categorias.

**A CONFIRMAR** (complementos; valem como proposta até a confirmação do Alfredo):
1. A pílula do carrinho só aparece com item no carrinho e some no checkout, no pagamento e na confirmação.
2. O conteúdo de cada tela reserva espaço para as barras fixas (nada fica escondido atrás delas).
3. O status aberto/fechado vem dos horários do banco, no fuso `America/Sao_Paulo`, e o número do WhatsApp vem do
   banco; nenhum dos dois fica escrito no código do repositório público.

**A DECIDIR:** o comportamento das telas com a loja fechada.

### 3.3 Favoritos, pedido e conta (decisão do Alfredo, 17/12)
- Os favoritos ficam **no próprio aparelho** do cliente.
- O pedido é feito **sem login**.
- Conta de cliente só **depois** que o fluxo principal estiver validado e rodando.

---

## 4. Travas técnicas e combinados

### Travas técnicas (o sistema impede)
- A **chave de serviço não existe no ambiente do front**: o front só tem a chave publishable.
- A **conta do front não tem escrita no repositório principal**: ela não faz push nem merge ali.

### Condições técnicas a comprovar (não declaradas verificadas na homologação)
Valem como requisito; só contam como cumpridas com prova registrada (pgTAP no banco local descartável e leitura
somente leitura do banco remoto, item 3b), feita depois da reconciliação da deriva da homologação (card DRIFT-HOM-01).
- **RLS habilitada e fechada:** o papel anon só tem as leituras da seção 2; escrita exige usuário autenticado e
  administrador.
- **Privilégios efetivos:** anon e authenticated sem escrita fora do previsto, inclusive por herança de papéis e por
  função com privilégio do dono; execução de função revogada de `public` quando a função não for para a API.

### Combinados (dependem de disciplina; o descumprimento é parada segura)
- Não executar SQL nem migration em banco remoto, nem pedir a quem tem acesso que execute "só para testar" (o banco
  local descartável do §0, item 3a, é permitido).
- Seguir as referências da seção 3 e o contrato de dados.
- Usar só as leituras e funções da seção 2.
- Regras de dados de teste e janelas (seção 6).
- Formato do pedido de campo novo (seção 5) e parada segura (seção 7).

---

## 5. Pedido de campo, tabela ou consulta nova

Quem precisa de algo que não existe **não cria**. Abre um pedido neste formato, e o Claude Code avalia e prepara em PR:

```text
PEDIDO DE CAMPO NOVO
- Quem pede:
- Tela e uso (o que o usuário vê ou faz):
- O que falta (tabela, coluna ou consulta):
- Tipo e exemplo de valor (fictício):
- Leitura pelo visitante (anon), só pelo admin, ou escrita:
- Tem dado pessoal? (sim/não; se sim, qual)
- O que acontece na tela enquanto não existir:
- Prazo desejado:
```

Sem chave, URL de projeto, token nem dado real de cliente no pedido.

---

## 6. Dados de teste e janelas na homologação compartilhada

### Dados de teste
- **Só dados fictícios:** nenhum dado real de cliente ou pedido, nem cópia da produção.
- **Identificáveis:** todo registro de teste leva o prefixo `TESTE-` no texto e dados claramente falsos: e-mail
  `@exemplo.invalid` e telefone fictício com DDD `00`.
- **Só por script aprovado:** dado de teste entra e sai por script versionado no repositório, que apaga o que criou e só
  o que criou, aplicado conforme a seção 0. Nunca à mão.
- **Registros estruturais** (loja, cardápio, bairros, horários, cupons) não são criados, alterados nem apagados para
  teste.

### Aviso antes de janelas
- Antes de qualquer janela na homologação (carga, correção, E2E, ensaio, inventário), quem vai executá-la avisa o
  Alfredo com antecedência: data e hora, duração prevista, o que muda e o que pode ficar fora do ar.
- O Alfredo repassa o aviso à outra frente, que pausa os testes contra a homologação durante a janela.
- Ao fim, quem executou avisa que acabou e o resultado (só ids e contagens).

---

## 7. Parada segura

**Pare imediatamente e reporte ao Alfredo**, sem tentar "corrigir por cima" com script destrutivo, se encontrar:

- divergência de schema, erro de RLS ou conflito de dados no Supabase compartilhado;
- deriva de privilégio (ADR-064);
- **segredo exposto** (chave, token, senha) em código, log, commit, PR, print ou mensagem;
- **dado pessoal exposto** (nome, telefone, e-mail, endereço, CPF de cliente) fora do lugar autorizado.

No caso de segredo ou dado pessoal:
- **não copie nem repita o valor**, nem no relato;
- informe só onde está (arquivo e linha, commit, PR, URL) e desde quando, se souber;
- não apague histórico, não reescreva commits e não troque credenciais por conta própria: a contenção é decidida pelo
  Alfredo.
