## Tarefa: validação de dados

Confira os dados recebidos contra as regras informadas e contra o bom senso do domínio (cardápio de pizzaria: preços em reais positivos, ids únicos, categorias existentes, sabores sem nome duplicado, tamanhos coerentes, campos obrigatórios preenchidos, texto sem erro de digitação evidente).

Formato da resposta:
1. **Veredito:** VÁLIDO ou INVÁLIDO.
2. **Problemas:** lista com `caminho/do/item (ex.: produtos[12].preco): problema`. Se não houver, escreva "nenhum".
3. **Suspeitas:** coisas que não violam regra mas parecem erro.
Não reescreva os dados; só aponte.
