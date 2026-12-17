# GOVERNANCE.md: protocolo de governança (Pizzaria Chefe Paulista)

> **Rascunho** (17/12/2026), a partir da versão do Alfredo, com os ajustes pedidos por ele. Não vale até o merge, que é
> do Alfredo.

**Ambiente compartilhado:** Supabase `Chefe Paulista Homologação`.
**Arquitetura:** uma fonte única de verdade no banco de dados, com duas frentes isoladas em contas GitHub/Vercel
distintas.

---

## 0. Precedência

1. Este arquivo **não revoga** o `CLAUDE.md`, os ADRs nem as regras permanentes do projeto. Em caso de conflito, valem
   eles, e este arquivo é corrigido.
2. **Nada é aplicado na homologação ou na produção** sem, juntos:
   - OK expresso do Alfredo, dado para aquela aplicação;
   - migration (ou script de correção) versionada no repositório;
   - CI verde no SHA exato que será aplicado;
   - parecer do ChatGPT (GOV-01).
3. **Merge na `main` é só do Alfredo** (regra 10 do `CLAUDE.md`).
4. **Nenhuma alteração direta no banco** fora de PR revisado e do wrapper com a trava do ref (ADR-064): nem SQL Editor,
   nem `psql` à mão, nem painel de tabelas, nem "só para testar". Diagnóstico é só leitura.

---

## 1. Nomes e papéis

| Nome | Papel |
|---|---|
| **Alfredo** | Responsável pelo projeto. Decide, dá os OKs e faz todos os merges. |
| **Claude Code** | Backend, banco, regras de negócio e consolidação no repositório principal. Guardião do contrato de dados (`docs/contrato-dados.md`). |
| **OpenBot** | Frente visual: laboratório de UI/UX e componentes isolados, em conta GitHub/Vercel própria. |
| **ChatGPT (GOV-01)** | Auditor externo de segurança e banco, só leitura. O parecer é opinião, não ordem. |
| **Gemini** | Revisor externo (segunda opinião de código e ideias de design). O parecer é opinião, não ordem. |

Os demais agentes (Codex, GOV-02; DeepSeek) seguem o `CLAUDE.md`.

### Claude Code (backend, núcleo e consolidação)
- **Prepara, em PR**, tudo o que muda a fundação. A aplicação segue a seção 0.
  - Tabelas, colunas, índices e migrations no Supabase.
  - Políticas de RLS, Auth e triggers.
  - Regras de negócio: cardápio real, lista completa de bairros e taxas de entrega, fluxo de checkout InfinitePay.
- Consolida no repositório principal os componentes de UI aprovados, por card e em branch própria.
- Mantém `docs/contrato-dados.md` em dia no mesmo PR de qualquer mudança de schema, RLS ou regra (regra 12).

### OpenBot (frente visual)
- Constrói e refina telas, layout, espaçamento e tipografia seguindo as referências aprovadas (seção 3).
- Lê o Supabase **só pela chave anon (publishable)**, dentro do que a seção 2 permite.
- **Não pode:**
  - criar, alterar ou executar migrations ou SQL de schema;
  - alterar políticas de RLS ou regras de autenticação;
  - ter chave de serviço (`service_role`) ou chave secreta no ambiente dele;
  - alterar o cálculo de frete por bairro ou o fluxo de checkout InfinitePay;
  - gravar, sobrescrever ou apagar registros no banco de homologação.

---

## 2. O que a chave anon pode fazer

- **Só as leituras listadas no contrato de dados** (`docs/contrato-dados.md`, seção 8): `GET`, com lista explícita de
  campos, filtro por `loja_id` e ordenação por `posicao`.
- **Só as funções do banco aprovadas e registradas no contrato.** Hoje nenhuma: a lista nasce vazia e cada função entra
  por PR, com versão nova do contrato.
- **Nenhuma escrita** (`POST`, `PATCH`, `PUT`, `DELETE`), nem pela API nem por função.
- Consulta fora da lista = pedido de campo ou consulta nova (seção 5), não improviso.

---

## 3. Referências visuais

1. **`Referência Mapa e Rodapé - Seleção/Carrinho`**
   - **Extrair apenas:** a exibição e o posicionamento do **mapa** (localização fixa da pizzaria via Mapbox) e a **barra
     inferior fixa**, que é exclusiva das telas de seleção/personalização de produto e do carrinho.
   - **Descartar:** o layout da home e qualquer lógica de taxas ou bairros desta referência.
2. **`Referência Visual Refinada`**
   - **Extrair apenas:** a direção estética geral (tema claro, espaçamento, tipografia e limpeza visual) para a
     **vitrine da loja** e o **painel administrativo**.
   - **Descartar:** dados mockados ou listas incompletas de bairros.
3. **Aprovação visual:** a direção destas duas referências está aprovada pelo Alfredo para implementação, desde que não
   viole as regras de negócio vigentes nem as regras do `CLAUDE.md` (cores do tema, movimento reduzido, comparação no
   `tools\`).

> **PONTO A DECIDIR (Alfredo):** uma **barra fixa na tela de Favoritos** contradiz a regra do item 1 (barra inferior
> fixa só na seleção/personalização de produto e no carrinho). Ou a regra ganha Favoritos, ou a barra sai de lá. Até a
> decisão, vale o item 1, e a barra em Favoritos não é implementada.

---

## 4. Travas técnicas e combinados

### Travas técnicas (o sistema impede)
- A **chave de serviço não existe no ambiente do front**: o front só tem a chave publishable.
- **RLS habilitada e fechada:** o papel anon só tem leitura; escrita exige usuário autenticado e administrador.
- A **conta do front não tem escrita no repositório principal**: ela não faz push nem merge ali.

### Combinados (dependem de disciplina; o descumprimento é parada segura)
- Não executar SQL nem migration, nem pedir a quem tem acesso que execute "só para testar".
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
- **Identificáveis:** todo registro de teste leva um marcador combinado no texto (por exemplo, o prefixo `TESTE-`) e
  dados claramente falsos (e-mail `@exemplo.invalid`, telefone de mentira).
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
