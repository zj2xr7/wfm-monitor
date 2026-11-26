import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AppSettings,
  NotificationLogEntry,
  PublicAppSettings,
  WatchedItem,
} from '../../shared/types.js';

const STATE_PATH = path.resolve(process.cwd(), 'data', 'state.json');
const MAX_LOGS = 100;

export interface PersistedState {
  watchlist: WatchedItem[];
  settings: AppSettings;
  logs: NotificationLogEntry[];
}

function getDefaultSettings(): AppSettings {
  return {
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
    telegramProxyUrl: process.env.TELEGRAM_PROXY_URL || '',
    pollIntervalSeconds: 15,
    allowedStatuses: ['ingame', 'online'],
    platform: 'pc',
    crossplay: true,
  };
}

export function maskSecret(secret: string): string {
  const clean = secret.trim();
  if (!clean) return '';
  if (clean.length <= 10) return '••••••';
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function toPublicSettings(settings: AppSettings): PublicAppSettings {
  return {
    telegramChatId: settings.telegramChatId,
    telegramProxyUrl: settings.telegramProxyUrl,
    pollIntervalSeconds: settings.pollIntervalSeconds,
    allowedStatuses: settings.allowedStatuses,
    platform: settings.platform,
    crossplay: settings.crossplay,
    hasTelegramBotToken: Boolean(settings.telegramBotToken.trim()),
    telegramBotTokenMasked: maskSecret(settings.telegramBotToken),
  };
}

export class StateStore {
  private state: PersistedState = {
    watchlist: [],
    settings: getDefaultSettings(),
    logs: [],
  };
  private writeQueue: Promise<void> = Promise.resolve();

  async load(): Promise<PersistedState> {
    const defaults = getDefaultSettings();
    try {
      const raw = await fs.readFile(STATE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      this.state = {
        watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
        settings: {
          ...defaults,
          ...(parsed.settings || {}),
          telegramBotToken:
            parsed.settings?.telegramBotToken || defaults.telegramBotToken,
          telegramChatId:
            parsed.settings?.telegramChatId || defaults.telegramChatId,
          telegramProxyUrl:
            parsed.settings?.telegramProxyUrl ?? defaults.telegramProxyUrl,
        },
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, MAX_LOGS) : [],
      };
    } catch {
      this.state = {
        watchlist: [],
        settings: defaults,
        logs: [],
      };
      await this.save();
    }
    return this.state;
  }

  getState(): PersistedState {
    return this.state;
  }

  addLog(entry: NotificationLogEntry): void {
    this.state.logs.unshift(entry);
    if (this.state.logs.length > MAX_LOGS) {
      this.state.logs.length = MAX_LOGS;
    }
  }

  clearLogs(): void {
    this.state.logs = [];
  }

  async save(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2);
    const task = this.writeQueue.then(async () => {
      await fs.mkdir(path.dirname(STATE_PATH), { recursive: true });
      const tmpPath = `${STATE_PATH}.tmp`;
      await fs.writeFile(tmpPath, snapshot, 'utf8');
      await fs.rename(tmpPath, STATE_PATH);
    });
    this.writeQueue = task.catch(() => undefined);
    return task;
  }
}
