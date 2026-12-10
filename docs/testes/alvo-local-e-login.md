# Alvo do app local, E2E e login do painel: variáveis, DEV-HOMOLOG, TEST-6 e TEST-7

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi implementado, nenhum teste mudou e
> nada mudou no Supabase nem na Vercel. **Motivo:** em 07/12, o Alfredo abriu o app local (`npm run dev`, na porta 3100)
> para testar o login da homologação. Como o `.env.local` aponta para a **produção**, ele só conseguiu entrar com a
> credencial da produção e ficou logado como admin da produção (sem editar nada). Este é exatamente o risco dos cards
> TEST-6 e DEV-HOMOLOG.

> **Atualização de 07/12 (noite): camadas 2 a 4 e TEST-7 implementados** (autorização do Alfredo: PR sem merge, sem
> banco e sem produção). A camada 1 (tirar a produção do `.env.local`) é do Alfredo; o Claude Code não lê o `.env.local`.
> - **Camada 2** (`next.config.mjs` + `scripts/alvo-supabase.mjs`): o `next dev` recusa a produção. Conferido com o
>   `next dev` de verdade (URL da produção no terminal, chave falsa): `RECUSADO … O servidor não subiu.`, saída 2.
>   A trava também pega a mistura de projetos: URL da homologação com a `ANON_KEY` (reserva) da produção vale como produção.
> - **Camada 3**: `npm run dev:homolog` (KeePassXC, porta 3100, `.env.local` anulado, sem o login do admin no servidor,
>   `.next-dev-homolog`) e `npm run dev:producao` (ref digitado, aviso a cada 5 minutos).
> - **Camada 4** (`playwright.config.ts`): `reuseExistingServer: false`; a produção só com `E2E_ALVO=producao`, e então
>   só leitura.
> - **Aviso da regra 3 (teste pulado):** as variáveis do CI (`vars.NEXT_PUBLIC_SUPABASE_*`) apontam para a **produção**.
>   O `ci.yml` passou a declarar `E2E_ALVO: producao`, e com isso o teste **"senha errada: avisa e não entra"** é
>   **pulado no CI** (com o motivo na saída), porque tenta um login na produção. Ele continua rodando no
>   `test:e2e:homolog`. Nenhuma asserção mudou. O "dono entra" já era pulado no CI (sem segredo de admin). Para voltar a
>   rodar o "senha errada" no CI, o caminho é o CI apontar para a homologação (decisão pendente do Alfredo).
> - **TEST-7** (`src/lib/admin/login.ts`): linha `admin_login_falhou` com `motivo`, `status`, `code` e `projeto`; a tela
>   não mudou. Sem as variáveis, o motivo é `configuracao` e a página não quebra mais.
> - **Verificação:** `npm test` 362/362, `npm run typecheck` ok, `npm run build` ok (rodado com a URL da homologação e
>   chave falsa, para não consultar a produção; o `/admin/login` sempre exigiu as variáveis no build). O `verificar` do
>   `tools` não foi rodado: nenhuma tela mudou, e ele subiria o app com o `.env.local` (produção).

> **Atualização de 08/12 (decisões do Alfredo):**
> - **E2E da homologação:** em 08/12 o Alfredo rodou o `npm run test:e2e:homolog`: **127 de 127 passaram**, inclusive o
>   "dono entra". O usuário de teste e a nota do KeePassXC estão consistentes. A camada 1 (tirar a produção do
>   `.env.local`) continua com o Alfredo; o Claude Code não lê valores.
> - **CI na homologação:** o `ci.yml` usa as variáveis do repositório **`HOMOLOG_SUPABASE_URL`** e
>   **`HOMOLOG_SUPABASE_PUBLISHABLE_KEY`** (URL e chave pública da homologação; **não** são segredos), com
>   `E2E_ALVO: homolog`. Uma etapa nova, `node scripts/conferir-alvo.mjs ci`, falha o CI antes do typecheck se o alvo não
>   for exatamente a homologação (produção, outro projeto, mistura de chaves ou variável ausente). **Sem senha de admin
>   no CI:** o "dono entra" fica só local (`test:e2e:homolog`) e continua pulado no CI pela falta de `E2E_ADMIN_*`.
>   **Pendente do Alfredo:** criar as duas variáveis em *Settings → Secrets and variables → Actions → Variables*. Até
>   lá, o CI deste PR falha na etapa "Conferir o alvo" (de propósito: não roda contra nada). As variáveis antigas
>   (`NEXT_PUBLIC_SUPABASE_*`, da produção) continuam servindo o CI da `main` até o merge; depois, o Alfredo as apaga
>   (card TEST-11, decisão de 09/12).
> - **Saiu o alvo `E2E_ALVO=producao`:** o `test:e2e` **nunca** roda contra a produção, com ou sem `E2E_ALVO` (o único
>   valor aceito é `homolog`). Saíram o modo "só leitura" (`E2E_SO_LEITURA`) e os dois `test.skip` que ele pedia: o
>   **"senha errada" volta a rodar no CI**, agora contra a homologação. Os specs `admin.spec.ts` e `admin-dono.spec.ts`
>   ficam iguais aos da `main`. Os testes das travas que conferiam o modo só leitura foram **substituídos** por testes
>   de que a produção sempre recusa (regra 3: avisado no PR; a regra testada mudou por decisão do Alfredo).
> - **Build e start apontados à produção** (§3a abaixo): o `npm run start` ganhou um `prestart` com a mesma regra do
>   `next dev`; o build fica documentado (lê só com a chave pública e é o que a Vercel faz na produção).

## 1. Variáveis que o código lê para falar com o Supabase (lidas em 07/12, na `main` `43aa563`)

Só os **nomes**. Nenhum valor foi lido.

| Nome | Onde é lido | Servidor ou navegador | Observação |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `src/lib/supabase/env.ts` (usado por `server.ts`, `middleware.ts` e pelo cliente do navegador); `scripts/gerar-esperado-bebidas.ts` | **os dois** | O Next **copia o valor para dentro do código no build**. Uma variável trocada na Vercel só vale depois de um **deploy novo** |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | os mesmos | **os dois** | Tem prioridade sobre a de baixo |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | os mesmos | **os dois** | **Nome antigo, aceito como reserva:** o código usa `PUBLISHABLE_KEY \|\| ANON_KEY` |

**Não há variável lida só no servidor para falar com o Supabase.** O `src/` não lê nenhuma chave secreta nem service
role, e nenhuma URL fora do `NEXT_PUBLIC_*`.

**Dois pontos que o D5 não cobria e que o Alfredo precisa conferir na Vercel:**
1. **`NEXT_PUBLIC_SUPABASE_ANON_KEY`, o nome antigo.** Se a Preview tiver a `PUBLISHABLE_KEY` da homologação, ela
   vence, e tudo certo. Mas se a `PUBLISHABLE_KEY` **não** estiver marcada para *Preview* e a `ANON_KEY` da produção
   estiver marcada para "All Environments", a prévia fica com **URL de um projeto e chave de outro**. Conferir as três
   variáveis acima, uma por uma, e ver em quais ambientes cada uma está marcada.
2. **`SUPABASE_SERVICE_ROLE_KEY`** aparece no `.env.example`, mas **nenhum código a lê**. Se ela existir na Vercel, em
   qualquer ambiente, não serve para nada e é risco à toa. A proposta é apagá-la de lá. O ARQ-07 prevê a chave secreta
   futura só na Production e com outro nome.

Fora do app, mas que falam com o Supabase:
- **CI (`.github/workflows/ci.yml`):** na `main`, `vars.NEXT_PUBLIC_SUPABASE_URL` e
  `vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, que apontam para a produção (TEST-1 e TEST-6). **Neste PR (08/12):**
  `vars.HOMOLOG_SUPABASE_URL` e `vars.HOMOLOG_SUPABASE_PUBLISHABLE_KEY`, da homologação, com `E2E_ALVO: homolog`;
- **E2E da homologação:** `E2E_HOMOLOG_KDBX`, `E2E_HOMOLOG_ENTRADA` e `E2E_HOMOLOG_CLI`. As variáveis de verdade vêm
  das Notes do KeePassXC (lista fechada no `scripts/e2e-homolog.mjs`);
- **Testes:** `E2E_ADMIN_EMAIL` e `E2E_ADMIN_SENHA` (`tests/e2e/admin-dono.spec.ts`);
- **`next.config.mjs`:** `E2E_HOMOLOG_TRAVADO`, que só troca a pasta do build.

## 2. Existe hoje um jeito seguro de abrir o app local apontado para a homologação?

**Não.** O `dev:homolog` **não existe** no `package.json`: o card DEV-HOMOLOG ficou só no desenho. Hoje o quadro é este:
- `npm run dev` lê o `.env.local`, que é a **produção**;
- `npm run test:e2e` sobe o `npm run dev` (produção) na porta 3000, ou **reaproveita** qualquer servidor que já esteja
  nela (`reuseExistingServer: true`);
- `npm run test:e2e:homolog` exige, desde a fatia 2 da `deriva` (10/12), uma **ficha** recém-gravada por `scripts/banco/supabase-alvo.sh homolog deriva --para-e2e` (30 minutos, uso único; `docs/banco/acao-deriva.md` §13).
- `npm run test:e2e:homolog` é o único caminho travado para a homologação, mas só roda o E2E: sobe o servidor, roda os
  testes e derruba tudo. Não serve para uso manual do painel.

**Até o DEV-HOMOLOG existir:** não usar o app local para testar a homologação. Para a homologação, valem o painel do
Supabase dela ou o `test:e2e:homolog`.

## 3. Desenho: impedir `npm run dev` e `npm run test:e2e` de rodar contra a produção por engano

**O alvo é a defesa em camadas.** A camada 1 sozinha já resolve a maior parte; as outras pegam o que escapar dela.

**Camada 1: o `.env.local` deixa de ter a produção (a mais forte; decisão do Alfredo).**
- O `.env.local` passa a ter a **homologação**, ou nada. Os valores da produção ficam só na Vercel (Production).
- Antes, o Alfredo confere quem ainda precisa da produção no computador:
  - o `scripts/gerar-esperado-bebidas.ts` lê o cardápio. Com a homologação, o cardápio é igual (carga de 04/12);
  - o `verificar` do `tools`. Conferir na implementação se ele lê o Supabase ou o JSON.
- Se algo precisar mesmo da produção, isso vira um comando próprio e explícito (camada 3), nunca o padrão.

**Camada 2: trava no `next.config.mjs`, que vale para qualquer jeito de subir o `next dev`** (pelo npm, pelo `npx`,
pelo Playwright ou pela extensão do VS Code):
- O `next.config.mjs` exporta uma função `(phase) => …`. Na fase `PHASE_DEVELOPMENT_SERVER`, ele lê o
  `NEXT_PUBLIC_SUPABASE_URL` (do ambiente ou do `.env.local`, carregado pelo `@next/env`).
- **Se a URL tiver o ref da produção**, o servidor **não sobe**: mostra a mensagem "app local apontado para a
  PRODUÇÃO; use `npm run dev:producao` se for de propósito", sem imprimir a URL inteira nem a chave.
- **Exceção explícita:** a variável `ALVO_LOCAL=producao`, que só o `dev:producao` define. O `dev:producao` pede ao
  Alfredo que digite o ref, como o `deriva`, e mostra um aviso na saída a cada 5 minutos.
- O build da Vercel (fase de produção) **não** passa por essa trava. O ref da produção fica numa constante única,
  compartilhada com o `scripts/e2e-homolog.mjs`.

**Camada 3: comandos com alvo no nome.**
- `npm run dev:homolog`: o DEV-HOMOLOG, como está no card. KeePassXC em memória, porta 3100, as mesmas travas do TEST-4,
  `distDir` próprio e sem `.env.local`.
- `npm run dev:producao`: existe só se o Alfredo quiser. Pede a confirmação do ref e vale a exceção da camada 2.
- `npm run dev` comum: fica sujeito à trava da camada 2. Depois da camada 1, aponta para a homologação.

**Camada 4: `test:e2e` com alvo explícito (TEST-6):**
- `playwright.config.ts` com `reuseExistingServer: false`, para nunca testar um servidor de origem desconhecida;
- antes de subir, o config lê o alvo, igual à camada 2. Se for a produção, recusa, salvo com `E2E_ALVO=producao`. Nesse
  caso, apaga `E2E_ADMIN_EMAIL` e `E2E_ADMIN_SENHA` do ambiente e **pula** os testes que fazem login (`test.skip`, com o
  motivo), porque esses gravam no `auth`;
- **CI:** ou passa para a homologação, com variáveis próprias do GitHub, ou fica marcado como "produção, só leitura", sem
  segredo de admin. O Alfredo decide.

**Testes das travas** (no `npm test`, no estilo do `tests/e2e-homolog-travas.test.ts`, com valores falsos):
- o `next.config` com URL de produção recusa na fase de desenvolvimento e passa na fase de build;
- `ALVO_LOCAL=producao` sem o ref digitado recusa;
- o `playwright.config` recusa a produção sem `E2E_ALVO`, e com `E2E_ALVO=producao` apaga as variáveis de admin;
- a porta ocupada nunca é reaproveitada;
- nenhum valor aparece na saída.

**O que não muda:** nenhum teste existente é afrouxado ou apagado (regra 3). Os testes com login passam a ser
**pulados** com o motivo quando o alvo é a produção, e isso é avisado ao Alfredo no PR.

## 3a. Build e start apontados à produção (08/12)

| Comando | Quem roda | Contra a produção? | Trava |
|---|---|---|---|
| `next build` / `npm run build` na **Vercel** (Production) | a Vercel, no deploy da `main` | **sim, de propósito**: é o site no ar | nenhuma, e não pode ter (quebraria a publicação) |
| `npm run build` **local** | Alfredo ou Claude Code | só se o `.env.local` ainda apontar para a produção | **documentada, sem trava**: o build só **lê** o cardápio com a chave pública (pré-renderização), igual a qualquer visitante; não faz login nem escreve. O risco está em **servir** esse build, coberto pelo `prestart` |
| `npm run build` no **CI** | GitHub Actions | **não**: variáveis da homologação, conferidas pela etapa `conferir-alvo.mjs ci` antes | etapa do CI |
| `npm run start` | local ou CI | recusa a produção | **`prestart`** (`scripts/conferir-alvo.mjs start`): lê os três nomes do Supabase como o `next start` (arquivos `.env`, `.env.production`, `.env.local`, `.env.production.local` e o ambiente por cima). Produção só com `ALVO_LOCAL=producao` **e** `ALVO_LOCAL_REF` igual ao ref; saída 2 e nenhum valor impresso |
| `npx next start` direto | qualquer um | **não coberto** | documentado: pula o `prestart` do npm. Usar sempre `npm run start` |

- O `next.config.mjs` continua sem trava nas fases de build e de servidor de produção, porque elas também rodam na
  Vercel (e rodarão na hospedagem candidata, HOST-01). Pôr a trava ali exigiria detectar "estou na Vercel", e um erro
  nessa detecção derruba o deploy da produção.
- Teste: `tests/alvo-supabase.test.ts` (start com produção recusa, com o ref passa; `.env.production.local` vale no
  start e não no dev; o CI só aceita a homologação; o script sai com 2 sem mostrar valores).
- Conferido em 08/12 com o script de verdade: com a URL da produção no ambiente, o `npm run start` recusou
  ("RECUSADO … apontado para a PRODUÇÃO", saída 2); com a URL da homologação, a etapa do CI respondeu
  "Alvo do CI: homologação." (saída 0).

## 3b. Os 2 testes pulados (pergunta do Alfredo, 08/12)

**Quais são:** `tests/barril.test.ts` e `tests/bebidas.test.ts`, o caso "executar a v5 agora dá o mesmo arquivo". Eles
executam o código da v5 (o arquivo da referência) e conferem que os *fixtures* `tests/fixtures/barril-v5.json` e
`bebidas-v5.json` estão em dia. Os outros testes dos dois arquivos (os valores do app contra o *fixture*) rodam sempre.

**De onde vem o `SITE_ORIGEM`:** `scripts/site-origem.mjs` lê primeiro a variável de ambiente `SITE_ORIGEM` e, se não
houver, a linha `SITE_ORIGEM=` do `.env.local` do app. É o **caminho de uma pasta local** (a `SITE (2) INOVAÇÃO`, com a
`referencia/`), não um segredo e não tem relação com o Supabase.

**Quando rodam (medido em 08/12):**
- **na pasta principal do repositório** (que tem o `.env.local`): rodam e passam;
- **nesta branch (#90), numa cópia de trabalho sem `.env.local`:** foram pulados no primeiro relatório. Rodando de novo
  com a variável `SITE_ORIGEM` passada pelo ambiente (o valor não foi impresso): **364 testes, 364 passaram, 0 pulados**;
- **depois que o Alfredo tirar a produção do `.env.local` (camada 1):** continuam rodando, **desde que a linha
  `SITE_ORIGEM=` fique**. Ela não é variável de produção;
- **no CI: NÃO rodam, nunca.** A referência não está no repositório, e não pode estar: o ADR-040 proíbe copiar o HTML da
  referência para cá, e a regra 6 a mantém fora do app.

**Lacuna registrada (teste pulado para sempre não conta):** no CI, ninguém confere que os *fixtures* batem com a v5. O
risco real é pequeno, porque a v5 só muda pelo PODE ATUALIZAR, mas é uma lacuna. Proposta para fechar sem copiar a
referência (cada item por card, nada implementado aqui):
1. **Conferência local obrigatória:** um `npm run test:completo` que roda o `npm test` e **falha se houver qualquer teste
   pulado** (lê o resumo `skipped`). Ele entra na lista da regra 4 antes de marcar tarefa como feita e no fluxo do PODE
   ATUALIZAR (que já roda `npm run referencia`).
2. **Amarrar o fixture à referência:** gravar no *fixture* o SHA-256 da referência que o gerou. O CI confere que esse
   SHA-256 é igual ao registrado no `CHANGELOG.md` da `referencia` (que está no CLAUDE.md e no ADR-040). Assim, trocar a
   régua sem regerar os *fixtures* reprova no CI, mesmo sem o arquivo lá.
3. Até isso entrar, a saída do `npm test` mostrada ao Alfredo diz "0 pulados" ou explica cada pulado.

**08/12 (noite):** os itens 1 e 2 viraram os cards **TEST-9** e **TEST-10** (KANBAN), sem implementação.

## 3c. Limite da garantia do CI e `npm run dev` sem Supabase (08/12, noite)

- **CI:** a etapa "Conferir o alvo" **garante URL de homologação; a chave só é aceita pelo projeto da URL**. Ela confere o
  ref do host da `HOMOLOG_SUPABASE_URL`. A chave pública **não** é vinculada ao projeto pelo código (decisão do Alfredo:
  sem código novo para isso): o Supabase só aceita a chave do projeto da URL, então uma chave errada falha nas chamadas,
  não nessa etapa. O mesmo texto está no `README.md`, no comentário da etapa no `ci.yml` e na mensagem de recusa.
- **`npm run dev` com o `.env.local` sem `NEXT_PUBLIC_` (medido em 08/12, só pelos nomes):** o `.env.local` da pasta
  principal **não tem** nenhuma variável `NEXT_PUBLIC_*` nem `SUPABASE_*` de produção (conferido pelos nomes, sem ler
  valores). Nesse caso o `npm run dev` **não falha**: o alvo é `sem_url`, e o app sobe com o `cardapio.json`, sem banco.
  Isso é de propósito (teste `conferirAlvoDev({}) = 'sem_url'`): o `npm run test:e2e` local sobe o `npm run dev` assim.
  O que entrou: um **aviso claro** no terminal, *"Sem NEXT_PUBLIC_SUPABASE_URL: o app local usa o cardápio salvo
  (cardapio.json), sem banco. Para falar com a homologação, use `npm run dev:homolog`."*, conferido subindo o `next dev`
  (o aviso aparece duas vezes, porque o Next lê a configuração duas vezes) e coberto por teste.
  **Decidido pelo Alfredo em 09/12:** o `npm run dev` **não** falha sem as variáveis do Supabase; o aviso continua
  apontando para o `npm run dev:homolog`.

## 4. TEST-7: o mínimo para o login distinguir o motivo do erro, só no log do servidor

**Hoje** (`src/app/admin/acoes.ts`): qualquer erro do `signInWithPassword`, exceto o 429, vira "E-mail ou senha
incorretos." na tela, e **nada** vai para o log. Também, se as variáveis faltarem, o `criarClienteServidor()` lança
erro, e a ação quebra com a página de erro do Next.

**Mudança mínima (uma função pura e uma linha de log; a tela não muda):**

```ts
// src/lib/admin/motivoLogin.ts (novo)
import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';
export type MotivoLogin = 'credencial' | 'limite' | 'chave' | 'rede' | 'servidor' | 'configuracao' | 'desconhecido';
export function motivoLogin(erro: unknown): MotivoLogin {
  if (isAuthRetryableFetchError(erro)) return 'rede';           // fetch falhou, DNS, timeout, 502/503/504
  if (isAuthApiError(erro)) {
    if (erro.status === 429) return 'limite';
    if (erro.code === 'invalid_credentials') return 'credencial'; // 400 do próprio Auth
    if (erro.status === 401 || erro.status === 403) return 'chave'; // gateway: chave inválida ou de outro projeto
    if (erro.status >= 500) return 'servidor';
  }
  return 'desconhecido';
}
```

Em `entrar()`:
- **criação do cliente:** envolver o `criarClienteServidor()` num `try/catch`. Se der erro, o motivo é `configuracao`;
- **no erro do login**, uma única linha de log:
  ```ts
  console.warn(JSON.stringify({ evento: 'admin_login_falhou', motivo, status: erro?.status ?? null,
    code: erro?.code ?? null, projeto: refDoProjeto() }));
  ```
  O `refDoProjeto()` devolve só o subdomínio da `NEXT_PUBLIC_SUPABASE_URL`, que é público, ou `"sem_url"`. **Isso
  responde ao D5 pelos logs da própria hospedagem**, sem ler os logs da produção: a linha diz para qual projeto a prévia
  mandou o login;
- **o que nunca vai para o log:** e-mail, senha, chave, cookie, IP, a mensagem crua do erro (pode conter dados) e a
  pilha;
- **a tela continua igual:** "E-mail ou senha incorretos." para `credencial`, e a mensagem de hoje para `limite`. Para
  os outros motivos, a proposta mínima é manter a mensagem de hoje. Uma mensagem melhor, como "Não foi possível entrar
  agora", é texto novo de tela e fica para um card próprio, se o Alfredo quiser.

**Testes (escritos antes; `npm test`):**
- unitários do `motivoLogin`, com erros falsos do `auth-js`:
  - 400 `invalid_credentials` → `credencial`;
  - 429 → `limite`;
  - 401 `Invalid API key` → `chave`;
  - `AuthRetryableFetchError` → `rede`;
  - 500 → `servidor`;
  - um `Error` comum → `desconhecido`;
- unitário da ação com um cliente falso: a linha de log tem só as chaves `evento`, `motivo`, `status`, `code` e
  `projeto`, e **não contém** o e-mail nem a senha usados no teste (procura textual na saída capturada);
- variáveis ausentes → `configuracao`, sem quebrar a página.

**Onde ler o log:** nos logs de função da hospedagem (Vercel: *Logs* do deploy, guardados por **1 hora** no Hobby), ou
no terminal do servidor local.

**O resto do TEST-7 continua no card:** o teste "senha errada" exigir a prova de que o erro veio do Auth
(`data-motivo`). É outra fatia, e alterar o teste exige avisar (regra 3).

## 5. `criar-admin-homolog`: script auditado em vez de recriar o admin à mão (só desenho)

**Quando vale:** se o Alfredo confirmar que o "dono entra" [celular] falhou porque a senha da nota do KeePassXC não é a do
usuário recriado às 15:55. O desenho já fica pronto; nada foi implementado.

**O problema de recriar à mão:** são três lugares que precisam bater, e cada um é mexido separadamente: o usuário no
Auth, a linha em `public.admins` (e, depois do ADM-BAIRROS, o vínculo `dono` em `catalogo.membros_loja`) e a senha
guardada no KeePassXC. Apagar e recriar o usuário ainda **troca o id**, e toda linha que apontava para o id antigo
passa a apontar para o nada.

**Desenho (`npm run admin:homolog`, `scripts/homolog/criar-admin.mjs`):**
1. **Alvo:** só a homologação. As mesmas travas do `test:e2e:homolog` (ref fixo, recusa se o ref da produção aparecer
   em qualquer valor, chave conferida em `/auth/v1/settings`).
2. **Credencial administrativa:** a chave secreta da homologação vem de uma entrada **própria** do KeePassXC (por exemplo,
   "Supabase Homologação — admin"), lida em memória. Nunca vai para o `.env.local`, para arquivo ou para a saída, e nunca
   é a mesma entrada que o E2E lê.
3. **A senha nasce no KeePassXC, não no script:** `keepassxc-cli edit --generate` troca a senha da entrada do admin do
   E2E, e o script a lê de volta em memória. O KeePassXC é a fonte única. Para isso, o E2E passa a ler `E2E_ADMIN_SENHA`
   do campo **Password** dessa entrada, em vez das Notes; é uma mudança no `scripts/e2e-homolog.mjs`, com teste.
4. **Sem apagar usuário:** procura o e-mail na API de admin do Auth. Se o usuário existe, **atualiza a senha** (o id
   continua o mesmo). Se não existe, cria com `email_confirm: true`.
5. **Vínculos:** confere `public.admins` (e `membros_loja`, quando existir) pelo id. Se faltar, insere. Nunca apaga nem
   muda o papel de outro usuário.
6. **Login de prova:** um login de verdade (`POST /auth/v1/token`, chave pública) com a senha lida do KeePassXC. Só aqui o
   script diz "ok". Isto prova que a nota e o usuário batem **antes** de rodar o E2E.
7. **Relatório auditado** em `pedidos/homolog/` (fora do git): data e hora, ref, id do usuário (8 primeiros caracteres),
   e-mail mascarado (`a***@d***`), ações feitas (`senha_trocada`, `admins_inserido`, …), resultado do login de prova e o
   SHA-256 do relatório. **Nunca** e-mail inteiro, senha ou chave.
8. **Ensaio por padrão:** sem `--aplicar`, só mostra o que faria. Com `--aplicar`, pede que se digite o ref da homologação.

**Quem roda:** o Alfredo, porque precisa da senha mestra do KeePassXC. O Claude Code escreve, testa e revisa.

**Testes (no estilo do `tests/e2e-homolog-travas.test.ts`):** `keepassxc-cli` falso, API do Auth e PostgREST falsos
(nada sai para a rede) e uma recusa para cada trava:
- usuário existente → atualiza a senha, nunca apaga;
- login de prova falhou → sai com erro e o relatório diz `login_prova=falhou`;
- nenhum valor falso aparece na saída nem no relatório.

**Antes de implementar:** OK do Alfredo (o script grava no Auth e no banco da homologação, ADR-064) e a entrada nova no
KeePassXC criada por ele.

