# Contratos de API da Onda 1

Data: 15/12/2026
Autoria: Alfa
Aplica-se a: `feat/onda1-backend` (implementação), `feat/onda1-front` (consumo), `feat/onda1-dados` (cotação e persistência) e revisão de segurança de Alfa.

## 1. Convenções comuns

- Rotas em App Router (`src/app/api/**/route.ts`), runtime Node.js (`export const runtime = 'nodejs'`), sem Edge.
- Corpo e resposta em JSON UTF-8. Cabeçalho de resposta `Cache-Control: no-store` em todas as rotas.
- Tamanho máximo do corpo: **16 KB** em `/api/feedback`, **64 KB** em `/api/checkout`, **32 KB** no webhook. Acima disso: `413` com `{ "ok": false, "codigo": "CORPO_MUITO_GRANDE", "mensagem": "..." }`.
- JSON inválido, array onde se espera objeto ou campo desconhecido: `400` com `{ "ok": false, "codigo": "ENTRADA_INVALIDA", "mensagem": "..." }`. O checkout usa **esquema estrito**: campo desconhecido é recusado, não ignorado. Assim, um cliente adulterado que envie `total`, `preco` ou `taxa` recebe 400 e nunca tem o valor aceito.
- Todo erro segue o envelope `{ "ok": false, "codigo": "<MAIUSCULO_COM_UNDERSCORE>", "mensagem": "<texto curto e seguro para o cliente>" }`. Nunca devolver stack, SQL, mensagem crua do provedor, URL de banco, token, chat ID ou dados de outra pessoa.
- Método errado: `405` com `{ "ok": false, "codigo": "METODO_NAO_PERMITIDO", "mensagem": "..." }` e cabeçalho `Allow` quando aplicável.
- Logs de servidor: apenas código do erro, status, duração e IDs internos/técnicos (pedido, provedor, evento). Nunca logar corpo cru da requisição, texto do feedback, nome, endereço, e-mail, token, segredo ou assinatura.
- Valores monetários trafegam **em centavos inteiros** (`number` seguro, `Number.isSafeInteger`). No provedor, converter para reais somente na borda do adaptador.
- Segredos apenas em variáveis de servidor. Nenhum módulo importado por componente cliente pode ler `process.env` de segredo, e nada sensível pode começar com `NEXT_PUBLIC_`.

## 2. `POST /api/feedback`

### Origem e objetivo

Portar para o Next a lógica já validada em `test.referencia/lib/feedback-core.js` e `netlify/functions/feedback.js`. Envia a mensagem ao Telegram da loja. Sem login, sem banco de dados, sem SDK.

### Requisição

```json
{
  "categoria": "sugestao",
  "texto": "Mensagem do cliente",
  "anonimo": false
}
```

| Campo | Tipo | Regra |
|---|---|---|
| `categoria` | string | Obrigatória; somente `elogio`, `sugestao` ou `reclamacao` |
| `texto` | string | Obrigatório; `trim().length` entre 1 e 1000 (o modal já exige 3 caracteres na interface) |
| `anonimo` | boolean | Opcional; padrão `false`. Se presente e não for booleano: 400 |

Campos extras: ignorados ou recusados? Para feedback, manter compatível com o núcleo atual (desestrutura os três campos e ignora extras), sem jamais repassar conteúdo extra ao Telegram.

### Respostas

| Status | Corpo | Quando |
|---|---|---|
| 200 | `{ "ok": true }` | Telegram aceitou (`ok === true`) |
| 400 | `{ "ok": false, "codigo": "ENTRADA_INVALIDA", "mensagem": "..." }` | JSON/categoria/texto/anônimo inválidos |
| 405 | `{ "ok": false, "codigo": "METODO_NAO_PERMITIDO", "mensagem": "..." }` | Método diferente de POST |
| 413 | `{ "ok": false, "codigo": "CORPO_MUITO_GRANDE", "mensagem": "..." }` | Corpo acima de 16 KB |
| 429 | `{ "ok": false, "codigo": "MUITAS_TENTATIVAS", "mensagem": "Muitas tentativas, aguarde um minuto." }` | Mais de 5 envios válidos (ou tentativas contabilizadas) por IP em janela fixa de 60 s |
| 502 | `{ "ok": false, "codigo": "FALHA_TELEGRAM", "mensagem": "..." }` | Telegram respondeu erro ou rede falhou |
| 503 | `{ "ok": false, "codigo": "FEEDBACK_NAO_CONFIGURADO", "mensagem": "..." }` | `TELEGRAM_BOT_TOKEN` ou `TELEGRAM_CHAT_ID` ausente; não chamar o Telegram |

Observação de compatibilidade: o núcleo atual devolve `erro` em texto; a rota Next pode manter o envelope padronizado com `codigo` e `mensagem` (o modal só usa `r.ok`). Se for desejável paridade literal com o Netlify, incluir também o campo `erro` com o mesmo texto de `mensagem`; o front não deve depender de texto exato.

### Regras de implementação

- Limite por IP em memória da instância (best effort em serverless), mesmo comportamento do núcleo atual: 5 envios por IP a cada 60 s, janela fixa; IP obtido de `x-forwarded-for` (primeiro item) ou `x-real-ip`, padrão `"desconhecido"`. Contar a tentativa antes de chamar o Telegram, como no núcleo atual.
- Segredos lidos somente dentro do handler/módulo de servidor: `process.env.TELEGRAM_BOT_TOKEN` e `process.env.TELEGRAM_CHAT_ID`. Não capturar `process.env` no topo do módulo de forma que dificulte testes; aceitar injeção de `fetch`/`env` em função testável.
- Chamada: `POST https://api.telegram.org/bot<token>/sendMessage` com `{ chat_id, text }`. A URL com token nunca aparece em log nem em mensagem de erro.
- Texto da mensagem (mesmo formato do núcleo):
  `Feedback (<Elogio|Sugestao|Reclamacao>)\nAnonimo: <sim|nao>\n\n<texto.trim()>`
- Exportar função pura testável (ex.: `processarFeedback({ method, body, ip, env, fetchImpl })`) e manter o route handler fino.
- `TELEGRAM_CHAT_ID` pode ser numérico ou string; converter para string apenas no envio.

## 3. `POST /api/checkout`

### Objetivo

Ponto único de entrada do pagamento online. O navegador conhece apenas esta rota; não conhece provedor, SDK, token nem cálculo de preço. Na Onda 1 nasce **desligada**.

### Flag e configuração

- `PAGAMENTO_ONLINE_HABILITADO`: somente o valor exato `"true"` liga. Ausente, `"false"`, `"1"`, `"TRUE"` ou qualquer outro valor = **desligado**.
- Desligado: responder `503` com `{ "ok": false, "codigo": "CHECKOUT_DESATIVADO", "mensagem": "Pagamento online indisponível no momento." }` **antes** de ler o banco, chamar cotação ou provedor. O corpo pode ser lido apenas para limite de tamanho; não criar pedido.
- `PAYMENT_PROVIDER`: provedor ativo; na Onda 1 somente `mercadopago` é suportado. Ausente ou outro valor com a flag ligada: `503` `PROVEDOR_NAO_CONFIGURADO` (sem chamar nada).
- Flag e provedor são lidos do ambiente do servidor, nunca do corpo ou de query string.

### Requisição (esquema estrito v1)

```json
{
  "itens": [
    {
      "produtoId": "pizza-calabresa",
      "quantidade": 1,
      "selecoes": [
        { "grupoId": "tamanho", "opcaoId": "grande" },
        { "grupoId": "sabor", "opcaoId": "calabresa" }
      ]
    }
  ],
  "modalidade": "delivery",
  "bairroId": "bela-victoria",
  "cupom": null,
  "agendamento": null,
  "cliente": { "nome": "Nome do cliente" },
  "entrega": { "endereco": "Rua, numero, bairro" }
}
```

| Campo | Tipo | Regra |
|---|---|---|
| `itens` | array | 1 a 30 itens. Cada item: `produtoId` string não vazia (até 80), `quantidade` inteiro 1 a 20, `selecoes` array (padrão `[]`) de `{ grupoId, opcaoId }` strings não vazias; máximo 50 seleções por item; nenhum campo extra |
| `modalidade` | string | `"delivery"` ou `"retirada"` |
| `bairroId` | string ou null | Obrigatório e não vazio quando `modalidade = "delivery"`; permitido `null` na retirada |
| `cupom` | string ou null | Opcional; `trim`; máximo 40 caracteres; `null` ou `""` = sem cupom |
| `agendamento` | string ISO 8601 com fuso ou null | Opcional; `null` = o quanto antes. Quando presente, validar formato e enviar como `p_agendamento`; o banco valida contra o relógio do servidor |
| `cliente` | objeto | Exatamente `{ "nome": string }`; `trim` entre 2 e 120 caracteres |
| `entrega` | objeto ou null | Em `delivery`: exatamente `{ "endereco": string }`, `trim` entre 5 e 300 caracteres. Em `retirada`: `null` (ou ausente) |
| campos desconhecidos | — | 400 `ENTRADA_INVALIDA` (inclui `total`, `preco`, `taxa`, `itens[].unitPrice`, `pagamento`, `provedor` etc.) |

O front monta `itens` a partir das linhas do carrinho: `produtoId = linha.productId`, `quantidade = linha.qty`, `selecoes = linha.choices.map(c => ({ grupoId: c.groupId, opcaoId: c.optionId }))`. O front **não envia** `unitPrice`, totais, desconto, frete nem taxa.

### Resposta de sucesso

Status `200`:

```json
{
  "ok": true,
  "pedidoId": "uuid-do-pedido",
  "status": "aguardando_pagamento",
  "redirectUrl": "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=..."
}
```

- `pedidoId`: UUID interno gerado no servidor; nunca sequencial exposto.
- `status`: sempre `"aguardando_pagamento"` na criação.
- `redirectUrl`: URL `https:` devolvida pelo adaptador; o servidor valida protocolo e host permitido do provedor antes de responder.
- A resposta não inclui valores, token, preferência crua, dados do cliente nem qualquer informação do provedor além da URL.

### Erros

| Status | `codigo` | Quando | Efeito |
|---|---|---|---|
| 400 | `ENTRADA_INVALIDA` | Esquema/formato/tamanho inválido | Nada criado |
| 405 | `METODO_NAO_PERMITIDO` | Não é POST | — |
| 413 | `CORPO_MUITO_GRANDE` | Corpo > 64 KB | Nada criado |
| 422 | código da cotação (whitelist abaixo) | `fn_cotar_pedido_web` recusou a regra de negócio | Nada criado, nenhum provedor chamado |
| 429 | `LIMITE` | Limite de requisições da rota, se implementado | Nada criado |
| 502 | `FALHA_NO_PROVEDOR` | Provedor recusou ou respondeu inválido ao criar checkout | Tentativa marcada como falha; sem redirect |
| 503 | `CHECKOUT_DESATIVADO` | Flag desligada | Nada lido/criado |
| 503 | `PROVEDOR_NAO_CONFIGURADO` | Flag ligada, provedor/credenciais ausentes ou não suportado | Nada criado |
| 503 | `COTACAO_INDISPONIVEL` | Falha transitória de rede/5xx do Supabase na cotação | Nada criado |
| 503 | `CHECKOUT_INDISPONIVEL` | Persistência do pedido/tentativa indisponível | Nada criado ou marcado como falha |
| 500 | `COTACAO_BLOQUEADA` | Erro de configuração, permissão, schema ou preço na cotação; falha desconhecida | Nada criado; bloqueia e loga o código interno |

Whitelist de códigos de cotação que podem ir ao cliente (422), com mensagem curta própria: `PEDIDO_MINIMO`, `PRODUTO_ESGOTADO`, `OPCAO_ESGOTADA`, `PRODUTO_INEXISTENTE`, `GRUPO_INVALIDO`, `OPCAO_INEXISTENTE`, `CATEGORIAS_MISTURADAS`, `SABORES_ACIMA_DO_LIMITE`, `SELECAO_INVALIDA`, `OPCAO_REPETIDA`, `ITENS_DEMAIS`, `QUANTIDADE_INVALIDA`, `SELECOES_DEMAIS`, `BAIRRO_INVALIDO`, `MODALIDADE_INDISPONIVEL`, `LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`, `CUPOM_INVALIDO`, `CUPOM_PEDIDO_MINIMO`, `PRECO_AUSENTE`, `PRECO_DUPLICADO`. Código de cotação fora da whitelist: tratar como `COTACAO_BLOQUEADA` (500) e não expor detalhes.

### Fluxo obrigatório no servidor

1. Conferir método e tamanho do corpo.
2. Conferir a flag `PAGAMENTO_ONLINE_HABILITADO`. Se desligada, 503 `CHECKOUT_DESATIVADO`. Este teste vem antes de qualquer acesso externo.
3. Validar o provedor configurado.
4. Validar o JSON com o esquema estrito. Rejeitar campos desconhecidos e valores fora dos limites.
5. Obter a cotação oficial no Supabase via RPC `POST {SUPABASE_URL}/rest/v1/rpc/fn_cotar_pedido_web` com chave de servidor (`SUPABASE_SERVICE_ROLE_KEY`), passando:
   ```json
   {
     "p_itens": [{ "produto_id": "...", "quantidade": 1, "selecoes": [{ "grupo_id": "...", "opcao_id": "..." }] }],
     "p_modalidade": "ENTREGA",
     "p_bairro_id": "bela-victoria",
     "p_cupom": null,
     "p_agendamento": null
   }
   ```
   A resposta esperada de sucesso é `{ ok: true, linhas: [...], subtotal_centavos, desconto_centavos, desconto_indice, frete_centavos, desconto_frete_centavos, taxa_servico_centavos, total_centavos, versao_dados }`.
6. Conferir a cotação:
   - `ok === true`; se `ok === false`, mapear `codigo` pela whitelist (422) ou `COTACAO_BLOQUEADA` (500).
   - Todos os valores monetários são inteiros >= 0.
   - `taxa_servico_centavos` deve ser **exatamente 99** (regra de produto da Onda 1). Divergência: 500 `COTACAO_BLOQUEADA`, sem criar pedido nem chamar o provedor.
   - `marketplaceFeeCentavos = taxaServicoCentavos` (R$ 0,99).
   - `total_centavos = subtotal_centavos - desconto_centavos + frete_centavos + taxa_servico_centavos` (conferência de sanidade; se não fechar, bloquear).
   - Nada vindo do corpo do cliente (preço, total, taxa) participa do cálculo.
7. Criar pedido pendente + itens + tentativa de pagamento por interface de repositório, com idempotência por chave gerada no servidor. Se a persistência ainda não estiver disponível, retornar 503 `CHECKOUT_INDISPONIVEL` e não chamar o provedor.
8. Montar `CobrancaServidor` com `pedidoId`, `itens` (podem ser um único item "Pedido Pizzaria Chefe Paulista", quantidade 1, preço unitário = `total_centavos`), `totalCentavos`, `marketplaceFeeCentavos`, `externalReference = pedidoId`, `urlRetorno` e `urlNotificacao` derivadas de `APP_URL`.
9. Chamar `provedor.criarCheckout(cobranca)`. O adaptador Mercado Pago cria a preferência com o token do vendedor e inclui `marketplace_fee = marketplaceFeeCentavos / 100`.
10. Salvar no pedido/tentativa o ID da preferência e a URL; em falha do provedor, marcar tentativa como falha e responder 502 `FALHA_NO_PROVEDOR`.
11. Responder 200 com o contrato acima. Nenhum webhook ou retorno visual do navegador torna o pedido pago; somente o webhook validado e a consulta real ao provedor fazem isso.

### Por que a flag fica desligada

Até a validação em sandbox/homologação, o padrão é `CHECKOUT_DESATIVADO`. A flag desligada não deve impedir o build, os testes unitários com fakes, nem o fluxo por WhatsApp. Nenhuma chamada real ao Mercado Pago deve ser feita nos testes automatizados.

## 4. Interface interna do provedor

Arquivo sugerido: `src/lib/payments/tipos.ts` (ou equivalente sob `src/lib/payments/`), sem SDK.

```ts
export type StatusPagamento =
  | 'pendente'
  | 'pago'
  | 'recusado'
  | 'cancelado'
  | 'expirado'
  | 'estornado'
  | 'em_analise';

export interface ItemCobranca {
  titulo: string;
  quantidade: number;            // inteiro >= 1
  precoUnitarioCentavos: number; // inteiro >= 0
}

export interface CobrancaServidor {
  pedidoId: string;
  externalReference: string;
  itens: ItemCobranca[];
  totalCentavos: number;
  marketplaceFeeCentavos: number; // sempre igual a taxaServicoCentavos (99)
  urlRetorno: string;             // https
  urlNotificacao: string;         // https, aponta para /api/payments/webhook
  expiraEm?: Date;
}

export interface PreferenciaCriada {
  id: string;
  url: string; // https do provedor
}

export interface PagamentoConsultado {
  id: string;
  status: StatusPagamento;
  externalReference?: string;
  valorCentavos?: number;
}

export interface RequisicaoWebhook {
  headers: Headers | Record<string, string | undefined>;
  rawBody: string;
  url?: URL;
}

export type ResultadoWebhook =
  | { valido: true; eventoId: string; pagamentoId: string; tipo: string }
  | { valido: false; motivo: string };

export interface ProvedorPagamento {
  criarCheckout(cobranca: CobrancaServidor): Promise<PreferenciaCriada>;
  consultarPagamento(id: string): Promise<PagamentoConsultado>;
  validarWebhook(req: RequisicaoWebhook): ResultadoWebhook;
}
```

### Adaptador Mercado Pago (estrutura inicial)

- `criarCheckout`:
  - `POST https://api.mercadopago.com/checkout/preferences` com `Authorization: Bearer <MERCADO_PAGO_ACCESS_TOKEN>` e `Content-Type: application/json`.
  - Corpo montado a partir de `CobrancaServidor`: `items` com `title`, `quantity`, `currency_id: "BRL"`, `unit_price` (reais = centavos / 100); `external_reference`; `notification_url`; `back_urls` (`success`, `pending`, `failure`) e `auto_return: "approved"`; `marketplace_fee` = `marketplaceFeeCentavos / 100` (R$ 0,99).
  - Validar resposta: `id` string e `init_point` (ou `sandbox_init_point` apenas se explicitamente em modo sandbox) em `https:` com host do Mercado Pago. Nunca devolver `sandbox_init_point` por engano em produção.
  - Token lido de `MERCADO_PAGO_ACCESS_TOKEN`; nunca logar header nem corpo cru em caso de erro.
- `consultarPagamento`:
  - `GET https://api.mercadopago.com/v1/payments/{id}` com o mesmo Bearer.
  - Mapear `status`: `approved → pago`, `pending/in_process/authorized → pendente/em_analise`, `rejected → recusado`, `cancelled → cancelado`, `refunded/charged_back → estornado`, `expired → expirado`. Status desconhecido: `em_analise` (não marcar como pago).
  - Extrair `external_reference` e `transaction_amount` (converter para centavos com arredondamento).
- `validarWebhook`:
  - Assinatura do Mercado Pago: cabeçalhos `x-signature` (`ts=...,v1=...`) e `x-request-id`; manifesto `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`; HMAC-SHA256 hexadecimal com `MERCADO_PAGO_WEBHOOK_SECRET`, comparação em tempo constante. Se `data.id` vier ausente/inválido ou a assinatura não bater: `{ valido: false }`.
  - Extrair `eventoId` (ex.: `type + ':' + data.id` ou `x-request-id`, conforme o payload recebido de forma limitada), `pagamentoId = data.id`, `tipo = type || action`.
  - Não confiar em nenhum campo de status do corpo do webhook.
- Base URL da API pode ser injetada no construtor para testes com `fetch` falso; padrão de produção `https://api.mercadopago.com`.

## 5. `POST /api/payments/webhook`

### Requisição

Corpo bruto JSON do provedor (limite 32 KB) + cabeçalhos originais. Não usar parser que descarte o corpo cru antes de validar assinatura (ler `await req.text()`).

### Fluxo

1. Somente POST (405 para o resto).
2. Ler corpo bruto e cabeçalhos; chamar `provedor.validarWebhook`. Inválido: `401` `{ "ok": false, "codigo": "ASSINATURA_INVALIDA", "mensagem": "..." }`. Nada é gravado.
3. Evento não relacionado a pagamento ou sem `pagamentoId`: responder `200` `{ "ok": true, "ignorado": true }` sem efeitos.
4. Consultar o pagamento real no provedor (`consultarPagamento(pagamentoId)`). Nunca atualizar status com base só no corpo do webhook.
5. Atualizar de forma idempotente pelo repositório de servidor, usando `eventoId` único (índice único no banco) e `provider_payment_id` único. Evento repetido: responder `200` sem duplicar efeitos.
6. Regras de status: somente `pago` confirma pagamento; `recusado`, `cancelado`, `expirado` e `estornado` são registrados sem liberar pedido. Divergência de valor (`valorCentavos` diferente de `total_centavos` do pedido) ou `externalReference` que não corresponde ao pedido: **não** marcar como pago; registrar alerta e responder 200 para o provedor não ficar reenviando indefinidamente (ou tratar conforme política a documentar).
7. Resposta padrão: `200` `{ "ok": true }`. Falha interna ao consultar o provedor: `503` para o provedor tentar de novo mais tarde, sem marcar como pago. Corpo e cabeçalhos nunca expõem dados do pagamento.

### Observação sobre a Onda 1

O webhook nasce com adaptador e repositório injetáveis, coberto por testes com assinatura gerada e `fetch` falso. Nenhuma URL pública de webhook é cadastrada no Mercado Pago nesta etapa.

## 6. Contrato do cliente (Front-end)

Arquivo sugerido: `src/lib/checkoutClient.ts` (cliente, sem segredos) + componente de apresentação do bloco (não visível até aprovação do mockup).

```ts
export interface PedidoCheckout {
  itens: Array<{ produtoId: string; quantidade: number; selecoes: Array<{ grupoId: string; opcaoId: string }> }>;
  modalidade: 'delivery' | 'retirada';
  bairroId: string | null;
  cupom: string | null;
  agendamento: string | null; // ISO
  cliente: { nome: string };
  entrega: { endereco: string } | null;
}

export type ResultadoCheckout =
  | { ok: true; pedidoId: string; status: 'aguardando_pagamento'; redirectUrl: string }
  | { ok: false; codigo: string; mensagem: string };
```

Regras do cliente:

- Chamar somente `fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(pedido) })`. Sem SDK, sem provedor, sem token, sem `NEXT_PUBLIC_*` de pagamento.
- Antes de chamar, exigir que o pedido tenha itens, loja aberta ou agendamento válido e dados de entrega quando `delivery`.
- Validar a resposta: `res.ok`, `ok === true`, `pedidoId` string, `redirectUrl` com `new URL()` e `protocol === 'https:'`. Em qualquer outro caso, tratar como erro genérico.
- Redirecionar com `window.location.assign(redirectUrl)` (não abrir janela em branco; redirecionamento externo). Evitar duplo clique: estado `processando`/`redirecionando` desabilita o botão.
- Tratar respostas de erro sem exibir conteúdo interno: mapear códigos conhecidos para mensagens curtas ou usar a `mensagem` devolvida (texto fixo do servidor). Em `CHECKOUT_DESATIVADO`, o botão não deve estar visível; se a chamada ocorrer mesmo assim, mostrar fallback e manter WhatsApp disponível.
- Estados de UI previstos (a serem desenhados pelo Design e aprovados antes de aparecer): `idle`, `processando`, `redirecionando`, `erro`, `indisponivel`. O bloco visual do pagamento online fica fora da tela por padrão na Onda 1.
- O WhatsApp continua sendo caminho alternativo em todos os estados.

## 7. Variáveis de ambiente

Somente nomes e finalidade. Valores nunca entram no repositório, em prints, em logs ou no chat.

| Variável | Escopo | Obrigatória na Onda 1 | Uso |
|---|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Servidor (Netlify hoje; Vercel Preview na validação) | Para feedback real | Token do bot do Telegram |
| `TELEGRAM_CHAT_ID` | Servidor | Para feedback real | Destino das mensagens de feedback |
| `NEXT_PUBLIC_SUPABASE_URL` | Público (já existente) | Sim, para build/admin | URL do projeto Supabase de homologação |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` ou `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Público (já existente) | Sim, para build/admin | Chave pública de leitura do cardápio e Auth do admin |
| `SUPABASE_URL` | Servidor | Para checkout/integração | URL do Supabase; se ausente, pode cair em `NEXT_PUBLIC_SUPABASE_URL` por serem o mesmo projeto |
| `SUPABASE_SERVICE_ROLE_KEY` | Servidor (sensível) | Para checkout real na homologação | Chave de serviço usada apenas em cotação/persistência server-side; nunca `NEXT_PUBLIC_` |
| `PAGAMENTO_ONLINE_HABILITADO` | Servidor | Não (padrão desligado) | Somente `"true"` liga o checkout online |
| `PAYMENT_PROVIDER` | Servidor | Não (padrão sem provedor) | `mercadopago` na Onda 1 |
| `MERCADO_PAGO_ACCESS_TOKEN` | Servidor (sensível) | Não na Onda 1 | Token do vendedor (OAuth) usado pelo adaptador; nunca no cliente |
| `MERCADO_PAGO_WEBHOOK_SECRET` | Servidor (sensível) | Não na Onda 1 | Segredo para validar assinatura do webhook |
| `APP_URL` | Servidor | Para checkout real | URL pública `https:` do preview de homologação para `back_urls`/`notification_url` |

Observações:

- Na Vercel, as variáveis de Preview devem estar separadas da Production. Nenhuma credencial de produção deve ser usada para validação local ou de preview.
- `.env.example` pode listar os nomes com placeholders vazios e comentário de escopo; não alterar `.env.local` de outros projetos nem commitar `.env*`.
- A chave de serviço do Supabase só deve existir no servidor. O código cliente continua usando apenas a chave pública já existente.

## 8. Testes mínimos de contrato

### Feedback

- 405 para GET/PUT; 400 para JSON inválido, categoria inválida, texto vazio/só espaços, texto > 1000, `anonimo` não booleano.
- 400/413 para corpo acima do limite.
- 429 ao sexto envio do mesmo IP em 60 s; IP diferente não é afetado; janela reinicia após 60 s (injetar relógio ou resetar estado entre testes).
- 503 sem chamar `fetch` quando falta token ou chat ID.
- 200 quando Telegram devolve `{ ok: true }`; 502 quando devolve HTTP de erro, `{ ok: false }` ou falha de rede.
- A URL chamada contém o token apenas na chamada ao Telegram; nenhuma resposta ou log contém token/chat ID.

### Checkout

- Flag ausente/false → 503 `CHECKOUT_DESATIVADO` sem chamar banco/provedor.
- 405, 413, 400 para JSON inválido e cada campo obrigatório/tipo/limite; campo desconhecido (ex.: `total`, `preco`) → 400.
- 422 para cada código de cotação da whitelist; código desconhecido → 500 `COTACAO_BLOQUEADA`.
- Sucesso: payload só com IDs/quantidades/seleções; cotação oficial com `taxa_servico_centavos: 99`, `total_centavos` coerente; resposta 200 com `pedidoId`, `status`, `redirectUrl` https; provedor chamado com `marketplaceFeeCentavos: 99`; nenhum preço do cliente usado.
- Taxa diferente de 99 ou total incoerente → 500 sem criar pedido nem chamar provedor.
- Falha do provedor → 502, tentativa marcada como falha, sem redirect.
- Resposta nunca contém token, segredo, corpo cru do provedor ou dados pessoais.

### Adaptador Mercado Pago

- `criarCheckout` envia `POST /checkout/preferences`, `Authorization: Bearer <token>`, `items` em reais, `marketplace_fee: 0.99`, `external_reference`, `notification_url` e `back_urls` https; devolve `{ id, url }` https do host permitido.
- Resposta do provedor sem `init_point`/`id`, status não-2xx ou URL fora de https/host permitido → erro tratado (sem vazar corpo).
- `validarWebhook`: assinatura válida com HMAC gerado no teste; assinatura errada, ausente, `ts` divergente ou `data.id` errado → inválido.
- `consultarPagamento`: mapeamento de todos os status; status desconhecido não vira `pago`.

### Webhook

- 405 para GET; 401 para assinatura inválida sem gravar nada.
- Evento válido + pagamento `approved` → repositório recebe atualização para `pago` e evento é marcado processado.
- Evento repetido (mesmo `eventoId`) → 200 e nenhum efeito duplicado.
- Corpo diz `approved` mas consulta real diz `pending`/`rejected` → não marca pago.
- Valor divergente ou `externalReference` de outro pedido → não marca pago.
- Evento sem pagamento → 200 ignorado; falha de rede na consulta → 503 sem marcar pago.

## 9. Pontos de integração com a frente de Dados (Etapa B)

Na Etapa A, o Back-end implementa e testa com repositório fake em memória. A Etapa B conecta o repositório real ao schema que Dado aplicar na homologação:

- O repositório de pedidos deve criar pedido + itens + tentativa de pagamento com os valores da cotação (`subtotal`, `desconto`, `frete`, `taxa_servico`, `total`, `marketplace_fee = taxa_servico`), `versao_dados`, dados de entrega/cliente e status inicial `aguardando_pagamento`.
- O repositório de pagamentos deve registrar `provider = 'mercadopago'`, ID da preferência, URL, status e, no webhook, `provider_payment_id`, status real, `eventoId` único e histórico de eventos.
- O webhook só confirma pedido pago quando o status real do provedor for `pago` e o valor/referência baterem com o pedido.
- Nomes finais de tabelas/RPCs serão os do relatório de Dados; qualquer ajuste neste contrato será registrado por Alfa antes da Etapa B.
