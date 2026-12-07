# ADM-BAIRROS: bairros e taxas no painel, mais o script de ativação (só desenho)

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
- `check (taxa is null or (taxa >= 0 and taxa <= 50.00))`. O `null` só vale para bairro com polo (regra "taxa ou polo",
  ADR-054). O teto fica numa única constante da migration, e mudar o teto é por PR.
- `ativo boolean not null default false`. Os bairros que já existem mantêm o valor de hoje.
- Colunas `atualizado_por uuid` e `atualizado_em timestamptz`, preenchidas **só pela função**.
- Tabela `catalogo.bairros_historico`, **só de inserção**:
  - colunas: `id`, `bairro_id`, `campo` (`taxa`, `ativo`, `nome`, `polo_id`), `valor_antigo`, `valor_novo`, `autor`
    (uid ou `script:<nome>`), `origem` (`painel` ou `script`), `pedido_ref`, `em`;
  - sem `update` e sem `delete` para ninguém, nem para o dono da função. O pgTAP prova isso;
  - sem dado de cliente.
- O `public.bairros` antigo recebe o mesmo teto **enquanto existir**, para as duas tabelas não divergirem.

### 2.2 Servidor
- `validarEntrega.ts` (tarefa 014) recusa taxa negativa, acima de R$ 50,00 ou com mais de 2 casas, com mensagem clara.
- Toda escrita passa por **funções `SECURITY DEFINER`** que checam o papel `dono` (no padrão da `salvar_loja`). A escrita
  nunca passa pela RLS de `public.admins`:
  - `fn_salvar_bairro`: cria ou edita nome, taxa e polo. **Nunca mexe em `ativo`**, e um bairro novo nasce inativo;
  - `fn_ativar_bairro(p_bairro, p_taxa_confirmada, p_ativar boolean, p_pedido_ref text)`:
    - ativa ou desativa **um** bairro;
    - recusa se a taxa confirmada for diferente da taxa gravada. Assim, quem ativa viu a taxa certa;
    - grava o histórico na mesma transação.
- Toda mudança de taxa ou de `ativo` entra na `versao_dados` da cotação e invalida o cache do cardápio (ARQ-07).

### 2.3 Tela (card ADM-BAIRROS; entra depois das fatias da cotação)
- Uma lista com nome, taxa, polo e estado.
- Para editar um bairro, um formulário que **não tem** o campo "ativo".
- O botão **"Ativar"** abre uma confirmação: "Ativar *Bairro X* com taxa *R$ Y*?". Há o mesmo botão para desativar.
- Não há ativação em massa.
- O histórico de cada bairro aparece na própria tela.
- É preciso um usuário com papel `dono` na homologação (seção 1).
- Os testes são escritos antes do código:
  - pgTAP do `check`, do default, do histórico só de inserção e da recusa sem papel `dono`;
  - unitários do `validarEntrega.ts`;
  - E2E: criar → nasce inativo → ativar com confirmação → aparece no site → histórico mostra quem e quando.

## 3. Script de ativação dos 33 (só desenho; o Alfredo roda, a pedido do proprietário)

**Por que um script:** a tela só chega depois das fatias da cotação. O proprietário pode pedir a ativação de bairros da
expansão antes disso. **Não há SQL direto no banco** (ADR-064), **não há service role** e **não há "ativar todos"**.

**Pré-requisitos (cada um com OK próprio):**
1. As migrations do item 2.1 e as funções do 2.2, aplicadas na homologação e depois na produção, pela fase de produção
   (PROD-01).
2. Os 33 bairros **inseridos inativos**, com taxa e polo, por migration ou seed revisado. A origem dos dados fica
   registrada: o documento v2.0 e a confirmação do proprietário.
3. O Alfredo com papel `dono` no ambiente em que o script roda.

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
   - uma taxa estiver fora de 0 a 50;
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
- Se os 33 herdam a taxa por `polo_id` ou têm taxa própria (pendência do cofre).
- Como o bairro do cliente é descoberto (lista ou CEP) e onde ficam os polígonos (pendências da v2.0).
- Um usuário `dono` na homologação (seção 1).
