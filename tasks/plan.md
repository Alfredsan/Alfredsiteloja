# Plano de Implementação: Pizzaria Chefe Paulista (app Next.js), do Sprint 2 ao lançamento

> Gerado com a skill `planning-and-task-breakdown` em 30/09/2026.
> Tarefas detalhadas (critérios de aceite, verificação, arquivos) em [`todo.md`](./todo.md).

## Visão geral

O Sprint 1 terminou: temos a fundação em Next.js 15 + TypeScript + Tailwind, a grade do cardápio
idêntica ao HTML (55 cards, comparados pixel a pixel) e as regras de negócio em `src/lib/`
(preço, checkout, horário, cardápio), cobertas por 9 testes e por 161.554 comparações com o
original. Clicar num card ainda só escreve no console.

Daqui em diante o objetivo é que o cliente consiga **fazer um pedido de verdade pelo celular**
(QR code na mesa ou delivery) com o pedido saindo pelo WhatsApp da pizzaria, e que a equipe
**edite o cardápio num painel com login**. Tudo com o mesmo visual do HTML original.

### Estado verificado em 30/09/2026
- `npm test`: 9 de 9 passam
- `npx tsc --noEmit`: sem erros
- ~~Não existe repositório git em `app-next/`~~ criado pelo Alfredo em 30/09 (T1)
- ~~Os scripts `tools/sprint1_*.mjs` usavam caminhos fixos de Linux~~ corrigidos em 30/09 (T3)

## Decisões de arquitetura

1. **Mesmo design, sem redesenho.** Cada componente é portado do HTML original
   (`migration/fase-3/pizzaria-chefe-paulista-optimized.html`) e comparado com as capturas de
   `docs/imagens/comparacao/`.
2. **Uma camada de dados única (`src/lib/dados.ts`).** Hoje ela lê o `cardapio.json`; no Sprint 4
   passa a ler do Supabase. Assim a troca de fonte mexe em **um arquivo só**, não na interface.
3. **Carrinho no navegador.** React Context + `localStorage` com a mesma chave (`CART_KEY`) do
   original. Não precisa de servidor: o pedido é uma mensagem de WhatsApp (sem pagamento online).
4. **Primeiro o fluxo de pedido, depois a vitrine.** Modal, carrinho e checkout (o que gera
   pedido) vêm antes de hero, destaques e banner. São também as partes mais arriscadas
   (`ProductModal` tem ~240 linhas no original, `CartDrawer` ~360), e a skill manda atacar o risco cedo.
5. **Supabase: tabelas separadas** (decidido pelo Alfredo em 05/10): `categorias`, `produtos`, `grupos_opcoes`, `opcoes`, `loja`, `horarios`, `bairros`, `cupons` (ver `supabase/migrations/`). *Proposta original, descartada: uma linha por categoria com os produtos em JSONB.*
   Espelha o modelo do original (`menu/{categoria}` com `products[]`), e o admin salva a categoria
   inteira como o `saveCat` original fazia. Loja, bairros e cupons ficam numa tabela `config`
   (chave → JSON). Leitura pública, escrita só para admin, garantidas por RLS.
6. **Login do admin com Supabase Auth (e-mail + senha).** Substitui o "Can edit" do artifact
   original. A chave `service_role` nunca vai para o navegador.
7. **Git desde já.** Cada tarefa vira um commit, o que dá como desfazer qualquer passo e é
   pré-requisito para publicar na Vercel.

## Grafo de dependências

```
T1 git ─┬─ T2 camada de dados ─────────────────────────────┐
        └─ T3 teste visual portável                        │
T4 carrinho (estado) ─┬─ T5 modal simples ─ T6 modal com grupos
                      ├─ T7 cabeçalho (contador, aberto/fechado)
                      └─ T8 gaveta do carrinho ─ T9 checkout ─ T10 teste ponta a ponta
                                                              │
               T11 hero · T12 barra de categorias + destaques + promo · T13 seção loja
                                                              │
               T14 next/image · T15 folha de sprites
                                                              │
T2 ─ T16 schema Supabase + seed ─ T17 leitura via Supabase ─ T18 login admin
        ─ T19 admin loja · T20 admin produtos · T21 admin grupos · T22 upload de foto · T23 bairros e cupons
                                                              │
                                        T24 publicar na Vercel ─ T25 QR code e teste real
```

## Lista de tarefas

### Fase 0: Fundação
- [x] T1: Colocar o projeto no git (XS)
- [x] T2: Camada de dados única `lib/dados.ts` (S)
- [x] T3: Tornar os scripts de comparação da pasta `tools` executáveis no Windows (M)

### Checkpoint 0
- [ ] `npm test`, `npm run typecheck` e `npm run build` passam
- [ ] Comparação visual da grade roda no seu PC e passa (`tools`: `npm run verificar`)

### Fase 1 (Sprint 2a): o cliente monta e adiciona itens
- [ ] T4: Estado do carrinho (Context + localStorage) (S)
- [ ] T5: Modal do produto, produto sem opções (M)
- [ ] T6: Modal do produto com grupos: tamanho, meio a meio, adicionais (M)
- [ ] T7: Cabeçalho com contador e status aberto/fechado (S)

### Checkpoint 1
- [ ] Qualquer um dos 55 cards abre o modal e adiciona ao carrinho
- [ ] Preço no modal = `linePrice` (coberto por teste)
- [ ] Modal comparado com `modal-pizza-configurada.jpg` e `modal-combo*.jpg`
- [ ] **Revisão sua antes de seguir**

### Fase 2 (Sprint 2b): o cliente fecha o pedido
- [ ] T8: Gaveta do carrinho (M)
- [ ] T9: Checkout: delivery/retirada, bairro, cupom, pedido mínimo, WhatsApp, bloqueio fora do horário (M)
- [ ] T10: Teste ponta a ponta: os pedidos reais da Fase 3 geram a mesma mensagem do original (M)

### Checkpoint 2 (primeira versão utilizável)
- [ ] Fluxo completo no celular: card → modal → carrinho → checkout → WhatsApp
- [ ] Fora de 18:00–23:30 o pedido sai como agendado para o horário escolhido (decisão de 03/10, substitui o bloqueio)
- [ ] **Decisão sua:** publicar já uma prévia na Vercel com o cardápio fixo (ver pergunta 1)

### Fase 3 (Sprint 2c): vitrine
- [ ] T11: Hero com a montagem da pizza (M)
- [ ] T12: Barra de categorias fixa, Destaques e banner de promoção (M)
- [ ] T13: Seção da loja (endereço, horários, contato) e rodapé (S)

### Checkpoint 3
- [ ] Página inteira comparada com `mobile-`, `tablet-` e `desktop-pagina-inteira.jpg`

### Fase 4 (Sprint 3): imagens e desempenho
- [ ] T14: `next/image` no componente `Foto` (WebP/AVIF, tamanhos responsivos) (S)
- [ ] T15: Reduzir a folha de sprites da montagem (1,47 MB) (M)

### Checkpoint 4
- [ ] Lighthouse mobile medido antes e depois; LCP ≤ 2,5 s em 4G simulado

### Fase 5 (Sprint 4): Supabase e painel admin
- [ ] T16: Projeto Supabase: tabelas, RLS e carga inicial do `cardapio.json` (M)
- [ ] T17: Site lê o cardápio do Supabase (S)
- [ ] T18: Login do admin e rota `/admin` protegida (M)
- [ ] T19: Admin da loja: horários, pedido mínimo, WhatsApp, taxa (M)
- [ ] T20: Admin de categorias e produtos: preço, esgotado, descrição (M)
- [ ] T21: Admin dos grupos de opções (tamanhos, sabores, adicionais) (M)
- [ ] T22: Upload de foto do produto (Supabase Storage) (M)
- [ ] T23: Admin de bairros/taxas e cupons (M)

### Checkpoint 5
- [ ] Revisão de segurança (skill `security-and-hardening`): visitante não escreve nada, testado de verdade
- [ ] Alterar um preço no admin aparece no site sem novo deploy

### Fase 6: Lançamento
- [ ] T24: Publicar na Vercel com variáveis de ambiente e domínio (S)
- [ ] T25: QR code das mesas, teste em celulares reais e plano de volta atrás (S)

### Checkpoint final
- [ ] Todos os critérios de aceite atendidos
- [ ] Um pedido real de teste chegou no WhatsApp da pizzaria

### Fase 7 (depois do lançamento): pedidos no banco, relatórios e assistente com IA
Origem: ideia do "Pizzaria Copilot" (PDF "NXT Companies", 09/10/2026), adaptada ao projeto real.
Hoje **nenhum pedido é gravado**: o pedido vai do navegador direto para o WhatsApp. Por isso a
ordem é: gravar → confirmar → calcular → só então a IA explica os números.
- [ ] T27: Gravar o pedido no Supabase ao tocar em "Enviar no WhatsApp" (M)
- [ ] T28: Pedidos no painel: confirmar, cancelar e registrar pedido de telefone/balcão (M)
- [ ] T29: Relatórios no painel, sem IA: vendas por período, ticket médio, ranking, comparação (M)
- [ ] T30: Assistente do dono (chat com IA) que só usa as funções de relatório da T29 (M)

### Checkpoint 7
- [ ] Números dos relatórios batem com uma conta feita à mão sobre pedidos conhecidos
- [ ] Chat responde às perguntas do dono só com números calculados pelo servidor
- [ ] Nenhum dado pessoal de cliente enviado à IA; chave da IA só no servidor

### Depois da Fase 7 (ideias, sem tarefas ainda)
- Alertas automáticos (queda de vendas, dia fraco) e resumo semanal
- Custos de ingredientes, compras e margens → medir economia de verdade
- Várias pizzarias no mesmo sistema (SaaS multiempresa, dados isolados por loja)

## Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Modal e checkout divergirem do original (preço, mensagem) | Alto: pedido errado chega na pizzaria | Reusar só `src/lib` (já equivalente ao original); T10 compara a mensagem do WhatsApp com os pedidos reais da Fase 3 |
| Sem git: uma mudança ruim não tem volta | Alto | T1 antes de qualquer código |
| Ferramentas de verificação não rodam no Windows | Médio: perde a prova visual | ✅ Resolvido na T3 (`tools/README.md`) |
| RLS mal configurado deixa qualquer um editar o cardápio | Alto | Política de escrita só para admin + teste com usuário anônimo no Checkpoint 5 |
| Chave `service_role` vazar para o navegador | Alto | Nunca com prefixo `NEXT_PUBLIC_` (já avisado no `.env.example`); conferir o bundle no build |
| Horário calculado no fuso do celular do cliente | Médio | `hours.ts` já usa o fuso da loja (`America/Sao_Paulo`); manter teste |
| Folha de sprites pesada no 4G | Médio | T15; medir com Lighthouse antes e depois |
| Fotos novas enviadas pelo admin muito grandes | Baixo | T22 limita tamanho e redimensiona no envio |
| Pedido aberto no WhatsApp mas nunca enviado infla o faturamento | Alto (Fase 7) | T28: só pedido **confirmado** entra nos relatórios |
| Pedidos por telefone/balcão ficam fora dos números | Médio (Fase 7) | T28: registro manual rápido no painel; relatórios dizem "canal digital" quando só há pedidos do site |
| Preço adulterado no navegador gravado como venda | Alto (Fase 7) | T27: o servidor recalcula itens e totais a partir do banco |
| IA inventa ou calcula errado | Alto (Fase 7) | T30: a IA não faz contas nem acessa o banco; só recebe resultados das funções da T29 |
| Dados pessoais de clientes (LGPD) | Alto (Fase 7) | Decisão pendente (pergunta 7); padrão: não guardar nome/telefone/endereço |

## Perguntas em aberto (preciso da sua resposta)

1. **Publicar cedo?** Depois do Checkpoint 2 o site já recebe pedidos com o cardápio fixo do JSON.
   Publico uma prévia na Vercel nessa hora (e só troco a fonte de dados no Sprint 4), ou espero o admin ficar pronto?
   → **Respondida em 05/10: esperar o painel do dono (Supabase) ficar pronto** antes de publicar.
2. ~~**Modelo do banco:** tudo bem a categoria com os produtos em JSONB (mais simples, igual ao original)?
   A alternativa são tabelas separadas para produtos e opções, o que dá mais trabalho mas permite relatórios depois.~~ → **05/10: tabelas separadas** (permite relatórios depois).
3. ~~**Mesa pelo QR code:** o pedido feito na mesa deve levar o número da mesa (ex.: `?mesa=7` no QR)?
   O original tem `atendeSalao`, mas o checkout só oferece delivery e retirada.~~ → **05/10: sim, o QR de cada mesa leva `?mesa=N` e a mensagem sai com o número da mesa** (Task 26).
4. ~~**Quem terá login no admin?** Só você, ou também funcionários (e aí com permissões diferentes)?~~ → **05/10: só o Alfredo** (um login; funcionários podem entrar depois).
5. **Domínio:** vai usar domínio próprio (ex.: chefepaulista.com.br) ou o endereço grátis `.vercel.app`?
6. **GitHub:** posso criar um repositório (privado) para o projeto? A Vercel publica a partir dele.
7. **(Fase 7) Dados do cliente nos pedidos:** guardar nome, telefone e endereço no banco? Recomendação: **não** —
   guardar só itens, valores, modo (entrega/retirada/mesa), bairro e horário; nome e endereço ficam apenas na
   mensagem do WhatsApp. Guardar dados pessoais exige cuidados da LGPD (aviso ao cliente, prazo de guarda).
8. **(Fase 7) Provedor de IA da T30:** OpenAI, Google Gemini ou Anthropic Claude? Pode esperar até a T30.
