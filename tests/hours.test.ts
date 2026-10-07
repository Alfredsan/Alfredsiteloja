import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { horaLoja, toMin, hhmm, statusLoja, NOMES_DIA } from '@/lib/hours';
import type { Loja } from '@/types/cardapio';

describe('hours.ts', () => {
  describe('NOMES_DIA', () => {
    it('contains all 7 days in Portuguese', () => {
      assert.equal(NOMES_DIA.length, 7);
      assert.equal(NOMES_DIA[0], 'domingo');
      assert.equal(NOMES_DIA[1], 'segunda');
      assert.equal(NOMES_DIA[6], 'sábado');
    });
  });

  describe('toMin', () => {
    it('converts HH:MM format to minutes', () => {
      assert.equal(toMin('10:30'), 630); // 10*60 + 30
    });

    it('handles single-digit hour', () => {
      assert.equal(toMin('9:45'), 585); // 9*60 + 45
    });

    it('converts midnight', () => {
      assert.equal(toMin('00:00'), 0);
    });

    it('converts 23:59', () => {
      assert.equal(toMin('23:59'), 1439);
    });

    it('handles missing minutes', () => {
      assert.equal(toMin('14'), 840); // 14*60
    });

    it('handles malformed input gracefully', () => {
      assert.equal(toMin('abc'), 0);
    });
  });

  describe('hhmm', () => {
    it('removes :00 and replaces with h', () => {
      assert.equal(hhmm('14:00'), '14h');
    });

    it('keeps time with minutes unchanged', () => {
      assert.equal(hhmm('14:30'), '14h30');
    });

    it('replaces colon with h for non-zero minutes', () => {
      assert.equal(hhmm('10:45'), '10h45');
    });

    it('handles single digit hour', () => {
      assert.equal(hhmm('9:00'), '9h');
    });
  });

  describe('horaLoja', () => {
    it('returns day of week and minute of day', () => {
      // Monday 2025-01-06, 14:30 in São Paulo
      const result = horaLoja(
        'America/Sao_Paulo',
        new Date('2025-01-06T17:30:00Z') // 14:30 in São Paulo
      );
      assert.equal(result.dia, 1); // Monday
      assert.equal(result.min, 870); // 14:30
    });

    it('handles Sunday correctly', () => {
      // Sunday 2025-01-05, midnight in São Paulo
      const result = horaLoja(
        'America/Sao_Paulo',
        new Date('2025-01-05T03:00:00Z') // 00:00 in São Paulo
      );
      assert.equal(result.dia, 0); // Sunday
      assert.equal(result.min, 0);
    });

    it('defaults to America/Sao_Paulo timezone', () => {
      const result = horaLoja(
        undefined,
        new Date('2025-01-06T17:30:00Z')
      );
      assert(result.dia !== undefined);
      assert(result.min !== undefined);
    });
  });

  describe('statusLoja', () => {
    it('returns aberta=true when store is open', () => {
      const cfg: Partial<Loja> = {
        semana: {
          1: [['10:00', '22:00']], // Monday 10-22
        },
        fuso: 'America/Sao_Paulo',
      };
      // Monday 2025-01-06, 14:30 in São Paulo
      const result = statusLoja(cfg as Loja, new Date('2025-01-06T17:30:00Z'));
      assert.equal(result.aberta, true);
      assert(result.texto.includes('Aberta'));
    });

    it('returns aberta=false when store is closed', () => {
      const cfg: Partial<Loja> = {
        semana: {
          1: [['10:00', '22:00']], // Monday 10-22
        },
        fuso: 'America/Sao_Paulo',
      };
      // Monday 2025-01-06, 08:00 in São Paulo (before opening)
      const result = statusLoja(cfg as Loja, new Date('2025-01-06T11:00:00Z'));
      assert.equal(result.aberta, false);
      assert(result.texto.includes('Abre'));
    });

    it('handles overnight hours (closes after midnight)', () => {
      const cfg: Partial<Loja> = {
        semana: {
          5: [['18:00', '02:00']], // Friday 18:00 to Saturday 02:00
        },
        fuso: 'America/Sao_Paulo',
      };
      // Saturday 2025-01-04, 01:00 in São Paulo (within Friday's overnight range)
      const result = statusLoja(cfg as Loja, new Date('2025-01-04T04:00:00Z'));
      assert.equal(result.aberta, true);
    });

    it('handles null config gracefully', () => {
      const result = statusLoja(null);
      assert.equal(result.aberta, false);
    });

    it('handles undefined config gracefully', () => {
      const result = statusLoja(undefined);
      assert.equal(result.aberta, false);
    });

    it('suggests next opening time when closed', () => {
      const cfg: Partial<Loja> = {
        semana: {
          1: [['10:00', '22:00']], // Monday 10-22
        },
        fuso: 'America/Sao_Paulo',
      };
      // Monday 2025-01-06, 08:00 in São Paulo
      const result = statusLoja(cfg as Loja, new Date('2025-01-06T11:00:00Z'));
      assert(result.texto.includes('Abre'));
      assert(result.texto.includes('10h'));
    });

    it('handles multiple time ranges on same day', () => {
      const cfg: Partial<Loja> = {
        semana: {
          1: [['11:00', '15:00'], ['18:00', '23:00']], // Monday: lunch and dinner
        },
        fuso: 'America/Sao_Paulo',
      };
      // Monday 2025-01-06, 19:30 in São Paulo (in dinner range 18:00-23:00)
      // 19:30 São Paulo = 22:30 UTC (São Paulo is UTC-3)
      const result = statusLoja(cfg as Loja, new Date('2025-01-06T22:30:00Z'));
      assert.equal(result.aberta, true); // Should be in dinner range
    });
  });
});
