import { ledgerEntrySchema, shopCategorySchema, type LedgerEntry } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { achievementList } from './achievements.ts';
import { learningConfig } from './config.ts';
import { buy, feed, fluiState, stageFor, wear } from './flui.ts';
import { recordStudy, totals, type StudyContext } from './progress.ts';
import { shopCatalog } from './shop.ts';

const context: StudyContext = { timeZone: 'UTC', units: [], items: shopCatalog };
const at = '2026-03-01T12:00:00Z';
const later = '2026-03-02T12:00:00Z';

/** Livro com `n` lições novas: 20 XP e 10 sementes cada. */
function studied(n: number): LedgerEntry[] {
  let ledger: LedgerEntry[] = [];
  for (let i = 0; i < n; i++) {
    const result = recordStudy(
      ledger,
      { eventId: `l${i}`, kind: 'lesson', course: 'en', lessonId: `x${i}`, occurredAt: at },
      context,
    );
    if (result.ok) ledger = result.ledger;
  }
  return ledger;
}
const command = (eventId: string, itemId: string, occurredAt = at) => ({
  eventId,
  itemId,
  occurredAt,
});
function ok<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  expect(result).toMatchObject({ ok: true });
  return result as Extract<T, { ok: true }>;
}

describe('fases', () => {
  it.each([
    [0, 'ovo'],
    [19, 'ovo'],
    [20, 'filhote'],
    [299, 'filhote'],
    [300, 'jovem'],
    [899, 'jovem'],
    [900, 'adulto'],
    [1999, 'adulto'],
    [2000, 'guardiao'],
  ])('%i XP é %s', (xp, stage) => {
    expect(stageFor(xp, true)).toBe(stage);
  });

  it('só nasce na primeira lição', () => {
    expect(stageFor(20, false)).toBe('ovo');
    expect(fluiState([]).stage).toBe('ovo');
    expect(fluiState(studied(1)).stage).toBe('filhote');
  });

  it('fase alcançada não regride se os limites subirem', () => {
    const ledger = studied(15);
    const harder = {
      ...learningConfig,
      stages: { ...learningConfig.stages, filhote: 500, jovem: 1000 },
    };
    expect(fluiState(ledger, harder).stage).toBe('jovem');
  });
});

describe('catálogo', () => {
  it('tem 24 itens, 4 por categoria, com ids únicos e referências válidas', () => {
    expect(shopCatalog).toHaveLength(24);
    expect(new Set(shopCatalog.map((i) => i.id)).size).toBe(24);
    for (const category of shopCategorySchema.options) {
      expect(shopCatalog.filter((i) => i.category === category)).toHaveLength(4);
    }
    const achievements = new Set(achievementList([]).map((a) => a.id));
    const milestones = new Set<string>(learningConfig.milestones.map((m) => m.id));
    for (const item of shopCatalog) {
      if (item.achievementId) expect(achievements).toContain(item.achievementId);
      if (item.unlock?.type === 'milestone') expect(milestones).toContain(item.unlock.milestoneId);
    }
    expect(new Set(shopCatalog.map((i) => i.course))).toContain('en');
    expect(new Set(shopCatalog.map((i) => i.course))).toContain('es-CO');
  });
});

describe('loja', () => {
  it('compra com o saldo exato e nunca fica negativo', () => {
    // 1 lição = 10 sementes = preço de um lanche.
    const bought = ok(buy(studied(1), command('c1', 'mirtilos')));
    expect(totals(bought.ledger).seeds).toBe(0);
    expect(buy(bought.ledger, command('c2', 'mirtilos'))).toEqual({ ok: false, reason: 'balance' });
    expect(buy([], command('c3', 'mirtilos'))).toMatchObject({ ok: false });
    expect(totals(bought.ledger).xp).toBe(20);
    bought.ledger.forEach((entry) => ledgerEntrySchema.parse(entry));
  });

  it('o mesmo pedido repetido não cobra de novo', () => {
    const first = ok(buy(studied(5), command('c1', 'mirtilos')));
    const again = ok(buy(first.ledger, command('c1', 'mirtilos')));
    expect(again).toMatchObject({ duplicate: true });
    expect(again.ledger).toEqual(first.ledger);
  });

  it('id de um estudo não serve como pedido de compra', () => {
    expect(buy(studied(5), command('l0', 'mirtilos'))).toEqual({ ok: false, reason: 'conflict' });
  });

  it('o que se veste se compra uma vez; comida, várias', () => {
    const hat = ok(buy(studied(10), command('c1', 'bone-caminhada')));
    expect(buy(hat.ledger, command('c2', 'bone-caminhada'))).toEqual({
      ok: false,
      reason: 'already-owned',
    });
    const food = ok(
      buy(ok(buy(studied(2), command('f1', 'mirtilos'))).ledger, command('f2', 'mirtilos')),
    );
    expect(fluiState(food.ledger).food).toEqual({ mirtilos: 2 });
  });

  it('valida item, venda, fase e conquista', () => {
    expect(buy(studied(1), command('c', 'nada'))).toEqual({ ok: false, reason: 'unknown-item' });
    expect(buy(studied(90), command('c', 'oculos-leitura'))).toEqual({
      ok: false,
      reason: 'not-for-sale',
    });
    expect(buy(studied(14), command('c', 'gravata-borboleta'))).toEqual({
      ok: false,
      reason: 'stage',
    });
    ok(buy(studied(15), command('c', 'gravata-borboleta')));
    expect(buy(studied(4), command('c', 'gorro-la'))).toEqual({ ok: false, reason: 'achievement' });
    ok(buy(studied(10), command('c', 'gorro-la')));
  });

  it('alimentar gasta a comida e só aumenta o carinho, liberando reações', () => {
    let ledger = studied(10);
    expect(feed(ledger, command('a0', 'mirtilos'))).toEqual({ ok: false, reason: 'not-owned' });
    for (let i = 0; i < 5; i++) {
      ledger = ok(buy(ledger, command(`b${i}`, 'mirtilos'))).ledger;
      ledger = ok(feed(ledger, command(`a${i}`, 'mirtilos'))).ledger;
    }
    expect(fluiState(ledger)).toMatchObject({ affection: 5, food: {}, reactions: ['piscadela'] });
    expect(ok(feed(ledger, command('a4', 'mirtilos')))).toMatchObject({ duplicate: true });
    expect(feed(ledger, command('a9', 'mirtilos'))).toEqual({ ok: false, reason: 'not-owned' });
  });

  it('veste o que possui, na categoria certa e na fase certa', () => {
    const owned = ok(buy(studied(10), command('c1', 'bone-caminhada'))).ledger;
    const dress = (eventId: string, itemId: string | null, occurredAt = at) =>
      wear(owned, { eventId, itemId, category: 'chapeu', occurredAt });
    expect(fluiState(ok(dress('w1', 'bone-caminhada')).ledger).wearing).toEqual({
      chapeu: 'bone-caminhada',
    });
    expect(dress('w2', 'coroa-orquideas')).toEqual({ ok: false, reason: 'not-owned' });
    expect(dress('w3', 'mirtilos')).toEqual({ ok: false, reason: 'category' });
    expect(fluiState(ok(dress('w4', null)).ledger).wearing).toEqual({});
  });

  it('no mesmo horário, o desempate não depende do idioma do aparelho', () => {
    const request = { category: 'chapeu' as const, occurredAt: at };
    const play = (first: string | null, second: string | null) => {
      let ledger = ok(buy(studied(10), command('c1', 'bone-caminhada'))).ledger;
      ledger = ok(wear(ledger, { ...request, eventId: 'B', itemId: first })).ledger;
      ledger = ok(wear(ledger, { ...request, eventId: 'a', itemId: second })).ledger;
      return fluiState(ledger).wearing;
    };
    expect(play(null, 'bone-caminhada')).toEqual({ chapeu: 'bone-caminhada' });
    expect(play('bone-caminhada', null)).toEqual({});
  });

  it('troca de roupa fora de ordem respeita o horário do pedido', () => {
    let ledger = ok(buy(studied(10), command('c1', 'bone-caminhada'))).ledger;
    const request = { category: 'chapeu' as const };
    ledger = ok(
      wear(ledger, { ...request, eventId: 'w2', itemId: null, occurredAt: later }),
    ).ledger;
    ledger = ok(
      wear(ledger, { ...request, eventId: 'w1', itemId: 'bone-caminhada', occurredAt: at }),
    ).ledger;
    expect(fluiState(ledger).wearing).toEqual({});
  });
});
