import { Plus, RefreshCw, Send, SlidersHorizontal } from 'lucide-react';
import type { CatalogMeta, PublicAppSettings } from '../../../shared/types';

interface HeaderProps {
  connected: boolean;
  settings: PublicAppSettings | null;
  catalog: CatalogMeta | null;
  refreshingAll: boolean;
  onOpenAddModal: () => void;
  onRefreshAll: () => void;
  onOpenSettings: () => void;
}

export function Header({
  connected,
  settings,
  catalog,
  refreshingAll,
  onOpenAddModal,
  onRefreshAll,
  onOpenSettings,
}: HeaderProps) {
  const tgReady = Boolean(settings?.hasTelegramBotToken && settings?.telegramChatId);
  const statusDesc =
    settings?.allowedStatuses.includes('online') && settings?.allowedStatuses.includes('ingame')
      ? '游戏内 + 网页在线'
      : settings?.allowedStatuses.includes('ingame')
        ? '仅游戏内'
        : '仅网页在线';

  return (
    <header className="sticky top-0 z-30 border-b border-[#EAEAE7] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#EAEAE7] bg-[#FAFAFA]">
            <span className="h-2 w-2 rounded-full bg-[#141413]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#141413]">
                WFM 价格监控
              </h1>
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#EAEAE7] bg-[#FAFAFA] px-2 py-0.5 text-[11px] text-[#5E5E5A]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    connected ? 'bg-emerald-500' : 'bg-neutral-300'
                  }`}
                />
                {connected ? '实时连接' : '重连中'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[12px] text-[#9B9B96]">
              {settings
                ? `${settings.platform.toUpperCase()}${settings.crossplay ? ' · 跨平台' : ''} · ${statusDesc} · 每 ${settings.pollIntervalSeconds} 秒轮询`
                : '正在同步监控状态…'}
              {catalog && catalog.totalItems > 0 ? ` · 物品库 ${catalog.totalItems}` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#18181B] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#2C2C30]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>添加监控</span>
          </button>

          <button
            type="button"
            onClick={onRefreshAll}
            disabled={refreshingAll}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#EAEAE7] bg-white px-3 text-[13px] font-medium text-[#141413] transition-colors hover:border-[#D4D4CF] hover:bg-[#FAFAFA] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${refreshingAll ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">立即检查</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#EAEAE7] bg-white px-3 text-[13px] font-medium text-[#141413] transition-colors hover:border-[#D4D4CF] hover:bg-[#FAFAFA]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#5E5E5A]" />
            <span>设置</span>
            <span
              title={tgReady ? 'Telegram 已配置' : '尚未配置 Telegram 通知'}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] ${
                tgReady
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-[#F5F5F3] text-[#8A8A85]'
              }`}
            >
              <Send className="h-2.5 w-2.5 shrink-0" />
              <span className="hidden lg:inline">{tgReady ? '已连接' : '未配置'}</span>
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
