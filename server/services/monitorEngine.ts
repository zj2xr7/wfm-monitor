import crypto from 'node:crypto';
import type { Response } from 'express';
import type {
  NotificationLogEntry,
  PublicAppState,
  WatchedItem,
} from '../../shared/types.js';
import {
  diffSellers,
  formatTelegramMessage,
  selectQualifyingSellers,
} from './diffEngine.js';
import { StateStore, toPublicSettings } from './store.js';
import { TelegramClient } from './telegramClient.js';
import { WfmClient } from './wfmClient.js';

export class MonitorEngine {
  private sseClients = new Set<Response>();
  private timer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private running = false;
  private cycleActive = false;
  private inFlightItems = new Set<string>();

  constructor(
    private readonly store: StateStore,
    private readonly wfmClient: WfmClient,
    private readonly telegramClient: TelegramClient,
  ) {}

  getPublicState(): PublicAppState {
    const state = this.store.getState();
    return {
      watchlist: state.watchlist,
      settings: toPublicSettings(state.settings),
      logs: state.logs,
      catalog: this.wfmClient.getCatalogMeta(),
      monitorRunning: this.running,
    };
  }

  registerSseClient(res: Response): void {
    this.sseClients.add(res);
    this.sendSseState(res);

    res.on('close', () => {
      this.sseClients.delete(res);
    });
  }

  private sendSseState(res: Response): void {
    const payload = JSON.stringify({
      type: 'state',
      state: this.getPublicState(),
      timestamp: new Date().toISOString(),
    });
    res.write(`data: ${payload}\n\n`);
  }

  broadcastState(): void {
    const payload = JSON.stringify({
      type: 'state',
      state: this.getPublicState(),
      timestamp: new Date().toISOString(),
    });
    for (const client of this.sseClients) {
      client.write(`data: ${payload}\n\n`);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;

    this.heartbeatTimer = setInterval(() => {
      const ping = JSON.stringify({
        type: 'heartbeat',
        timestamp: new Date().toISOString(),
      });
      for (const client of this.sseClients) {
        client.write(`data: ${ping}\n\n`);
      }
    }, 25000);

    this.scheduleNextCycle(1500);
    this.broadcastState();
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  reschedule(): void {
    if (!this.running) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const intervalMs = Math.max(5, this.store.getState().settings.pollIntervalSeconds) * 1000;
    this.scheduleNextCycle(intervalMs);
  }

  private scheduleNextCycle(delayMs: number): void {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      await this.runCycle();
      const intervalMs = Math.max(5, this.store.getState().settings.pollIntervalSeconds) * 1000;
      this.scheduleNextCycle(intervalMs);
    }, delayMs);
  }

  async runCycle(): Promise<void> {
    if (this.cycleActive) return;
    this.cycleActive = true;
    try {
      const enabledIds = this.store
        .getState()
        .watchlist.filter((item) => item.enabled)
        .map((item) => item.id);

      for (const id of enabledIds) {
        await this.checkItem(id);
      }
    } finally {
      this.cycleActive = false;
    }
  }

  async checkAllEnabled(): Promise<void> {
    await this.runCycle();
  }

  async checkItem(itemId: string): Promise<WatchedItem | null> {
    const state = this.store.getState();
    const item = state.watchlist.find((w) => w.id === itemId);
    if (!item) return null;

    if (this.inFlightItems.has(itemId)) {
      return item;
    }
    this.inFlightItems.add(itemId);

    try {
      const { settings } = state;
      const orders = await this.wfmClient.fetchItemOrders(
        item.slug,
        settings.platform,
        settings.crossplay,
      );

      const now = new Date();
      const nowIso = now.toISOString();
      const selection = selectQualifyingSellers(
        orders,
        item,
        settings,
        item.matchingSellers,
        nowIso,
      );

      item.lowestMarketPrice = selection.lowestMarketPrice;
      item.totalOnlineSellers = selection.totalOnlineSellers;
      item.lastCheckedAt = nowIso;
      item.lastError = null;

      const telegramConfigured = Boolean(
        settings.telegramBotToken.trim() && settings.telegramChatId.trim(),
      );

      const diff = diffSellers(
        item.lastNotifiedSellers,
        selection.qualifyingSellers,
        item.lastTelegramMessageId !== null,
      );

      item.matchingSellers = diff.currentSellers;

      if (diff.action !== 'noop') {
        const formatted = formatTelegramMessage(item, diff, now);

        if (telegramConfigured) {
          const tgConfig = {
            botToken: settings.telegramBotToken,
            chatId: settings.telegramChatId,
            proxyUrl: settings.telegramProxyUrl,
          };

          try {
            if (diff.action === 'send_new') {
              const sent = await this.telegramClient.sendMessage(tgConfig, formatted.html);
              item.lastTelegramMessageId = sent.messageId;
              item.lastNotifiedSellers = selection.qualifyingSellers;
              item.lastNotifiedAt = nowIso;

              this.recordLog({
                itemId: item.id,
                itemName: item.zhName || item.enName,
                action: 'send_new',
                summary: formatted.summary,
                messagePreview: formatted.preview,
                telegramMessageId: sent.messageId,
              });
            } else if (diff.action === 'edit_existing' && item.lastTelegramMessageId !== null) {
              const edited = await this.telegramClient.editMessageText(
                tgConfig,
                item.lastTelegramMessageId,
                formatted.html,
              );

              if (edited.messageNotFound) {
                item.lastTelegramMessageId = null;
              }

              item.lastNotifiedSellers = selection.qualifyingSellers;
              item.lastNotifiedAt = nowIso;

              if (edited.edited) {
                this.recordLog({
                  itemId: item.id,
                  itemName: item.zhName || item.enName,
                  action: 'edit_existing',
                  summary: formatted.summary,
                  messagePreview: formatted.preview,
                  telegramMessageId: item.lastTelegramMessageId,
                });
              }
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            item.lastError = `Telegram 推送失败：${msg}`;
            this.recordLog({
              itemId: item.id,
              itemName: item.zhName || item.enName,
              action: 'error',
              summary: `Telegram 推送失败`,
              messagePreview: formatted.preview,
              error: msg,
            });
          }
        }
      }

      await this.store.save();
      this.broadcastState();
      return item;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      item.lastCheckedAt = new Date().toISOString();
      item.lastError = `拉取订单失败：${msg}`;
      await this.store.save();
      this.broadcastState();
      return item;
    } finally {
      this.inFlightItems.delete(itemId);
    }
  }

  recordLog(
    entry: Omit<NotificationLogEntry, 'id' | 'timestamp'>,
  ): NotificationLogEntry {
    const fullEntry: NotificationLogEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.store.addLog(fullEntry);
    return fullEntry;
  }
}
