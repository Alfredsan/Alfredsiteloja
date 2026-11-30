/* Gaveta do carrinho (005a-1): pedido mínimo, arrastar para remover e lixeira.
   Rodar: npm run test:e2e -- gaveta */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal, montarDoZero } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });

/* Linhas do carrinho: os itens de lista que têm o botão "Remover <produto>". */
const linhasDoCarrinho = (gaveta: Locator) =>
  gaveta.getByRole('listitem').filter({ has: gaveta.page().getByRole('button', { name: /^Remover/ }) });

/* Ponto de agarrar: na altura do título do produto (o primeiro <p> da linha), a 40 px da borda
   direita (sobre o preço), longe do Stepper e da lixeira, que ficam na linha de baixo. Assim os
   arrastes de -40 e -220 px soltam dentro da tela. O ponto antigo (16 px da borda direita, meia
   altura) ficava rente ao círculo do botão "Remover" desde a T3; como o conteúdo da linha anda
   0,7 × dx sob o mouse (dragElastic), na soltura o botão ficava sob o ponteiro e às vezes recebia
   o clique, removendo o item no arraste curto. */
async function pontoDeAgarrar(linha: Locator) {
  const box = (await linha.boundingBox())!;
  const t = (await linha.locator('p').first().boundingBox())!;
  return { x: box.x + box.width - 40, y: t.y + t.height / 2 };
}
/* O elemento sob (x, y) está dentro de um botão? */
const dentroDeBotao = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => {
    const el = document.elementFromPoint(px, py);
    return el ? el.closest('button') !== null : false;
  }, [x, y] as const);

/* Arrasta a linha no eixo horizontal, agarrando pelo título.
   Espera a gaveta terminar de entrar (animação do x): medida no meio da animação,
   a linha ainda está fora da tela, o mouse não pega nela e o arraste não começa.
   Espera também a linha parar (a entrada dela é uma mola em y e escala): a caixa precisa
   ficar igual em três leituras seguidas. Prova que a partida (antes do arraste) e a soltura
   (medida com o mouse já no fim do arraste, logo antes de soltar) não estão dentro de um botão. */
async function arrastar(page: Page, gaveta: Locator, linha: Locator, dx: number) {
  const largura = page.viewportSize()!.width;
  await expect.poll(async () => {
    const g = await gaveta.boundingBox();
    return g ? Math.round(g.x + g.width) : -1;
  }).toBe(largura);
  const leituras: string[] = [];
  await expect.poll(async () => {
    const b = await linha.boundingBox();
    leituras.push(b ? [b.x, b.y, b.width, b.height].map((v) => v.toFixed(1)).join(',') : '');
    const ult = leituras.slice(-3);
    return ult.length === 3 && ult[0] !== '' && ult.every((v) => v === ult[0]);
  }, { intervals: [50] }).toBe(true);
  const { x, y } = await pontoDeAgarrar(linha);
  expect(await dentroDeBotao(page, x, y), 'partida do arraste dentro de um botão').toBe(false);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 12 });
  expect(await dentroDeBotao(page, x + dx, y), 'soltura do arraste dentro de um botão').toBe(false);
  await page.mouse.up();
}

/* O botão de avançar (005a-2a) diz "Faltam R$ X" abaixo do mínimo e "Continuar" acima.
   Bloqueado, ele usa aria-disabled (para poder vibrar no toque): o clique chega ao onClick,
   então o teste clica de verdade ({ force: true }) e prova que a gaveta não sai de Itens. */
const botaoAvancar = (gaveta: Locator) => gaveta.getByRole('button', { name: /^(Continuar|Faltam R\$)/ });
const etapa = (gaveta: Locator, nome: 'Itens' | 'Entrega') =>
  gaveta.getByRole('button', { name: new RegExp(`^\\d\\. ${nome}`) });

test('abaixo de R$ 15,00 o botão fica bloqueado e clicar não avança', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');   // R$ 7,00
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const avancar = botaoAvancar(gaveta);
  await expect(avancar).toHaveText(/^Faltam R\$\s8,00/);
  await expect(avancar).toHaveAttribute('aria-disabled', 'true');
  await expect(gaveta.getByText(/para o pedido mínimo/)).toBeVisible();
  await avancar.click({ force: true });
  await expect(etapa(gaveta, 'Itens')).toHaveAttribute('aria-current', 'step');
  await expect(gaveta.getByRole('button', { name: 'Diminuir quantidade' })).toBeVisible();
});

test('a partir de R$ 15,00 o botão Continuar libera e avança para Entrega', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 1,5 L');     // R$ 13,00 cada, 2 = R$ 26,00
  await montarNoModal(page, [], 2);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const avancar = botaoAvancar(gaveta);
  await expect(avancar).toHaveText(/^Continuar/);
  await expect(avancar).toHaveAttribute('aria-disabled', 'false');
  await avancar.click();
  await expect(etapa(gaveta, 'Entrega')).toHaveAttribute('aria-current', 'step');
});

/* O "−" só existe na etapa de itens, e a tela não deixa chegar ao pagamento abaixo do mínimo;
   por isso o bloqueio é conferido onde o carrinho muda de valor. */
test('diminuir abaixo do mínimo bloqueia o avanço e aumentar de novo libera', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 1,5 L');
  await montarNoModal(page, [], 2);                     // R$ 26,00
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const avancar = botaoAvancar(gaveta);
  await expect(avancar).toHaveAttribute('aria-disabled', 'false');
  await gaveta.getByRole('button', { name: 'Diminuir quantidade' }).click();   // R$ 13,00
  await expect(avancar).toHaveText(/^Faltam R\$\s2,00/);
  await expect(avancar).toHaveAttribute('aria-disabled', 'true');
  await avancar.click({ force: true });
  await expect(etapa(gaveta, 'Itens')).toHaveAttribute('aria-current', 'step');
  await gaveta.getByRole('button', { name: 'Aumentar quantidade' }).click();   // R$ 26,00
  await expect(avancar).toHaveAttribute('aria-disabled', 'false');
  await avancar.click();
  await expect(etapa(gaveta, 'Entrega')).toHaveAttribute('aria-current', 'step');
});

test('arrastar a linha além do limiar remove o item', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await abrirCard(page, 'bebidas', 'Coca-Cola 1,5 L');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const linhas = linhasDoCarrinho(gaveta);
  await expect(linhas).toHaveCount(2);
  await arrastar(page, gaveta, linhas.first(), -220);
  await expect(linhas).toHaveCount(1);
});

test('arrastar pouco mantém o item no carrinho', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const linhas = linhasDoCarrinho(gaveta);
  await expect(linhas).toHaveCount(1);
  await arrastar(page, gaveta, linhas.first(), -40);
  await expect(linhas).toHaveCount(1);
});

test('a lixeira (Remover) continua removendo o item', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await gaveta.getByRole('button', { name: 'Remover Coca-Cola 350 ml', exact: true }).click();   // o nome diz qual item sai
  await expect(gaveta.getByText('Carrinho vazio')).toBeVisible();
});

/* Classes da referência v5 no CSS do app (005a-2a): o brilho corre no botão de avançar liberado
   e para no movimento reduzido; o anel dos cards de bebida existe (borda que acende no hover). */
const estiloDepois = (alvo: Locator, prop: 'animationName' | 'boxShadow' | 'content') =>
  alvo.evaluate((el, p) => getComputedStyle(el, '::after')[p], prop);

test('brilho-botao corre no botão liberado e o anel existe nos cards de bebida', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 1,5 L');
  await montarNoModal(page, [], 2);                     // R$ 26,00: libera o avanço
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const avancar = botaoAvancar(gaveta);
  await expect(avancar).toHaveAttribute('aria-disabled', 'false');
  expect(await estiloDepois(avancar, 'animationName')).toBe('brilho-passa');
  const bebida = gaveta.getByRole('button', { name: /^Adicionar .+ por R\$/ }).first();
  expect(await estiloDepois(bebida, 'content')).toBe('""');
  expect(await estiloDepois(bebida, 'boxShadow')).toMatch(/inset/);
});

test('no movimento reduzido o brilho do botão fica parado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 1,5 L');
  await montarNoModal(page, [], 2);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const avancar = botaoAvancar(gavetaDoPedido(page));
  await expect(avancar).toHaveAttribute('aria-disabled', 'false');
  expect(await estiloDepois(avancar, 'content')).toBe('""');          // o reflexo existe…
  expect(await estiloDepois(avancar, 'animationName')).toBe('none');  // …mas não anda
});
