# Alvo do app local, E2E e login do painel: variáveis, DEV-HOMOLOG, TEST-6 e TEST-7 (só desenho)

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi implementado, nenhum teste mudou e
> nada mudou no Supabase nem na Vercel. **Motivo:** em 07/12, o Alfredo abriu o app local (`npm run dev`, na porta 3100)
> para testar o login da homologação. Como o `.env.local` aponta para a **produção**, ele só conseguiu entrar com a
> credencial da produção e ficou logado como admin da produção (sem editar nada). Este é exatamente o risco dos cards
> TEST-6 e DEV-HOMOLOG.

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
- **CI (`.github/workflows/ci.yml`):** `vars.NEXT_PUBLIC_SUPABASE_URL` e `vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, que
  são variáveis do repositório no GitHub e hoje apontam para a produção (TEST-1 e TEST-6);
- **E2E da homologação:** `E2E_HOMOLOG_KDBX`, `E2E_HOMOLOG_ENTRADA` e `E2E_HOMOLOG_CLI`. As variáveis de verdade vêm
  das Notes do KeePassXC (lista fechada no `scripts/e2e-homolog.mjs`);
- **Testes:** `E2E_ADMIN_EMAIL` e `E2E_ADMIN_SENHA` (`tests/e2e/admin-dono.spec.ts`);
- **`next.config.mjs`:** `E2E_HOMOLOG_TRAVADO`, que só troca a pasta do build.

## 2. Existe hoje um jeito seguro de abrir o app local apontado para a homologação?

**Não.** O `dev:homolog` **não existe** no `package.json`: o card DEV-HOMOLOG ficou só no desenho. Hoje o quadro é este:
- `npm run dev` lê o `.env.local`, que é a **produção**;
- `npm run test:e2e` sobe o `npm run dev` (produção) na porta 3000, ou **reaproveita** qualquer servidor que já esteja
  nela (`reuseExistingServer: true`);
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
