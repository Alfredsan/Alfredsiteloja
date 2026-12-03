# Parecer GOV-01 (ChatGPT) sobre o contrato executável do `ddl-alvo` (revisão 2)

> 02/12/2026 · texto **integral** do segundo parecer, colado pelo Alfredo e salvo pelo Claude Code sem edição. Auditado: o
> `ddl-alvo-contrato.sql` e o `ddl-alvo-testes.sql` do PR #64 (58 testes). É opinião, não ordem (CLAUDE.md, GOV-01).
> **O Alfredo aceitou todos os achados** (02/12). O que foi feito com cada um está na seção 9 do `ddl-alvo.md` ("Revisão 2") e no PR
> da revisão 2. O parecer anterior está em `ddl-alvo-parecer-gov01.md`.

## Parecer GOV-01

**O contrato atende ao núcleo dos quatro pontos do parecer anterior, mas ainda não recomendo liberar as migrations para homologação.** A separação de papéis, os grants/RLS básicos e a regra de preço único estão materializados em SQL; os testes fornecidos cobrem vários caminhos positivos e negativos. Encontrei, porém, riscos na view pública de bairros e lacunas de autorização e cobertura que precisam ser resolvidos.

A análise foi documental; **não executei novamente os 58 testes**. O resultado informado de 58/58 e os testes de mutação foram considerados como evidência fornecida, não como execução verificada por mim. Os arquivos declaram que o contrato é apenas para Postgres local e está fora de `supabase/migrations`; isso corresponde ao lembrete de que nada foi aplicado no Supabase.

## a) Atendimento ao parecer anterior

- **Papéis:** `membros_loja` restringe `papel` a `dono`/`atendente`, inclui `ativo` e unicidade por loja/usuário. A RLS dá acesso às tabelas de cupons e custos somente ao dono ativo; atendente não recebe `SELECT`. O papel é consultado em `membros_loja` a cada avaliação de política, conforme a decisão descrita.
- **Preço:** a função usa `WEB`, busca o preço por sabor e variação, escolhe o maior, recusa preço ausente/duplicado, e não lê `opcoes.preco` nem `produtos.preco_base` como preço de pizza. Combos usam preço fechado. A tabela de limites por canal/contexto resolve o conflito anterior entre limites de sabores, conforme a especificação atualizada.
- **Bairros:** o contrato concede acesso público apenas à view com quatro colunas e nega acesso direto à tabela-base. A proteção efetiva ainda depende de corrigir o escopo e o proprietário da view, detalhados abaixo.

## b) Segurança: achados que bloqueiam a homologação

### Alto — `vw_bairros_web` publica mais linhas do que o escopo descrito

A view em [ddl-alvo-contrato.sql](<C:\Projetos.Sites\Alfredsiteloja\docs\arquitetura\ddl-alvo-contrato.sql:312>) filtra lojas ativas, mas **não filtra bairros ativos nem restringe a loja**. Como `security_invoker = false`, ela executa com privilégios do dono da view e pode contornar a RLS da tabela-base. Portanto:

- bairros inativos também podem aparecer, apesar de o DDL dizer que a view filtra `ativo`;
- bairros de todas as lojas ativas podem ser listados publicamente;
- `polo_id` não garante que o polo pertença à mesma loja; a view pode usar a taxa de outra loja se houver uma referência cruzada.

**Correção necessária:** limitar explicitamente o conjunto público ao escopo pretendido; incluir filtro de bairro ativo; impor integridade de polo dentro da mesma loja, por chave estrangeira composta ou validação equivalente. Acrescentar testes para esses três casos.

### Alto — proprietário privilegiado da view não está controlado

O contrato declara `security_invoker = false`, mas não define `ALTER VIEW ... OWNER TO` nem testa o proprietário ou seus privilégios. O comportamento depende de quem executa a criação; em homologação Supabase, não se deve presumir que o dono será uma role restrita. `security_barrier = true` não substitui controle de acesso nem isolamento entre lojas.

**Correção necessária:** definir uma role proprietária dedicada, sem login e com privilégio mínimo para as colunas necessárias e acesso ao conjunto de bairros permitido. Testar o proprietário, suas permissões e que ele não consegue ler `repasse_entregador` ou `custo_logistico`. Não usar uma role superusuária ou com `BYPASSRLS` como proprietária pública da view.

### Médio — `fn_cotar_pedido` é segura quanto à execução, mas a API precisa de limites

A função tem `SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, nomes de tabelas qualificados e revoga execução de `PUBLIC`, `anon` e `authenticated`, concedendo-a somente a `service_role`. Não identifiquei falha óbvia de `search_path` nessa função nem em `fn_papel_na_loja`.

Ainda assim, `fn_cotar_pedido` aceita um array de itens sem limite de quantidade de linhas ou seleções. Como só `service_role` pode chamá-la, o risco depende da rota que a invocará; essa proteção deve ser aplicada na rota e, idealmente, também no contrato SQL para evitar consumo descontrolado. O parâmetro `p_agora` também deve permanecer interno à camada de teste, como o comentário prevê.

### Médio — integridade entre lojas não está inteiramente garantida por FKs

Várias relações guardam `loja_id` e uma FK simples ao registro relacionado, mas não demonstram uma FK composta que assegure que ambos pertencem à mesma loja. Isso afeta, por exemplo, ligações entre produtos, preços, grupos e opções. A função filtra preços pela loja, o que reduz o risco de cotação cruzada, mas a integridade deveria ser garantida no banco e testada contra referências cruzadas deliberadas.

### Outros pontos de segurança

- `fn_papel_na_loja` possui `search_path` fixo e referências qualificadas; a política de membership não dá `INSERT`/`UPDATE` a usuários autenticados. A abordagem de ler `ativo` do banco é coerente com revogação imediata.
- O acesso integral de `service_role` contorna RLS por desenho. A segurança depende de a chave nunca chegar ao cliente e de a rota de servidor autenticar/limitar corretamente o chamador. Isso não é provado pelos testes pgTAP apresentados.
- O comentário sobre `security_barrier` é forte demais: essa opção ajuda a evitar certas reordenações de predicados; não garante, por si só, que “nenhuma função” execute antes de um filtro.

## c) Cobertura de testes que ainda falta

Os 58 casos informados são úteis, e os testes de mutação dão evidência de que a regressão para soma de sabores ou soma do tamanho seria detectada. Antes de homologar, acrescentaria:

1. View pública com bairro inativo, lojas distintas e `polo_id` apontando para outra loja; verificar isolamento e taxa exibida.
2. Verificação do dono e privilégios da view, acesso às colunas internas e comportamento com RLS habilitada.
3. Referências cruzadas entre lojas em preços, grupos, opções e produtos: a escrita deve falhar.
4. Cotações com array enorme, número excessivo de seleções, item inválido e quantidade nos limites; verificar resposta controlada e limites de carga.
5. Comportamento do endpoint com service key ausente/ inválida, rejeição de chamada direta a partir de cliente e ausência de dados de custo/repasse nas respostas.
6. Teste em que um membro é desativado entre chamadas e perde o acesso na seguinte.
7. Teste de cotação com `p_agora` nulo e vigência no fuso da loja, além de limites exatos de início/fim de vigência.

## d) O que ainda bloqueia as migrations em homologação

- Corrigir a exposição de bairros inativos e de múltiplas lojas; impor vínculo de polo na mesma loja.
- Definir e testar o proprietário de `vw_bairros_web` com privilégio mínimo.
- Completar as FKs compostas ou validações de pertencimento à loja.
- Definir limites de tamanho/seleções na cotação e confirmar que a rota de servidor protege o acesso exclusivo com `service_role`.
- Reexecutar os testes após essas alterações no ambiente descartável e preservar a saída TAP revisada.

**DeepSeek:** processamento isolado em staging, sem banco, pode continuar como trabalho de preparação documental/dados, desde que os resultados não sejam tratados como carga aprovada. **A aprovação para migration em homologação permanece pendente** até os bloqueios acima serem corrigidos e verificados.
