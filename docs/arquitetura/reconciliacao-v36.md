# Reconciliação v3.6 × produto real (ARQ-09)

> 02/12/2026 · Claude Code · **só registro**, nada implementado. Destino de cada tabela: `docs/arquitetura/ddl-alvo.md`. Pedido do Alfredo depois do parecer GOV-01 da ARQ-07.
> O v3.6 é o destino, adotado por etapas (ADR-036); o que o produto usa e o v3.6 não tem continua, por emenda. Os `.docx` não são
> editados: cada emenda é um ADR no cofre (`30 Decisões`).
> Fontes: `docs/arquitetura/Documento Mestre ... v3.6 ....md` (cópia), `supabase/migrations/20261005120000_cardapio.sql` (schema
> implantado, conferido por `count(*)` em 28/11), `src/data/cardapio.json` e `supabase/seed.sql`, e a base da planilha
> (`C:\Projetos.Sites\Chefe Paulista Produção\data\canonical\`, exportada de `Pizzaria_Chefe_Paulista_Base_Consolidada_20261126.xlsx`).

## Lacunas

| Tema | O que o v3.6 diz | O que o produto usa | ADR de emenda |
|---|---|---|---|
| Grupos e opções | Não tem `grupos_opcoes`/`opcoes`: sabores em `itens_pedido` (`sabor_1_id` a `sabor_3_id`), adicionais com `preco_adicional` | `grupos_opcoes` (24) e `opcoes` (278), com `minimo`, `maximo`, `modelo_preco` (11 `max`, 13 `sum`, 0 `avg`) e `fracionado`; o tamanho é um grupo `sum` | ADR-052 (modelo de grupos e opções continua), ADR-042, ADR-044 |
| Combos | Não modela combos | 4 combos como produtos com grupos (seção abaixo); a planilha tem `combos` e `combo_itens` | ADR-046, ADR-055 (categorias podem se misturar) |
| Cupons | Não tem cupons | `cupons` (`percentual`, `valor`, `frete`; 3 ativos no `cardapio.json`), hoje com leitura pública (SEG-02) | ADR-046; segurança na SEG-02, no schema atual |
| Taxa de serviço | Não tem | `loja.taxa_servico` (R$ 0,99), cobrada se houver item | ADR-046 |
| Horários | `lojas.horario_abertura` e `horario_fechamento` únicos, `primeiro_horario_agendamento` | Tabela `horarios`: faixas **por dia** (0 a 6), várias por dia, fim menor que início passa da meia-noite | ADR-049 (horários por dia continuam) |
| Entrega | `faixas_cep` (faixas com taxa, sem sobreposição por GiST) | `bairros` com taxa (10 no `cardapio.json`); CEP identifica o bairro; vizinhos pagam a taxa do polo | ADR-045 (faixa de CEP sai do v3.6; rota, ADR-016, adiada) |
| Preço por canal | Um `preco_venda` por produto e `preco_terco` (preço por terço) | App: um preço (canal web/WhatsApp). Planilha: `precos_produto_canal` com `BALCAO`, `DELIVERY`, `IFOOD_PROPRIO`, `IFOOD_PARCEIRO` | ADR-041 (preço por canal, base única); ADR-044 (`preco_terco` não vale; vale o maior) |
| Limite de sabores | `total_partes IN (1, 2, 3)` para todos | Web/WhatsApp até 3 (grupos hoje com máximo 2); iFood até 4 | ADR-043 |
| Métodos de pagamento | `PIX_ONLINE`, `CARTAO_ONLINE` ("Crédito/Débito via Webhook"), `PIX_ENTREGA`, `CARTAO_ENTREGA`, `DINHEIRO_ENTREGA` | ADR-032: online só Pix e crédito até 12x; maquininha: débito, crédito e Pix; dinheiro; PicPay pelo WhatsApp (o enum do v3.6 não tem PicPay) | ADR-047 (débito online não), ADR-053 (PicPay pelo WhatsApp) |
| Baixa de estoque | `fn_baixar_estoque_pedido` (fichas, `total_partes`, borda 100%) | Não existe no app | Etapa futura (ADR-041: base de produtos e insumos única para os dois canais) |

## Combos: app × planilha

| Combo | Preço (app e planilha, todos os canais) | App: pizzas · sabores · bebidas | Planilha (`11_combos`, `12_combo_itens`): pizzas · sabores · bebidas · bordas |
|---|---|---|---|
| Combo 1 | R$ 54,99 | 1 · 1 a 2 (35 sabores) · 1 refri 1,5 L (Coca ou Guaraná) | 1 · 1 a 4 · 1 · 1 borda |
| Combo 2 | R$ 94,99 | 2 · 1 a 2 cada · 1 refri 1,5 L | 2 · 1 a 4 cada · 1 · 2 bordas |
| Combo 3 | R$ 144,99 | 3 · 1 a 2 cada · 2 refris 1,5 L | 3 · 1 a 4 cada · 2 · 3 bordas |
| Promoção Chefe da Casa | R$ 60,00 | 1 · 3 sabores **fixos** (frango com catupiry, portuguesa, calabresa), sem escolha · Coca 1,5 L | 1 · 1 a 3 (escolha) · 1 · 1 borda |

- **Batem:** preços e quantidades de pizzas e de bebidas.
- **Diferem:** (1) sabores por pizza: 2 no app, 4 na planilha (regra do iFood, ADR-041 e ADR-043); (2) Chefe da Casa: sabores fixos
  no app, escolha de até 3 na planilha; (3) borda: no app só no texto ("borda de catupiry grátis"), na planilha é componente com SKU;
  (4) sabores elegíveis: no app os 35 sabores de 4 categorias (Promocionais 6, Comuns 10, Tradicionais 14, Especiais 5); na planilha
  "produtos pizza com `ativo_ifood = true`"; (5) bebida: no app 2 refris 1,5 L; na planilha "categoria bebida".
- A mistura de categorias nos combos continua (ADR-055, decisão de 02/12). Bebidas avulsas continuam e podem entrar em combos
  (ADR-050); a borda vira item do catálogo, em combos e avulsa (ADR-051). Os 2 sabores de diferença: vale o catálogo do app, e a
  pizzaria confirma antes do CSV final.

## Séries de ADR (aprovado em 02/12: série única, a do cofre)

- **`docs/adr/001-multi-loja.md`** (este repositório, no git desde `2aba31a`, aceito em `feff8e4`): multi-loja, 16/10. É o "ADR 001"
  da série do cofre (o índice do cofre começa por ele e continua com ADR-002 a ADR-047).
- **`ADR-001-decisoes-aprovadas.md`** (citado pela planilha): está em `C:\Projetos.Sites\Chefe Paulista Produção\docs\decisoes\`, outro
  repositório git (sem commit até 02/12; desde então `Alfredsan/chefe-paulista-producao`, tag `base-2026-11-26`). **Não é o mesmo documento.** Registra D1 a D14 e P1 a P7,
  "ratificadas em 2026-11-26":
  - **Gramaturas: sim** (D1 massa de 360 g na Grande; D4 modelo novo de gramaturas; D5 cobertura escala; P2 borda 75/112,5/150 g).
  - **Fatores de tamanho: sim** (D2 Broto 0,50; D3 Média 0,75).
  - **CMV: só como consequência** ("o CMV passa a ser calculado sobre 360/270/180 g"); **não há fórmula de CMV, de rateio nem de
    preço mínimo ratificada**. O rateio de gás e energia é parâmetro (D13), sem valor decidido ali.
  - Também traz D10/P6 (1 a 4 sabores, preço do maior), que hoje vale só para o iFood (ADR-043).
- **`docs/adr/` no git:** só o `001-multi-loja.md`. O `002-referencia-local.md` (feito pelo Codex fora do papel, GOV-02) nunca entrou
  no git e foi apagado em 02/12, a pedido do Alfredo.
- **Aprovado (02/12): uma série só, a do cofre (`ADR-0NN`)**. Feito em 02/12:
  1. O ADR-001 da produção virou o **ADR-048** no cofre ("Decisões de dados da base de produção", autor DeepSeek, ratificado em
     26/11, com as emendas de 02/12).
  2. No repositório da produção (agora `Alfredsan/chefe-paulista-producao`, privado), o arquivo ganhou no topo "renumerado para
     ADR-048 no cofre" e fica como fonte; a planilha passa a citar o ADR-048 na próxima exportação (Passo 2).
  3. `docs/adr/001-multi-loja.md` fica onde está (já é o 001 da série).
  4. Novos ADRs só no cofre; nenhum `docs/adr/0NN` novo no repositório.
