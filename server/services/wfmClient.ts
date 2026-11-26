import fs from 'node:fs/promises';
import path from 'node:path';
import type { CatalogMeta, MarketItemSummary, PlatformType } from '../../shared/types.js';
import type { WfmRawOrder } from './diffEngine.js';

const WFM_API_BASE = 'https://api.warframe.market/v2';
const USER_AGENT = 'WfmPureWhiteMonitor/1.0.0 (+local-watchlist)';
const MIN_REQUEST_INTERVAL_MS = 430; // <= 2.3 req/s, safely below 3 req/s official limit
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_PATH = path.resolve(process.cwd(), 'data', 'items-cache.json');

interface RawWfmItem {
  id: string;
  slug: string;
  tags?: string[];
  maxRank?: number;
  i18n?: {
    en?: { name?: string; thumb?: string };
    'zh-hans'?: { name?: string; thumb?: string };
  };
}

interface CatalogCacheFile {
  updatedAt: string;
  items: MarketItemSummary[];
}

export class WfmClient {
  private items: MarketItemSummary[] = [];
  private updatedAt: string | null = null;
  private loading = false;
  private queue: Promise<void> = Promise.resolve();
  private lastRequestAt = 0;

  getCatalogMeta(): CatalogMeta {
    return {
      totalItems: this.items.length,
      updatedAt: this.updatedAt,
      loading: this.loading,
    };
  }

  private async scheduleRequest<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(async () => {
      const now = Date.now();
      const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (now - this.lastRequestAt));
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      this.lastRequestAt = Date.now();
      return fn();
    });

    this.queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  private async fetchJson<T>(
    endpoint: string,
    extraHeaders: Record<string, string> = {},
    retries = 1,
  ): Promise<T> {
    return this.scheduleRequest(async () => {
      const url = `${WFM_API_BASE}${endpoint}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
          Language: 'zh-hans',
          ...extraHeaders,
        },
      });

      if ((res.status === 429 || res.status === 503) && retries > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        this.lastRequestAt = Date.now();
        const retryRes = await fetch(url, {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
            Language: 'zh-hans',
            ...extraHeaders,
          },
        });
        if (!retryRes.ok) {
          throw new Error(`warframe.market API HTTP ${retryRes.status}`);
        }
        return (await retryRes.json()) as T;
      }

      if (!res.ok) {
        throw new Error(`warframe.market API HTTP ${res.status}`);
      }

      return (await res.json()) as T;
    });
  }

  async ensureCatalog(forceRefresh = false): Promise<MarketItemSummary[]> {
    if (!forceRefresh && this.items.length > 0 && this.updatedAt) {
      const age = Date.now() - new Date(this.updatedAt).getTime();
      if (age < CATALOG_TTL_MS) {
        return this.items;
      }
    }

    if (!forceRefresh && this.items.length === 0) {
      try {
        const raw = await fs.readFile(CACHE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as CatalogCacheFile;
        if (Array.isArray(parsed.items) && parsed.items.length > 0 && parsed.updatedAt) {
          const age = Date.now() - new Date(parsed.updatedAt).getTime();
          this.items = parsed.items;
          this.updatedAt = parsed.updatedAt;
          if (age < CATALOG_TTL_MS) {
            return this.items;
          }
        }
      } catch {
        // Cache file missing or invalid; proceed to fetch live catalog
      }
    }

    if (this.loading) {
      return this.items;
    }

    this.loading = true;
    try {
      const payload = await this.fetchJson<{ data: RawWfmItem[] }>('/items', {
        Platform: 'pc',
      });
      const mapped: MarketItemSummary[] = (payload.data || [])
        .filter((item) => item?.slug && (item.i18n?.en?.name || item.i18n?.['zh-hans']?.name))
        .map((item) => {
          const enName = item.i18n?.en?.name || item.slug;
          const zhName = item.i18n?.['zh-hans']?.name || enName;
          const thumbPath = item.i18n?.['zh-hans']?.thumb || item.i18n?.en?.thumb || '';
          return {
            id: item.id,
            slug: item.slug,
            zhName,
            enName,
            thumb: thumbPath
              ? `https://warframe.market/static/assets/${thumbPath}`
              : '',
            tags: Array.isArray(item.tags) ? item.tags : [],
            maxRank: typeof item.maxRank === 'number' ? item.maxRank : undefined,
          };
        });

      this.items = mapped;
      this.updatedAt = new Date().toISOString();

      await fs.mkdir(path.dirname(CACHE_PATH), { recursive: true });
      const tmpPath = `${CACHE_PATH}.tmp`;
      await fs.writeFile(
        tmpPath,
        JSON.stringify({ updatedAt: this.updatedAt, items: this.items }, null, 2),
        'utf8',
      );
      await fs.rename(tmpPath, CACHE_PATH);

      return this.items;
    } finally {
      this.loading = false;
    }
  }

  getItemBySlug(slug: string): MarketItemSummary | undefined {
    return this.items.find((item) => item.slug === slug);
  }

  searchItems(query: string, limit = 20): MarketItemSummary[] {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return this.items.slice(0, limit);
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const scored: Array<{ item: MarketItemSummary; score: number }> = [];

    for (const item of this.items) {
      const zh = item.zhName.toLowerCase();
      const en = item.enName.toLowerCase();
      const slug = item.slug.toLowerCase();
      const haystack = `${zh} ${en} ${slug}`;

      if (!tokens.every((t) => haystack.includes(t))) {
        continue;
      }

      let score = 100;
      if (zh === trimmed || en === trimmed || slug === trimmed) {
        score = 0;
      } else if (zh.startsWith(trimmed) || en.startsWith(trimmed)) {
        score = 10;
      } else if (zh.includes(trimmed) || en.includes(trimmed)) {
        score = 25;
      } else {
        score = 50;
      }

      // Slightly prefer sets when user types a frame/weapon base name
      if (item.tags.includes('set')) {
        score -= 2;
      }

      scored.push({ item, score });
    }

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.item.zhName.length - b.item.zhName.length;
    });

    return scored.slice(0, limit).map((s) => s.item);
  }

  async fetchItemOrders(
    slug: string,
    platform: PlatformType,
    crossplay: boolean,
  ): Promise<WfmRawOrder[]> {
    const payload = await this.fetchJson<{ data: WfmRawOrder[] }>(
      `/orders/item/${encodeURIComponent(slug)}`,
      {
        Platform: platform,
        Crossplay: crossplay ? 'true' : 'false',
      },
    );
    return Array.isArray(payload.data) ? payload.data : [];
  }
}
