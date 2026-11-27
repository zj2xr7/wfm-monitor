import { describe, expect, it } from 'vitest';
import {
  buildWhisperMessage,
  diffSellers,
  formatTelegramMessage,
  selectQualifyingSellers,
  type WfmRawOrder,
} from '../diffEngine.js';

function makeOrder(overrides: Partial<WfmRawOrder> & {
  userId?: string;
  ingameName?: string;
  status?: 'ingame' | 'online' | 'offline';
  platform?: string;
}): WfmRawOrder {
  const {
    userId = 'u1',
    ingameName = 'ApaRlZZ',
    status = 'ingame',
    platform = 'pc',
    ...rest
  } = overrides;
  return {
    id: rest.id ?? `ord-${userId}-${rest.platinum ?? 50}`,
    type: rest.type ?? 'sell',
    platinum: rest.platinum ?? 50,
    quantity: rest.quantity ?? 1,
    visible: rest.visible ?? true,
    rank: rest.rank,
    user: {
      id: userId,
      ingameName,
      platform,
      crossplay: true,
      status,
    },
  };
}

describe('buildWhisperMessage', () => {
  it('formats standard set whisper message identically to warframe.market format', () => {
    expect(buildWhisperMessage('ApaRlZZ', 'Equinox Prime Set', 62)).toBe(
      '/w ApaRlZZ Hi! I want to buy: "Equinox Prime Set" for 62 platinum. (warframe.market)',
    );
  });

  it('includes rank segment for ranked mods and arcanes', () => {
    expect(buildWhisperMessage('TennoSeller', 'Arcane Energize', 450, 5)).toBe(
      '/w TennoSeller Hi! I want to buy: "Arcane Energize" (rank 5) for 450 platinum. (warframe.market)',
    );
  });
});

describe('selectQualifyingSellers & diffSellers state machine', () => {
  const item = {
    zhName: 'Equinox Prime 一套',
    enName: 'Equinox Prime Set',
    targetPrice: 50,
    rankFilter: null,
  };
  const settings = { allowedStatuses: ['ingame', 'online'] as Array<'ingame' | 'online'> };

  it('triggers send_new when first qualifying seller appears', () => {
    const orders = [
      makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'ingame' }),
      makeOrder({ userId: 'u2', ingameName: 'TooExpensive', platinum: 55, status: 'ingame' }),
      makeOrder({ userId: 'u3', ingameName: 'OfflineCheap', platinum: 40, status: 'offline' }),
      makeOrder({ userId: 'u4', ingameName: 'BuyerCheap', platinum: 40, type: 'buy', status: 'ingame' }),
    ];

    const selection = selectQualifyingSellers(orders, item, settings);
    expect(selection.lowestMarketPrice).toBe(50);
    expect(selection.totalOnlineSellers).toBe(2);
    expect(selection.qualifyingSellers).toHaveLength(1);
    expect(selection.qualifyingSellers[0].ingameName).toBe('ApaRlZZ');

    const diff = diffSellers([], selection.qualifyingSellers, false);
    expect(diff.action).toBe('send_new');
    expect(diff.added.map((s) => s.ingameName)).toEqual(['ApaRlZZ']);

    const formatted = formatTelegramMessage(item, diff, new Date('2026-11-26T18:30:00+08:00'));
    expect(formatted.html).toContain('Equinox Prime 一套');
    expect(formatted.html).toContain(
      '<code>/w ApaRlZZ Hi! I want to buy: &quot;Equinox Prime Set&quot; for 50 platinum. (warframe.market)</code>'.replace(
        /&quot;/g,
        '"',
      ),
    );
  });

  it('triggers send_new with cumulative seller list when a second seller appears at the SAME price', () => {
    const step1 = selectQualifyingSellers(
      [makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'ingame' })],
      item,
      settings,
    ).qualifyingSellers;

    const step2 = selectQualifyingSellers(
      [
        makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'ingame' }),
        makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'online' }),
      ],
      item,
      settings,
      step1,
    ).qualifyingSellers;

    const diff = diffSellers(step1, step2, true);
    expect(diff.action).toBe('send_new');
    expect(diff.added.map((s) => s.ingameName)).toEqual(['SecondSeller']);
    expect(diff.currentSellers.map((s) => s.ingameName)).toEqual(['ApaRlZZ', 'SecondSeller']);

    const formatted = formatTelegramMessage(item, diff);
    expect(formatted.html).toContain('ApaRlZZ');
    expect(formatted.html).toContain('SecondSeller');
    expect(formatted.html).toContain('<b>[新]</b> <b>SecondSeller</b>');
  });

  it('triggers edit_existing silently and strips offline seller when one goes offline', () => {
    const step2 = selectQualifyingSellers(
      [
        makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'ingame' }),
        makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'online' }),
      ],
      item,
      settings,
    ).qualifyingSellers;

    // ApaRlZZ goes offline; SecondSeller remains online
    const step3 = selectQualifyingSellers(
      [
        makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'offline' }),
        makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'online' }),
      ],
      item,
      settings,
      step2,
    ).qualifyingSellers;

    const diff = diffSellers(step2, step3, true);
    expect(diff.action).toBe('edit_existing');
    expect(diff.removed.map((s) => s.ingameName)).toEqual(['ApaRlZZ']);
    expect(diff.currentSellers.map((s) => s.ingameName)).toEqual(['SecondSeller']);

    const formatted = formatTelegramMessage(item, diff);
    expect(formatted.html).not.toContain('ApaRlZZ');
    expect(formatted.html).toContain('SecondSeller');
  });

  it('adds a new seller on top of remaining online sellers while keeping offline seller removed', () => {
    const prev = selectQualifyingSellers(
      [makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'online' })],
      item,
      settings,
    ).qualifyingSellers;

    const next = selectQualifyingSellers(
      [
        makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'online' }),
        makeOrder({ userId: 'u3', ingameName: 'CheaperThird', platinum: 46, status: 'ingame' }),
      ],
      item,
      settings,
      prev,
    ).qualifyingSellers;

    const diff = diffSellers(prev, next, true);
    expect(diff.action).toBe('send_new');
    expect(diff.currentSellers.map((s) => `${s.ingameName}:${s.platinum}`)).toEqual([
      'CheaperThird:46',
      'SecondSeller:50',
    ]);
  });

  it('triggers edit_existing to empty notice when all qualifying sellers go offline', () => {
    const prev = selectQualifyingSellers(
      [makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'online' })],
      item,
      settings,
    ).qualifyingSellers;

    const next = selectQualifyingSellers(
      [makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'offline' })],
      item,
      settings,
      prev,
    ).qualifyingSellers;

    const diff = diffSellers(prev, next, true);
    expect(diff.action).toBe('edit_existing');
    expect(diff.currentSellers).toHaveLength(0);

    const formatted = formatTelegramMessage(item, diff);
    expect(formatted.html).toContain('当前暂无符合条件的在线卖家');
  });

  it('triggers send_new when an existing seller lowers price', () => {
    const prev = selectQualifyingSellers(
      [makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 50, status: 'ingame' })],
      item,
      settings,
    ).qualifyingSellers;

    const next = selectQualifyingSellers(
      [makeOrder({ userId: 'u2', ingameName: 'SecondSeller', platinum: 44, status: 'ingame' })],
      item,
      settings,
      prev,
    ).qualifyingSellers;

    const diff = diffSellers(prev, next, true);
    expect(diff.action).toBe('send_new');
    expect(diff.priceDropped).toHaveLength(1);
    expect(diff.priceDropped[0].previousPlatinum).toBe(50);
    expect(diff.priceDropped[0].platinum).toBe(44);
  });

  it('returns noop when qualifying sellers are unchanged', () => {
    const prev = selectQualifyingSellers(
      [makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'ingame' })],
      item,
      settings,
    ).qualifyingSellers;

    const next = selectQualifyingSellers(
      [makeOrder({ userId: 'u1', ingameName: 'ApaRlZZ', platinum: 50, status: 'ingame' })],
      item,
      settings,
      prev,
    ).qualifyingSellers;

    const diff = diffSellers(prev, next, true);
    expect(diff.action).toBe('noop');
  });

  it('strictly filters mod/arcane orders by rankFilter and formats max-rank Telegram title', () => {
    const arcaneR5 = {
      zhName: '赋能·充沛',
      enName: 'Arcane Energize',
      targetPrice: 130,
      rankFilter: 5,
      maxRank: 5,
    };

    const orders = [
      makeOrder({ userId: 'r0-user', ingameName: 'UnrankedSeller', platinum: 10, rank: 0 }),
      makeOrder({ userId: 'r3-user', ingameName: 'MidRankSeller', platinum: 60, rank: 3 }),
      makeOrder({ userId: 'r5-cheap', ingameName: 'MaxRankDeal', platinum: 120, rank: 5 }),
      makeOrder({ userId: 'r5-high', ingameName: 'MaxRankExpensive', platinum: 160, rank: 5 }),
    ];

    const selection = selectQualifyingSellers(orders, arcaneR5, settings);
    expect(selection.lowestMarketPrice).toBe(120);
    expect(selection.totalOnlineSellers).toBe(2);
    expect(selection.qualifyingSellers).toHaveLength(1);
    expect(selection.qualifyingSellers[0].ingameName).toBe('MaxRankDeal');
    expect(selection.qualifyingSellers[0].whisperMessage).toBe(
      '/w MaxRankDeal Hi! I want to buy: "Arcane Energize" (rank 5) for 120 platinum. (warframe.market)',
    );

    const diff = diffSellers([], selection.qualifyingSellers, false);
    const formatted = formatTelegramMessage(arcaneR5, diff);
    expect(formatted.html).toContain('满级 R5');
    expect(formatted.html).toContain('(rank 5)');
    expect(formatted.html).not.toContain('UnrankedSeller');
  });
});
