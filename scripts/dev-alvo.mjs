/* DEV-HOMOLOG / TEST-6 (#90), camada 3: app local com o alvo no nome do comando.

   npm run dev:homolog   → homologação, porta 3100. Lê as variáveis das Notes da entrada do KeePassXC (em memória, as
                           mesmas travas do `test:e2e:homolog`), anula as chaves do .env.local, não passa o login do
                           admin ao servidor e compila em .next-dev-homolog. A senha mestra é pedida no terminal.
   npm run dev:producao  → produção, porta 3000, com as variáveis do .env.local (ou do terminal). Pede que se digite o ref
                           da produção; a trava do next.config.mjs (camada 2) confere que o alvo é mesmo a produção.
                           Avisa a cada 5 minutos que o app local está na PRODUÇÃO.

   Nenhum valor de variável é impresso. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { PROD_REF, RecusaAlvo } from './alvo-supabase.mjs';
import { conferirChaveViva, conferirNotas, lerKeePass, lerNotas, montarAmbiente, portaLivre, Recusa } from './e2e-homolog.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(RAIZ, 'node_modules', 'next', 'dist', 'bin', 'next');

function subir(porta, env) {
  return spawn(process.execPath, [NEXT, 'dev', '-p', String(porta)], { cwd: RAIZ, env, stdio: 'inherit', shell: false });
}

async function homolog() {
  const { E2E_ADMIN_EMAIL, E2E_ADMIN_SENHA, ...vars } = conferirNotas(lerNotas(lerKeePass()));   // o servidor não precisa do login
  const { env, anuladas } = montarAmbiente(process.env, vars);
  delete env.E2E_HOMOLOG_TRAVADO;   // não é o E2E: compila em .next-dev-homolog (next.config.mjs)
  env.ALVO_LOCAL = 'homolog';       // a camada 2 confere que as variáveis apontam mesmo para a homologação
  if (!(await portaLivre(3100))) throw new Recusa('a porta 3100 está ocupada (feche o servidor que está nela)');
  await conferirChaveViva(vars.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  console.log('Travas ok: homologação, chave pública aceita (/auth/v1/settings 200), porta 3100 livre.');
  console.log(`Chaves do .env.local anuladas para o servidor: ${anuladas.join(', ') || '(nenhuma)'}`);
  console.log('App local na HOMOLOGAÇÃO: http://localhost:3100');
  const filho = subir(3100, env);
  filho.on('close', (codigo) => { process.exitCode = codigo ?? 1; });
}

async function producao() {
  if (!process.stdin.isTTY) throw new Recusa('dev:producao precisa de um terminal (a confirmação do ref é digitada)');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const digitado = (await rl.question('App local contra a PRODUÇÃO. Para confirmar, digite o ref do projeto da produção: ')).trim();
  rl.close();
  if (digitado !== PROD_REF) throw new Recusa('o ref digitado não é o da produção');
  if (!(await portaLivre(3000))) throw new Recusa('a porta 3000 está ocupada (feche o servidor que está nela)');
  const aviso = () => console.warn('\n*** AVISO: o app local está na PRODUÇÃO (dev:producao). Tudo o que gravar vale de verdade. ***\n');
  aviso();
  const relogio = setInterval(aviso, 5 * 60 * 1000);
  const filho = subir(3000, { ...process.env, ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: digitado });
  filho.on('close', (codigo) => { clearInterval(relogio); process.exitCode = codigo ?? 1; });
}

const modo = process.argv[2];
const acao = { homolog, producao }[modo];
if (!acao) {
  console.error('Uso: node scripts/dev-alvo.mjs homolog|producao (ou npm run dev:homolog / npm run dev:producao)');
  process.exitCode = 2;
} else {
  acao().catch((e) => {
    if (e instanceof Recusa || e instanceof RecusaAlvo) { console.error(`RECUSADO: ${e.message}. Nada foi iniciado.`); process.exitCode = 2; }
    else { console.error(`Erro inesperado (${e?.name ?? 'erro'}); nada foi iniciado.`); process.exitCode = 1; }
  });
}
