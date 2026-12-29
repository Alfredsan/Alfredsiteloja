# MVP — Pizzaria Chefe Paulista

## O que entra no MVP

- Cardápio lido do banco.
- Carrinho.
- Pedido sem login.
- Pagamento por Pix e cartão, em sandbox do Mercado Pago.
- Confirmação do pedido.
- Painel básico: ver os pedidos, abrir e fechar a loja, cardápio básico.

## Fora do MVP

- iFood.
- Motoboy.
- Cozinha completa.
- Conta de cliente.
- Estoque ao vivo.

## Fase 2 (diferencial)

- Estoque atômico, com baixa automática.
- Painel de barras.

## Precedência

Esta precedência respeita o CLAUDE.md, os ADRs vigentes e os critérios de liberação registrados nos planos PROD-01 e ARQ-07.

Em conflito, vale o primeiro da lista:

1. `GOVERNANCE.md`
2. Contrato de dados (`docs/contrato-dados.md`)
3. `AGENTS.md` do OpenBot
4. Este documento
5. Documento Mestre

## Ordem e donos

| # | Etapa | Dono |
|---|---|---|
| 1 | Fechar a regularização da homologação | Claude Code e Alfredo |
| 2 | Front do cardápio e do carrinho alinhado ao contrato (CTR-01) | Alfa |
| 3 | Janela da Etapa 1 (migration de bairros e 36 bairros inativos) | Claude Code prepara; Alfredo executa |
| 4 | Backend do checkout em sandbox (MP-01 em diante) | Claude Code |
| 5 | Painel básico, depois da SEG-04 | Alfa nas telas; Claude Code nas rotinas |
| 6 | Painel de estoque: é da fase 2, fora do MVP; só a maquete com dados fictícios pode vir antes | Alfa, na maquete; Claude Code, com a proposta do modelo de dados, sem aplicar |
| 7 | Validação e piloto com a pizzaria | Alfredo |

## Gates

- **Produção:** só depois da SEG-02, da SEG-04 e do backup.
- **Cobrança real:** só depois de a pizzaria validar.
