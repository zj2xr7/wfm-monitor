export type SellerStatus = 'ingame' | 'online';
export type WfmUserStatus = 'ingame' | 'online' | 'offline';
export type PlatformType = 'pc' | 'ps4' | 'xbox' | 'switch' | 'mobile';

export interface MarketItemSummary {
  id: string;
  slug: string;
  zhName: string;
  enName: string;
  thumb: string;
  tags: string[];
  maxRank?: number;
}

export interface ActiveSellerOffer {
  orderId: string;
  userId: string;
  ingameName: string;
  status: SellerStatus;
  platform: string;
  crossplay: boolean;
  platinum: number;
  quantity: number;
  rank?: number;
  whisperMessage: string;
  firstSeenAt: string;
  isNew?: boolean;
  priceDropped?: boolean;
  previousPlatinum?: number;
}

export interface WatchedItem {
  id: string;
  slug: string;
  zhName: string;
  enName: string;
  thumb: string;
  tags: string[];
  maxRank?: number;
  targetPrice: number;
  rankFilter: number | null;
  enabled: boolean;
  createdAt: string;

  // Live market snapshot
  lowestMarketPrice: number | null;
  totalOnlineSellers: number;
  matchingSellers: ActiveSellerOffer[];
  lastCheckedAt: string | null;
  lastError: string | null;

  // Telegram notification state
  lastTelegramMessageId: number | null;
  lastNotifiedSellers: ActiveSellerOffer[];
  lastNotifiedAt: string | null;
}

export interface AppSettings {
  telegramBotToken: string;
  telegramChatId: string;
  telegramProxyUrl: string;
  pollIntervalSeconds: number;
  allowedStatuses: SellerStatus[];
  platform: PlatformType;
  crossplay: boolean;
}

export interface PublicAppSettings extends Omit<AppSettings, 'telegramBotToken'> {
  hasTelegramBotToken: boolean;
  telegramBotTokenMasked: string;
}

export type NotificationActionType = 'send_new' | 'edit_existing' | 'test' | 'error';

export interface NotificationLogEntry {
  id: string;
  timestamp: string;
  itemId?: string;
  itemName: string;
  action: NotificationActionType;
  summary: string;
  messagePreview: string;
  telegramMessageId?: number | null;
  error?: string;
}

export interface CatalogMeta {
  totalItems: number;
  updatedAt: string | null;
  loading: boolean;
}

export interface PublicAppState {
  watchlist: WatchedItem[];
  settings: PublicAppSettings;
  logs: NotificationLogEntry[];
  catalog: CatalogMeta;
  monitorRunning: boolean;
}

export interface SseEventPayload {
  type: 'state' | 'heartbeat';
  state?: PublicAppState;
  timestamp: string;
}
