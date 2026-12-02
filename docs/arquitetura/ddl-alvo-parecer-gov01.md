# Parecer GOV-01 (ChatGPT) sobre o `ddl-alvo.md`

> 02/12/2026 · texto **integral** do parecer, colado pelo Alfredo e salvo pelo Claude Code sem edição. Auditado: a cópia
> `docs/ddl-alvo.md` da Produção (commit `ff09195` do app, PR #64). É opinião, não ordem (CLAUDE.md, GOV-01). O que foi feito com cada
> ponto está na seção 9 do `ddl-alvo.md` e no PR #64.

## Parecer

**O `ddl-alvo.md` não está 100% aprovado nem liberado para carga/processamento de dados no DeepSeek.** Ele especifica corretamente algumas das regras solicitadas, mas ainda há conflitos de negócio e faltam definições executáveis para comprovar RLS, restrições de papéis e privacidade. Nenhum arquivo foi alterado.

Revisei o [ddl-alvo.md](<C:\Projetos.Sites\Chefe Paulista Produção\docs\ddl-alvo.md>), o [ADR-001 local](<C:\Projetos.Sites\Chefe Paulista Produção\docs\decisoes\ADR-001-decisoes-aprovadas.md>) e o [dicionário de dados](<C:\Projetos.Sites\Chefe Paulista Produção\docs\dicionario_de_dados.md>). O ADR-001 local trata de D1–D14 e P1–P7; **não é uma decisão de papéis/RLS**. A referência do DDL a “ADR 001” para autorizar `dono` e `atendente` precisa apontar para a decisão correta.

## Validação dos pontos solicitados

1. **Precificação WEB — parcialmente conforme.** A seção 4.2 define preço de pizza pela linha de `precos_produto_canal` no canal `WEB`, por sabor e tamanho, usando o maior preço entre os sabores; define preço zero para a opção “Tamanho”, para sabores e para `produtos.preco_base` da pizza de vitrine; e preço fechado para combos. Também prevê teste de equivalência antes da carga.  
   **Pendente:** a regra é especificada em prosa, sem DDL executável, restrições ou função apresentada que demonstre que o cálculo não soma fontes. Há ainda conflito de sabores: o documento cita ADR-043 com até 3; o ADR-001 local aprova **1 a 4 sabores**, preço pelo maior. A seção de combos limita a 2 sabores por pizza. É preciso harmonizar ADRs, limites por canal e testes antes de processar dados.

2. **Papéis e RLS — intenção conforme, aplicação não comprovada.** O documento prevê somente `dono` e `atendente`, reserva `caixa`, `cozinha` e `motoboy` para etapa futura e nega ao atendente leitura de cupons e custos.  
   **Pendente:** `membros_loja` é descrita apenas com `loja_id`, `user_id` e `papel`; não há coluna de estado ativo nem `CHECK`/enum mostrado que restrinja os papéis. Também não estão apresentados os comandos concretos de concessão, políticas RLS ou testes pgTAP do schema-alvo. Assim, o documento expressa a política, mas não prova que o banco a imponha.

3. **Privacidade dos bairros — intenção conforme, exposição não comprovada.** A view `vw_bairros_web` é especificada com apenas `nome`, `cidade`, `taxa` do polo e `ativo`; o texto declara `repasse_entregador` e `custo_logistico` não públicos e nega acesso público à tabela completa.  
   **Pendente:** não há definição SQL da view nem grants/políticas executáveis demonstrando que a tabela-base e esses campos não possam ser consultados por `anon`, cliente ou atendente. A exigência está descrita, mas ainda não auditável no banco.

4. **Resposta à pergunta 12:** **a regra e o teste propostos são suficientes como critério de negócio, mas não bastam, sozinhos, para garantir a implementação.** O preço de cada pizza deve ser obtido uma única vez de `precos_produto_canal` para `WEB`, sabor e variação; opções de tamanho e sabor não acrescentam preço; o preço do combo é fechado. A função de cotação deve aplicar `MAX` entre os sabores e não somar `opcoes.preco`, `produtos.preco_base` ou múltiplas linhas de preço. O teste precisa cobrir todos os sabores e tamanhos, combinações de 2, 3 e 4 sabores conforme a regra ratificada, combos, preços ausentes/duplicados e garantir que cada caso retorna exatamente um preço. O próprio documento registra teste até meio a meio, mas não cobre explicitamente todos esses casos.

## Ajustes necessários antes da liberação

- Resolver o conflito **1–4 sabores** do ADR-001 local versus **até 3** citado no `ddl-alvo.md`, incluindo o limite de sabores nos combos.
- Tornar executáveis e testáveis as restrições de papel ativo, os grants/RLS de cupons e custos e a view pública de bairros.
- Acrescentar a regra e os testes de não soma ao contrato da função de cotação, cobrindo a contagem de sabores efetivamente aprovada.
- Corrigir a referência de governança: o arquivo local `ADR-001-decisoes-aprovadas.md` aprova decisões de dados, não os papéis descritos no DDL.

**Conclusão:** não iniciar a carga nem o processamento de dados como etapa de migração até esses pontos serem resolvidos e refletidos no documento/contrato executável. O texto confirma as intenções de preço WEB e privacidade, mas ainda não demonstra conformidade total do schema.
