import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PublicAppState, SseEventPayload } from '../../shared/types';
import { api } from './api';
import { AddItemModal } from './components/AddItemModal';
import { Header } from './components/Header';
import { NotificationModal } from './components/NotificationModal';
import { SettingsModal } from './components/SettingsModal';
import { WatchItemCard } from './components/WatchItemCard';

export default function App() {
  const [state, setState] = useState<PublicAppState | null>(null);
  const [connected, setConnected] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [logsModalOpen, setLogsModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);

  useEffect(() => {
    let active = true;

    api
      .getState()
      .then((initial) => {
        if (active) setState(initial);
      })
      .catch(() => {
        // SSE reconnect will hydrate state
      });

    const eventSource = new EventSource('/api/events');

    eventSource.onopen = () => {
      if (active) setConnected(true);
    };

    eventSource.onmessage = (event) => {
      if (!active) return;
      try {
        const parsed = JSON.parse(event.data) as SseEventPayload;
        if (parsed.type === 'state' && parsed.state) {
          setState(parsed.state);
          setConnected(true);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    eventSource.onerror = () => {
      if (active) setConnected(false);
    };

    return () => {
      active = false;
      eventSource.close();
    };
  }, []);

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      await api.checkAllWatchItems();
    } finally {
      setTimeout(() => setRefreshingAll(false), 600);
    }
  };

  const watchlist = state?.watchlist ?? [];
  const logs = state?.logs ?? [];
  const telegramReady = Boolean(
    state?.settings.hasTelegramBotToken && state?.settings.telegramChatId,
  );
  const activeMatchesCount = watchlist.reduce(
    (sum, item) => sum + item.matchingSellers.length,
    0,
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#141413]">
      <Header
        connected={connected}
        settings={state?.settings ?? null}
        catalog={state?.catalog ?? null}
        logCount={logs.length}
        refreshingAll={refreshingAll}
        onOpenAddModal={() => setAddModalOpen(true)}
        onOpenLogsModal={() => setLogsModalOpen(true)}
        onRefreshAll={() => void handleRefreshAll()}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto max-w-4xl px-5 py-6 sm:px-8">
        {/* Subtle overview strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#8A8A85]">
          <div className="flex items-center gap-4">
            <span>
              监控物品{' '}
              <strong className="font-mono font-semibold text-[#141413]">
                {watchlist.length}
              </strong>
            </span>
            <span>
              当前达标在线卖家{' '}
              <strong className="font-mono font-semibold text-[#141413]">
                {activeMatchesCount}
              </strong>
            </span>
          </div>

          {state && !telegramReady && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 text-[12px] text-[#8A8A85] transition-colors hover:text-[#141413]"
            >
              <span className="h-1.5 w-1.5 rounded-full border border-[#B8B8B2]" />
              <span>Telegram 待配置 · 前往设置</span>
            </button>
          )}
        </div>

        {/* Focused single-column pure-white watchlist */}
        <div className="space-y-4">
          {watchlist.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFDFDB] bg-white px-6 py-20 text-center">
              <p className="text-[14px] font-medium text-[#141413]">
                监控列表为空
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#8A8A85]">
                点击添加任意物品（例如{' '}
                <span className="font-medium text-[#141413]">Equinox Prime 一套</span> 或{' '}
                <span className="font-medium text-[#141413]">赋能·充沛</span>
                ）并设定白金基准价。出现低于或等于基准价的在线卖家时，将自动通过 Telegram 推送购买密语，并在卖家下线时静默移除。
              </p>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#18181B] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#2C2C30]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>添加监控物品</span>
              </button>
            </div>
          ) : (
            watchlist.map((item) => <WatchItemCard key={item.id} item={item} />)
          )}
        </div>
      </main>

      <AddItemModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
      />

      <NotificationModal
        open={logsModalOpen}
        logs={logs}
        telegramReady={telegramReady}
        onClose={() => setLogsModalOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={state?.settings ?? null}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
