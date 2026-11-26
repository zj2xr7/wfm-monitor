import { ProxyAgent, fetch as undiciFetch } from 'undici';

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  proxyUrl?: string;
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

export interface SendMessageResult {
  messageId: number;
}

export interface EditMessageResult {
  edited: boolean;
  messageNotFound?: boolean;
}

export class TelegramClient {
  private cachedProxyUrl = '';
  private cachedAgent: ProxyAgent | undefined;

  private getDispatcher(proxyUrl?: string): ProxyAgent | undefined {
    const cleanUrl = (proxyUrl || '').trim();
    if (!cleanUrl) {
      return undefined;
    }
    if (this.cachedProxyUrl === cleanUrl && this.cachedAgent) {
      return this.cachedAgent;
    }
    this.cachedProxyUrl = cleanUrl;
    this.cachedAgent = new ProxyAgent(cleanUrl);
    return this.cachedAgent;
  }

  private async callApi<T>(
    config: TelegramConfig,
    method: string,
    body: Record<string, unknown>,
  ): Promise<TelegramApiResponse<T>> {
    const token = config.botToken.trim();
    if (!token) {
      throw new Error('未配置 Telegram Bot Token');
    }

    const url = `https://api.telegram.org/bot${token}/${method}`;
    const dispatcher = this.getDispatcher(config.proxyUrl);

    const res = await undiciFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      dispatcher,
      signal: AbortSignal.timeout(15000),
    });

    const data = (await res.json()) as TelegramApiResponse<T>;
    return data;
  }

  async sendMessage(config: TelegramConfig, htmlText: string): Promise<SendMessageResult> {
    const chatId = config.chatId.trim();
    if (!chatId) {
      throw new Error('未配置 Telegram Chat ID');
    }

    const res = await this.callApi<{ message_id: number }>(config, 'sendMessage', {
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });

    if (!res.ok || !res.result) {
      throw new Error(res.description || `Telegram sendMessage 失败 (${res.error_code ?? 'unknown'})`);
    }

    return { messageId: res.result.message_id };
  }

  async editMessageText(
    config: TelegramConfig,
    messageId: number,
    htmlText: string,
  ): Promise<EditMessageResult> {
    const chatId = config.chatId.trim();
    if (!chatId) {
      throw new Error('未配置 Telegram Chat ID');
    }

    const res = await this.callApi<{ message_id: number }>(config, 'editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });

    if (res.ok) {
      return { edited: true };
    }

    const desc = (res.description || '').toLowerCase();
    if (desc.includes('message is not modified')) {
      return { edited: false };
    }
    if (
      desc.includes('message to edit not found') ||
      desc.includes('message_id_invalid') ||
      desc.includes('message can\'t be edited')
    ) {
      return { edited: false, messageNotFound: true };
    }

    throw new Error(res.description || `Telegram editMessageText 失败 (${res.error_code ?? 'unknown'})`);
  }

  async sendTestMessage(config: TelegramConfig): Promise<SendMessageResult> {
    const now = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const html = [
      '<b>Warframe.market 素白监控 · 连接测试成功</b>',
      '',
      'Telegram 通知通道已就绪。当监控物品出现符合基准价的在线卖家时，将自动推送可一键复制的密语消息。',
      '',
      `测试时间：${now}`,
    ].join('\n');

    return this.sendMessage(config, html);
  }
}
