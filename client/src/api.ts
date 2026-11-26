import type {
  MarketItemSummary,
  PlatformType,
  PublicAppSettings,
  PublicAppState,
  SellerStatus,
  WatchedItem,
} from '../../shared/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (HTTP ${res.status})`);
  }
  return data;
}

export const api = {
  getState: () => requestJson<PublicAppState>('/api/state'),

  searchItems: (q: string, limit = 16) =>
    requestJson<{ items: MarketItemSummary[] }>(
      `/api/items/search?q=${encodeURIComponent(q)}&limit=${limit}`,
    ),

  refreshCatalog: () => requestJson<{ ok: boolean }>('/api/items/refresh', { method: 'POST' }),

  addWatchItem: (payload: {
    slug: string;
    targetPrice: number;
    rankFilter?: number | null;
  }) =>
    requestJson<{ item: WatchedItem }>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWatchItem: (
    id: string,
    payload: { targetPrice?: number; enabled?: boolean; rankFilter?: number | null },
  ) =>
    requestJson<{ item: WatchedItem }>(`/api/watchlist/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteWatchItem: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/watchlist/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  checkWatchItem: (id: string) =>
    requestJson<{ item: WatchedItem }>(`/api/watchlist/${encodeURIComponent(id)}/check`, {
      method: 'POST',
    }),

  checkAllWatchItems: () =>
    requestJson<{ ok: boolean }>('/api/watchlist/check-all', { method: 'POST' }),

  updateSettings: (payload: {
    telegramBotToken?: string;
    clearTelegramBotToken?: boolean;
    telegramChatId?: string;
    telegramProxyUrl?: string;
    pollIntervalSeconds?: number;
    allowedStatuses?: SellerStatus[];
    platform?: PlatformType;
    crossplay?: boolean;
  }) =>
    requestJson<{ settings: PublicAppSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  testTelegram: (payload: {
    telegramBotToken?: string;
    telegramChatId?: string;
    telegramProxyUrl?: string;
  }) =>
    requestJson<{ ok: boolean; messageId: number }>('/api/settings/test-telegram', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  clearLogs: () => requestJson<{ ok: boolean }>('/api/logs', { method: 'DELETE' }),
};
