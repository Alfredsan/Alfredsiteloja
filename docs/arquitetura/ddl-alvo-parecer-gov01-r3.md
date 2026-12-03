# Parecer GOV-01 (ChatGPT) sobre o contrato executável do `ddl-alvo` (revisão 3)

> 03/12/2026 · texto **integral** do terceiro parecer, colado pelo Alfredo e salvo pelo Claude Code sem edição. O título original
> diz "Revisão 2" porque audita a revisão 2 do contrato; neste repositório é o terceiro parecer, daí o `r3`. Auditado: o
> `ddl-alvo-contrato.sql` e o `ddl-alvo-testes.sql` da `main` depois do PR #68 (103 testes). É opinião, não ordem (CLAUDE.md, GOV-01).
> **Decisões do Alfredo (03/12)** sobre os dois pontos abertos: a view mostra os bairros ativos de todas as lojas ativas e o site
> filtra por `loja_id`; a migration acerta os atributos da `vw_bairros_web_dono` mesmo que a role já exista, e falha se não
> conseguir. Registro: emenda 1 do ADR-054 (cofre) e seção 9 do `ddl-alvo.md` ("Revisão 3"). Pareceres anteriores:
> `ddl-alvo-parecer-gov01.md` e `ddl-alvo-parecer-gov01-r2.md`.

## Parecer GOV-01 — Revisão 2

**Os quatro bloqueios técnicos do parecer anterior foram tratados nos arquivos revisados.** As alterações agora aparecem no contrato SQL, não apenas na descrição: a view filtra bairros e lojas ativos, a role proprietária é dedicada, as referências entre lojas usam FKs compostas e a cotação limita itens, quantidade e seleções.

Revisei o [DDL-alvo](<C:\Projetos.Sites\Alfredsiteloja\docs\arquitetura\ddl-alvo.md>), o [contrato SQL](<C:\Projetos.Sites\Alfredsiteloja\docs\arquitetura\ddl-alvo-contrato.sql>), os [testes pgTAP](<C:\Projetos.Sites\Alfredsiteloja\docs\arquitetura\ddl-alvo-testes.sql>), o [relatório de validação](<C:\Projetos.Sites\Chefe Paulista Produção\data\staging\2026-12-02\RELATORIO_VALIDACAO.md>) e o [parecer anterior](<C:\Projetos.Sites\Parecer_ChatGPT\Parecer GOV-01.txt>). Não executei novamente os testes; os resultados de **103/103** e das mutações são evidência informada nos documentos, não execução independente nesta revisão.

### a) Bloqueios anteriores

- **Bairros:** resolvido no contrato. A view expõe `loja_id`, `nome`, `cidade`, `taxa` e `ativo`; filtra bairros e lojas ativos e exclui vizinho cujo polo esteja inativo. A FK composta assegura polo da mesma loja.
- **Dono da view:** resolvido no contrato. `vw_bairros_web_dono` é `NOLOGIN`, `NOSUPERUSER`, `NOBYPASSRLS`, recebe somente as colunas necessárias e uma política própria de linhas ativas. A troca de proprietário remove depois o privilégio `CREATE` em `public`.
- **Integridade multi-loja:** resolvida para preço, grupo, opção, produto referenciado, ficha/insumo e polo; os testes incluem tentativas de referências cruzadas.
- **Limites de cotação:** definidos na função: 30 itens, quantidade de 1 a 20 e 16 seleções por item, com códigos específicos de recusa.

### b) Segurança e falhas novas

Não encontrei, nos trechos revisados, um novo caminho evidente para ler `repasse_entregador` ou `custo_logistico` pela view. A role proprietária não tem `SELECT` nessas colunas; o `search_path` das funções `SECURITY DEFINER` continua fixo e os objetos usados são qualificados. A execução da cotação permanece revogada para `PUBLIC`, `anon` e `authenticated`, concedida apenas a `service_role`.

Há, porém, **um ponto de escopo a confirmar**: a view pública permite consultar bairros de todas as lojas ativas; `loja_id` permite filtrar, mas o filtro é feito pelo consumidor. Se a intenção é que todos os bairros ativos sejam públicos, isso está coerente. Se uma loja deve ver somente seus próprios bairros, a view não impõe esse isolamento por solicitante.

Também recomendo que a migration final trate explicitamente o caso de `vw_bairros_web_dono` já existir com atributos diferentes. O bloco `IF NOT EXISTS` não corrige atributos de uma role preexistente; os testes provam o estado criado em ambiente limpo. A migration deve validar ou ajustar essas propriedades antes de transferir a view.

### c) Testes e homologação

A revisão adiciona testes para bairros/lojas inativos, role proprietária e privilégios, membro desativado, FKs entre lojas, limites e fusos/vigências. Isso atende aos casos que faltavam no parecer anterior. A etapa de homologação ainda deve confirmar que o executor consegue criar a role, transferir a propriedade da view e aplicar as políticas no Supabase, com os grants temporários revertidos ao final.

**Decisão:** liberaria a **preparação e aplicação controlada de migrations em homologação isolada**, após resolver o escopo público entre lojas e validar a role preexistente. **Não liberaria aplicar diretamente `ddl-alvo-contrato.sql` no Supabase:** o próprio arquivo diz que é contrato de teste local, não migration. A migration real ainda precisa ser montada, revisada e testada no ambiente de homologação.

O relatório de staging está `APROVADO COM ALERTAS`, com **0 bloqueios**, mas registra **9 alertas V8** e **58 V9**. Também lista fichas pendentes para `PRD-36`, `PRD-37`, `PRD-31`, bebidas e adicionais novos. Isso não invalida por si só uma migration de schema; impede tratar a carga operacional desses itens como pronta para venda/baixa até as fichas e os alertas comerciais serem resolvidos.
