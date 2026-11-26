import {
  Check,
  Copy,
  ExternalLink,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { WatchedItem } from '../../../shared/types';
import { api } from '../api';

interface WatchItemCardProps {
  item: WatchedItem;
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return '等待首次拉取';
  const date = new Date(iso);
  return date.toLocaleTimeString('zh-CN', { hour12: false });
}

export function WatchItemCard({ item }: WatchItemCardProps) {
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState(String(item.targetPrice));
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const hasMatches = item.matchingSellers.length > 0;

  const handleSavePrice = async () => {
    const parsed = Number(priceDraft);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setPriceDraft(String(item.targetPrice));
      setEditingPrice(false);
      return;
    }
    setBusy(true);
    try {
      await api.updateWatchItem(item.id, { targetPrice: Math.round(parsed) });
    } finally {
      setBusy(false);
      setEditingPrice(false);
    }
  };

  const handleToggleEnabled = async () => {
    setBusy(true);
    try {
      await api.updateWatchItem(item.id, { enabled: !item.enabled });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      await api.checkWatchItem(item.id);
    } finally {
      setChecking(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await api.deleteWatchItem(item.id);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyWhisper = async (offerId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(offerId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === offerId ? null : prev));
      }, 1800);
    } catch {
      // Fallback for non-HTTPS contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(offerId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === offerId ? null : prev));
      }, 1800);
    }
  };

  const priceGap =
    item.lowestMarketPrice !== null ? item.lowestMarketPrice - item.targetPrice : null;

  return (
    <article
      className={`rounded-2xl border bg-white transition-colors ${
        hasMatches && item.enabled
          ? 'border-[#18181B]/25 shadow-[0_2px_8px_rgba(0,0,0,0.03)]'
          : 'border-[#EAEAE7] shadow-[0_1px_2px_rgba(0,0,0,0.015)]'
      } ${!item.enabled ? 'opacity-65' : ''}`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F1EE] p-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#EAEAE7] bg-[#FAFAFA]">
            {item.thumb ? (
              <img
                src={item.thumb}
                alt={item.zhName}
                className="h-8 w-8 object-contain"
                loading="lazy"
              />
            ) : (
              <span className="text-[11px] font-medium text-[#9B9B96]">WF</span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[15px] font-semibold tracking-tight text-[#141413]">
                {item.zhName}
              </h2>
              {item.rankFilter !== null && (
                <span className="rounded-md border border-[#EAEAE7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[11px] text-[#5E5E5A]">
                  R{item.rankFilter}
                </span>
              )}
              <a
                href={`https://warframe.market/zh-hans/items/${item.slug}`}
                target="_blank"
                rel="noreferrer"
                title="在 warframe.market 打开"
                className="text-[#A8A8A3] transition-colors hover:text-[#141413]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <p className="mt-0.5 truncate text-[12px] text-[#9B9B96]">
              {item.enName}
              {' · '}
              更新 {formatRelativeTime(item.lastCheckedAt)}
            </p>
          </div>
        </div>

        {/* Benchmark & Action Controls */}
        <div className="flex items-center gap-2">
          {editingPrice ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSavePrice();
              }}
              className="flex items-center gap-1"
            >
              <input
                type="number"
                min={1}
                max={100000}
                value={priceDraft}
                onChange={(e) => setPriceDraft(e.target.value)}
                onBlur={() => void handleSavePrice()}
                autoFocus
                className="w-20 rounded-lg border border-[#141413] bg-white px-2 py-1 font-mono text-[13px] tabular-nums text-[#141413] focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPriceDraft(String(item.targetPrice));
                setEditingPrice(true);
              }}
              title="点击修改价格基准"
              className="group inline-flex items-center gap-1.5 rounded-lg border border-[#EAEAE7] bg-[#FAFAFA] px-2.5 py-1 font-mono text-[12px] tabular-nums text-[#141413] transition-colors hover:border-[#141413]"
            >
              <span>≤ {item.targetPrice} pt</span>
              <Pencil className="h-3 w-3 text-[#9B9B96] transition-colors group-hover:text-[#141413]" />
            </button>
          )}

          <button
            type="button"
            onClick={handleCheckNow}
            disabled={checking || busy}
            title="立即检查该物品"
            className="rounded-lg border border-[#EAEAE7] p-1.5 text-[#5E5E5A] transition-colors hover:border-[#D4D4CF] hover:bg-[#FAFAFA] hover:text-[#141413] disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleToggleEnabled}
            disabled={busy}
            title={item.enabled ? '暂停监控' : '恢复监控'}
            className="rounded-lg border border-[#EAEAE7] p-1.5 text-[#5E5E5A] transition-colors hover:border-[#D4D4CF] hover:bg-[#FAFAFA] hover:text-[#141413] disabled:opacity-40"
          >
            {item.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={busy}
            title="移除监控"
            className="rounded-lg border border-[#EAEAE7] p-1.5 text-[#9B9B96] transition-colors hover:border-red-200 hover:bg-red-50/50 hover:text-red-600 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:px-5">
        {item.lastError && (
          <div className="mb-3 rounded-lg border border-red-200/80 bg-red-50/40 px-3 py-2 text-[12px] text-red-700">
            {item.lastError}
          </div>
        )}

        {/* Market summary bar */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2 text-[#5E5E5A]">
            {hasMatches ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#141413]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                发现 {item.matchingSellers.length} 位符合条件的在线卖家
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#7A7A75]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D4D4CF]" />
                {item.lastCheckedAt ? '暂无低于或等于基准价的在线卖家' : '正在拉取实时挂单…'}
              </span>
            )}
          </div>

          <div className="font-mono text-[12px] tabular-nums text-[#8A8A85]">
            {item.lowestMarketPrice !== null ? (
              <>
                当前最低{' '}
                <span className="font-semibold text-[#141413]">
                  {item.lowestMarketPrice} pt
                </span>
                {priceGap !== null && priceGap > 0 && (
                  <span className="ml-1.5 text-[#9B9B96]">(+{priceGap} pt)</span>
                )}
                <span className="ml-2 text-[#C2C2BC]">|</span>
                <span className="ml-2">在线 {item.totalOnlineSellers} 位</span>
              </>
            ) : (
              <span>在线 {item.totalOnlineSellers} 位</span>
            )}
          </div>
        </div>

        {/* Qualifying sellers list */}
        {hasMatches && (
          <div className="divide-y divide-[#F1F1EE] overflow-hidden rounded-xl border border-[#EAEAE7]">
            {item.matchingSellers.map((seller) => {
              const copied = copiedId === seller.orderId;
              return (
                <div
                  key={seller.userId}
                  className="bg-white px-3.5 py-3 transition-colors hover:bg-[#FCFCFB]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          seller.status === 'ingame' ? 'bg-emerald-500' : 'bg-sky-400'
                        }`}
                      />
                      <span className="text-[13px] font-semibold text-[#141413]">
                        {seller.ingameName}
                      </span>
                      <span className="rounded bg-[#F5F5F3] px-1.5 py-0.5 text-[11px] text-[#5E5E5A]">
                        {seller.status === 'ingame' ? '游戏内' : '网页在线'}
                      </span>
                      <span className="font-mono text-[11px] uppercase text-[#9B9B96]">
                        {seller.platform}
                      </span>
                      <span className="font-mono text-[11px] text-[#9B9B96]">
                        ×{seller.quantity}
                      </span>
                      {typeof seller.rank === 'number' && (
                        <span className="font-mono text-[11px] text-[#9B9B96]">
                          R{seller.rank}
                        </span>
                      )}
                      {seller.isNew && (
                        <span className="rounded bg-[#18181B] px-1.5 py-0.5 text-[10px] font-medium text-white">
                          新
                        </span>
                      )}
                      {seller.priceDropped && (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700">
                          降价 {seller.previousPlatinum}→{seller.platinum}
                        </span>
                      )}
                    </div>

                    <span className="font-mono text-[15px] font-semibold tabular-nums text-[#141413]">
                      {seller.platinum} <span className="text-[12px] font-normal text-[#8A8A85]">pt</span>
                    </span>
                  </div>

                  {/* Whisper command box */}
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#F0F0EC] bg-[#FAFAFA] px-2.5 py-1.5">
                    <code className="truncate text-[11.5px] text-[#4A4A46]">
                      {seller.whisperMessage}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyWhisper(seller.orderId, seller.whisperMessage)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        copied
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-[#EAEAE7] bg-white text-[#141413] hover:border-[#141413]'
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3" />
                          已复制
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          复制密语
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}
