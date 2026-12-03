-- =====================================================================================================================
-- Testes pgTAP do contrato do ddl-alvo (ddl-alvo-contrato.sql). Pedido do Alfredo em 02/12/2026, depois do parecer GOV-01.
--
-- NUNCA rodar no projeto do Supabase. Só num Postgres LOCAL descartável, depois do contrato:
--   psql -v ON_ERROR_STOP=1 -f ddl-alvo-contrato.sql && psql -v ON_ERROR_STOP=1 -f ddl-alvo-testes.sql
-- Tudo roda numa transação e termina em ROLLBACK: nem os dados de teste ficam.
--
-- Usuários fictícios (uuid de teste, sem dado pessoal):
--   ...d1 = dono da CP-MATRIZ · ...a2 = atendente da CP-MATRIZ · ...d2 = dono da LOJA-B · ...c1 = cliente logado sem papel
-- Revisão 2 (02/12/2026): seções F a I e testes novos em A e C, pedidos no segundo parecer GOV-01
-- (docs/arquitetura/ddl-alvo-parecer-gov01-r2.md).
-- =====================================================================================================================
begin;
create extension if not exists pgtap;

-- ---------------------------------------------------------------------------------------------------------------------
-- Dados de base
-- ---------------------------------------------------------------------------------------------------------------------
insert into catalogo.lojas (id, codigo, nome) values
  ('00000000-0000-0000-0000-0000000000a1', 'CP-MATRIZ', 'Pizzaria Chefe Paulista'),
  ('00000000-0000-0000-0000-0000000000b1', 'LOJA-B', 'Outra loja (teste)');
insert into catalogo.lojas (id, codigo, nome, ativo) values ('00000000-0000-0000-0000-0000000000c9', 'LOJA-INATIVA', 'Loja desativada (teste)', false);

insert into catalogo.canais (loja_id, id, nome) values
  ('00000000-0000-0000-0000-0000000000a1', 'WEB', 'Cardápio digital: web e WhatsApp'),
  ('00000000-0000-0000-0000-0000000000a1', 'IFOOD_PROPRIO', 'iFood (Pizzaria Marcetes)'),
  ('00000000-0000-0000-0000-0000000000b1', 'WEB', 'Cardápio digital');

-- Tabela de limites da seção 4.3 do ddl-alvo.md
insert into catalogo.limites_sabores (loja_id, canal_id, contexto, max_sabores, adr) values
  ('00000000-0000-0000-0000-0000000000a1', 'WEB', 'AVULSA', 3, 'ADR-043 (cofre): teto do canal; os grupos do site continuam com 2'),
  ('00000000-0000-0000-0000-0000000000a1', 'WEB', 'COMBO', 2, 'ADR-043 + ADR-055 (cofre): combos do site, 2 por pizza'),
  ('00000000-0000-0000-0000-0000000000a1', 'IFOOD_PROPRIO', 'AVULSA', 4, 'ADR-043 (cofre) + D10 do ADR-048'),
  ('00000000-0000-0000-0000-0000000000a1', 'IFOOD_PROPRIO', 'COMBO', 4, 'ADR-043 (cofre) + D10 do ADR-048');

insert into catalogo.variacoes (id, nome) values ('BR', 'Broto'), ('MD', 'Média'), ('GR', 'Grande'), ('UN', 'Único');

insert into catalogo.membros_loja (loja_id, user_id, papel) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1', 'dono'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'atendente'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d2', 'dono');

insert into catalogo.bairros (id, loja_id, codigo, cidade, nome, polo_id, taxa, repasse_entregador, custo_logistico) values
  ('00000000-0000-0000-0000-00000000ba01', '00000000-0000-0000-0000-0000000000a1', 'polo', 'Cariacica', 'Bairro Polo', null, 5.00, 4.00, 1.50);
insert into catalogo.bairros (loja_id, codigo, cidade, nome, polo_id, taxa, repasse_entregador, custo_logistico) values
  ('00000000-0000-0000-0000-0000000000a1', 'vizinho', 'Cariacica', 'Bairro Vizinho', '00000000-0000-0000-0000-00000000ba01', null, 4.50, 1.80);
-- Revisão 2: polo desativado (com um vizinho ativo), bairro de outra loja e bairro de loja desativada
insert into catalogo.bairros (id, loja_id, codigo, cidade, nome, polo_id, taxa, ativo) values
  ('00000000-0000-0000-0000-00000000ba02', '00000000-0000-0000-0000-0000000000a1', 'polo-off', 'Cariacica', 'Polo Desligado', null, 8.00, false),
  ('00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-0000000000b1', 'b-polo', 'Vitória', 'Bairro da Loja B', null, 9.00, true),
  ('00000000-0000-0000-0000-00000000bc01', '00000000-0000-0000-0000-0000000000c9', 'c-polo', 'Serra', 'Bairro da Loja Desativada', null, 6.00, true);
insert into catalogo.bairros (loja_id, codigo, cidade, nome, polo_id, taxa) values
  ('00000000-0000-0000-0000-0000000000a1', 'viz-off', 'Cariacica', 'Vizinho de Polo Desligado', '00000000-0000-0000-0000-00000000ba02', null);

insert into catalogo.cupons (loja_id, codigo, tipo, valor) values ('00000000-0000-0000-0000-0000000000a1', 'TESTE10', 'percentual', 10);
insert into catalogo.fornecedores (loja_id, nome) values ('00000000-0000-0000-0000-0000000000a1', 'Fornecedor de teste');
insert into catalogo.insumos (id, loja_id, codigo, nome, unidade_medida, custo_medio) values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a1', 'MUSSARELA', 'Mussarela', 'kg', 32.5);
insert into catalogo.parametros_custo (loja_id, chave, valor, unidade) values
  ('00000000-0000-0000-0000-0000000000a1', 'RATEIO_GAS_PIZZA', 0.85, 'R$/pizza');

-- Dados: gerados de src/data/cardapio.json (commit eb595bb) em 02/12/2026 pelo gerador do Claude Code.
-- Preço WEB de cada sabor × variação = preço do tamanho na vitrine de hoje (regra de migração da seção 4.2).
-- Preço esperado de cada caso = linePrice() do app (src/lib/pricing.ts), o preço que o cliente paga hoje.
-- 37 sabores, 5 vitrines de pizza, 4 combos, 12 bebidas, 631 casos.

insert into catalogo.produtos (loja_id, codigo, nome, categoria_produto, categoria_sabor, vitrine)
select '00000000-0000-0000-0000-0000000000a1', v.* from (values
  ('frango-catupiry', '01 · Frango c/ Catupiry', 'pizza', 'promocionais', false),
  ('bauru', '02 · Bauru', 'pizza', 'promocionais', false),
  ('baiana', '03 · Baiana', 'pizza', 'promocionais', false),
  ('portuguesa-1', '04 · Portuguesa 1', 'pizza', 'promocionais', false),
  ('baiacatu', '05 · Baiacatu', 'pizza', 'promocionais', false),
  ('francheddar', '06 · Francheddar', 'pizza', 'promocionais', false),
  ('calabresa', '07 · Calabresa', 'pizza', 'comuns', false),
  ('alho', '08 · Alho', 'pizza', 'comuns', false),
  ('marguerita', '09 · Marguerita', 'pizza', 'comuns', false),
  ('milho-1', '10 · Milho 1', 'pizza', 'comuns', false),
  ('milho-2', '11 · Milho 2', 'pizza', 'comuns', false),
  ('mussarela', '12 · Mussarela', 'pizza', 'comuns', false),
  ('napolitano', '13 · Napolitano', 'pizza', 'comuns', false),
  ('branca-de-neve', '14 · Branca de Neve', 'pizza', 'comuns', false),
  ('bacon', '15 · Bacon', 'pizza', 'comuns', false),
  ('frango-mussarela', '16 · Frango com Mussarela', 'pizza', 'comuns', false),
  ('atum', '17 · Atum', 'pizza', 'tradicionais', false),
  ('americana', '18 · Americana', 'pizza', 'tradicionais', false),
  ('caipira', '20 · Caipira', 'pizza', 'tradicionais', false),
  ('carijo', '21 · Carijó', 'pizza', 'tradicionais', false),
  ('cinco-queijos', '22 · Cinco Queijos', 'pizza', 'tradicionais', false),
  ('caletos', '23 · Caleto’s', 'pizza', 'tradicionais', false),
  ('palmito', '24 · Palmito', 'pizza', 'tradicionais', false),
  ('portuguesa-2', '25 · Portuguesa 2', 'pizza', 'tradicionais', false),
  ('quatro-queijos', '26 · Quatro Queijos', 'pizza', 'tradicionais', false),
  ('suprema', '27 · Suprema', 'pizza', 'tradicionais', false),
  ('toscana', '28 · Toscana', 'pizza', 'tradicionais', false),
  ('vegetariana', '29 · Vegetariana', 'pizza', 'tradicionais', false),
  ('maysa', '30 · Maysa', 'pizza', 'tradicionais', false),
  ('frango-cream-cheese', '31 · Frango com Cream Cheese', 'pizza', 'tradicionais', false),
  ('a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'pizza', 'especiais', false),
  ('a-moda-do-fregues', '33 · À Moda do Freguês', 'pizza', 'especiais', false),
  ('mista', '34 · Mista', 'pizza', 'especiais', false),
  ('peperoni', '35 · Peperoni', 'pizza', 'especiais', false),
  ('a-moda-da-patroa', '36 · À Moda da Patroa', 'pizza', 'especiais', false),
  ('romeu-e-julieta', '37 · Romeu e Julieta', 'pizza', 'doces', false),
  ('brigadeiro', '38 · Brigadeiro', 'pizza', 'doces', false),
  ('promo-g', 'Pizza Promocional', 'pizza', null, true),
  ('comum-g', 'Pizza Comum', 'pizza', null, true),
  ('trad-g', 'Pizza Tradicional', 'pizza', null, true),
  ('esp-g', 'Pizza Especial', 'pizza', null, true),
  ('doce-g', 'Pizza Doce', 'pizza', null, true),
  ('b1', 'Coca-Cola 350 ml', 'bebida', null, true),
  ('b2', 'Coca-Cola 600 ml', 'bebida', null, true),
  ('b3', 'Coca-Cola Zero 600 ml', 'bebida', null, true),
  ('b4', 'Coca-Cola 1,5 L', 'bebida', null, true),
  ('b5', 'Coca-Cola Zero 1,5 L', 'bebida', null, true),
  ('b6', 'Guaraná Antarctica 1,5 L', 'bebida', null, true),
  ('b7', 'Guaraná Coroa 1,5 L', 'bebida', null, true),
  ('b8', 'Coca-Cola 2 L', 'bebida', null, true),
  ('b9', 'Coca-Cola Zero 2 L', 'bebida', null, true),
  ('b10', 'Guaraná Antarctica 2 L', 'bebida', null, true),
  ('b11', 'Guaraná Coroa / UAI 2 L', 'bebida', null, true),
  ('b12', 'Coca-Cola 2,5 L', 'bebida', null, true),
  ('combo-1', 'Combo 1', 'combo', null, true),
  ('combo-2', 'Combo 2', 'combo', null, true),
  ('combo-3', 'Combo 3', 'combo', null, true),
  ('chefe-da-casa', 'Promoção Chefe da Casa', 'combo', null, true)
) as v(codigo, nome, categoria_produto, categoria_sabor, vitrine);

insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de)
select p.loja_id, p.id, v.variacao, 'WEB', v.preco, 'CONFIRMADO', date '2026-12-01' from (values
  ('frango-catupiry', 'BR', 34.00),
  ('frango-catupiry', 'MD', 37.00),
  ('frango-catupiry', 'GR', 45.00),
  ('bauru', 'BR', 34.00),
  ('bauru', 'MD', 37.00),
  ('bauru', 'GR', 45.00),
  ('baiana', 'BR', 34.00),
  ('baiana', 'MD', 37.00),
  ('baiana', 'GR', 45.00),
  ('portuguesa-1', 'BR', 34.00),
  ('portuguesa-1', 'MD', 37.00),
  ('portuguesa-1', 'GR', 45.00),
  ('baiacatu', 'BR', 34.00),
  ('baiacatu', 'MD', 37.00),
  ('baiacatu', 'GR', 45.00),
  ('francheddar', 'BR', 34.00),
  ('francheddar', 'MD', 37.00),
  ('francheddar', 'GR', 45.00),
  ('calabresa', 'BR', 36.00),
  ('calabresa', 'MD', 38.00),
  ('calabresa', 'GR', 48.00),
  ('alho', 'BR', 36.00),
  ('alho', 'MD', 38.00),
  ('alho', 'GR', 48.00),
  ('marguerita', 'BR', 36.00),
  ('marguerita', 'MD', 38.00),
  ('marguerita', 'GR', 48.00),
  ('milho-1', 'BR', 36.00),
  ('milho-1', 'MD', 38.00),
  ('milho-1', 'GR', 48.00),
  ('milho-2', 'BR', 36.00),
  ('milho-2', 'MD', 38.00),
  ('milho-2', 'GR', 48.00),
  ('mussarela', 'BR', 36.00),
  ('mussarela', 'MD', 38.00),
  ('mussarela', 'GR', 48.00),
  ('napolitano', 'BR', 36.00),
  ('napolitano', 'MD', 38.00),
  ('napolitano', 'GR', 48.00),
  ('branca-de-neve', 'BR', 36.00),
  ('branca-de-neve', 'MD', 38.00),
  ('branca-de-neve', 'GR', 48.00),
  ('bacon', 'BR', 36.00),
  ('bacon', 'MD', 38.00),
  ('bacon', 'GR', 48.00),
  ('frango-mussarela', 'BR', 36.00),
  ('frango-mussarela', 'MD', 38.00),
  ('frango-mussarela', 'GR', 48.00),
  ('atum', 'BR', 38.00),
  ('atum', 'MD', 45.00),
  ('atum', 'GR', 56.00),
  ('americana', 'BR', 38.00),
  ('americana', 'MD', 45.00),
  ('americana', 'GR', 56.00),
  ('caipira', 'BR', 38.00),
  ('caipira', 'MD', 45.00),
  ('caipira', 'GR', 56.00),
  ('carijo', 'BR', 38.00),
  ('carijo', 'MD', 45.00),
  ('carijo', 'GR', 56.00),
  ('cinco-queijos', 'BR', 38.00),
  ('cinco-queijos', 'MD', 45.00),
  ('cinco-queijos', 'GR', 56.00),
  ('caletos', 'BR', 38.00),
  ('caletos', 'MD', 45.00),
  ('caletos', 'GR', 56.00),
  ('palmito', 'BR', 38.00),
  ('palmito', 'MD', 45.00),
  ('palmito', 'GR', 56.00),
  ('portuguesa-2', 'BR', 38.00),
  ('portuguesa-2', 'MD', 45.00),
  ('portuguesa-2', 'GR', 56.00),
  ('quatro-queijos', 'BR', 38.00),
  ('quatro-queijos', 'MD', 45.00),
  ('quatro-queijos', 'GR', 56.00),
  ('suprema', 'BR', 38.00),
  ('suprema', 'MD', 45.00),
  ('suprema', 'GR', 56.00),
  ('toscana', 'BR', 38.00),
  ('toscana', 'MD', 45.00),
  ('toscana', 'GR', 56.00),
  ('vegetariana', 'BR', 38.00),
  ('vegetariana', 'MD', 45.00),
  ('vegetariana', 'GR', 56.00),
  ('maysa', 'BR', 38.00),
  ('maysa', 'MD', 45.00),
  ('maysa', 'GR', 56.00),
  ('frango-cream-cheese', 'BR', 38.00),
  ('frango-cream-cheese', 'MD', 45.00),
  ('frango-cream-cheese', 'GR', 56.00),
  ('a-moda-chefe-paulista', 'BR', 40.00),
  ('a-moda-chefe-paulista', 'MD', 47.00),
  ('a-moda-chefe-paulista', 'GR', 60.00),
  ('a-moda-do-fregues', 'BR', 40.00),
  ('a-moda-do-fregues', 'MD', 47.00),
  ('a-moda-do-fregues', 'GR', 60.00),
  ('mista', 'BR', 40.00),
  ('mista', 'MD', 47.00),
  ('mista', 'GR', 60.00),
  ('peperoni', 'BR', 40.00),
  ('peperoni', 'MD', 47.00),
  ('peperoni', 'GR', 60.00),
  ('a-moda-da-patroa', 'BR', 40.00),
  ('a-moda-da-patroa', 'MD', 47.00),
  ('a-moda-da-patroa', 'GR', 60.00),
  ('romeu-e-julieta', 'BR', 35.00),
  ('romeu-e-julieta', 'MD', 45.00),
  ('romeu-e-julieta', 'GR', 55.00),
  ('brigadeiro', 'BR', 35.00),
  ('brigadeiro', 'MD', 45.00),
  ('brigadeiro', 'GR', 55.00),
  ('b1', 'UN', 7.00),
  ('b2', 'UN', 9.00),
  ('b3', 'UN', 9.00),
  ('b4', 'UN', 13.00),
  ('b5', 'UN', 13.00),
  ('b6', 'UN', 13.00),
  ('b7', 'UN', 7.00),
  ('b8', 'UN', 17.00),
  ('b9', 'UN', 17.00),
  ('b10', 'UN', 15.00),
  ('b11', 'UN', 10.00),
  ('b12', 'UN', 19.90),
  ('combo-1', 'UN', 54.99),
  ('combo-2', 'UN', 94.99),
  ('combo-3', 'UN', 144.99),
  ('chefe-da-casa', 'UN', 60.00)
) as v(produto, variacao, preco)
join catalogo.produtos p on p.codigo = v.produto and p.loja_id = '00000000-0000-0000-0000-0000000000a1';

insert into catalogo.grupos_opcoes (loja_id, produto_id, codigo, titulo, papel, minimo, maximo, modelo_preco, posicao)
select p.loja_id, p.id, v.codigo, v.titulo, v.papel, v.minimo, v.maximo, v.modelo, v.posicao from (values
  ('promo-g', 'gp-t', 'Tamanho', 'tamanho', 1, 1, 'sum', 0),
  ('promo-g', 'gp-s', 'Escolha o sabor', 'sabor', 1, 2, 'max', 1),
  ('promo-g', 'gp-e', 'Quer turbinar?', 'adicional', 0, 2, 'sum', 2),
  ('comum-g', 'gc-t', 'Tamanho', 'tamanho', 1, 1, 'sum', 0),
  ('comum-g', 'gc-s', 'Escolha o sabor', 'sabor', 1, 2, 'max', 1),
  ('comum-g', 'gc-e', 'Quer turbinar?', 'adicional', 0, 2, 'sum', 2),
  ('trad-g', 'gt-t', 'Tamanho', 'tamanho', 1, 1, 'sum', 0),
  ('trad-g', 'gt-s', 'Escolha o sabor', 'sabor', 1, 2, 'max', 1),
  ('trad-g', 'gt-e', 'Quer turbinar?', 'adicional', 0, 2, 'sum', 2),
  ('esp-g', 'ge-t', 'Tamanho', 'tamanho', 1, 1, 'sum', 0),
  ('esp-g', 'ge-s', 'Escolha o sabor', 'sabor', 1, 2, 'max', 1),
  ('esp-g', 'ge-e', 'Quer turbinar?', 'adicional', 0, 2, 'sum', 2),
  ('doce-g', 'gd-t', 'Tamanho', 'tamanho', 1, 1, 'sum', 0),
  ('doce-g', 'gd-s', 'Escolha o sabor', 'sabor', 1, 2, 'max', 1),
  ('doce-g', 'gd-e', 'Quer turbinar?', 'adicional', 0, 2, 'sum', 2),
  ('combo-1', 'c1-p1', 'Sabores da pizza', 'sabor', 1, 2, 'max', 0),
  ('combo-1', 'c1-b', 'Refrigerante 1,5 L', 'componente', 1, 1, 'sum', 1),
  ('combo-2', 'c2-p1', 'Sabores da 1ª pizza', 'sabor', 1, 2, 'max', 0),
  ('combo-2', 'c2-p2', 'Sabores da 2ª pizza', 'sabor', 1, 2, 'max', 1),
  ('combo-2', 'c2-b', 'Refrigerante 1,5 L', 'componente', 1, 1, 'sum', 2),
  ('combo-3', 'c3-p1', 'Sabores da 1ª pizza', 'sabor', 1, 2, 'max', 0),
  ('combo-3', 'c3-p2', 'Sabores da 2ª pizza', 'sabor', 1, 2, 'max', 1),
  ('combo-3', 'c3-p3', 'Sabores da 3ª pizza', 'sabor', 1, 2, 'max', 2),
  ('combo-3', 'c3-b', 'Refrigerante 1,5 L (2)', 'componente', 2, 2, 'sum', 3)
) as v(produto, codigo, titulo, papel, minimo, maximo, modelo, posicao)
join catalogo.produtos p on p.codigo = v.produto and p.loja_id = '00000000-0000-0000-0000-0000000000a1';

insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, produto_ref_id, variacao_id, preco)
select g.loja_id, g.id, v.codigo, v.titulo, r.id, v.variacao, v.preco from (values
  ('gp-t', 'broto', 'Broto — 4 pedaços', null, 'BR', 0),
  ('gp-t', 'media', 'Média — 6 pedaços', null, 'MD', 0),
  ('gp-t', 'grande', 'Grande — 8 pedaços', null, 'GR', 0),
  ('gp-s', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('gp-s', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('gp-s', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('gp-s', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('gp-s', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('gp-s', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('gp-e', 'cobertura', 'Cobertura extra', null, null, 7.00),
  ('gp-e', 'ingrediente', 'Adicional de ingredientes', null, null, 6.00),
  ('gc-t', 'broto', 'Broto — 4 pedaços', null, 'BR', 0),
  ('gc-t', 'media', 'Média — 6 pedaços', null, 'MD', 0),
  ('gc-t', 'grande', 'Grande — 8 pedaços', null, 'GR', 0),
  ('gc-s', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('gc-s', 'alho', '08 · Alho', 'alho', null, 0),
  ('gc-s', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('gc-s', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('gc-s', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('gc-s', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('gc-s', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('gc-s', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('gc-s', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('gc-s', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('gc-e', 'cobertura', 'Cobertura extra', null, null, 7.00),
  ('gc-e', 'ingrediente', 'Adicional de ingredientes', null, null, 6.00),
  ('gt-t', 'broto', 'Broto — 4 pedaços', null, 'BR', 0),
  ('gt-t', 'media', 'Média — 6 pedaços', null, 'MD', 0),
  ('gt-t', 'grande', 'Grande — 8 pedaços', null, 'GR', 0),
  ('gt-s', 'atum', '17 · Atum', 'atum', null, 0),
  ('gt-s', 'americana', '18 · Americana', 'americana', null, 0),
  ('gt-s', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('gt-s', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('gt-s', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('gt-s', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('gt-s', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('gt-s', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('gt-s', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('gt-s', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('gt-s', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('gt-s', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('gt-s', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('gt-s', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('gt-e', 'cobertura', 'Cobertura extra', null, null, 7.00),
  ('gt-e', 'ingrediente', 'Adicional de ingredientes', null, null, 6.00),
  ('ge-t', 'broto', 'Broto — 4 pedaços', null, 'BR', 0),
  ('ge-t', 'media', 'Média — 6 pedaços', null, 'MD', 0),
  ('ge-t', 'grande', 'Grande — 8 pedaços', null, 'GR', 0),
  ('ge-s', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('ge-s', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('ge-s', 'mista', '34 · Mista', 'mista', null, 0),
  ('ge-s', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('ge-s', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('ge-e', 'cobertura', 'Cobertura extra', null, null, 7.00),
  ('ge-e', 'ingrediente', 'Adicional de ingredientes', null, null, 6.00),
  ('gd-t', 'broto', 'Broto — 4 pedaços', null, 'BR', 0),
  ('gd-t', 'media', 'Média — 6 pedaços', null, 'MD', 0),
  ('gd-t', 'grande', 'Grande — 8 pedaços', null, 'GR', 0),
  ('gd-s', 'romeu-e-julieta', '37 · Romeu e Julieta', 'romeu-e-julieta', null, 0),
  ('gd-s', 'brigadeiro', '38 · Brigadeiro', 'brigadeiro', null, 0),
  ('gd-e', 'cobertura', 'Cobertura extra', null, null, 7.00),
  ('gd-e', 'ingrediente', 'Adicional de ingredientes', null, null, 6.00),
  ('c1-p1', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('c1-p1', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('c1-p1', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('c1-p1', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('c1-p1', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('c1-p1', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('c1-p1', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('c1-p1', 'alho', '08 · Alho', 'alho', null, 0),
  ('c1-p1', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('c1-p1', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('c1-p1', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('c1-p1', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('c1-p1', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('c1-p1', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('c1-p1', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('c1-p1', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('c1-p1', 'atum', '17 · Atum', 'atum', null, 0),
  ('c1-p1', 'americana', '18 · Americana', 'americana', null, 0),
  ('c1-p1', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('c1-p1', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('c1-p1', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('c1-p1', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('c1-p1', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('c1-p1', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('c1-p1', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('c1-p1', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('c1-p1', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('c1-p1', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('c1-p1', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('c1-p1', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('c1-p1', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('c1-p1', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('c1-p1', 'mista', '34 · Mista', 'mista', null, 0),
  ('c1-p1', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('c1-p1', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('c1-b', 'coca', 'Coca-Cola 1,5 L', null, null, 0),
  ('c1-b', 'guarana', 'Guaraná Antártica 1,5 L', null, null, 0),
  ('c2-p1', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('c2-p1', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('c2-p1', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('c2-p1', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('c2-p1', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('c2-p1', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('c2-p1', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('c2-p1', 'alho', '08 · Alho', 'alho', null, 0),
  ('c2-p1', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('c2-p1', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('c2-p1', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('c2-p1', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('c2-p1', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('c2-p1', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('c2-p1', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('c2-p1', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('c2-p1', 'atum', '17 · Atum', 'atum', null, 0),
  ('c2-p1', 'americana', '18 · Americana', 'americana', null, 0),
  ('c2-p1', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('c2-p1', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('c2-p1', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('c2-p1', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('c2-p1', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('c2-p1', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('c2-p1', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('c2-p1', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('c2-p1', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('c2-p1', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('c2-p1', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('c2-p1', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('c2-p1', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('c2-p1', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('c2-p1', 'mista', '34 · Mista', 'mista', null, 0),
  ('c2-p1', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('c2-p1', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('c2-p2', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('c2-p2', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('c2-p2', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('c2-p2', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('c2-p2', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('c2-p2', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('c2-p2', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('c2-p2', 'alho', '08 · Alho', 'alho', null, 0),
  ('c2-p2', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('c2-p2', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('c2-p2', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('c2-p2', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('c2-p2', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('c2-p2', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('c2-p2', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('c2-p2', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('c2-p2', 'atum', '17 · Atum', 'atum', null, 0),
  ('c2-p2', 'americana', '18 · Americana', 'americana', null, 0),
  ('c2-p2', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('c2-p2', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('c2-p2', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('c2-p2', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('c2-p2', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('c2-p2', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('c2-p2', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('c2-p2', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('c2-p2', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('c2-p2', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('c2-p2', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('c2-p2', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('c2-p2', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('c2-p2', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('c2-p2', 'mista', '34 · Mista', 'mista', null, 0),
  ('c2-p2', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('c2-p2', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('c2-b', 'coca', 'Coca-Cola 1,5 L', null, null, 0),
  ('c2-b', 'guarana', 'Guaraná Antártica 1,5 L', null, null, 0),
  ('c3-p1', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('c3-p1', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('c3-p1', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('c3-p1', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('c3-p1', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('c3-p1', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('c3-p1', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('c3-p1', 'alho', '08 · Alho', 'alho', null, 0),
  ('c3-p1', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('c3-p1', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('c3-p1', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('c3-p1', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('c3-p1', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('c3-p1', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('c3-p1', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('c3-p1', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('c3-p1', 'atum', '17 · Atum', 'atum', null, 0),
  ('c3-p1', 'americana', '18 · Americana', 'americana', null, 0),
  ('c3-p1', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('c3-p1', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('c3-p1', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('c3-p1', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('c3-p1', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('c3-p1', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('c3-p1', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('c3-p1', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('c3-p1', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('c3-p1', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('c3-p1', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('c3-p1', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('c3-p1', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('c3-p1', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('c3-p1', 'mista', '34 · Mista', 'mista', null, 0),
  ('c3-p1', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('c3-p1', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('c3-p2', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('c3-p2', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('c3-p2', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('c3-p2', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('c3-p2', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('c3-p2', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('c3-p2', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('c3-p2', 'alho', '08 · Alho', 'alho', null, 0),
  ('c3-p2', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('c3-p2', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('c3-p2', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('c3-p2', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('c3-p2', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('c3-p2', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('c3-p2', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('c3-p2', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('c3-p2', 'atum', '17 · Atum', 'atum', null, 0),
  ('c3-p2', 'americana', '18 · Americana', 'americana', null, 0),
  ('c3-p2', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('c3-p2', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('c3-p2', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('c3-p2', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('c3-p2', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('c3-p2', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('c3-p2', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('c3-p2', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('c3-p2', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('c3-p2', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('c3-p2', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('c3-p2', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('c3-p2', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('c3-p2', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('c3-p2', 'mista', '34 · Mista', 'mista', null, 0),
  ('c3-p2', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('c3-p2', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('c3-p3', 'frango-catupiry', '01 · Frango c/ Catupiry', 'frango-catupiry', null, 0),
  ('c3-p3', 'bauru', '02 · Bauru', 'bauru', null, 0),
  ('c3-p3', 'baiana', '03 · Baiana', 'baiana', null, 0),
  ('c3-p3', 'portuguesa-1', '04 · Portuguesa 1', 'portuguesa-1', null, 0),
  ('c3-p3', 'baiacatu', '05 · Baiacatu', 'baiacatu', null, 0),
  ('c3-p3', 'francheddar', '06 · Francheddar', 'francheddar', null, 0),
  ('c3-p3', 'calabresa', '07 · Calabresa', 'calabresa', null, 0),
  ('c3-p3', 'alho', '08 · Alho', 'alho', null, 0),
  ('c3-p3', 'marguerita', '09 · Marguerita', 'marguerita', null, 0),
  ('c3-p3', 'milho-1', '10 · Milho 1', 'milho-1', null, 0),
  ('c3-p3', 'milho-2', '11 · Milho 2', 'milho-2', null, 0),
  ('c3-p3', 'mussarela', '12 · Mussarela', 'mussarela', null, 0),
  ('c3-p3', 'napolitano', '13 · Napolitano', 'napolitano', null, 0),
  ('c3-p3', 'branca-de-neve', '14 · Branca de Neve', 'branca-de-neve', null, 0),
  ('c3-p3', 'bacon', '15 · Bacon', 'bacon', null, 0),
  ('c3-p3', 'frango-mussarela', '16 · Frango com Mussarela', 'frango-mussarela', null, 0),
  ('c3-p3', 'atum', '17 · Atum', 'atum', null, 0),
  ('c3-p3', 'americana', '18 · Americana', 'americana', null, 0),
  ('c3-p3', 'caipira', '20 · Caipira', 'caipira', null, 0),
  ('c3-p3', 'carijo', '21 · Carijó', 'carijo', null, 0),
  ('c3-p3', 'cinco-queijos', '22 · Cinco Queijos', 'cinco-queijos', null, 0),
  ('c3-p3', 'caletos', '23 · Caleto’s', 'caletos', null, 0),
  ('c3-p3', 'palmito', '24 · Palmito', 'palmito', null, 0),
  ('c3-p3', 'portuguesa-2', '25 · Portuguesa 2', 'portuguesa-2', null, 0),
  ('c3-p3', 'quatro-queijos', '26 · Quatro Queijos', 'quatro-queijos', null, 0),
  ('c3-p3', 'suprema', '27 · Suprema', 'suprema', null, 0),
  ('c3-p3', 'toscana', '28 · Toscana', 'toscana', null, 0),
  ('c3-p3', 'vegetariana', '29 · Vegetariana', 'vegetariana', null, 0),
  ('c3-p3', 'maysa', '30 · Maysa', 'maysa', null, 0),
  ('c3-p3', 'frango-cream-cheese', '31 · Frango com Cream Cheese', 'frango-cream-cheese', null, 0),
  ('c3-p3', 'a-moda-chefe-paulista', '32 · À Moda Chefe Paulista', 'a-moda-chefe-paulista', null, 0),
  ('c3-p3', 'a-moda-do-fregues', '33 · À Moda do Freguês', 'a-moda-do-fregues', null, 0),
  ('c3-p3', 'mista', '34 · Mista', 'mista', null, 0),
  ('c3-p3', 'peperoni', '35 · Peperoni', 'peperoni', null, 0),
  ('c3-p3', 'a-moda-da-patroa', '36 · À Moda da Patroa', 'a-moda-da-patroa', null, 0),
  ('c3-b', 'coca', 'Coca-Cola 1,5 L', null, null, 0),
  ('c3-b', 'guarana', 'Guaraná Antártica 1,5 L', null, null, 0)
) as v(grupo, codigo, titulo, ref, variacao, preco)
join catalogo.grupos_opcoes g on g.codigo = v.grupo and g.loja_id = '00000000-0000-0000-0000-0000000000a1'
left join catalogo.produtos r on r.codigo = v.ref and r.loja_id = g.loja_id;

create temp table esperado (caso text primary key, itens jsonb not null, centavos bigint not null);
insert into esperado values
  ('promo-g broto frango-catupiry', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"}]}]'::jsonb, 3400),
  ('promo-g broto bauru', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"bauru"}]}]'::jsonb, 3400),
  ('promo-g broto baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 3400),
  ('promo-g broto portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3400),
  ('promo-g broto baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3400),
  ('promo-g broto francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3400),
  ('promo-g broto frango-catupiry+bauru', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"bauru"}]}]'::jsonb, 3400),
  ('promo-g broto frango-catupiry+baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 3400),
  ('promo-g broto frango-catupiry+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3400),
  ('promo-g broto frango-catupiry+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3400),
  ('promo-g broto frango-catupiry+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3400),
  ('promo-g broto bauru+baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 3400),
  ('promo-g broto bauru+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3400),
  ('promo-g broto bauru+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3400),
  ('promo-g broto bauru+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3400),
  ('promo-g broto baiana+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3400),
  ('promo-g broto baiana+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3400),
  ('promo-g broto baiana+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3400),
  ('promo-g broto portuguesa-1+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3400),
  ('promo-g broto portuguesa-1+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3400),
  ('promo-g broto baiacatu+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"baiacatu"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3400),
  ('promo-g broto frango-catupiry +cobertura+ingrediente', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"broto"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-e","opcao_id":"cobertura"},{"grupo_id":"gp-e","opcao_id":"ingrediente"}]}]'::jsonb, 4700),
  ('promo-g media frango-catupiry', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"}]}]'::jsonb, 3700),
  ('promo-g media bauru', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"bauru"}]}]'::jsonb, 3700),
  ('promo-g media baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 3700),
  ('promo-g media portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3700),
  ('promo-g media baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3700),
  ('promo-g media francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3700),
  ('promo-g media frango-catupiry+bauru', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"bauru"}]}]'::jsonb, 3700),
  ('promo-g media frango-catupiry+baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 3700),
  ('promo-g media frango-catupiry+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3700),
  ('promo-g media frango-catupiry+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3700),
  ('promo-g media frango-catupiry+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3700),
  ('promo-g media bauru+baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 3700),
  ('promo-g media bauru+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3700),
  ('promo-g media bauru+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3700),
  ('promo-g media bauru+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3700),
  ('promo-g media baiana+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 3700),
  ('promo-g media baiana+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3700),
  ('promo-g media baiana+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3700),
  ('promo-g media portuguesa-1+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 3700),
  ('promo-g media portuguesa-1+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3700),
  ('promo-g media baiacatu+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"baiacatu"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 3700),
  ('promo-g media frango-catupiry +cobertura+ingrediente', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"media"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-e","opcao_id":"cobertura"},{"grupo_id":"gp-e","opcao_id":"ingrediente"}]}]'::jsonb, 5000),
  ('promo-g grande frango-catupiry', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"}]}]'::jsonb, 4500),
  ('promo-g grande bauru', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"bauru"}]}]'::jsonb, 4500),
  ('promo-g grande baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 4500),
  ('promo-g grande portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 4500),
  ('promo-g grande baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 4500),
  ('promo-g grande francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 4500),
  ('promo-g grande frango-catupiry+bauru', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"bauru"}]}]'::jsonb, 4500),
  ('promo-g grande frango-catupiry+baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 4500),
  ('promo-g grande frango-catupiry+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 4500),
  ('promo-g grande frango-catupiry+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 4500),
  ('promo-g grande frango-catupiry+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 4500),
  ('promo-g grande bauru+baiana', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"baiana"}]}]'::jsonb, 4500),
  ('promo-g grande bauru+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 4500),
  ('promo-g grande bauru+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 4500),
  ('promo-g grande bauru+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"bauru"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 4500),
  ('promo-g grande baiana+portuguesa-1', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"}]}]'::jsonb, 4500),
  ('promo-g grande baiana+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 4500),
  ('promo-g grande baiana+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"baiana"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 4500),
  ('promo-g grande portuguesa-1+baiacatu', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"},{"grupo_id":"gp-s","opcao_id":"baiacatu"}]}]'::jsonb, 4500),
  ('promo-g grande portuguesa-1+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"portuguesa-1"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 4500),
  ('promo-g grande baiacatu+francheddar', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"baiacatu"},{"grupo_id":"gp-s","opcao_id":"francheddar"}]}]'::jsonb, 4500),
  ('promo-g grande frango-catupiry +cobertura+ingrediente', '[{"produto_id":"promo-g","quantidade":1,"selecoes":[{"grupo_id":"gp-t","opcao_id":"grande"},{"grupo_id":"gp-s","opcao_id":"frango-catupiry"},{"grupo_id":"gp-e","opcao_id":"cobertura"},{"grupo_id":"gp-e","opcao_id":"ingrediente"}]}]'::jsonb, 5800),
  ('comum-g broto calabresa', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"}]}]'::jsonb, 3600),
  ('comum-g broto alho', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3600),
  ('comum-g broto milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3600),
  ('comum-g broto mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+alho', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"alho"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto alho+marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 3600),
  ('comum-g broto alho+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3600),
  ('comum-g broto alho+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3600),
  ('comum-g broto alho+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto alho+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto alho+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto alho+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto alho+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto marguerita+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto milho-1+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto milho-2+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto milho-2+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto milho-2+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto milho-2+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto milho-2+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto mussarela+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3600),
  ('comum-g broto mussarela+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto mussarela+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto mussarela+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto napolitano+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3600),
  ('comum-g broto napolitano+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto napolitano+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto branca-de-neve+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3600),
  ('comum-g broto branca-de-neve+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto bacon+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"bacon"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3600),
  ('comum-g broto calabresa +cobertura+ingrediente', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"broto"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-e","opcao_id":"cobertura"},{"grupo_id":"gc-e","opcao_id":"ingrediente"}]}]'::jsonb, 4900),
  ('comum-g media calabresa', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"}]}]'::jsonb, 3800),
  ('comum-g media alho', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"}]}]'::jsonb, 3800),
  ('comum-g media marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 3800),
  ('comum-g media milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3800),
  ('comum-g media milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3800),
  ('comum-g media mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3800),
  ('comum-g media napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+alho', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"alho"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media calabresa+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media alho+marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 3800),
  ('comum-g media alho+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3800),
  ('comum-g media alho+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3800),
  ('comum-g media alho+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3800),
  ('comum-g media alho+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media alho+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media alho+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media alho+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media marguerita+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media milho-1+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 3800),
  ('comum-g media milho-1+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3800),
  ('comum-g media milho-1+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media milho-1+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media milho-1+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media milho-1+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media milho-2+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 3800),
  ('comum-g media milho-2+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media milho-2+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media milho-2+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media milho-2+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media mussarela+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 3800),
  ('comum-g media mussarela+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media mussarela+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media mussarela+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media napolitano+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 3800),
  ('comum-g media napolitano+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media napolitano+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media branca-de-neve+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 3800),
  ('comum-g media branca-de-neve+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media bacon+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"bacon"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 3800),
  ('comum-g media calabresa +cobertura+ingrediente', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-e","opcao_id":"cobertura"},{"grupo_id":"gc-e","opcao_id":"ingrediente"}]}]'::jsonb, 5100),
  ('comum-g grande calabresa', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"}]}]'::jsonb, 4800),
  ('comum-g grande alho', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 4800),
  ('comum-g grande milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 4800),
  ('comum-g grande mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+alho', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"alho"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande alho+marguerita', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"marguerita"}]}]'::jsonb, 4800),
  ('comum-g grande alho+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 4800),
  ('comum-g grande alho+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 4800),
  ('comum-g grande alho+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande alho+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande alho+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande alho+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande alho+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"alho"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+milho-1', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"milho-1"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande marguerita+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"marguerita"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1+milho-2', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"milho-2"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande milho-1+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-1"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande milho-2+mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande milho-2+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande milho-2+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande milho-2+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande milho-2+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"milho-2"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande mussarela+napolitano', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"napolitano"}]}]'::jsonb, 4800),
  ('comum-g grande mussarela+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande mussarela+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande mussarela+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"mussarela"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande napolitano+branca-de-neve', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"}]}]'::jsonb, 4800),
  ('comum-g grande napolitano+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande napolitano+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"napolitano"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande branca-de-neve+bacon', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"},{"grupo_id":"gc-s","opcao_id":"bacon"}]}]'::jsonb, 4800),
  ('comum-g grande branca-de-neve+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"branca-de-neve"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande bacon+frango-mussarela', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"bacon"},{"grupo_id":"gc-s","opcao_id":"frango-mussarela"}]}]'::jsonb, 4800),
  ('comum-g grande calabresa +cobertura+ingrediente', '[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},{"grupo_id":"gc-s","opcao_id":"calabresa"},{"grupo_id":"gc-e","opcao_id":"cobertura"},{"grupo_id":"gc-e","opcao_id":"ingrediente"}]}]'::jsonb, 6100),
  ('trad-g broto atum', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"}]}]'::jsonb, 3800),
  ('trad-g broto americana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"}]}]'::jsonb, 3800),
  ('trad-g broto caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 3800),
  ('trad-g broto carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 3800),
  ('trad-g broto palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto atum+americana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"americana"}]}]'::jsonb, 3800),
  ('trad-g broto atum+caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 3800),
  ('trad-g broto atum+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 3800),
  ('trad-g broto atum+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto atum+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 3800),
  ('trad-g broto atum+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto atum+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto atum+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto atum+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto atum+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto atum+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto atum+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto atum+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto americana+caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 3800),
  ('trad-g broto americana+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 3800),
  ('trad-g broto americana+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto americana+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 3800),
  ('trad-g broto americana+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto americana+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto americana+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto americana+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto americana+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto americana+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto americana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto americana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto caipira+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto carijo+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto cinco-queijos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto caletos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto palmito+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto portuguesa-2+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto quatro-queijos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 3800),
  ('trad-g broto quatro-queijos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto quatro-queijos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto quatro-queijos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto quatro-queijos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto suprema+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 3800),
  ('trad-g broto suprema+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto suprema+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto suprema+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto toscana+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 3800),
  ('trad-g broto toscana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto toscana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto vegetariana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"vegetariana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 3800),
  ('trad-g broto vegetariana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"vegetariana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto maysa+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"maysa"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 3800),
  ('trad-g broto atum +cobertura+ingrediente', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"broto"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-e","opcao_id":"cobertura"},{"grupo_id":"gt-e","opcao_id":"ingrediente"}]}]'::jsonb, 5100),
  ('trad-g media atum', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"}]}]'::jsonb, 4500),
  ('trad-g media americana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"}]}]'::jsonb, 4500),
  ('trad-g media caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 4500),
  ('trad-g media carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 4500),
  ('trad-g media caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 4500),
  ('trad-g media palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media atum+americana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"americana"}]}]'::jsonb, 4500),
  ('trad-g media atum+caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 4500),
  ('trad-g media atum+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 4500),
  ('trad-g media atum+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 4500),
  ('trad-g media atum+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 4500),
  ('trad-g media atum+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media atum+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media atum+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media atum+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media atum+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media atum+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media atum+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media atum+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media americana+caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 4500),
  ('trad-g media americana+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 4500),
  ('trad-g media americana+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 4500),
  ('trad-g media americana+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 4500),
  ('trad-g media americana+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media americana+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media americana+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media americana+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media americana+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media americana+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media americana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media americana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media caipira+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 4500),
  ('trad-g media caipira+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 4500),
  ('trad-g media caipira+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 4500),
  ('trad-g media caipira+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media caipira+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media caipira+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media caipira+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media caipira+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media caipira+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media caipira+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media caipira+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media carijo+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 4500),
  ('trad-g media carijo+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 4500),
  ('trad-g media carijo+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media carijo+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media carijo+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media carijo+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media carijo+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media carijo+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media carijo+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media carijo+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media cinco-queijos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media caletos+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 4500),
  ('trad-g media caletos+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media caletos+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media caletos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media caletos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media caletos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media caletos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media caletos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media palmito+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 4500),
  ('trad-g media palmito+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media palmito+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media palmito+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media palmito+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media palmito+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media palmito+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media portuguesa-2+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media quatro-queijos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 4500),
  ('trad-g media quatro-queijos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media quatro-queijos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media quatro-queijos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media quatro-queijos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media suprema+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 4500),
  ('trad-g media suprema+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media suprema+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media suprema+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media toscana+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 4500),
  ('trad-g media toscana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media toscana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media vegetariana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"vegetariana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 4500),
  ('trad-g media vegetariana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"vegetariana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media maysa+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"maysa"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 4500),
  ('trad-g media atum +cobertura+ingrediente', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"media"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-e","opcao_id":"cobertura"},{"grupo_id":"gt-e","opcao_id":"ingrediente"}]}]'::jsonb, 5800),
  ('trad-g grande atum', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"}]}]'::jsonb, 5600),
  ('trad-g grande americana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"}]}]'::jsonb, 5600),
  ('trad-g grande caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 5600),
  ('trad-g grande carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 5600),
  ('trad-g grande palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande atum+americana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"americana"}]}]'::jsonb, 5600),
  ('trad-g grande atum+caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 5600),
  ('trad-g grande atum+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 5600),
  ('trad-g grande atum+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande atum+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 5600),
  ('trad-g grande atum+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande atum+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande atum+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande atum+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande atum+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande atum+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande atum+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande atum+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande americana+caipira', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"caipira"}]}]'::jsonb, 5600),
  ('trad-g grande americana+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 5600),
  ('trad-g grande americana+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande americana+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 5600),
  ('trad-g grande americana+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande americana+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande americana+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande americana+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande americana+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande americana+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande americana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande americana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"americana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+carijo', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"carijo"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande caipira+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caipira"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+cinco-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande carijo+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"carijo"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+caletos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"caletos"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande cinco-queijos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"cinco-queijos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+palmito', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"palmito"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande caletos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"caletos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+portuguesa-2', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande palmito+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"palmito"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2+quatro-queijos', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande portuguesa-2+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"portuguesa-2"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande quatro-queijos+suprema', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"suprema"}]}]'::jsonb, 5600),
  ('trad-g grande quatro-queijos+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande quatro-queijos+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande quatro-queijos+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande quatro-queijos+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"quatro-queijos"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande suprema+toscana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"toscana"}]}]'::jsonb, 5600),
  ('trad-g grande suprema+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande suprema+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande suprema+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"suprema"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande toscana+vegetariana', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"vegetariana"}]}]'::jsonb, 5600),
  ('trad-g grande toscana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande toscana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"toscana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande vegetariana+maysa', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"vegetariana"},{"grupo_id":"gt-s","opcao_id":"maysa"}]}]'::jsonb, 5600),
  ('trad-g grande vegetariana+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"vegetariana"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande maysa+frango-cream-cheese', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"maysa"},{"grupo_id":"gt-s","opcao_id":"frango-cream-cheese"}]}]'::jsonb, 5600),
  ('trad-g grande atum +cobertura+ingrediente', '[{"produto_id":"trad-g","quantidade":1,"selecoes":[{"grupo_id":"gt-t","opcao_id":"grande"},{"grupo_id":"gt-s","opcao_id":"atum"},{"grupo_id":"gt-e","opcao_id":"cobertura"},{"grupo_id":"gt-e","opcao_id":"ingrediente"}]}]'::jsonb, 6900),
  ('esp-g broto a-moda-chefe-paulista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-do-fregues', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"}]}]'::jsonb, 4000),
  ('esp-g broto mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 4000),
  ('esp-g broto peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-chefe-paulista+a-moda-do-fregues', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-chefe-paulista+mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-chefe-paulista+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-chefe-paulista+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-do-fregues+mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-do-fregues+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-do-fregues+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4000),
  ('esp-g broto mista+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"mista"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4000),
  ('esp-g broto mista+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"mista"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4000),
  ('esp-g broto peperoni+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"peperoni"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4000),
  ('esp-g broto a-moda-chefe-paulista +cobertura+ingrediente', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"broto"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-e","opcao_id":"cobertura"},{"grupo_id":"ge-e","opcao_id":"ingrediente"}]}]'::jsonb, 5300),
  ('esp-g media a-moda-chefe-paulista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-do-fregues', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"}]}]'::jsonb, 4700),
  ('esp-g media mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 4700),
  ('esp-g media peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-chefe-paulista+a-moda-do-fregues', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-chefe-paulista+mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-chefe-paulista+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-chefe-paulista+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-do-fregues+mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-do-fregues+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-do-fregues+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4700),
  ('esp-g media mista+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"mista"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 4700),
  ('esp-g media mista+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"mista"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4700),
  ('esp-g media peperoni+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"peperoni"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 4700),
  ('esp-g media a-moda-chefe-paulista +cobertura+ingrediente', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"media"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-e","opcao_id":"cobertura"},{"grupo_id":"ge-e","opcao_id":"ingrediente"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-chefe-paulista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-do-fregues', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"}]}]'::jsonb, 6000),
  ('esp-g grande mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 6000),
  ('esp-g grande peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-chefe-paulista+a-moda-do-fregues', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-chefe-paulista+mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-chefe-paulista+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-chefe-paulista+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-do-fregues+mista', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"mista"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-do-fregues+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-do-fregues+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-do-fregues"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 6000),
  ('esp-g grande mista+peperoni', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"mista"},{"grupo_id":"ge-s","opcao_id":"peperoni"}]}]'::jsonb, 6000),
  ('esp-g grande mista+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"mista"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 6000),
  ('esp-g grande peperoni+a-moda-da-patroa', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"peperoni"},{"grupo_id":"ge-s","opcao_id":"a-moda-da-patroa"}]}]'::jsonb, 6000),
  ('esp-g grande a-moda-chefe-paulista +cobertura+ingrediente', '[{"produto_id":"esp-g","quantidade":1,"selecoes":[{"grupo_id":"ge-t","opcao_id":"grande"},{"grupo_id":"ge-s","opcao_id":"a-moda-chefe-paulista"},{"grupo_id":"ge-e","opcao_id":"cobertura"},{"grupo_id":"ge-e","opcao_id":"ingrediente"}]}]'::jsonb, 7300),
  ('doce-g broto romeu-e-julieta', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"broto"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"}]}]'::jsonb, 3500),
  ('doce-g broto brigadeiro', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"broto"},{"grupo_id":"gd-s","opcao_id":"brigadeiro"}]}]'::jsonb, 3500),
  ('doce-g broto romeu-e-julieta+brigadeiro', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"broto"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"},{"grupo_id":"gd-s","opcao_id":"brigadeiro"}]}]'::jsonb, 3500),
  ('doce-g broto romeu-e-julieta +cobertura+ingrediente', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"broto"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"},{"grupo_id":"gd-e","opcao_id":"cobertura"},{"grupo_id":"gd-e","opcao_id":"ingrediente"}]}]'::jsonb, 4800),
  ('doce-g media romeu-e-julieta', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"media"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"}]}]'::jsonb, 4500),
  ('doce-g media brigadeiro', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"media"},{"grupo_id":"gd-s","opcao_id":"brigadeiro"}]}]'::jsonb, 4500),
  ('doce-g media romeu-e-julieta+brigadeiro', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"media"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"},{"grupo_id":"gd-s","opcao_id":"brigadeiro"}]}]'::jsonb, 4500),
  ('doce-g media romeu-e-julieta +cobertura+ingrediente', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"media"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"},{"grupo_id":"gd-e","opcao_id":"cobertura"},{"grupo_id":"gd-e","opcao_id":"ingrediente"}]}]'::jsonb, 5800),
  ('doce-g grande romeu-e-julieta', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"grande"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"}]}]'::jsonb, 5500),
  ('doce-g grande brigadeiro', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"grande"},{"grupo_id":"gd-s","opcao_id":"brigadeiro"}]}]'::jsonb, 5500),
  ('doce-g grande romeu-e-julieta+brigadeiro', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"grande"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"},{"grupo_id":"gd-s","opcao_id":"brigadeiro"}]}]'::jsonb, 5500),
  ('doce-g grande romeu-e-julieta +cobertura+ingrediente', '[{"produto_id":"doce-g","quantidade":1,"selecoes":[{"grupo_id":"gd-t","opcao_id":"grande"},{"grupo_id":"gd-s","opcao_id":"romeu-e-julieta"},{"grupo_id":"gd-e","opcao_id":"cobertura"},{"grupo_id":"gd-e","opcao_id":"ingrediente"}]}]'::jsonb, 6800),
  ('combo-1 escolha mínima', '[{"produto_id":"combo-1","quantidade":1,"selecoes":[{"grupo_id":"c1-p1","opcao_id":"frango-catupiry"},{"grupo_id":"c1-b","opcao_id":"coca"}]}]'::jsonb, 5499),
  ('combo-1 2 sabores de categorias diferentes', '[{"produto_id":"combo-1","quantidade":1,"selecoes":[{"grupo_id":"c1-p1","opcao_id":"frango-catupiry"},{"grupo_id":"c1-p1","opcao_id":"a-moda-da-patroa"},{"grupo_id":"c1-b","opcao_id":"coca"}]}]'::jsonb, 5499),
  ('combo-2 escolha mínima', '[{"produto_id":"combo-2","quantidade":1,"selecoes":[{"grupo_id":"c2-p1","opcao_id":"frango-catupiry"},{"grupo_id":"c2-p2","opcao_id":"frango-catupiry"},{"grupo_id":"c2-b","opcao_id":"coca"}]}]'::jsonb, 9499),
  ('combo-2 2 sabores de categorias diferentes', '[{"produto_id":"combo-2","quantidade":1,"selecoes":[{"grupo_id":"c2-p1","opcao_id":"frango-catupiry"},{"grupo_id":"c2-p1","opcao_id":"a-moda-da-patroa"},{"grupo_id":"c2-p2","opcao_id":"frango-catupiry"},{"grupo_id":"c2-p2","opcao_id":"a-moda-da-patroa"},{"grupo_id":"c2-b","opcao_id":"coca"}]}]'::jsonb, 9499),
  ('combo-3 escolha mínima', '[{"produto_id":"combo-3","quantidade":1,"selecoes":[{"grupo_id":"c3-p1","opcao_id":"frango-catupiry"},{"grupo_id":"c3-p2","opcao_id":"frango-catupiry"},{"grupo_id":"c3-p3","opcao_id":"frango-catupiry"},{"grupo_id":"c3-b","opcao_id":"coca"},{"grupo_id":"c3-b","opcao_id":"guarana"}]}]'::jsonb, 14499),
  ('combo-3 2 sabores de categorias diferentes', '[{"produto_id":"combo-3","quantidade":1,"selecoes":[{"grupo_id":"c3-p1","opcao_id":"frango-catupiry"},{"grupo_id":"c3-p1","opcao_id":"a-moda-da-patroa"},{"grupo_id":"c3-p2","opcao_id":"frango-catupiry"},{"grupo_id":"c3-p2","opcao_id":"a-moda-da-patroa"},{"grupo_id":"c3-p3","opcao_id":"frango-catupiry"},{"grupo_id":"c3-p3","opcao_id":"a-moda-da-patroa"},{"grupo_id":"c3-b","opcao_id":"coca"},{"grupo_id":"c3-b","opcao_id":"guarana"}]}]'::jsonb, 14499),
  ('chefe-da-casa escolha mínima', '[{"produto_id":"chefe-da-casa","quantidade":1,"selecoes":[]}]'::jsonb, 6000),
  ('b1', '[{"produto_id":"b1","quantidade":1,"selecoes":[]}]'::jsonb, 700),
  ('b2', '[{"produto_id":"b2","quantidade":1,"selecoes":[]}]'::jsonb, 900),
  ('b3', '[{"produto_id":"b3","quantidade":1,"selecoes":[]}]'::jsonb, 900),
  ('b4', '[{"produto_id":"b4","quantidade":1,"selecoes":[]}]'::jsonb, 1300),
  ('b5', '[{"produto_id":"b5","quantidade":1,"selecoes":[]}]'::jsonb, 1300),
  ('b6', '[{"produto_id":"b6","quantidade":1,"selecoes":[]}]'::jsonb, 1300),
  ('b7', '[{"produto_id":"b7","quantidade":1,"selecoes":[]}]'::jsonb, 700),
  ('b8', '[{"produto_id":"b8","quantidade":1,"selecoes":[]}]'::jsonb, 1700),
  ('b9', '[{"produto_id":"b9","quantidade":1,"selecoes":[]}]'::jsonb, 1700),
  ('b10', '[{"produto_id":"b10","quantidade":1,"selecoes":[]}]'::jsonb, 1500),
  ('b11', '[{"produto_id":"b11","quantidade":1,"selecoes":[]}]'::jsonb, 1000),
  ('b12', '[{"produto_id":"b12","quantidade":1,"selecoes":[]}]'::jsonb, 1990);

insert into catalogo.ficha_produto (loja_id, produto_id, variacao_id, insumo_id, quantidade)
select loja_id, id, 'GR', '00000000-0000-0000-0000-00000000f001', 0.22 from catalogo.produtos where codigo = 'calabresa';

-- Cotação com data fixa (vigência dos preços: desde 01/12/2026).
create function pg_temp.cotar(p_itens jsonb, p_canal text default 'WEB') returns jsonb language sql as
$$ select public.fn_cotar_pedido('CP-MATRIZ', p_canal, p_itens, timestamptz '2026-12-02 20:00-03') $$;
create function pg_temp.pizza(p_vitrine text, p_tam_grupo text, p_tam text, p_sab_grupo text, p_sabores text[], p_qtd int default 1)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('produto_id', p_vitrine, 'quantidade', p_qtd, 'selecoes',
         jsonb_build_array(jsonb_build_object('grupo_id', p_tam_grupo, 'opcao_id', p_tam))
         || coalesce((select jsonb_agg(jsonb_build_object('grupo_id', p_sab_grupo, 'opcao_id', s)) from unnest(p_sabores) s), '[]')))
$$;
create function pg_temp.comum(p_tam text, variadic p_sabores text[]) returns jsonb language sql as
$$ select pg_temp.pizza('comum-g', 'gc-t', p_tam, 'gc-s', p_sabores) $$;

select plan(103);

-- =====================================================================================================================
-- A. Visitante (anon): sem acesso a cupons, custos e tabela de bairros
-- =====================================================================================================================
set local role anon;
select throws_ok('select * from catalogo.cupons',           '42501', null, 'anon: cupons recusado');
select throws_ok('select * from catalogo.insumos',          '42501', null, 'anon: insumos recusado');
select throws_ok('select * from catalogo.ficha_produto',    '42501', null, 'anon: fichas recusadas');
select throws_ok('select * from catalogo.fornecedores',     '42501', null, 'anon: fornecedores recusado');
select throws_ok('select * from catalogo.parametros_custo', '42501', null, 'anon: parametros_custo recusado');
select throws_ok('select * from catalogo.bairros',          '42501', null, 'anon: tabela de bairros recusada');
select throws_ok('select repasse_entregador from public.vw_bairros_web', '42703', null, 'anon: view não tem repasse_entregador');
select throws_ok('select custo_logistico from public.vw_bairros_web',    '42703', null, 'anon: view não tem custo_logistico');
select results_eq($$select nome, taxa from public.vw_bairros_web where loja_id = '00000000-0000-0000-0000-0000000000a1' order by nome$$,
                  $$values ('Bairro Polo'::text, 5.00::numeric), ('Bairro Vizinho', 5.00)$$,
                  'anon: lê a view; o vizinho paga a taxa do polo');
select is_empty($$select 1 from public.vw_bairros_web where nome = 'Polo Desligado'$$, 'anon: bairro desativado fora da view');
select is_empty($$select 1 from public.vw_bairros_web where nome = 'Vizinho de Polo Desligado'$$,
                'anon: vizinho de polo desativado fora da view (não há taxa para mostrar)');
select is_empty($$select 1 from public.vw_bairros_web where loja_id = '00000000-0000-0000-0000-0000000000c9'$$, 'anon: bairros de loja desativada fora da view');
select results_eq($$select nome, taxa from public.vw_bairros_web where loja_id = '00000000-0000-0000-0000-0000000000b1'$$,
                  $$values ('Bairro da Loja B'::text, 9.00::numeric)$$,
                  'anon: filtrando pelo loja_id, cada loja vê só os bairros dela');
select throws_ok($$select public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[]'::jsonb, null)$$, '42501', null, 'anon: não executa a cotação');
reset role;

select is(array(select column_name::text from information_schema.columns
                  where table_schema = 'public' and table_name = 'vw_bairros_web' order by ordinal_position),
          array['loja_id', 'nome', 'cidade', 'taxa', 'ativo'],
          'vw_bairros_web tem só loja_id, nome, cidade, taxa e ativo');
select is((select (reloptions @> array['security_invoker=false', 'security_barrier=true'])
             from pg_class where oid = 'public.vw_bairros_web'::regclass), true,
          'vw_bairros_web: security_invoker=false e security_barrier=true explícitos');

-- Dono da view: role dedicada de privilégio mínimo (revisão 2)
select is((select viewowner::text from pg_views where schemaname = 'public' and viewname = 'vw_bairros_web'),
          'vw_bairros_web_dono', 'dono da vw_bairros_web é a role dedicada, não o postgres');
select is((select rolcanlogin or rolbypassrls or rolsuper or rolcreaterole or rolcreatedb from pg_roles
            where rolname = 'vw_bairros_web_dono'), false, 'role dona da view: sem login, sem BYPASSRLS, sem superusuário');
select ok(not has_table_privilege('vw_bairros_web_dono', 'catalogo.bairros', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE'),
          'role dona da view: nenhum privilégio na tabela inteira de bairros (só por coluna)');
select ok(not has_column_privilege('vw_bairros_web_dono', 'catalogo.bairros', 'repasse_entregador', 'SELECT'),
          'role dona da view: sem SELECT em repasse_entregador');
select ok(not has_column_privilege('vw_bairros_web_dono', 'catalogo.bairros', 'custo_logistico', 'SELECT'),
          'role dona da view: sem SELECT em custo_logistico');
select ok(not has_schema_privilege('vw_bairros_web_dono', 'public', 'CREATE'),
          'role dona da view: ficou sem CREATE em public depois da troca de dono');
set local role vw_bairros_web_dono;
select throws_ok('select repasse_entregador from catalogo.bairros', '42501', null, 'role dona da view: não lê repasse_entregador');
select throws_ok('select custo_logistico from catalogo.bairros',    '42501', null, 'role dona da view: não lê custo_logistico');
select is((select count(*) from catalogo.bairros where not ativo), 0::bigint,
          'role dona da view: a RLS vale para ela (não vê bairro desativado)');
reset role;

-- =====================================================================================================================
-- B. Atendente da loja: não lê nem grava cupons, custos e bairros completos
-- =====================================================================================================================
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true); end $$;
set local role authenticated;
select is_empty('select * from catalogo.cupons',           'atendente: 0 cupons');
select is_empty('select * from catalogo.insumos',          'atendente: 0 insumos');
select is_empty('select * from catalogo.ficha_produto',    'atendente: 0 fichas');
select is_empty('select * from catalogo.fornecedores',     'atendente: 0 fornecedores');
select is_empty('select * from catalogo.parametros_custo', 'atendente: 0 parametros_custo');
select is_empty('select * from catalogo.bairros',          'atendente: 0 linhas da tabela de bairros (repasse e custo)');
select throws_ok($$insert into catalogo.cupons (loja_id, codigo, tipo, valor)
                   values ('00000000-0000-0000-0000-0000000000a1', 'ATENDENTE', 'valor', 5)$$, '42501', null,
                 'atendente: não cria cupom');
select throws_ok($$select public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[]'::jsonb, null)$$, '42501', null,
                 'atendente: não executa a cotação');
reset role;

-- =====================================================================================================================
-- C. Dono: lê e grava (controle positivo: a RLS não está fechando tudo)
-- =====================================================================================================================
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true); end $$;
set local role authenticated;
select isnt_empty('select * from catalogo.cupons',  'dono: lê cupons');
select isnt_empty('select * from catalogo.insumos', 'dono: lê insumos');
select is((select sum(repasse_entregador) from catalogo.bairros), 8.50::numeric, 'dono: lê repasse dos bairros');
select lives_ok($$insert into catalogo.cupons (loja_id, codigo, tipo, valor)
                  values ('00000000-0000-0000-0000-0000000000a1', 'DONO5', 'valor', 5)$$, 'dono: cria cupom');
select throws_ok($$insert into catalogo.cupons (loja_id, codigo, tipo, valor)
                   values ('00000000-0000-0000-0000-0000000000b1', 'INVASAO', 'valor', 5)$$, '42501', null,
                 'dono: não cria cupom em outra loja');
reset role;

-- Dono de outra loja e cliente sem papel
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true); end $$;
set local role authenticated;
select is_empty('select * from catalogo.cupons',  'dono de outra loja: 0 cupons');
select is_empty('select * from catalogo.insumos', 'dono de outra loja: 0 insumos');
select is_empty($$select * from catalogo.bairros where loja_id = '00000000-0000-0000-0000-0000000000a1'$$,
                'dono de outra loja: 0 bairros da CP-MATRIZ');
select results_eq('select nome from catalogo.bairros', $$values ('Bairro da Loja B'::text)$$,
                  'dono de outra loja: vê só o bairro da loja dele (revisão 2)');
reset role;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true); end $$;
set local role authenticated;
select is_empty('select * from catalogo.cupons', 'cliente logado sem papel: 0 cupons');
reset role;

-- Membro desligado entre duas chamadas: a 1ª lê, a 2ª (mesmo token) já não lê (ADR-056, cofre)
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true); end $$;
set local role authenticated;
select isnt_empty('select * from catalogo.cupons', 'dono ativo, 1ª chamada: lê cupons');
reset role;
update catalogo.membros_loja set ativo = false where user_id = '00000000-0000-0000-0000-0000000000d1';
set local role authenticated;
select is_empty('select * from catalogo.cupons', 'mesmo token, 2ª chamada depois de desligado: 0 cupons');
reset role;
update catalogo.membros_loja set ativo = true where user_id = '00000000-0000-0000-0000-0000000000d1';

-- Dono desligado (ativo = false) perde o acesso na hora
update catalogo.membros_loja set ativo = false where user_id = '00000000-0000-0000-0000-0000000000d1';
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true); end $$;
set local role authenticated;
select is_empty('select * from catalogo.cupons', 'dono com ativo = false: 0 cupons');
reset role;
update catalogo.membros_loja set ativo = true where user_id = '00000000-0000-0000-0000-0000000000d1';

set local role service_role;
select lives_ok($$select pg_temp.cotar(pg_temp.comum('grande', 'calabresa'))$$, 'servidor (service_role): executa a cotação');
reset role;

-- =====================================================================================================================
-- D. Restrições
-- =====================================================================================================================
select throws_ok($$insert into catalogo.membros_loja (loja_id, user_id, papel)
                   values ('00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'caixa')$$, '23514', null, 'papel caixa recusado');
select throws_ok($$insert into catalogo.membros_loja (loja_id, user_id, papel)
                   values ('00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'cozinha')$$, '23514', null, 'papel cozinha recusado');
select throws_ok($$insert into catalogo.membros_loja (loja_id, user_id, papel)
                   values ('00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'motoboy')$$, '23514', null, 'papel motoboy recusado');
select throws_ok($$insert into catalogo.membros_loja (loja_id, user_id, papel)
                   values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'dono')$$, '23505', null,
                 'mesmo usuário duas vezes na mesma loja recusado');
select throws_ok($$insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de)
                   select loja_id, id, 'GR', 'WEB', 49.00, 'CONFIRMADO', date '2026-12-02' from catalogo.produtos where codigo = 'calabresa'$$,
                 '23P01', null, 'segundo preço vigente para o mesmo (loja, produto, variação, canal) recusado');
select lives_ok($$insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de, vigente_ate)
                  select loja_id, id, 'GR', 'WEB', 46.00, 'CONFIRMADO', date '2026-01-01', date '2026-12-01' from catalogo.produtos where codigo = 'calabresa'$$,
                 'preço antigo, fechado antes do vigente, aceito (histórico)');
select throws_ok($$update catalogo.opcoes set preco = 48 where codigo = 'grande'$$, '23514', null, 'opção de tamanho não pode ter preço');
select throws_ok($$update catalogo.opcoes set preco = 1 where codigo = 'calabresa'$$, '23514', null, 'opção de sabor não pode ter preço');
select throws_ok($$update catalogo.produtos set preco_base = 36 where codigo = 'comum-g'$$, '23514', null, 'preco_base da vitrine fica 0');

-- =====================================================================================================================
-- E. Preço: equivalência com o app (todos os sabores, tamanhos, meio a meio, combos e bebidas)
-- =====================================================================================================================
select cmp_ok((select count(*) from esperado), '>=', 600::bigint, 'casos de equivalência gerados do cardápio');
select is_empty($$select e.caso, e.centavos, pg_temp.cotar(e.itens)
                    from esperado e
                   where pg_temp.cotar(e.itens) ->> 'ok' <> 'true'
                      or (pg_temp.cotar(e.itens) ->> 'subtotal_centavos')::bigint <> e.centavos
                      or jsonb_array_length(pg_temp.cotar(e.itens) -> 'linhas') <> 1$$,
                'equivalência: cada caso dá uma linha só e o mesmo preço de hoje (linePrice do app)');

-- Sabores com preços diferentes: vale o MAIOR, sem somar
update catalogo.precos_produto_canal set preco = 50.00
 where variacao_id = 'GR' and vigente_ate is null and produto_id = (select id from catalogo.produtos where codigo = 'calabresa');
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa', 'alho')) ->> 'subtotal_centavos', '5000', 'meio a meio: vale o maior (50,00), não 48 + 50');
select is(pg_temp.cotar(pg_temp.comum('grande', 'alho', 'calabresa')) ->> 'subtotal_centavos', '5000', 'meio a meio: a ordem não muda o preço');
select is(pg_temp.cotar(pg_temp.pizza('comum-g', 'gc-t', 'grande', 'gc-s', array['calabresa'], 3)) ->> 'subtotal_centavos', '15000',
          'quantidade 3: 3 × 50,00');

-- 2 e 3 sabores no WEB; 4 recusado
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa', 'alho', 'marguerita')) ->> 'codigo', 'SELECAO_INVALIDA',
          '3 sabores com o grupo de hoje (máximo 2): recusado pelo grupo');
update catalogo.grupos_opcoes set maximo = 4 where codigo = 'gc-s';
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa', 'alho', 'marguerita')) ->> 'subtotal_centavos', '5000',
          '3 sabores no WEB (grupo com máximo 4): aceito, vale o maior');
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa', 'alho', 'marguerita', 'mussarela')) ->> 'codigo', 'SABORES_ACIMA_DO_LIMITE',
          '4 sabores no WEB: recusado pelo teto do canal (3), mesmo com o grupo permitindo 4');
update catalogo.grupos_opcoes set maximo = 2 where codigo = 'gc-s';
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa'), 'IFOOD_PROPRIO') ->> 'codigo', 'CANAL_INVALIDO',
          'canal iFood recusado no app (ADR-041)');

-- Combos: preço fechado; teto de 2 sabores por pizza
select is(pg_temp.cotar($$[{"produto_id":"combo-1","quantidade":1,"selecoes":[{"grupo_id":"c1-p1","opcao_id":"calabresa"},{"grupo_id":"c1-b","opcao_id":"coca"}]}]$$)
          ->> 'subtotal_centavos', '5499', 'combo: preço fechado, mesmo com sabor de 50,00 dentro');
update catalogo.grupos_opcoes set maximo = 3 where codigo = 'c1-p1';
select is(pg_temp.cotar($$[{"produto_id":"combo-1","quantidade":1,"selecoes":[{"grupo_id":"c1-p1","opcao_id":"calabresa"},
          {"grupo_id":"c1-p1","opcao_id":"alho"},{"grupo_id":"c1-p1","opcao_id":"marguerita"},{"grupo_id":"c1-b","opcao_id":"coca"}]}]$$)
          ->> 'codigo', 'SABORES_ACIMA_DO_LIMITE', 'combo no WEB: 3 sabores por pizza recusado (teto 2)');
update catalogo.grupos_opcoes set maximo = 2 where codigo = 'c1-p1';

-- Categorias misturadas: recusado na pizza avulsa (ADR-044), aceito no combo (ADR-055, coberto na equivalência)
insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, produto_ref_id)
select g.loja_id, g.id, 'especial-intrusa', 'Especial no grupo da Comum', p.id
  from catalogo.grupos_opcoes g, catalogo.produtos p
 where g.codigo = 'gc-s' and p.categoria_sabor = 'especiais' limit 1;
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa', 'especial-intrusa')) ->> 'codigo', 'CATEGORIAS_MISTURADAS',
          'pizza avulsa com sabores de categorias diferentes: recusada');

-- Não soma outras fontes: mesmo com preço no tamanho, no sabor e no produto, o preço é só o de precos_produto_canal
alter table catalogo.opcoes drop constraint opcoes_preco_so_adicional_sem_produto;
alter table catalogo.produtos drop constraint produtos_preco_base_zero;
update catalogo.opcoes set preco = 48 where codigo = 'grande';
update catalogo.opcoes set preco = 10 where codigo in ('calabresa', 'alho');
update catalogo.produtos set preco_base = 36 where codigo = 'comum-g';
select is(pg_temp.cotar(pg_temp.comum('grande', 'calabresa', 'alho')) ->> 'subtotal_centavos', '5000',
          'não soma opcoes.preco (tamanho e sabor) nem produtos.preco_base: continua 50,00');

-- Preço ausente
delete from catalogo.precos_produto_canal
 where variacao_id = 'MD' and produto_id = (select id from catalogo.produtos where codigo = 'alho');
select is(pg_temp.cotar(pg_temp.comum('media', 'alho')) ->> 'codigo', 'PRECO_AUSENTE', 'sabor sem preço na variação: PRECO_AUSENTE');
select is(pg_temp.cotar(pg_temp.comum('media', 'calabresa', 'alho')) ->> 'codigo', 'PRECO_AUSENTE',
          'meio a meio com um sabor sem preço: PRECO_AUSENTE (não usa só o outro)');
delete from catalogo.precos_produto_canal where produto_id = (select id from catalogo.produtos where codigo = 'combo-2');
select is(pg_temp.cotar($$[{"produto_id":"combo-2","quantidade":1,"selecoes":[{"grupo_id":"c2-p1","opcao_id":"calabresa"},
          {"grupo_id":"c2-p2","opcao_id":"alho"},{"grupo_id":"c2-b","opcao_id":"coca"}]}]$$) ->> 'codigo', 'PRECO_AUSENTE',
          'combo sem preço: PRECO_AUSENTE');

-- Preço duplicado (a exclusão impede; a função também recusa se a restrição faltar)
alter table catalogo.precos_produto_canal drop constraint precos_um_vigente_por_chave;
insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de)
select loja_id, id, 'GR', 'WEB', 99.00, 'CONFIRMADO', date '2026-12-02' from catalogo.produtos where codigo = 'marguerita';
select is(pg_temp.cotar(pg_temp.comum('grande', 'marguerita')) ->> 'codigo', 'PRECO_DUPLICADO', 'sabor com dois preços vigentes: PRECO_DUPLICADO');
insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de)
select loja_id, id, 'UN', 'WEB', 1.00, 'CONFIRMADO', date '2026-12-02' from catalogo.produtos where codigo = 'combo-3';
select is(pg_temp.cotar($$[{"produto_id":"combo-3","quantidade":1,"selecoes":[{"grupo_id":"c3-p1","opcao_id":"calabresa"},
          {"grupo_id":"c3-p2","opcao_id":"alho"},{"grupo_id":"c3-p3","opcao_id":"bauru"},{"grupo_id":"c3-b","opcao_id":"coca"},
          {"grupo_id":"c3-b","opcao_id":"guarana"}]}]$$) ->> 'codigo', 'PRECO_DUPLICADO', 'combo com dois preços vigentes: PRECO_DUPLICADO');

-- =====================================================================================================================
-- F. Integridade entre lojas (revisão 2): referência a linha de OUTRA loja falha na gravação (23503)
-- =====================================================================================================================
insert into catalogo.produtos (id, loja_id, codigo, nome, categoria_produto, vitrine) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'b-pizza', 'Pizza da loja B (teste)', 'pizza', true);
insert into catalogo.grupos_opcoes (id, loja_id, produto_id, codigo, titulo, papel, minimo, maximo, modelo_preco) values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e1', 'b-tam', 'Tamanho', 'tamanho', 1, 1, 'sum');
select lives_ok($$insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, variacao_id)
                  values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e2', 'b-grande', 'Grande', 'GR')$$,
                'LOJA-B: opção no próprio grupo aceita (controle positivo)');
select throws_ok($$insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status)
                   select '00000000-0000-0000-0000-0000000000b1', id, 'GR', 'WEB', 10, 'CONFIRMADO' from catalogo.produtos where codigo = 'alho'$$,
                 '23503', null, 'preço da LOJA-B para produto da CP-MATRIZ: recusado');
select throws_ok($$insert into catalogo.grupos_opcoes (loja_id, produto_id, codigo, titulo, papel, minimo, maximo, modelo_preco)
                   select '00000000-0000-0000-0000-0000000000b1', id, 'b-intruso', 'Intruso', 'tamanho', 1, 1, 'sum' from catalogo.produtos where codigo = 'comum-g'$$,
                 '23503', null, 'grupo da LOJA-B em produto da CP-MATRIZ: recusado');
select throws_ok($$insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, variacao_id)
                   values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e2', 'intrusa', 'Intrusa', 'GR')$$,
                 '23503', null, 'opção da CP-MATRIZ em grupo da LOJA-B: recusada');
select throws_ok($$insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, produto_ref_id)
                   select '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e2', 'sabor-alheio', 'Sabor alheio', id
                     from catalogo.produtos where codigo = 'calabresa'$$,
                 '23503', null, 'opção da LOJA-B apontando para sabor da CP-MATRIZ: recusada');
select throws_ok($$insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, produto_ref_id)
                   select g.loja_id, g.id, 'pizza-alheia', 'Pizza alheia', '00000000-0000-0000-0000-0000000000e1'
                     from catalogo.grupos_opcoes g where g.codigo = 'c1-p1'$$,
                 '23503', null, 'item de combo da CP-MATRIZ apontando para produto da LOJA-B: recusado');
select throws_ok($$update catalogo.opcoes set produto_ref_id = '00000000-0000-0000-0000-0000000000e1' where codigo = 'calabresa'
                     and grupo_id = (select id from catalogo.grupos_opcoes where codigo = 'gc-s')$$,
                 '23503', null, 'trocar o sabor de uma opção para produto de outra loja: recusado');
select throws_ok($$insert into catalogo.ficha_produto (loja_id, produto_id, variacao_id, insumo_id, quantidade)
                   values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'GR', '00000000-0000-0000-0000-00000000f001', 0.1)$$,
                 '23503', null, 'ficha da CP-MATRIZ com produto da LOJA-B: recusada');
select throws_ok($$insert into catalogo.ficha_produto (loja_id, produto_id, variacao_id, insumo_id, quantidade)
                   values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e1', 'GR', '00000000-0000-0000-0000-00000000f001', 0.1)$$,
                 '23503', null, 'ficha da LOJA-B com insumo da CP-MATRIZ: recusada');
select throws_ok($$insert into catalogo.bairros (loja_id, codigo, cidade, nome, polo_id)
                   values ('00000000-0000-0000-0000-0000000000b1', 'b-viz', 'Vitória', 'Vizinho com polo alheio', '00000000-0000-0000-0000-00000000ba01')$$,
                 '23503', null, 'bairro da LOJA-B com polo da CP-MATRIZ: recusado');

-- =====================================================================================================================
-- G. Limites da cotação (revisão 2): até 30 itens, até 16 seleções por item, quantidade de 1 a 20
-- =====================================================================================================================
select is(pg_temp.cotar((select jsonb_agg(jsonb_build_object('produto_id', 'b1', 'quantidade', 1)) from generate_series(1, 10000)))
          ->> 'codigo', 'ITENS_DEMAIS', 'array enorme (10.000 itens): ITENS_DEMAIS');
select is(pg_temp.cotar((select jsonb_agg(jsonb_build_object('produto_id', 'b1', 'quantidade', 1)) from generate_series(1, 31)))
          ->> 'codigo', 'ITENS_DEMAIS', '31 itens: ITENS_DEMAIS');
select is(pg_temp.cotar((select jsonb_agg(jsonb_build_object('produto_id', 'b1', 'quantidade', 1)) from generate_series(1, 30)))
          ->> 'subtotal_centavos', '21000', '30 itens (limite exato): aceito, 30 × 7,00');
select is(pg_temp.cotar((select jsonb_build_array(jsonb_build_object('produto_id', 'comum-g', 'quantidade', 1, 'selecoes',
          jsonb_agg(jsonb_build_object('grupo_id', 'gc-s', 'opcao_id', 'calabresa')))) from generate_series(1, 17))) ->> 'codigo',
          'SELECOES_DEMAIS', '17 seleções num item: SELECOES_DEMAIS');
select isnt(pg_temp.cotar((select jsonb_build_array(jsonb_build_object('produto_id', 'comum-g', 'quantidade', 1, 'selecoes',
          jsonb_agg(jsonb_build_object('grupo_id', 'gc-s', 'opcao_id', 'calabresa')))) from generate_series(1, 16))) ->> 'codigo',
          'SELECOES_DEMAIS', '16 seleções (limite exato): passa do limite de tamanho (e cai nas outras regras)');
-- O limite nunca fica abaixo do que o catálogo exige: maior soma dos máximos dos grupos de um item, mais uma borda por
-- pizza (grupo de sabor), como componente futuro (ADR-051). Hoje: Combo 3 = 8 + 3 = 11.
select isnt(pg_temp.cotar((select jsonb_build_array(jsonb_build_object('produto_id', 'comum-g', 'quantidade', 1, 'selecoes',
          jsonb_agg(jsonb_build_object('grupo_id', 'gc-s', 'opcao_id', 'calabresa'))))
          from generate_series(1, (select max(n) from (select sum(g.maximo) + count(*) filter (where g.papel = 'sabor') as n
                                                         from catalogo.grupos_opcoes g group by g.produto_id) x)::int))) ->> 'codigo',
          'SELECOES_DEMAIS',
          'a função aceita o número de escolhas do item mais longo do catálogo, com uma borda por pizza (Combo 3: 11)');
select is((select max(n) from (select sum(g.maximo) + count(*) filter (where g.papel = 'sabor') as n
                                 from catalogo.grupos_opcoes g join catalogo.produtos p on p.id = g.produto_id
                                where p.codigo = 'combo-3' group by g.produto_id) x)::int, 11,
          'conta do Combo 3 no catálogo de teste: 3 pizzas × 2 sabores + 2 refrigerantes + 3 bordas = 11');
select is(pg_temp.cotar($$[{"produto_id":"comum-g","quantidade":1,"selecoes":[{"grupo_id":"gc-t","opcao_id":"grande"},
          {"grupo_id":"gc-t","opcao_id":"media"},{"grupo_id":"gc-s","opcao_id":"calabresa"}]}]$$) ->> 'codigo', 'SELECAO_INVALIDA',
          'dois tamanhos (acima do máximo 1 do grupo): SELECAO_INVALIDA');
select is(pg_temp.cotar('[{"produto_id":"b1","quantidade":20}]') ->> 'subtotal_centavos', '14000', 'quantidade 20 (limite exato): aceita');
select is(pg_temp.cotar('[{"produto_id":"b1","quantidade":21}]') ->> 'codigo', 'QUANTIDADE_INVALIDA', 'quantidade 21: QUANTIDADE_INVALIDA');
select is(pg_temp.cotar('["b1"]') ->> 'codigo', 'ENTRADA_INVALIDA', 'item que não é objeto: ENTRADA_INVALIDA');
select is(pg_temp.cotar('[{"produto_id":"b1","quantidade":1},{"quantidade":1}]') - 'ok',
          '{"codigo":"ENTRADA_INVALIDA","indice":1}'::jsonb, 'segundo item sem produto_id: ENTRADA_INVALIDA no índice 1');
select is(pg_temp.cotar('[{"produto_id":"b-pizza","quantidade":1}]') ->> 'codigo', 'PRODUTO_INEXISTENTE',
          'produto de outra loja cotado na CP-MATRIZ: PRODUTO_INEXISTENTE');

-- =====================================================================================================================
-- H. Data da cotação (revisão 2): p_agora nulo, fuso da loja e limites exatos da vigência (início incluso, fim excluso)
--    Bebida b1: 7,00 desde 01/12/2026. São Paulo em dezembro de 2026 = UTC-3.
-- =====================================================================================================================
select is(public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', null),
          public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', now()),
          'p_agora nulo: igual a cotar com o agora');
select is(public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', '2026-12-01 02:59:59+00') ->> 'codigo',
          'PRECO_AUSENTE', '30/11 23:59:59 em São Paulo (já 01/12 em UTC): ainda sem preço (vale o fuso da loja)');
select is(public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', '2026-12-01 03:00:00+00') ->> 'subtotal_centavos',
          '700', '01/12 00:00 em São Paulo: início da vigência incluído');
update catalogo.lojas set timezone = 'America/Manaus' where codigo = 'CP-MATRIZ';
select is(public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', '2026-12-01 03:00:00+00') ->> 'codigo',
          'PRECO_AUSENTE', 'mesmo instante com a loja em Manaus (UTC-4): ainda 30/11, sem preço');
update catalogo.lojas set timezone = 'America/Sao_Paulo' where codigo = 'CP-MATRIZ';
update catalogo.precos_produto_canal set vigente_ate = date '2026-12-10'
 where variacao_id = 'UN' and produto_id = (select id from catalogo.produtos where codigo = 'b1');
insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de)
select loja_id, id, 'UN', 'WEB', 8.00, 'CONFIRMADO', date '2026-12-10' from catalogo.produtos where codigo = 'b1';
select is(public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', '2026-12-10 02:59:59+00') ->> 'subtotal_centavos',
          '700', '09/12 23:59:59 em São Paulo: ainda o preço antigo');
select is(public.fn_cotar_pedido('CP-MATRIZ', 'WEB', '[{"produto_id":"b1","quantidade":1}]', '2026-12-10 03:00:00+00') ->> 'subtotal_centavos',
          '800', '10/12 00:00 em São Paulo: fim do antigo excluído, preço novo');

select * from finish();
rollback;
