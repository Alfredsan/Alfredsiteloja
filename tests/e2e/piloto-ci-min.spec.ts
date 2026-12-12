/* Piloto do CI-MIN (12/12): falha SINTÉTICA para provar a sanitização e o upload do artefato. Os canários são inventados:
   telefone com DDD 00, e-mail em domínio reservado .invalid e uma ref falsa de 20 letras. Nunca entra na main. */
import { test, expect } from '@playwright/test';

test('piloto CI-MIN: falha sintética com canários', async () => {
  const canarios = 'tel (00) 90000-0000 · e-mail canario.piloto@exemplo.invalid · https://qwertyuiopasdfghjklz.supabase.co/rest/v1'
    + (process.env.PILOTO_CANARIO_FIXO ? ` · ${process.env.PILOTO_CANARIO_FIXO}` : '');
  expect(canarios, `falha sintética do piloto: ${canarios}`).toBe('valor que nunca bate');
});
