# Adendo v3.7 ao Documento Mestre v3.6: estado de cada funcionalidade, com evidência e data

> **Autor:** Claude Code, criado em 09/12/2026 (item 7 da ordem do Alfredo de 09/12, à tarde, ADR-077 do cofre) e **revisto em
> 10/12/2026** (parecer do ChatGPT e respostas do Alfredo, ADR-080). **Estado:** só
> documento. **Nada foi executado** na homologação nem na produção.
>
> **O que é:** um adendo ao `Documento Mestre de Arquitetura e Regras de Ouro v3.6`. Ele **não muda regra**: quem
> governa é o `CLAUDE.md` da raiz e os ADRs do cofre, e a v3.6 continua sendo o destino, adotado por etapas (ADR-036).
> O adendo diz, para cada funcionalidade, **onde ela está hoje**, **qual é a prova** e **de quando é a prova**.
>
> **Como ler:**
> - "ADR-NNN" está no cofre do Obsidian; "#NN" é PR do GitHub; o commit vem quando o PR foi mergeado;
> - "declarado" é o que o Alfredo afirmou e o Claude Code não verificou;
> - o que não tem prova aparece como **a conferir**, nunca como feito.

## 1. Legenda de estado

| Estado | Significado |
|---|---|
| **No ar** | na `main` **e** publicado na Vercel. A coluna Evidência separa **código/CI** (o que o repositório e o CI provam) de **publicação/configuração** (o que está de fato no deploy ou no painel; quase sempre **declarado** pelo Alfredo, porque o Claude Code não abre a Vercel; desde 10/12, a publicação do código é conferida pelo registro de deployment que a Vercel grava no GitHub, que prova o deploy, não o comportamento). Desde 09/12, a Production da Vercel lê a **homologação**, de propósito (ADR-076). **A Vercel é ambiente de visualização e homologação, não o site real da pizzaria** (Alfredo, 10/12): "No ar" quer dizer publicado nesse deploy, não site em uso pelos clientes da pizzaria |
| **No repositório** | implementado na `main` (código, script ou teste), **sem prova de publicação nem de execução no banco** |
| **Homologação** | aplicado no banco de homologação (`lyxlfhoajxqsdxodlqph`) por migration e wrapper |
| **Em PR** | código ou script num PR aberto, **sem merge** |
| **Plano** | documento aprovado ou em revisão; nada implementado |
| **Especificação** | regra pedida pelo Alfredo, **não confirmada pela pizzaria** |
| **Decisão do produto** | regra decidida pelo Alfredo como dono do produto, **sem confirmação da pizzaria registrada** |
| **Regra de produto** | regra de cobrança decidida pelo Alfredo para o produto |
| **Hipótese** | ideia registrada, sem decisão |
| **Não iniciado** | está na v3.6, sem plano próprio ainda |

## 2. Estado por funcionalidade (10/12/2026)

### 2.1 Site e cardápio

| Funcionalidade | Estado | Evidência | Data | Próximo passo |
|---|---|---|---|---|
| Cardápio digital e pedido pelo WhatsApp (porte da v5) | **No ar** | **Código/CI:** `main` `88f9644`; régua do `verificar` (CLAUDE.md, "Referência v5"). **Publicação:** deployment de Production do `88f9644` (`main` depois do #98) com estado `success`, registrado pelo `vercel[bot]` no GitHub (deployment `8435280942`, 10/12, 08:30 UTC); prova que o código foi publicado, **não** que o comportamento no ar foi testado | 10/12 | — |
| Leitura do cardápio do Supabase (`public.*`), com o `cardapio.json` de reserva | **No ar** | **Código/CI:** `src/lib/dados.ts`; CI do `bfffce7` sem a linha do fallback, contra a homologação. **Publicação/configuração:** build de Production e de Preview sem a linha do fallback, **declarado** pelo Alfredo (ADR-064, 09/12 e 10/12); a Production lê a homologação (ADR-076) | 10/12 | — |
| Log do fallback só com textos estáticos | **No ar** | **Código/CI:** #92 mergeado, `3b56d1c`. **Publicação:** deployment de Production do `88f9644` (`main` depois do #98) com estado `success`, registrado pelo `vercel[bot]` no GitHub (deployment `8435280942`, 10/12, 08:30 UTC); prova que o código foi publicado, **não** que o comportamento no ar foi testado | 10/12 | — |
| O E2E e o CI reprovam se a linha do fallback aparecer nos logs capturados (TEST-12) | **No repositório** | #96 mergeado, `e1c4b15` (auditado em `262e544`): `StringDecoder` por fluxo, garantia estreitada (parecer do ChatGPT, 10/12) e o passo "Conferir o alvo" do CI exigindo também a chave pública. O caminho sem variáveis do Supabase é coberto por esse passo e pelas travas do lançador local; o TEST-11 é só limpeza, não gate | 10/12 | — |
| Marcas de conflito reprovam no `npm test` (TEST-13) | **No repositório** | #94, `5498725`; roda no `npm test` local e no CI (teste, não há o que publicar) | 10/12 | — |
| Cálculo de preço, cupom, frete e horário no navegador (`src/lib`) | **No ar** | **Código/CI:** `src/lib/checkout.ts`, `pricing.ts`, `hours.ts`; `npm run equivalencia` contra a v5. **Publicação:** deployment de Production do `88f9644` (`main` depois do #98) com estado `success`, registrado pelo `vercel[bot]` no GitHub (deployment `8435280942`, 10/12, 08:30 UTC); prova que o código foi publicado, **não** que o comportamento no ar foi testado | 10/12 | sai para o servidor com o ARQ-07 |

### 2.2 Banco (schema `catalogo`, v3.6 §5)

| Funcionalidade | Estado | Evidência | Data | Próximo passo |
|---|---|---|---|---|
| Fase 1: migrations `20261203200001` a `…005` | **Homologação** | ADR-065 (E2E 127/127 contra a homologação); deriva corrigida (#80, ADR-064) | 05/12 | produção pela PROD-01 |
| `public.fn_cotar_pedido` (migration `…004`) | **Homologação** | ADR-065 | 05/12 | a função web (2.3) |
| Políticas de RLS do `public` iguais às migrations | **Homologação**, conferido | leitura do `pg_policies` pelo Alfredo, **zero diferenças** em 33 políticas (#93 mergeado, `2320cac`; ADR-077) | 09/12 | seção "2e" da `conferir`, fatia própria |
| Ação `deriva` (SEG-03), fatias 1 e 2 | **No repositório** | **Código/CI:** fatia 1 #83, `d0bbe12`; fatia 2 #98 mergeado, `88f9644` (o lançador do E2E da homologação exige e consome a ficha); `testar-deriva.sh` 44/44, local e no CI. **Não prova** execução da ação contra um banco real | 10/12 | — |
| Leitura pública de `cupons` pelo `anon` | **Gate temporário** | migration `20261005120000`; D3 do ARQ-07 | 09/12 | revogar na SEG-02 |
| Fase de produção (PROD-01): plano v4 | **Plano** (mergeado) | #78, `1d5f9b5`; escrita bloqueada até as cópias do ADR-066 | 09/12 | — |
| PROD-01, etapa 1: inventário só de leitura (`producao.sh inventario`) | **Em PR**, **não executado** | #95 (`7972108`, sincronizado com a `main` depois do #98; diff próprio igual ao do `6f1b22d`, que tem o conteúdo do `27bb302` auditado e liberado); `testar-producao.sh` 55/55 e `testar-inventario-pg.sh` 18/18, só locais | 09/12 | auditoria do ChatGPT, merge, 3.4 preenchida e OK do Alfredo |
| Pacote cifrado da chave Ed25519 no Drive (ADR-066) | **Fechado** (verificação do Alfredo) | SHA-256 do pacote conferido pelo Alfredo contra o registro do KeePassXC (10/12); declarado, não visto pelo Claude Code. O item é o pacote da chave, **não** o banco | 10/12 | — |
| Dump da produção de 03/12 (ADR-066) | **Declarado**, não verificado | **Única cópia** do banco: o plano Free do Supabase não tem backup da plataforma (correção de 10/12). Está no disco local do Alfredo; **cópia cifrada no pendrive declarada** (o Alfredo vai testá-la e anotar o hash no cofre); algo no Google Drive, aberto ou cifrado a confirmar | 10/12 | ensaio de restauração (#99, em PR, **não executado**); cópia cifrada fora da máquina; tirar a pasta de projetos do backup do Drive |

### 2.3 Preço no servidor (ARQ-07)

| Funcionalidade | Estado | Evidência | Data | Próximo passo |
|---|---|---|---|---|
| `fn_cotar_pedido_web` (migration `…006`), rota `POST /api/pedido/cotar` | **Plano** | #87 (`3f0c10f`), decisões D1 a D13 | 09/12 | conferência do ChatGPT e PRs da seção 12 |
| Relógio só do servidor (D12) | **Plano** | #87, §2.2 | 09/12 | junto com a 200006 |
| Limitador sem IP (global 300/min; sessão; D7 a D10) | **Em PR**, **não aplicado** (migration 200008) | #100 (`2b6027e`, liberado pelo ChatGPT em 11/12); L14 local com "exatamente 30 permitidas" **medido com commit assíncrono**; com commit síncrono o limite **não é rígido** sob contenção (55P03 → 503 "Estimativa", até 30 permitidas, nunca mais) | 11/12 | **GATE:** medir a contenção do balde global na homologação com commit síncrono antes da rota (aplicar 200006 a 200008 na homologação depende de OK separado) |
| Cupom parametrizável por loja (D13) | **Decisão do produto** (Alfredo, 10/12; sem confirmação da pizzaria registrada) | #87, §2.3 e §2.4 | 10/12 | fatia de cupons com a SEG-02 |
| Categorias de cupom: Pizza, Bebida (era Refrigerante) e Delivery | **Decisão do produto** (Alfredo, 10/12; sem confirmação da pizzaria registrada) | #87, §2.3, §2.4 b e §11.1 | 10/12 | Bebida = `categoria_produto = 'bebida'`, rótulo "Bebida", **sem migration** (10/12, madrugada); hoje só há refrigerantes (export da produção de 06/12: 12 de 12). **Gate:** antes de bebida que não seja refrigerante, ou de tela de produtos no painel, marcador próprio por migration nova. 10ª pizza grátis é o FID-01; CPF fora |
| Regras de cupom (pizza de maior valor, sem item grátis, combos fora, um cupom por pedido, taxa intocável, `CHECK` de 1 a 99; validade e pedido mínimo como campos do cupom) | **Decisão do produto** (Alfredo, 10/12; sem confirmação da pizzaria registrada) | #87, §2.4 (`b408008`); perguntas 1, 2, 5, 6 e 7 fechadas (§11.1); sem item elegível = `CUPOM_INVALIDO` com mensagem fixa; mínimo do cupom com mensagem própria | 10/12 | revisão do ChatGPT; fatia de cupons com a SEG-02 |
| Taxa de R$ 0,99 cobrada do cliente final, sem mensalidade ao lojista, em linha separada | **Regra de produto** (decisão do Alfredo, 10/12) | #87, §2.5; ADR-071 e HOST-01 §1.1 | 10/12 | sem acordo escrito nem tratamento contábil definido nesta etapa (decisão do Alfredo); **GATE (11/12):** conferir `catalogo.lojas.taxa_servico = 0,99` na homologação e na produção antes de habilitar a cotação (a coluna tem `default 0`) |
| `is_admin()` sem `EXECUTE` para o `anon` | **Não iniciado** (só o card) | card SEG-04; o PR #9 não será mergeado como está | 09/12, noite | migration na sequência, pgTAP e lista fechada da PROD-01 |
| Limite de uso de cupom | **Fora do ARQ-07** | #87, §2.3 | 09/12 | modelo de pedidos e ADM-CUPONS |

### 2.4 Painel do dono

| Funcionalidade | Estado | Evidência | Data | Próximo passo |
|---|---|---|---|---|
| Login do admin e edição da loja (`/admin/login`, `/admin/loja`) | **No repositório** (publicado; login **declarado** só contra a homologação) | **Código/CI:** `src/app/admin/`; motivo do erro só no log do servidor (#90, `1068d14`). **Publicação:** deployment de Production do `88f9644` (`main` depois do #98) com estado `success`, registrado pelo `vercel[bot]` no GitHub (deployment `8435280942`, 10/12, 08:30 UTC); prova que o código foi publicado, **não** que o comportamento no ar foi testado. **Declaração do Alfredo (09/12):** o login funciona no deploy da Vercel apontando para a **homologação** (a Production lê a homologação, ADR-076). É declaração, não verificada pelo Claude Code, e **não** é login contra o banco de produção | 10/12 | login contra a produção só depois da PROD-01 |
| Painel novo no app (DES-45) | **Plano** | #91 | 07/12 | em fatias, depois do login da homologação (D5) e do experimento da HOST-01 (ordem do ADR-070) |
| Bairros: tela e ativação por script (ADM-BAIRROS) | **Plano** (na `main`) | #89 mergeado, `2a28532`; teto de R$ 50 no banco e alerta acima de R$ 18 (ADR-074) | 10/12 | fatias de implementação, com OK |
| Cupons no painel (ADM-CUPONS) | **Card** | `KANBAN.md` (item 8 da ordem de 09/12) | 09/12 | — |

### 2.5 Ambiente, testes e hospedagem

| Funcionalidade | Estado | Evidência | Data | Próximo passo |
|---|---|---|---|---|
| Variáveis da Vercel por escopo (D5, VERCEL-ENV) | **Fechado** em Production e Preview (**declaração do Alfredo**) | **Configuração:** publicável em Production, Preview e Development; `NEXT_PUBLIC_SUPABASE_ANON_KEY` removida; busca por "indisponível" no log completo do build de preview sem resultado. Tudo **declarado** pelo Alfredo (ADR-064, 09/12 e 10/12). **Código/CI:** o app lê a publicável e só cai na `ANON_KEY` se ela faltar; o TEST-12 (#96) vai reprovar o CI se a linha aparecer | 10/12 | — |
| E2E contra a homologação (TEST-4, 6, 7, 8 e 11) | **No repositório** | #79, #81, #86, #90; roda no CI contra a homologação (teste, não há o que publicar). Instabilidade pendente: TEST-14 (mola da barra de progresso, perfil celular) | 10/12 | TEST-14 |
| App local contra a homologação (`npm run dev:homolog`) | **No repositório** | #90; comando local, não é publicado | 10/12 | — |
| Hospedagem fora da Vercel Hobby (HOST-01) | **Plano** | #88, `4b66742`: Cloudflare Workers como candidata; Netlify descartada | 09/12 | experimento (§6 do documento) |

### 2.6 Módulos da v3.6 sem plano próprio

| Funcionalidade (v3.6) | Estado | Evidência | Próximo passo |
|---|---|---|---|
| Pagamento online | **Decisão parcial** | só por redirecionamento da InfinitePay ou pelo WhatsApp, sem iframe (ADR-072, 08/12) | P3e |
| Fidelidade (ADR-018) | **Não iniciado** | card FID-01 (item 8 da ordem de 09/12) | depende do modelo de pedidos |
| Estoque, CMV e baixa (v3.6 §6.2 e §6.3) | **Não iniciado** | tabelas de estoque na 200002 (homologação), sem função de baixa | — |
| Feedback com moderação (ADR-019) | **Não iniciado** | — | — |
| Multi-loja e multi-nicho | **Hipótese** | só o `loja_id` das tabelas; tese SaaS sem decisão (ADR-071) | — |

## 3. Proposta: inventário só de leitura na homologação (NÃO executado)

**Por quê:** o plano da PROD-01 (seção 4.1) pede que o `inventario.sql` rode igual em três lados: produção, backup de
03/12 restaurado e homologação. Rodar primeiro na homologação dá:
- o gabarito da Fase 1 aplicada, para comparar com a produção depois do push;
- um ensaio do próprio inventário contra um Supabase real, antes da produção.

**O problema:** o `scripts/banco/producao.sh` **recusa** o ref da homologação de propósito. E o `inventario.sql` usa
comandos do `psql` (`\echo`, `\gset`, `\if`), então não roda no SQL Editor.

**Proposta:** uma ação **`homolog inventario`** no `scripts/banco/supabase-alvo.sh`.
- **Reaproveita as travas que já existem:** ref da homologação, ramo `main` em dia com o remoto, árvore limpa e
  registro fora do checkout.
- **Arquivo e hash:** usa o mesmo `supabase/producao/inventario.sql`, com o SHA-256 conferido.
- **Só leitura:** `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s'`; o arquivo já aborta se a
  sessão não for READ ONLY.
- **Evidência:** a saída filtrada, um SHA-256 por seção e o `SHA256SUMS.txt`, fora do repositório e fora do cofre. O
  que sai é só catálogo, contagens e hashes, **sem exportar linhas de dados pessoais ou de clientes**. A seção 12 lê as
  oito tabelas do cardápio no servidor, e a 90 conta linhas, inclusive de `admins`.
- **Testes antes de qualquer execução:** `psql` falso, recusa do ref da produção e senha-canário.

**Condições para executar (nenhuma cumprida hoje):**
1. auditoria do ChatGPT (GOV-01) e merge do #95;
2. PR próprio com a ação nova, revisado, e merge;
3. OK do Alfredo, na hora.

**Fora desta proposta, como manda a §9.2 do plano da PROD-01:** as checagens HTTP e de painel (`Accept-Profile:
catalogo` e `/graphql/v1`). Elas têm evidência e veredito próprios.

## 4. Manutenção deste adendo

- Atualizado quando um item muda de estado, com a evidência nova e a data. O que é histórico continua nos ADRs do cofre.
- Quando todos os itens da seção 2 tiverem estado final, o conteúdo entra numa v3.7 do Documento Mestre, por ADR próprio.
