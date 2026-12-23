# DES-45: painel novo do admin no app, em fatias (só plano)

> **Autor:** Claude Code, 07/12/2026 (noite), a pedido do Alfredo. **Só documento:** nada implementado, nenhum dado ou
> schema mudou, a produção não foi tocada.
>
> **Decisões do Alfredo (07/12, noite):**
> - o painel novo vai no **admin do app** (`src/app/admin`), por card DES e com as cores do tema;
> - o TailAdmin e o `index-mapa.html` são **só guia visual**;
> - as fases 1 a 5 do plano estático (painel no `test.referencia` + Netlify) **saem**;
> - quem edita o `test.referencia` continua sendo o **Codex** (GOV-02), e o Claude Code só revisa;
> - **a ordem é:** (1) login da homologação e D5 provados, (2) experimento do HOST-01 (#88) com o app atual apontado
>   para a homologação, e (3) este painel, em fatias.

## 1. O que o painel real tem hoje (`main` `43aa563`)

| Rota | O que faz |
|---|---|
| `/admin/login` | Formulário de e-mail e senha (`FormLogin`, campos `#email` e `#senha`), ação no servidor (`entrar`) |
| `/admin` (Resumo) | 4 contadores (categorias, produtos, bairros, cupons), com `count` no banco. Fora de `admins`: "Sem acesso" |
| `/admin/loja` | **Loja e horários**: a única tela de edição (`LojaAdmin`, T19) |

- **Abas do `CabecalhoAdmin`, uma faixa de pílulas no topo, sem sidebar:**
  - **ativas:** Resumo e Loja e horários;
  - **apagadas** (`aria-disabled`, "Em breve"): Cardápio, Bairros e taxas e Cupons;
  - Feedbacks e Cores, que o `AdminPanel` do `index-mapa` tem, **não existem** no app.
- **E2E que travam o painel:**
  - `admin.spec.ts`: sem login, `/admin` manda para o login; senha errada;
  - `admin-dono.spec.ts`: o dono entra, vê "Administração" e o e-mail, encontra **Resumo** com `aria-current` na
    navegação "Seções do painel", vê "Categorias" e sai.
  - Essas âncoras (`#email`, `#senha`, o nome da navegação e o `aria-current`) **continuam iguais** em todas as fatias.

## 2. Guia visual: o que se aproveita do TailAdmin

TailAdmin Free, fork `Alfredsan/tailadmin-free-tailwind-dashboard-template`, commit `edc46ad` (v2.5.1, licença MIT).
- **Tecnologia:** HTML + Alpine.js + Tailwind 4 + webpack. O app é Next 15 + React 19 + Tailwind 3.4.
- **Por isso não entra nada do TailAdmin:** nenhum código, nenhuma dependência (Alpine, ApexCharts, FullCalendar,
  jsvectormap, i18next) e nenhuma cor (`brand-*` azul, `gray-*`). Só a **estrutura** e os **espaçamentos**, reescritos
  em JSX com os tokens do tema (regra 2).

| No TailAdmin | No app | Fatia |
|---|---|---|
| `sidebar/*`: recolhível, grupos e item ativo | Sidebar com as mesmas abas de hoje; as apagadas continuam apagadas | F1 |
| `header/*`: título, usuário e alternador de tema | Cabeçalho: "Administração", e-mail, "Ver o cardápio" e "Sair" | F1 |
| `ecommerce-metrics` | Os 4 contadores de hoje como cards de métrica, **sem métrica nova** | F1 |
| `signin.html` (layout em duas colunas) | Tela de login com o mesmo `FormLogin` e os mesmos campos | F2 |
| `alerts`, `badge` | Avisos de "Sem acesso", de erro e de salvo | F2 |
| `basic-tables`, `form-elements` | Tabelas e formulários das telas de dados | Cards próprios, depois |
| Gráficos, calendário, mapa e i18n | Não entram | — |

## 3. Fatias

**F1. Casca (só layout), em volta do que já existe.**
- **Desktop:** sidebar fixa à esquerda, que recolhe para só os ícones.
- **Celular:** a sidebar vira uma gaveta aberta por um botão no cabeçalho; Esc fecha, e o foco volta ao botão.
- **Cabeçalho e cards de métrica** com os 4 contadores atuais.
- O `LojaAdmin` entra **intacto** dentro da casca.
- **Fora da F1:** tela nova de dados, consulta nova ao banco, dependência nova, mudança de RLS ou de schema.

**F2. Estados e login no novo visual:** "Sem acesso", erro de carga, salvo e login. O `FormLogin` e a ação `entrar`
continuam os mesmos, inclusive a mensagem única do TEST-7.

**Depois, cada uma por card próprio, fora do DES-45:**
- Cardápio (CRUD de categorias e produtos, com a ordem);
- Bairros e taxas (ADM-BAIRROS, já desenhado);
- Cupons;
- Feedbacks (ADR-019: pré-moderação e motivo da reprovação);
- Cores.

## 4. Critérios de cada fatia

1. **E2E na homologação** (`npm run test:e2e:homolog`):
   - os testes atuais passam **sem mudar nenhuma asserção**;
   - novos testes: a sidebar no desktop e no celular, as abas apagadas não navegam, o foco e o Esc da gaveta, e o
     movimento reduzido.
   - **Depende de o login da homologação estar provado** (ordem do Alfredo, item 1).
2. **O cardápio público não muda.** Antes e depois de cada fatia, compara-se o cardápio da **homologação** com a
   **página pública da produção**:
   - **O que se compara:** nomes e ordem das categorias; sabores e produtos de cada uma, com descrição e preço exibido;
     e as cores das faixas das categorias.
   - **Como se compara:** uma extração igual nos dois lados, só da página pronta.
     - **Produção:** um GET da página pública, como um cliente, sem banco e sem login.
     - **Homologação:** o mesmo, pelo `dev:homolog`.
     - O resultado são dois JSON, que têm de ser iguais.
   - **URL pública da produção:** `https://alfredsiteloja.vercel.app/` (Alfredo, 08/12).
   - **Lado da homologação, lido em 07/12, só leitura:** 10 categorias, iguais ao `cardapio.json`, nesta ordem:
     Super Promoção (4), Pizzas Promocionais (1), Pizzas Comuns (1), Pizzas Tradicionais (1), Pizzas Especiais (1),
     Refrigerantes lata e 600 ml (3), Pizzas Doces (1), Refrigerantes 1,5 L (4), Refrigerantes 2 L e 2,5 L (5) e
     Adicionais (2).
   - **Achado:** "Refrigerantes lata" e "Pizzas Doces" têm a **mesma `ordem` (5)**. A posição entre as duas depende do
     desempate da consulta. Se a página pública mostrar uma ordem diferente, a causa pode ser essa, e a correção é dado
     (por PR, ADR-064), não painel.
   - **Primeira comparação (08/12), só leitura, sem o banco da produção:**
     - **Produção:** um GET da página pública, como um cliente, lendo o HTML que o servidor manda.
     - **Homologação:** consulta só de leitura em `public.*`.

     | Categoria, na ordem da página | Página pública | Homologação |
     |---|---|---|
     | Super Promoção | Combo 1, Combo 2, Combo 3, Promoção Chefe da Casa | igual |
     | Pizzas Promocionais | 6 sabores (Frango c/ Catupiry … Francheddar) | 6, iguais e na mesma ordem |
     | Pizzas Comuns | 10 sabores (Calabresa … Frango com Mussarela) | 10, iguais |
     | Pizzas Tradicionais | 14 sabores (Atum … Frango com Cream Cheese) | 14, iguais |
     | Pizzas Especiais | 5 sabores (À Moda Chefe Paulista … À Moda da Patroa) | 5, iguais |
     | Bebidas (3 categorias de refrigerante) | só no navegador (ADR-023); o HTML traz só os títulos | lata (3), 1,5 L (4), 2 L e 2,5 L (5) |
     | Pizzas Doces | 2 sabores (Romeu e Julieta, Brigadeiro) | 2, iguais |
     | Adicionais | Cobertura extra, Adicional de ingredientes | igual |

     - **Resultado:** nomes e ordem das categorias e sabores **iguais**.
     - **Ainda faltam, para o critério ficar completo:**
       - os itens das bebidas, que só aparecem no navegador: extração com o Playwright na página pública, como
         cliente;
       - as descrições;
       - as cores das faixas.
     - **Na página publicada, a ordem entre "Bebidas" e "Pizzas Doces"** coincide com o desempate de hoje (a
       `ordem` 5 está repetida). O achado acima continua valendo.
   - **O `index-mapa` não serve de critério:** é referência visual, não a verdade do cardápio. Diferenças em relação à
     página pública (08/12), que valem como especificação para o **Codex** atualizar a referência:
     - "COMBOS" em vez de "Super Promoção";
     - "Combo Econômico", "Combo Casal" e "Combo Família" em vez de Combo 1, 2 e 3;
     - **falta a categoria "Pizzas Comuns"**, com os 10 sabores;
     - "Adicionais e molhos" em vez de "Adicionais".
     - O resto bate: Promocionais (6), Tradicionais (14), Especiais (5), Doces (2), Bebidas antes de Doces e a
       Promoção Chefe da Casa.
3. **Regras do projeto:**
   - `npm test`, `typecheck`, `build` e o `verificar` passam;
   - só os tokens do tema;
   - movimento reduzido respeitado;
   - nenhuma dependência nova sem aviso.
4. **Comparação visual (regra 5):**
   - o painel novo não tem régua na v5 (lá o painel é um modal);
   - por isso, as capturas da F1 e da F2 (desktop e celular) são aprovadas pelo Alfredo e viram a referência dos casos
     `admin-*` no `tools`;
   - a mudança fica registrada em "Divergências aceitas da v5".
5. **Revisão de design pelo Gemini:** só ideias, cada uma vira card, e nada entra sem "OK <id>".

## 5. Referência publicada na Netlify: painel aberto sem login (registro e proposta)

**Registro (07/12):** a versão de trabalho do `index-mapa.html` (com mudanças sem commit no `test.referencia`) libera o
painel admin pelo `refAdmin` **sempre que a página roda fora do runtime do Claude**, e também com `#admin` na URL.
- **Publicada na Netlify, isso vale para qualquer visitante:** o botão de administração aparece, e o painel abre sem
  login.
- **As edições ficam só no `localStorage` de quem edita:** não há banco, e nenhum outro visitante é afetado.
- **Riscos que sobram:**
  - uma tela de "administração" da pizzaria aberta numa URL pública;
  - os códigos dos cupons ativos à mostra no painel. A D3 do ARQ-07 tira os códigos de cupom da leitura pública, mas
    eles também estão no código-fonte do HTML.
- **Autor das mudanças sem commit** (`refAdmin` e `ropositorio_githob.txt`): **o Alfredo** (08/12). Elas não passaram
  pelo Codex nem por revisão. O item 2 abaixo corrige o `refAdmin`.

**Proposta para fechar** (o Codex edita, o Alfredo valida, o Claude Code revisa o diff):
1. **Agora, sem código:** tirar o deploy do ar ou ativar a senha do site na Netlify, até o item 2.
2. **No `index-mapa.html`:**
   - o `refAdmin` só vale com `location.protocol === 'file:'` ou com `location.hostname` igual a `localhost` ou
     `127.0.0.1`;
   - sai a condição "sem runtime do Claude";
   - o `#admin` também só funciona localmente.
3. **Na cópia publicada:** os cupons do seed ficam sem código real (exemplos fictícios).
4. **Fixação:** novo commit e SHA-256 no `test.referencia`, registrados no ADR. O ADR-040 fixou `b704cae` /
   `264afd54…`; a cópia de trabalho de hoje dá `be2bb2c7…`.
