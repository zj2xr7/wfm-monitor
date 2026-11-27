import type {
  ActiveSellerOffer,
  AppSettings,
  SellerStatus,
  WatchedItem,
  WfmUserStatus,
} from '../../shared/types.js';

export interface WfmRawOrder {
  id: string;
  type: 'sell' | 'buy';
  platinum: number;
  quantity: number;
  perTrade?: number;
  rank?: number;
  visible: boolean;
  createdAt?: string;
  updatedAt?: string;
  itemId?: string;
  user: {
    id: string;
    ingameName: string;
    slug?: string;
    platform?: string;
    crossplay?: boolean;
    status: WfmUserStatus;
  };
}

export interface SelectionResult {
  lowestMarketPrice: number | null;
  totalOnlineSellers: number;
  qualifyingSellers: ActiveSellerOffer[];
}

export type DiffAction = 'send_new' | 'edit_existing' | 'noop';

export interface SellerDiffResult {
  action: DiffAction;
  added: ActiveSellerOffer[];
  priceDropped: ActiveSellerOffer[];
  removed: ActiveSellerOffer[];
  modified: ActiveSellerOffer[];
  currentSellers: ActiveSellerOffer[];
}

const MAX_TELEGRAM_SELLERS = 15;

export function buildWhisperMessage(
  ingameName: string,
  enName: string,
  platinum: number,
  rank?: number,
): string {
  const rankPart = typeof rank === 'number' ? ` (rank ${rank})` : '';
  return `/w ${ingameName} Hi! I want to buy: "${enName}"${rankPart} for ${platinum} platinum. (warframe.market)`;
}

export function selectQualifyingSellers(
  orders: WfmRawOrder[],
  item: Pick<WatchedItem, 'enName' | 'targetPrice' | 'rankFilter'>,
  settings: Pick<AppSettings, 'allowedStatuses'>,
  previousSellers: ActiveSellerOffer[] = [],
  nowIso: string = new Date().toISOString(),
): SelectionResult {
  const allowedSet = new Set<string>(settings.allowedStatuses);
  const prevByUserId = new Map(previousSellers.map((s) => [s.userId, s]));

  const onlineSellOrders = orders.filter((order) => {
    if (!order || order.type !== 'sell' || !order.visible || !order.user) {
      return false;
    }
    if (!allowedSet.has(order.user.status)) {
      return false;
    }
    if (item.rankFilter !== null && item.rankFilter !== undefined) {
      if (order.rank !== item.rankFilter) {
        return false;
      }
    }
    return true;
  });

  let lowestMarketPrice: number | null = null;
  const uniqueOnlineUsers = new Set<string>();
  const bestByUser = new Map<string, WfmRawOrder>();

  for (const order of onlineSellOrders) {
    uniqueOnlineUsers.add(order.user.id);
    if (lowestMarketPrice === null || order.platinum < lowestMarketPrice) {
      lowestMarketPrice = order.platinum;
    }

    if (order.platinum <= item.targetPrice) {
      const existing = bestByUser.get(order.user.id);
      if (
        !existing ||
        order.platinum < existing.platinum ||
        (order.platinum === existing.platinum && order.quantity > existing.quantity)
      ) {
        bestByUser.set(order.user.id, order);
      }
    }
  }

  const qualifyingSellers: ActiveSellerOffer[] = Array.from(bestByUser.values())
    .map((order): ActiveSellerOffer => {
      const prev = prevByUserId.get(order.user.id);
      const status: SellerStatus = order.user.status === 'ingame' ? 'ingame' : 'online';
      return {
        orderId: order.id,
        userId: order.user.id,
        ingameName: order.user.ingameName,
        status,
        platform: (order.user.platform || 'pc').toLowerCase(),
        crossplay: Boolean(order.user.crossplay),
        platinum: order.platinum,
        quantity: order.quantity,
        rank: typeof order.rank === 'number' ? order.rank : undefined,
        whisperMessage: buildWhisperMessage(
          order.user.ingameName,
          item.enName,
          order.platinum,
          order.rank,
        ),
        firstSeenAt: prev?.firstSeenAt ?? nowIso,
      };
    })
    .sort((a, b) => {
      if (a.platinum !== b.platinum) return a.platinum - b.platinum;
      if (a.status !== b.status) return a.status === 'ingame' ? -1 : 1;
      return a.ingameName.localeCompare(b.ingameName, 'en', { sensitivity: 'base' });
    });

  return {
    lowestMarketPrice,
    totalOnlineSellers: uniqueOnlineUsers.size,
    qualifyingSellers,
  };
}

export function diffSellers(
  previousSellers: ActiveSellerOffer[],
  currentSellers: ActiveSellerOffer[],
  hasExistingTelegramMessage: boolean,
): SellerDiffResult {
  const prevMap = new Map(previousSellers.map((s) => [s.userId, s]));
  const currMap = new Map(currentSellers.map((s) => [s.userId, s]));

  const added: ActiveSellerOffer[] = [];
  const priceDropped: ActiveSellerOffer[] = [];
  const modified: ActiveSellerOffer[] = [];
  const removed: ActiveSellerOffer[] = [];

  const annotatedCurrent: ActiveSellerOffer[] = currentSellers.map((curr) => {
    const prev = prevMap.get(curr.userId);
    if (!prev) {
      const entry: ActiveSellerOffer = { ...curr, isNew: true };
      added.push(entry);
      return entry;
    }

    if (curr.platinum < prev.platinum) {
      const entry: ActiveSellerOffer = {
        ...curr,
        priceDropped: true,
        previousPlatinum: prev.platinum,
      };
      priceDropped.push(entry);
      return entry;
    }

    if (
      curr.platinum !== prev.platinum ||
      curr.status !== prev.status ||
      curr.quantity !== prev.quantity ||
      curr.rank !== prev.rank ||
      curr.ingameName !== prev.ingameName
    ) {
      modified.push(curr);
    }

    return { ...curr };
  });

  for (const prev of previousSellers) {
    if (!currMap.has(prev.userId)) {
      removed.push(prev);
    }
  }

  let action: DiffAction = 'noop';
  if (added.length > 0 || priceDropped.length > 0) {
    action = 'send_new';
  } else if ((removed.length > 0 || modified.length > 0) && hasExistingTelegramMessage) {
    action = 'edit_existing';
  }

  return {
    action,
    added,
    priceDropped,
    removed,
    modified,
    currentSellers: annotatedCurrent,
  };
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export interface FormattedTelegramPayload {
  html: string;
  preview: string;
  summary: string;
}

export function formatTelegramMessage(
  item: Pick<WatchedItem, 'zhName' | 'enName' | 'targetPrice' | 'rankFilter' | 'maxRank'>,
  diff: SellerDiffResult,
  now: Date = new Date(),
): FormattedTelegramPayload {
  const displayTitle =
    item.zhName && item.zhName !== item.enName
      ? `${item.zhName} (${item.enName})`
      : item.enName;
  let rankTag = '';
  if (item.rankFilter !== null && item.rankFilter !== undefined) {
    if (item.maxRank !== undefined && item.rankFilter === item.maxRank) {
      rankTag = ` · 满级 R${item.rankFilter}`;
    } else if (item.rankFilter === 0) {
      rankTag = ' · 0 级（未升级）';
    } else {
      rankTag = ` · 等级 ${item.rankFilter}`;
    }
  }
  const timeStr = formatTime(now);

  const sellers = diff.currentSellers;
  const visibleSellers = sellers.slice(0, MAX_TELEGRAM_SELLERS);
  const hiddenCount = Math.max(0, sellers.length - visibleSellers.length);

  let summary = '';
  if (diff.action === 'send_new') {
    const parts: string[] = [];
    if (diff.added.length > 0) parts.push(`新增 ${diff.added.length} 位卖家`);
    if (diff.priceDropped.length > 0) parts.push(`${diff.priceDropped.length} 位降价`);
    if (diff.removed.length > 0) parts.push(`移除 ${diff.removed.length} 位已下线`);
    summary = `${parts.join('，')}（当前共 ${sellers.length} 位在线）`;
  } else if (diff.action === 'edit_existing') {
    if (sellers.length === 0) {
      summary = `所有达标卖家已下线/下架（已静默更新原消息）`;
    } else if (diff.removed.length > 0) {
      summary = `移除 ${diff.removed.length} 位下线卖家，剩余 ${sellers.length} 位（已静默更新）`;
    } else {
      summary = `更新卖家状态/价格，当前共 ${sellers.length} 位（已静默更新）`;
    }
  }

  const htmlLines: string[] = [
    `<b>${escapeHtml(displayTitle)}</b>${escapeHtml(rankTag)}`,
    `基准价：<b>≤ ${item.targetPrice} pt</b> · 当前在线达标：<b>${sellers.length} 位</b>`,
  ];

  const previewLines: string[] = [
    `${displayTitle}${rankTag} | 基准 ≤ ${item.targetPrice} pt | 在线达标 ${sellers.length} 位`,
  ];

  if (sellers.length === 0) {
    htmlLines.push('');
    htmlLines.push('<i>当前暂无符合条件的在线卖家（此前卖家已下线或改价）</i>');
    previewLines.push('当前暂无符合条件的在线卖家（此前卖家已下线或改价）');
  } else {
    htmlLines.push('');
    visibleSellers.forEach((seller, index) => {
      const badgeHtml = seller.isNew
        ? '<b>[新]</b> '
        : seller.priceDropped
          ? `<b>[降价 ${seller.previousPlatinum}→${seller.platinum}]</b> `
          : '';
      const badgeText = seller.isNew
        ? '[新] '
        : seller.priceDropped
          ? `[降价 ${seller.previousPlatinum}→${seller.platinum}] `
          : '';
      const statusLabel = seller.status === 'ingame' ? '游戏内' : '网页在线';
      const platformLabel = seller.platform.toUpperCase();
      const rankInfo = typeof seller.rank === 'number' ? ` · R${seller.rank}` : '';

      htmlLines.push(
        `${index + 1}. ${badgeHtml}<b>${escapeHtml(seller.ingameName)}</b> · <b>${seller.platinum} pt</b> · ${statusLabel} · ${platformLabel}${rankInfo} (x${seller.quantity})`,
      );
      htmlLines.push(`<code>${escapeHtml(seller.whisperMessage)}</code>`);
      htmlLines.push('');

      previewLines.push(
        `${index + 1}. ${badgeText}${seller.ingameName} · ${seller.platinum} pt · ${statusLabel} (x${seller.quantity})`,
      );
      previewLines.push(seller.whisperMessage);
    });

    if (hiddenCount > 0) {
      htmlLines.push(`<i>…另有 ${hiddenCount} 位符合条件的在线卖家，请在网页端查看全部</i>`);
      previewLines.push(`…另有 ${hiddenCount} 位符合条件的在线卖家`);
    }
  }

  htmlLines.push(`更新于 ${timeStr}`);

  return {
    html: htmlLines.join('\n').trim(),
    preview: previewLines.join('\n').trim(),
    summary,
  };
}
