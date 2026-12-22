/* Checkout PR A — segurança estática: o código de pagamento é só do servidor, não lê variável de ambiente por conta
   própria (a credencial chega por parâmetro) e o .env.example só tem marcadores, sem URL nem ref de projeto.
   Rodar: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

test('pagamento: nenhum componente cliente importa src/lib/payments', () => {
  const clientes = arquivos('src').filter((f) => /^\s*['"]use client['"]/m.test(readFileSync(f, 'utf8')));
  assert.ok(clientes.length > 0, 'achou componentes cliente para conferir');
  for (const f of clientes) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /lib\/payments/, `${f} importa código de pagamento`);
  }
});

test('pagamento: os módulos não leem process.env nem NEXT_PUBLIC_*, e não registram em console', () => {
  for (const f of arquivos(join('src', 'lib', 'payments'))) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /process\.env/, `${f} lê process.env`);
    assert.doesNotMatch(s, /NEXT_PUBLIC_/, `${f} cita NEXT_PUBLIC_`);
    assert.doesNotMatch(s, /console\./, `${f} escreve no console`);
  }
});

test('.env.example: só marcadores, sem URL e sem ref de projeto; chaves de pagamento sem NEXT_PUBLIC_', () => {
  const s = readFileSync('.env.example', 'utf8');
  assert.doesNotMatch(s, /https?:\/\/[^\s<]/i, 'tem URL');
  assert.doesNotMatch(s, /\b[a-z]{20}\b/, 'tem algo com cara de ref de projeto (20 letras minúsculas)');
  for (const linha of s.split(/\r?\n/)) {
    if (/^\s*#/.test(linha) || !linha.includes('=')) continue;
    const [nome, ...resto] = linha.split('=');
    const valor = resto.join('=').trim();
    assert.ok(valor === '' || valor === 'false', `${nome.trim()} com valor preenchido`);
    if (/MERCADO_PAGO|SERVICE_ROLE|SECRET|TOKEN/.test(nome)) assert.doesNotMatch(nome, /NEXT_PUBLIC_/, `${nome} exposto ao navegador`);
  }
});
