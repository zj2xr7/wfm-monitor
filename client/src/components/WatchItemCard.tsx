import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Layers,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

function formatRankBadge(rankFilter: number | null, maxRank?: number): string {
  if (rankFilter === null) return '不限等级';
  if (typeof maxRank === 'number' && rankFilter === maxRank) return `满级 R${rankFilter}`;
  if (rankFilter === 0) return '0 级';
  return `R${rankFilter}`;
}

export function WatchItemCard({ item }: WatchItemCardProps) {
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState(String(item.targetPrice));
  const [rankMenuOpen, setRankMenuOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const rankMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rankMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (rankMenuRef.current && !rankMenuRef.current.contains(e.target as Node)) {
        setRankMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [rankMenuOpen]);

  const hasMatches = item.matchingSellers.length > 0;
  const hasRankOptions = typeof item.maxRank === 'number' && item.maxRank > 0;

  const handleSavePrice = async () => {
    const parsed = Number(priceDraft);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setPriceDraft(String(item.targetPrice));
      setEditingPrice(false);
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await api.updateWatchItem(item.id, { targetPrice: Math.round(parsed) });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '修改基准价失败');
    } finally {
      setBusy(false);
      setEditingPrice(false);
    }
  };

  const handleSelectRank = async (nextRank: number | null) => {
    setRankMenuOpen(false);
    if (nextRank === item.rankFilter) return;
    setBusy(true);
    setActionError(null);
    try {
      await api.updateWatchItem(item.id, { rankFilter: nextRank });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '修改等级筛选失败');
    } finally {
      setBusy(false);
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
      {/* Card Header: vertically centered across icon, title text, and action controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F1EE] px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] p-1.5">
            {item.thumb ? (
              <img
                src={item.thumb}
                alt={item.zhName}
                className="block max-h-full max-w-full object-contain"
                loading="lazy"
              />
            ) : (
              <span className="text-[11px] font-medium leading-none text-[#9B9B96]">WF</span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-[15px] font-semibold leading-snug tracking-tight text-[#141413]">
                {item.zhName}
              </h2>
              {hasRankOptions && (
                <span className="inline-flex shrink-0 items-center rounded-md border border-[#EAEAE7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[11px] leading-none text-[#5E5E5A]">
                  {formatRankBadge(item.rankFilter, item.maxRank)}
                </span>
              )}
              <a
                href={`https://warframe.market/zh-hans/items/${item.slug}`}
                target="_blank"
                rel="noreferrer"
                title="在 warframe.market 打开"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#A8A8A3] transition-colors hover:bg-[#F5F5F3] hover:text-[#141413]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <p className="mt-0.5 truncate text-[12px] leading-snug text-[#9B9B96]">
              {item.enName}
              {' · '}
              更新 {formatRelativeTime(item.lastCheckedAt)}
            </p>
          </div>
        </div>

        {/* Benchmark, inline rank switcher, and action icons (uniform 32px height, centered with left text) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {hasRankOptions && (
            <div ref={rankMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setRankMenuOpen((prev) => !prev)}
                disabled={busy}
                title="切换监控等级"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EAEAE7] bg-[#FAFAFA] px-2.5 text-[12px] leading-none text-[#141413] transition-colors hover:border-[#141413] disabled:opacity-40"
              >
                <Layers className="h-3.5 w-3.5 text-[#7A7A75]" />
                <span className="font-mono">{formatRankBadge(item.rankFilter, item.maxRank)}</span>
                <ChevronDown className="h-3 w-3 text-[#9B9B96]" />
              </button>

              {rankMenuOpen && item.maxRank !== undefined && (
                <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-[#EAEAE7] bg-white p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.08)]">
                  <div className="mb-2 text-[11px] font-medium text-[#8A8A85]">
                    切换监控等级（0–{item.maxRank}）
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => void handleSelectRank(null)}
                      className={`inline-flex h-7 items-center rounded-md border px-2 text-[11.5px] transition-colors ${
                        item.rankFilter === null
                          ? 'border-[#18181B] bg-[#18181B] text-white'
                          : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#141413]'
                      }`}
                    >
                      不限
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSelectRank(0)}
                      className={`inline-flex h-7 items-center rounded-md border px-2 text-[11.5px] transition-colors ${
                        item.rankFilter === 0
                          ? 'border-[#18181B] bg-[#18181B] text-white'
                          : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#141413]'
                      }`}
                    >
                      0 级
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSelectRank(item.maxRank!)}
                      className={`inline-flex h-7 items-center rounded-md border px-2 text-[11.5px] transition-colors ${
                        item.rankFilter === item.maxRank
                          ? 'border-[#18181B] bg-[#18181B] text-white'
                          : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#141413]'
                      }`}
                    >
                      满级 R{item.maxRank}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 border-t border-[#F1F1EE] pt-2">
                    {Array.from({ length: item.maxRank + 1 }, (_, r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => void handleSelectRank(r)}
                        className={`inline-flex h-6 min-w-[26px] items-center justify-center rounded border px-1 font-mono text-[11px] tabular-nums transition-colors ${
                          item.rankFilter === r
                            ? 'border-[#18181B] bg-[#18181B] font-semibold text-white'
                            : 'border-[#EAEAE7] bg-white text-[#5E5E5A] hover:border-[#141413] hover:text-[#141413]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {editingPrice ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSavePrice();
              }}
              className="flex items-center"
            >
              <input
                type="number"
                min={1}
                max={100000}
                value={priceDraft}
                onChange={(e) => setPriceDraft(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                onBlur={() => void handleSavePrice()}
                autoFocus
                className="h-8 w-20 rounded-lg border border-[#141413] bg-white px-2 font-mono text-[13px] tabular-nums text-[#141413] focus:outline-none"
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
              className="group inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EAEAE7] bg-[#FAFAFA] px-2.5 font-mono text-[12px] leading-none tabular-nums text-[#141413] transition-colors hover:border-[#141413]"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAEAE7] text-[#5E5E5A] transition-colors hover:border-[#D4D4CF] hover:bg-[#FAFAFA] hover:text-[#141413] disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleToggleEnabled}
            disabled={busy}
            title={item.enabled ? '暂停监控' : '恢复监控'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAEAE7] text-[#5E5E5A] transition-colors hover:border-[#D4D4CF] hover:bg-[#FAFAFA] hover:text-[#141413] disabled:opacity-40"
          >
            {item.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={busy}
            title="移除监控"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAEAE7] text-[#9B9B96] transition-colors hover:border-red-200 hover:bg-red-50/50 hover:text-red-600 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:px-5">
        {(item.lastError || actionError) && (
          <div className="mb-3 rounded-lg border border-red-200/80 bg-red-50/40 px-3 py-2 text-[12px] text-red-700">
            {actionError || item.lastError}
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
                      <span className="rounded bg-[#F5F5F3] px-1.5 py-0.5 text-[11px] leading-none text-[#5E5E5A]">
                        {seller.status === 'ingame' ? '游戏内' : '网页在线'}
                      </span>
                      <span className="font-mono text-[11px] uppercase text-[#9B9B96]">
                        {seller.platform}
                      </span>
                      <span className="font-mono text-[11px] text-[#9B9B96]">
                        ×{seller.quantity}
                      </span>
                      {typeof seller.rank === 'number' && (
                        <span className="rounded bg-[#F5F5F3] px-1.5 py-0.5 font-mono text-[11px] leading-none text-[#5E5E5A]">
                          R{seller.rank}
                        </span>
                      )}
                      {seller.isNew && (
                        <span className="rounded bg-[#18181B] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white">
                          新
                        </span>
                      )}
                      {seller.priceDropped && (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-emerald-700">
                          降价 {seller.previousPlatinum}→{seller.platinum}
                        </span>
                      )}
                    </div>

                    <span className="font-mono text-[15px] font-semibold tabular-nums text-[#141413]">
                      {seller.platinum}{' '}
                      <span className="text-[12px] font-normal text-[#8A8A85]">pt</span>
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
                      className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] font-medium leading-none transition-colors ${
                        copied
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-[#EAEAE7] bg-white text-[#141413] hover:border-[#141413]'
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>复制密语</span>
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
