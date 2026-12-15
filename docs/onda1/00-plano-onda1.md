# Onda 1 da migração para Next.js: plano detalhado

Data: 15/12/2026
Autoria: Alfa (arquitetura, segurança e orquestração)
Estado: plano aprovado pelo Alfredo na mensagem de abertura da Onda 1. Execução em branches isoladas, sem tocar na produção da Vercel.

## 1. Objetivo

Levar ao app Next.js de produção (`Alfredsan/Alfredsiteloja`, https://alfredsiteloja.vercel.app/) o que falta ou está incompleto em relação ao fluxo já validado no preview `test-referencia.netlify.app`, preservando a fundação existente e **sem copiar o `index.html` estático** para dentro do Next.

A Onda 1 termina com as frentes integradas em branches isoladas, testes locais verdes e um preview de homologação validado. **Não inclui** merge na `main`, promoção na Vercel, cobrança real ou alteração no banco de produção.

## 2. Baseline congelado

| Item | Referência |
|---|---|
| Repositório do app Next | `Alfredsan/Alfredsiteloja`, branch `main`, commit `689859a` |
| Clone local (novo) | `C:\Users\alfre\Alfredsiteloja` |
| Baseline de paridade funcional | `Alfredsan/test.referencia`, `origin/main` no commit `1f07855` (somente leitura; pegar o HTML com `git show origin/main:index.html`) |
| Preview de homologação atual | https://test-referencia.netlify.app/ (continua no ar como rollback) |
| Supabase de homologação | projeto `Chefe Paulista Homologação`, ref `lyxlfhoajxqsdxodlqph` (confirmar o ref antes de qualquer escrita) |
| Produção Vercel / banco de produção | **intocados** nesta onda |
| Baseline local verificado por Alfa | `npm test`: 418 passam, 2 pulados, 0 falhas; `npm run typecheck`: ok; `npm run build`: ok com `.env.local` público de exemplo (o `/admin/login` exige variáveis do Supabase mesmo no build) |

Observações do baseline:

- O `npm run build` local sem `.env.local` falha em `/admin/login` por falta das variáveis públicas do Supabase. Isso já acontecia antes da Onda 1 e não é regressão.
- O `prebuild` do Next regenera `supabase/seed.sql`; no clone de trabalho esse diff deve ser descartado (`git checkout -- supabase/seed.sql`) para não entrar em commit.
- O repo tem regras próprias em `CLAUDE.md` e `AGENTS.md`: porte fiel do que já existe, só tokens de cor do tema, movimento reduzido respeitado, testes existentes não podem ser enfraquecidos, merge na `main` só com OK explícito do Alfredo. Elas continuam valendo.

## 3. Decisões do Alfredo para esta etapa

| # | Decisão |
|---|---|
| D1 | Manter a fundação Next.js existente. Criar ou reconstruir do zero, em React modular e rotas server-side, somente o que estiver faltando ou incompleto em relação ao fluxo do `test.referencia`. Não copiar HTML estático. |
| D2 | Perfil e favoritos ficam **locais por dispositivo** (`localStorage`, sem login real). Autenticação real e fidelidade conectada ao servidor ficam para fase futura. |
| D3 | A tela simulada de rastreio de entrega **não entra** nesta migração. |
| D4 | Pagamento online desacoplado atrás de `POST /api/checkout`, sem SDK nem segredos no front-end. Arquitetura escolhida: **Mercado Pago Checkout Pro com redirecionamento externo**, split via `marketplace_fee`. Os **R$ 0,99** da taxa de serviço vão para a conta principal do marketplace. Cálculos somente no servidor. Flag **desligada** por padrão até validação em sandbox/homologação. |
| D5 | ARQ-07: desenhar e aplicar as novas tabelas, regras e funções de cotação **somente no ambiente de homologação primeiro**, com validação antes de qualquer passo em produção. Qualquer ação em produção exige nova aprovação explícita. |
| D6 | O fluxo por WhatsApp continua funcionando como alternativa padrão. O botão atual de InfinitePay do Netlify não será portado. |
| D7 | Qualquer mudança visual no bloco de pagamento ou em telas novas depende de mockup do Design Artista e aprovação prévia do Alfredo. |

## 4. Dentro e fora da Onda 1

### Dentro

- **Front-end modular:** quebra do `CartDrawer` em subcomponentes; `FeedbackModal` ligado a `/api/feedback`; `FavoritosSheet` e `ProfileSheet` com adaptador local; estados faltantes (desfazer remoção, cupom de uso único no dispositivo, restrição de meios com loja fechada, bloco de privacidade); cliente HTTP e estados da interface de checkout desacoplados de provedor.
- **Back-end e integrações:** `POST /api/feedback` no Next com a lógica já validada do Telegram; `POST /api/checkout` atrás de flag; estrutura inicial do adaptador Mercado Pago (Checkout Pro + `marketplace_fee`) e de webhook com validação de assinatura e idempotência; testes unitários/de contrato; roteiro E2E mobile.
- **Dados e Supabase:** alinhar consultas server-side ao contrato (filtro por loja, listas ativas, ordem por posição), remover o fallback silencioso para `cardapio.json` em erro e expor o estado de erro; corrigir o caminho padrão das fotos; validar a taxa de R$ 0,99 e preparar/aplicar migrations do ARQ-07 **apenas na homologação**.
- **Design consultivo:** mockup do bloco de pagamento Mercado Pago e dos estados de processamento, erro, indisponível e retorno, para aprovação antes da aplicação visual.
- **QA:** regressão dos fluxos já validados no Netlify adaptada ao Next; smoke mobile no preview quando houver deploy de branch acessível.

### Fora (registrado para não haver dúvida)

- CEP com busca automática, campos separados de endereço, mapas Leaflet (loja, entrega, retirada, rota, localização) e geocodificação: permanecem para a Onda 2, salvo se o Alfredo pedir antecipação. O formulário de entrega da Onda 1 mantém os campos atuais do Next (`nome`, `endereco`, `bairro`).
- Rastreio de entrega simulado.
- Login real, Supabase Auth para cliente, fidelidade oficial e histórico na nuvem.
- Admin do HTML (mock local). O admin real do Next permanece como está.
- InfinitePay, `/api/config`, `/api/infinitepay/links`.
- Merge na `main`, PR pronto, promoção na Vercel, domínio, produção do banco, cobrança real, criação de credenciais de produção.
- Novas dependências npm (Leaflet etc.) sem alinhamento prévio com Alfa.

## 5. Frentes, branches e propriedade de arquivos

Todas as branches nascem de `origin/main` (`689859a`). Cada worktree tem o upstream removido de propósito: **nunca usar `git push` sem destino explícito**.

| Frente | Dono | Branch | Worktree | Entrega principal |
|---|---|---|---|---|
| Arquitetura e segurança | Alfa | `docs/onda1-arquitetura` | `C:\Users\alfre\onda1\arquitetura` | Plano e contratos em `docs/onda1/`; revisão de segredos, contratos e integração |
| Front-end modular | Interfac Homolog (Guardião da Interface) | `feat/onda1-front` | `C:\Users\alfre\onda1\front` | Componentes React, adaptador local de perfil/favoritos, estados do carrinho, cliente de checkout desacoplado |
| Back-end e integrações + QA | Preview Homolog | `feat/onda1-backend` | `C:\Users\alfre\onda1\backend` | `/api/feedback`, `/api/checkout`, webhook e adaptador Mercado Pago, testes, roteiro E2E mobile |
| Dados e Supabase | Dado Homolog | `feat/onda1-dados` | `C:\Users\alfre\onda1\dados` | Consultas server-side sem fallback, fotos, migrations ARQ-07 em homologação |
| Design consultivo | Design art Homolog (Design Artista) | sem branch (não edita código) | não se aplica | Mockup HTML + relatório em `Shared/Relatorios/onda1/` |

### Propriedade de arquivos (para evitar conflito entre branches)

| Caminho | Dono | Observação |
|---|---|---|
| `docs/onda1/**` | Alfa | Somente Alfa commita nesta pasta |
| `src/components/**` (exceto `src/components/ui/**` se precisar de alteração compartilhada) | Guardião | Inclui `cart/`, `layout/`, `product/`, `home/` e novos componentes |
| `src/app/page-client.tsx`, `src/app/error.tsx` (novo), `src/app/globals.css` | Guardião | `globals.css` só se indispensável, mantendo tokens |
| `src/lib/carrinho.ts`, `src/lib/checkout.ts` | Guardião | Extensões compatíveis; funções existentes não podem quebrar chamadas atuais |
| Novos `src/lib/local/*.ts`, `src/lib/checkoutClient.ts` | Guardião | Código de cliente, sem segredos |
| `src/app/api/**` | Preview Homolog | Todas as rotas de API |
| Novos `src/lib/payments/**`, `src/lib/feedback/**`, `src/lib/server/**` | Preview Homolog | Código de servidor e provedor |
| `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/admin/**` | ninguém na Onda 1 | Alteração só com alinhamento prévio com Alfa |
| `src/lib/dados.ts`, `src/lib/cardapioSupabase.ts`, `src/lib/fotos.ts`, `src/lib/foto.ts` | Dado | Camada de dados e fotos |
| `src/types/cardapio.ts` | Dado | Só campos opcionais acordados (`Cupom.usoUnico?: boolean`); avisar Alfa se precisar de mais |
| `supabase/migrations/**` | Dado | Apenas arquivos novos; migrations existentes não são editadas |
| `.env.example` | Preview Homolog | Só nomes e placeholders, nunca valores reais |
| `tests/onda1-*.test.ts` | Cada frente nos seus | Testes novos, sem enfraquecer existentes |
| `tests/e2e/onda1-*.spec.ts` | Preview Homolog | E2E mobile |
| `Shared/Relatorios/onda1/*.md` e mockups | Cada frente | Relatórios e evidências fora do repositório |

Se uma frente precisar editar arquivo de outra, ela **para e reporta a Alfa**; a integração é feita depois, em etapa própria.

## 6. Sequência de execução e gates

### Etapa A — Trabalho paralelo em branches isoladas (agora)

1. Alfa publica plano e contratos (`docs/onda1/`), cria worktrees e distribui as tarefas.
2. Guardião trabalha em `feat/onda1-front`.
3. Preview Homolog trabalha em `feat/onda1-backend`.
4. Dado Homolog trabalha em `feat/onda1-dados`, incluindo a aplicação controlada das migrations na homologação.
5. Design Artista entrega mockup e relatório, sem tocar em código.

Cada frente: commita na própria branch, faz push explícito (`git push -u origin <branch>`) e escreve um relatório em `C:\Users\alfre\OpenBot\Shared\Relatorios\onda1\`. Não abre PR, não faz merge.

### Gate G1 — Revisão das entregas da Etapa A

- Alfa revisa diffs, contratos, segredos, testes e relatórios das quatro frentes.
- Design: mockup vai para aprovação do Alfredo. Nada visual de pagamento é aplicado antes do OK.
- Se houver ajuste, a própria frente corrige na sua branch.

### Etapa B — Integração e validação em homologação

1. Preview conecta o `/api/checkout` ao schema que Dado aplicou na homologação (cotação oficial e persistência), ainda com a flag desligada.
2. Guardião liga a interface de pagamento somente depois de mockup aprovado, mantendo o botão escondido enquanto a flag estiver desligada; WhatsApp segue como caminho padrão.
3. Build, testes unitários, typecheck e E2E mobile em preview de branch, se o deploy de preview da Vercel estiver disponível e com as variáveis de Preview configuradas (sem usar segredos de produção).
4. QA entrega evidências: cardápio, foto, mapa, carrinho, checkout até antes do pagamento, feedback real com marcação de teste, e ausência de segredos no bundle.

### Gate G2 — Aprovação manual e virada (fora desta rodada)

- Alfredo valida no preview e aprova.
- Só então: merge na `main` (com OK explícito), promoção na Vercel e atualização da `main` do banco quando aprovada. Netlify continua como rollback.
- Sandbox real do Mercado Pago, webhook público e cobrança real são avaliados em etapa seguinte, com flags e credenciais próprias de Preview.

## 7. Critérios de aceite por frente

### Front-end (Guardião)

- [ ] `CartDrawer` dividido em subcomponentes legíveis, com comportamento e visual existentes preservados (incluindo foco, Esc, movimento reduzido e teclado).
- [ ] `FeedbackModal` funcional: categorias, texto até 1000 caracteres, anônimo, estados formulário/enviando/sucesso/erro, `POST /api/feedback`, sem login, sem `window.claude` e sem gravação local de feedback.
- [ ] Favoritos: coração no card e no modal, lista de favoritos, persistência local por dispositivo, aviso/desfazer de remoção conforme referência.
- [ ] Perfil: dados locais, endereços salvos, histórico local, "Pedir de novo", cupons usados, pagamento preferido, cartão fidelidade e pontos com dados locais e sem promessa de fidelidade oficial. Nenhum dado pessoal sai do dispositivo.
- [ ] "Desfazer" ao remover item funciona por 5 segundos e restaura o item na posição original.
- [ ] Cupom de uso único: cupom usado no dispositivo é recusado com "Este cupom já foi usado."; é marcado ao finalizar por WhatsApp e ao iniciar checkout online; lista persistida com limite (como na referência).
- [ ] Loja fechada: somente PIX, crédito e débito aceitos (pedido agendado quando aplicável); seleção inválida é corrigida.
- [ ] Bloco de privacidade na seção A loja atualizado para Supabase no servidor, Mercado Pago quando habilitado, dados locais no dispositivo e feedback via Telegram.
- [ ] Cliente `checkoutClient` chama somente `POST /api/checkout`, sem preços/totais no corpo, sem SDK/segredo, valida `https:` do redirecionamento e cobre estados idle/processando/redirecionando/erro/indisponível. A UI visível do pagamento online fica **desligada** até o OK do mockup e a flag de servidor.
- [ ] Testes novos para as regras extraídas; `npm test`, `npm run typecheck` e `npm run build` verdes.
- [ ] Relatório com arquivos alterados, decisões, evidências, pendências e link/commit da branch.

### Back-end e integrações (Preview Homolog)

- [ ] `POST /api/feedback` em App Router, sem SDK externo, com validação e limite de 5 envios/minuto por IP conforme contrato, usando somente `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` no servidor.
- [ ] `POST /api/checkout` atrás de flag desligada por padrão (retorna 503 `CHECKOUT_DESATIVADO` sem tocar no banco nem no provedor), esquema estrito, limite de tamanho, `Cache-Control: no-store`.
- [ ] Fluxo de checkout implementado por interfaces injetáveis: validação, cotação oficial via `fn_cotar_pedido_web` (servidor), verificação de taxa de serviço igual a 99 centavos, criação de pedido/tentativa, chamada do provedor, retorno de `redirectUrl`. Nenhum valor vindo do cliente é usado como preço.
- [ ] Adaptador Mercado Pago com `criarCheckout` (Checkout Pro, `marketplace_fee` = R$ 0,99), `consultarPagamento` e `validarWebhook`.
- [ ] `POST /api/payments/webhook` com validação de assinatura, consulta do status real ao provedor, idempotência e atualização somente via repositório de servidor.
- [ ] Nenhum segredo em `NEXT_PUBLIC_*`, nenhum segredo em log ou resposta; testes de vazamento no bundle.
- [ ] Testes unitários com `fetch` falso cobrindo feedback, checkout, adapter e webhook; `npm test` e `npm run typecheck` verdes; `npm run build` verde quando houver ambiente válido.
- [ ] Roteiro E2E mobile e, se houver preview acessível, evidências de execução.
- [ ] Relatório com arquivos, decisões, evidências, riscos e pendências.

### Dados e Supabase (Dado Homolog)

- [ ] Consultas do cardápio no servidor alinhadas ao contrato: filtro por `loja_id`, apenas ativos, ordem por `posicao`; confirmar colunas na homologação antes.
- [ ] Sem fallback silencioso para `cardapio.json` quando o Supabase falhar ou estiver ausente: o erro sobe e o estado de erro é exibido (coordenado com o Guardião no `error.tsx`).
- [ ] Caminho padrão de fotos corrigido para `/fotos/<id>` com extensão, sem `/_blob/<id>`; fotos atuais preservadas.
- [ ] `Cupom.usoUnico?: boolean` opcional adicionado ao tipo; sem quebrar os testes existentes.
- [ ] Diagnóstico de homologação (ref confirmado, migrations aplicadas, `catalogo.lojas.taxa_servico`), migrations do ARQ-07 e novas tabelas/funções criadas em arquivos novos e aplicadas **somente** na homologação, com evidência de antes/depois e sem tocar produção.
- [ ] Regra de R$ 0,99 validada no banco (taxa da loja e taxa de serviço da cotação) e regra de split registrada no schema (comissão = taxa de serviço).
- [ ] RLS/permissões: `anon` e `authenticated` sem acesso a pedidos, pagamentos, eventos e segredos; escrita somente pelo servidor.
- [ ] Testes da camada de dados ajustados/novos; `npm test` e `npm run typecheck` verdes; `npm run build` verde quando executado com ambiente de homologação válido.
- [ ] Relatório com SQL aplicado, object ids/versões, evidências de validação, riscos e o que não foi aplicado.

### Design Artista (consultivo)

- [ ] Mockup HTML autocontido (sem rede) do bloco de pagamento Mercado Pago no contexto do checkout mobile, mais estados de processamento, redirecionamento, erro, indisponível e retorno ao site.
- [ ] Recomendações de semi-motion e destaques (respeitando tokens do tema e movimento reduzido), sem padrão genérico de painel.
- [ ] Lista de decisões que precisam da aprovação do Alfredo e do que é só opinião.
- [ ] Nenhum arquivo do repositório alterado.

## 8. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Vazamento de segredo no cliente ou em log | Helper de servidor, nomes sem `NEXT_PUBLIC_`, revisão de imports, teste de bundle e de resposta de erro; nunca imprimir token nem corpo cru do provedor |
| Cálculo financeiro no cliente ou adulteração de preço | `/api/checkout` ignora preços do cliente; usa a cotação oficial no servidor e a taxa de R$ 0,99 do banco; testes com payload adulterado |
| Flag ligada por acidente | Flag só é `true` com valor exato; ausência ou outro valor mantém desligado; teste de padrão desligado; nenhuma credencial real no código |
| Migration na homologação falhar ou afetar dados | Confirmar ref `lyxlfhoajxqsdxodlqph`, revisar SQL antes, aplicar em transação, registrar contagens antes/depois e relatório; produção bloqueada por regra explícita |
| Migration 200006 desativar cupons ativos sem os campos obrigatórios | O próprio SQL registra ids afetados; Dado reporta o resultado e Alfa leva ao Alfredo antes de qualquer uso em produção |
| Conflito de edições entre frentes | Matriz de propriedade de arquivos; mudanças fora do escopo param e voltam para Alfa |
| Build local falhar por falta de ambiente real | Testes unitários não dependem de rede; build local com `.env.local` de exemplo até a integração; build final com variáveis de Preview válidas, sem chaves de produção |
| Vercel API sem escopo (erro 403 visto no mapeamento) | Tratar deploy/preview como dependente do painel ou de credencial com escopo; não bloquear a Etapa A por isso |
| `next build` com a remoção do fallback | A página inicial precisa de Supabase acessível no build; Dado e Alfa validam com ambiente de homologação e registram qualquer limitação |
| Escopo crescer (CEP, mapas, rastreio) | Fora da Onda 1 por decisão registrada; qualquer antecipação passa por Alfa |

## 9. Definição de pronto da Onda 1

1. Quatro branches isoladas com commits e push explícito, `main` e produção intocadas.
2. Relatórios das frentes em `Shared/Relatorios/onda1/`, com evidências de testes e, quando houver, do preview.
3. Contratos de API e segurança conferidos por Alfa no código entregue.
4. Mockup de pagamento aprovado pelo Alfredo antes de qualquer aplicação visual.
5. Roteiro E2E mobile e regressão dos fluxos principais executados onde houver preview de homologação acessível; o que não puder ser verificado fica registrado como não verificado.
6. Nenhum segredo no repositório, no bundle do cliente, em logs ou em respostas de API.
7. Aprovação manual do Alfredo antes de qualquer merge na `main` ou promoção na Vercel.
