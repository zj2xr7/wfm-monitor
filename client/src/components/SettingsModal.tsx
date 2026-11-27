import { CheckCircle2, Loader2, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PlatformType, PublicAppSettings, SellerStatus } from '../../../shared/types';
import { api } from '../api';

interface SettingsModalProps {
  open: boolean;
  settings: PublicAppSettings | null;
  onClose: () => void;
}

const PLATFORMS: Array<{ value: PlatformType; label: string }> = [
  { value: 'pc', label: 'PC' },
  { value: 'ps4', label: 'PlayStation' },
  { value: 'xbox', label: 'Xbox' },
  { value: 'switch', label: 'Switch' },
  { value: 'mobile', label: 'Mobile' },
];

export function SettingsModal({ open, settings, onClose }: SettingsModalProps) {
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [pollInterval, setPollInterval] = useState('15');
  const [statusMode, setStatusMode] = useState<'both' | 'ingame'>('both');
  const [platform, setPlatform] = useState<PlatformType>('pc');
  const [crossplay, setCrossplay] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open || !settings) return;
    setBotToken('');
    setChatId(settings.telegramChatId);
    setProxyUrl(settings.telegramProxyUrl);
    setPollInterval(String(settings.pollIntervalSeconds));
    setStatusMode(
      settings.allowedStatuses.includes('online') ? 'both' : 'ingame',
    );
    setPlatform(settings.platform);
    setCrossplay(settings.crossplay);
    setFeedback(null);
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const tgReady = Boolean(settings?.hasTelegramBotToken && settings?.telegramChatId);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const allowedStatuses: SellerStatus[] =
        statusMode === 'both' ? ['ingame', 'online'] : ['ingame'];
      await api.updateSettings({
        telegramBotToken: botToken.trim() || undefined,
        telegramChatId: chatId.trim(),
        telegramProxyUrl: proxyUrl.trim(),
        pollIntervalSeconds: Number(pollInterval),
        allowedStatuses,
        platform,
        crossplay,
      });
      setBotToken('');
      setFeedback({ type: 'ok', text: '设置已保存并立即生效' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '保存设置失败',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestTelegram = async () => {
    setFeedback(null);
    setTesting(true);
    try {
      await api.testTelegram({
        telegramBotToken: botToken.trim() || undefined,
        telegramChatId: chatId.trim(),
        telegramProxyUrl: proxyUrl.trim(),
      });
      setFeedback({ type: 'ok', text: '测试消息已发送，请查看 Telegram' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '测试发送失败',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#EAEAE7] bg-white shadow-[0_24px_64px_rgba(0,0,0,0.10)]">
        <div className="flex items-center justify-between border-b border-[#F1F1EE] px-6 py-4">
          <div>
            <h2
              id="settings-modal-title"
              className="text-[15px] font-semibold text-[#141413]"
            >
              监控与 Telegram 设置
            </h2>
            <p className="mt-0.5 text-[12px] text-[#9B9B96]">
              配置仅保存在本地 data/state.json（已加入 .gitignore）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#8A8A85] transition-colors hover:bg-[#F5F5F3] hover:text-[#141413]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="max-h-[80vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Telegram Section */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8A8A85]">
                Telegram 通知通道
              </h3>
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A85]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    tgReady ? 'bg-emerald-500' : 'border border-[#B8B8B2] bg-transparent'
                  }`}
                />
                {tgReady ? '已就绪' : '待配置'}
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]">
                Bot Token
                {settings?.hasTelegramBotToken && (
                  <span className="ml-2 font-mono text-[11px] font-normal text-emerald-700">
                    已保存 ({settings.telegramBotTokenMasked})
                  </span>
                )}
              </label>
              <input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder={
                  settings?.hasTelegramBotToken
                    ? '留空则保持当前 Token，输入新值可覆盖'
                    : '从 @BotFather 获取，例如 123456:ABC-DEF...'
                }
                className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3 py-2 font-mono text-[13px] text-[#141413] placeholder:font-sans placeholder:text-[#A8A8A3] focus:border-[#141413] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]">
                  Chat ID
                </label>
                <input
                  type="text"
                  value={chatId}
                  onChange={(e) => setChatId(e.target.value)}
                  placeholder="例如 123456789"
                  className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3 py-2 font-mono text-[13px] text-[#141413] placeholder:font-sans placeholder:text-[#A8A8A3] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]">
                  HTTP 代理（可选）
                </label>
                <input
                  type="text"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  placeholder="http://127.0.0.1:7890"
                  className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3 py-2 font-mono text-[13px] text-[#141413] placeholder:font-sans placeholder:text-[#A8A8A3] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <hr className="border-[#F1F1EE]" />

          {/* Monitor Rules Section */}
          <div className="space-y-3.5">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8A8A85]">
              市场筛选与轮询策略
            </h3>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]">
                卖家在线状态
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatusMode('both')}
                  className={`rounded-xl border px-3 py-2 text-left text-[13px] transition-colors ${
                    statusMode === 'both'
                      ? 'border-[#141413] bg-[#141413] text-white'
                      : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#D4D4CF]'
                  }`}
                >
                  游戏内 + 网页在线
                </button>
                <button
                  type="button"
                  onClick={() => setStatusMode('ingame')}
                  className={`rounded-xl border px-3 py-2 text-left text-[13px] transition-colors ${
                    statusMode === 'ingame'
                      ? 'border-[#141413] bg-[#141413] text-white'
                      : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#D4D4CF]'
                  }`}
                >
                  仅游戏内在线
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]">
                  目标平台
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as PlatformType)}
                  className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3 py-2 text-[13px] text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]">
                  轮询间隔（秒）
                </label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={pollInterval}
                  onChange={(e) => setPollInterval(e.target.value)}
                  className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3 py-2 font-mono text-[13px] tabular-nums text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3.5 py-2.5">
              <div>
                <div className="text-[13px] font-medium text-[#141413]">包含跨平台卖家 (Crossplay)</div>
                <div className="text-[11px] text-[#9B9B96]">
                  开启后将同时拉取支持跨平台交易的其他平台卖家
                </div>
              </div>
              <input
                type="checkbox"
                checked={crossplay}
                onChange={(e) => setCrossplay(e.target.checked)}
                className="h-4 w-4 accent-[#141413]"
              />
            </label>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                  : 'border-red-200 bg-red-50/70 text-red-700'
              }`}
            >
              {feedback.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Balanced Footer: Test notification left, Cancel & Save right */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F1EE] pt-4">
            <button
              type="button"
              onClick={handleTestTelegram}
              disabled={testing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3.5 text-[12.5px] font-medium text-[#5E5E5A] transition-colors hover:border-[#D4D4CF] hover:bg-white hover:text-[#141413] disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>发送测试通知</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center rounded-xl border border-[#EAEAE7] bg-white px-4 text-[13px] font-medium text-[#5E5E5A] transition-colors hover:bg-[#FAFAFA] hover:text-[#141413]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#18181B] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#2C2C30] disabled:opacity-50"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>保存设置</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
