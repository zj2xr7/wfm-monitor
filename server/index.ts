import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import type { PlatformType, SellerStatus, WatchedItem } from '../shared/types.js';
import { MonitorEngine } from './services/monitorEngine.js';
import { StateStore, toPublicSettings } from './services/store.js';
import { TelegramClient } from './services/telegramClient.js';
import { WfmClient } from './services/wfmClient.js';

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3001);
const VALID_PLATFORMS = new Set<PlatformType>(['pc', 'ps4', 'xbox', 'switch', 'mobile']);
const VALID_STATUSES = new Set<SellerStatus>(['ingame', 'online']);

async function bootstrap() {
  const store = new StateStore();
  await store.load();

  const wfmClient = new WfmClient();
  const telegramClient = new TelegramClient();
  const monitor = new MonitorEngine(store, wfmClient, telegramClient);

  const app = express();
  app.use(cors());
  app.use(express.json());

  // Warm up item catalog asynchronously
  wfmClient
    .ensureCatalog(false)
    .then(() => {
      console.log(`[catalog] loaded ${wfmClient.getCatalogMeta().totalItems} items`);
      monitor.broadcastState();
    })
    .catch((err) => {
      console.error('[catalog] failed to load initial items:', err);
    });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      catalog: wfmClient.getCatalogMeta(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/state', (_req, res) => {
    res.json(monitor.getPublicState());
  });

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    monitor.registerSseClient(res);
  });

  app.get('/api/items/search', async (req, res) => {
    try {
      await wfmClient.ensureCatalog(false);
      const q = String(req.query.q || '');
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
      const results = wfmClient.searchItems(q, limit);
      res.json({ items: results, catalog: wfmClient.getCatalogMeta() });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : '搜索物品目录失败',
      });
    }
  });

  app.post('/api/items/refresh', async (_req, res) => {
    try {
      await wfmClient.ensureCatalog(true);
      monitor.broadcastState();
      res.json({ catalog: wfmClient.getCatalogMeta() });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : '刷新物品目录失败',
      });
    }
  });

  app.post('/api/watchlist', async (req, res) => {
    try {
      const { slug, targetPrice, rankFilter } = req.body as {
        slug?: string;
        targetPrice?: number;
        rankFilter?: number | null;
      };

      if (!slug || typeof slug !== 'string') {
        res.status(400).json({ error: '请选择有效的物品' });
        return;
      }

      const parsedPrice = Number(targetPrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1 || parsedPrice > 100000) {
        res.status(400).json({ error: '基准价格必须是 1 到 100000 之间的正整数' });
        return;
      }

      await wfmClient.ensureCatalog(false);
      const catalogItem = wfmClient.getItemBySlug(slug);
      if (!catalogItem) {
        res.status(404).json({ error: `未在物品库中找到 ${slug}` });
        return;
      }

      const cleanRank =
        rankFilter === null || rankFilter === undefined || rankFilter === ('' as unknown)
          ? null
          : Number(rankFilter);
      if (cleanRank !== null && (!Number.isInteger(cleanRank) || cleanRank < 0)) {
        res.status(400).json({ error: '等级筛选格式无效' });
        return;
      }
      if (
        cleanRank !== null &&
        catalogItem.maxRank !== undefined &&
        cleanRank > catalogItem.maxRank
      ) {
        res.status(400).json({
          error: `等级不能超过该物品最高等级 (${catalogItem.maxRank})`,
        });
        return;
      }

      const state = store.getState();
      const duplicate = state.watchlist.find(
        (w) => w.slug === catalogItem.slug && w.rankFilter === cleanRank,
      );
      if (duplicate) {
        res.status(409).json({
          error: `该物品${cleanRank !== null ? `（等级 ${cleanRank}）` : ''}已在监控列表中`,
        });
        return;
      }

      const newItem: WatchedItem = {
        id: crypto.randomUUID(),
        slug: catalogItem.slug,
        zhName: catalogItem.zhName,
        enName: catalogItem.enName,
        thumb: catalogItem.thumb,
        tags: catalogItem.tags,
        maxRank: catalogItem.maxRank,
        targetPrice: Math.round(parsedPrice),
        rankFilter: cleanRank,
        enabled: true,
        createdAt: new Date().toISOString(),
        lowestMarketPrice: null,
        totalOnlineSellers: 0,
        matchingSellers: [],
        lastCheckedAt: null,
        lastError: null,
        lastTelegramMessageId: null,
        lastNotifiedSellers: [],
        lastNotifiedAt: null,
      };

      state.watchlist.unshift(newItem);
      await store.save();
      monitor.broadcastState();

      // Immediately check live orders for the newly added item
      void monitor.checkItem(newItem.id);

      res.status(201).json({ item: newItem });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '添加监控物品失败',
      });
    }
  });

  app.patch('/api/watchlist/:id', async (req, res) => {
    const state = store.getState();
    const item = state.watchlist.find((w) => w.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: '监控项不存在' });
      return;
    }

    const { targetPrice, enabled, rankFilter } = req.body as {
      targetPrice?: number;
      enabled?: boolean;
      rankFilter?: number | null;
    };

    let shouldRecheck = false;

    if (targetPrice !== undefined) {
      const parsed = Number(targetPrice);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100000) {
        res.status(400).json({ error: '基准价格必须是 1 到 100000 之间的正整数' });
        return;
      }
      if (Math.round(parsed) !== item.targetPrice) {
        item.targetPrice = Math.round(parsed);
        shouldRecheck = true;
      }
    }

    if (enabled !== undefined) {
      item.enabled = Boolean(enabled);
      if (item.enabled) shouldRecheck = true;
    }

    if (rankFilter !== undefined) {
      const cleanRank = rankFilter === null ? null : Number(rankFilter);
      if (cleanRank !== null && (!Number.isInteger(cleanRank) || cleanRank < 0)) {
        res.status(400).json({ error: '等级筛选格式无效' });
        return;
      }
      if (
        cleanRank !== null &&
        item.maxRank !== undefined &&
        cleanRank > item.maxRank
      ) {
        res.status(400).json({
          error: `等级不能超过该物品最高等级 (${item.maxRank})`,
        });
        return;
      }
      if (cleanRank !== item.rankFilter) {
        const conflict = state.watchlist.find(
          (w) => w.id !== item.id && w.slug === item.slug && w.rankFilter === cleanRank,
        );
        if (conflict) {
          res.status(409).json({
            error: `该物品${cleanRank !== null ? `（等级 ${cleanRank}）` : '（不限等级）'}已在监控列表中`,
          });
          return;
        }
        item.rankFilter = cleanRank;
        // Switching rank starts a clean Telegram notification stream for the new tier
        item.lastTelegramMessageId = null;
        item.lastNotifiedSellers = [];
        item.matchingSellers = [];
        shouldRecheck = true;
      }
    }

    await store.save();
    monitor.broadcastState();

    if (shouldRecheck && item.enabled) {
      void monitor.checkItem(item.id);
    }

    res.json({ item });
  });

  app.delete('/api/watchlist/:id', async (req, res) => {
    const state = store.getState();
    const idx = state.watchlist.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '监控项不存在' });
      return;
    }

    state.watchlist.splice(idx, 1);
    await store.save();
    monitor.broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/watchlist/:id/check', async (req, res) => {
    const item = await monitor.checkItem(req.params.id);
    if (!item) {
      res.status(404).json({ error: '监控项不存在' });
      return;
    }
    res.json({ item });
  });

  app.post('/api/watchlist/check-all', async (_req, res) => {
    void monitor.checkAllEnabled();
    res.json({ ok: true });
  });

  app.patch('/api/settings', async (req, res) => {
    const state = store.getState();
    const body = req.body as {
      telegramBotToken?: string;
      clearTelegramBotToken?: boolean;
      telegramChatId?: string;
      telegramProxyUrl?: string;
      pollIntervalSeconds?: number;
      allowedStatuses?: SellerStatus[];
      platform?: PlatformType;
      crossplay?: boolean;
    };

    if (body.clearTelegramBotToken) {
      state.settings.telegramBotToken = '';
    } else if (typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim() !== '') {
      state.settings.telegramBotToken = body.telegramBotToken.trim();
    }

    if (typeof body.telegramChatId === 'string') {
      state.settings.telegramChatId = body.telegramChatId.trim();
    }

    if (typeof body.telegramProxyUrl === 'string') {
      state.settings.telegramProxyUrl = body.telegramProxyUrl.trim();
    }

    let filterChanged = false;

    if (body.pollIntervalSeconds !== undefined) {
      const sec = Math.round(Number(body.pollIntervalSeconds));
      if (!Number.isFinite(sec) || sec < 5 || sec > 600) {
        res.status(400).json({ error: '轮询间隔需在 5 至 600 秒之间' });
        return;
      }
      state.settings.pollIntervalSeconds = sec;
      monitor.reschedule();
    }

    if (Array.isArray(body.allowedStatuses)) {
      const cleaned = body.allowedStatuses.filter((s) => VALID_STATUSES.has(s));
      if (cleaned.length === 0) {
        res.status(400).json({ error: '至少需要选择一种在线状态' });
        return;
      }
      state.settings.allowedStatuses = Array.from(new Set(cleaned));
      filterChanged = true;
    }

    if (body.platform !== undefined) {
      if (!VALID_PLATFORMS.has(body.platform)) {
        res.status(400).json({ error: '不支持的平台选项' });
        return;
      }
      state.settings.platform = body.platform;
      filterChanged = true;
    }

    if (body.crossplay !== undefined) {
      state.settings.crossplay = Boolean(body.crossplay);
      filterChanged = true;
    }

    await store.save();
    monitor.broadcastState();

    if (filterChanged) {
      void monitor.checkAllEnabled();
    }

    res.json({ settings: toPublicSettings(state.settings) });
  });

  app.post('/api/settings/test-telegram', async (req, res) => {
    const state = store.getState();
    const body = req.body as {
      telegramBotToken?: string;
      telegramChatId?: string;
      telegramProxyUrl?: string;
    };

    const botToken =
      typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim() !== ''
        ? body.telegramBotToken.trim()
        : state.settings.telegramBotToken;
    const chatId =
      typeof body.telegramChatId === 'string' && body.telegramChatId.trim() !== ''
        ? body.telegramChatId.trim()
        : state.settings.telegramChatId;
    const proxyUrl =
      typeof body.telegramProxyUrl === 'string'
        ? body.telegramProxyUrl.trim()
        : state.settings.telegramProxyUrl;

    try {
      const result = await telegramClient.sendTestMessage({
        botToken,
        chatId,
        proxyUrl,
      });

      monitor.recordLog({
        itemName: '系统测试',
        action: 'test',
        summary: 'Telegram 测试通知发送成功',
        messagePreview: 'Warframe.market 素白监控 · 连接测试成功',
        telegramMessageId: result.messageId,
      });
      await store.save();
      monitor.broadcastState();

      res.json({ ok: true, messageId: result.messageId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      monitor.recordLog({
        itemName: '系统测试',
        action: 'error',
        summary: 'Telegram 测试通知失败',
        messagePreview: msg,
        error: msg,
      });
      await store.save();
      monitor.broadcastState();

      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/logs', async (_req, res) => {
    store.clearLogs();
    await store.save();
    monitor.broadcastState();
    res.json({ ok: true });
  });

  // Serve built frontend in production
  const clientDistDir = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(path.join(clientDistDir, 'index.html'))) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  monitor.start();

  const server = app.listen(PORT, HOST, () => {
    console.log(`[server] Warframe.market 素白监控服务已启动: http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    monitor.stop();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
