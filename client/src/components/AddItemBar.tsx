import { Layers, Loader2, Plus, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MarketItemSummary } from '../../../shared/types';
import { api } from '../api';

interface AddItemBarProps {
  onAdded: () => void;
}

function getItemKindBadge(item: MarketItemSummary): string | null {
  const hasRank = typeof item.maxRank === 'number' && item.maxRank > 0;
  if (item.tags.includes('arcane_enhancement')) {
    return hasRank ? `赋能 · 0–${item.maxRank} 级` : '赋能';
  }
  if (item.tags.includes('mod')) {
    return hasRank ? `Mod · 0–${item.maxRank} 级` : 'Mod';
  }
  if (hasRank) {
    return `0–${item.maxRank} 级`;
  }
  if (item.tags.includes('set')) {
    return '套装';
  }
  return null;
}

function getRankSummaryLabel(rankFilter: number | null, maxRank?: number): string {
  if (rankFilter === null) return '不限等级';
  if (typeof maxRank === 'number' && rankFilter === maxRank) return `满级 R${rankFilter}`;
  if (rankFilter === 0) return '0 级（未升级）';
  return `等级 ${rankFilter}`;
}

export function AddItemBar({ onAdded }: AddItemBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MarketItemSummary[]>([]);
  const [selectedItem, setSelectedItem] = useState<MarketItemSummary | null>(null);
  const [targetPrice, setTargetPrice] = useState('50');
  const [rankFilter, setRankFilter] = useState<number | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (selectedItem && query === selectedItem.zhName) {
      return;
    }

    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await api.searchItems(trimmed, 12);
        if (!cancelled) {
          setResults(res.items);
          setActiveIndex(0);
          setDropdownOpen(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedItem]);

  const selectCandidate = (item: MarketItemSummary) => {
    setSelectedItem(item);
    setQuery(item.zhName);
    // Default to max rank for ranked mods/arcanes so high-value maxed items aren't flooded by R0 listings
    setRankFilter(
      typeof item.maxRank === 'number' && item.maxRank > 0 ? item.maxRank : null,
    );
    setDropdownOpen(false);
    setError(null);
  };

  const clearSelection = () => {
    setSelectedItem(null);
    setQuery('');
    setResults([]);
    setRankFilter(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const candidate = selectedItem || results[0];
    if (!candidate) {
      setError('请先从搜索下拉列表中选择一个 Warframe 物品');
      return;
    }

    const parsedPrice = Number(targetPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
      setError('请输入有效的白金基准价（≥ 1）');
      return;
    }

    const effectiveRank =
      typeof candidate.maxRank === 'number' && candidate.maxRank > 0
        ? rankFilter
        : null;

    setSubmitting(true);
    try {
      await api.addWatchItem({
        slug: candidate.slug,
        targetPrice: Math.round(parsedPrice),
        rankFilter: effectiveRank,
      });
      clearSelection();
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && !selectedItem) {
      e.preventDefault();
      selectCandidate(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const maxRank = selectedItem?.maxRank;
  const hasRankOptions = typeof maxRank === 'number' && maxRank > 0;
  const selectedBadge = selectedItem ? getItemKindBadge(selectedItem) : null;

  return (
    <section className="rounded-2xl border border-[#EAEAE7] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Subtle section header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2F2EF] px-5 py-3.5">
        <h2 className="text-[13px] font-semibold tracking-tight text-[#141413]">
          添加物品监控
        </h2>
        <span className="text-[11.5px] text-[#9B9B96]">
          支持中英文搜索 · Mod 与赋能可按不同等级独立监控
        </span>
      </div>

      <form onSubmit={handleSubmit} className="p-5">
        {/* Tier 1: Full-width bilingual search + selected item preview */}
        <div ref={containerRef} className="relative">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9B9B96]" />
            <input
              id="item-search-input"
              type="text"
              value={query}
              onFocus={() => {
                if (results.length > 0 && !selectedItem) setDropdownOpen(true);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selectedItem) {
                  setSelectedItem(null);
                  setRankFilter(null);
                }
                setError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="搜索物品名称，例如：Equinox Prime 一套、赋能·充沛、盲怒 / Arcane Energize"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] pr-10 pl-10 text-[14px] text-[#141413] placeholder:text-[#A8A8A3] transition-colors focus:border-[#141413] focus:bg-white focus:outline-none"
            />
            {searching ? (
              <Loader2 className="absolute right-3.5 h-4 w-4 animate-spin text-[#9B9B96]" />
            ) : (
              query && (
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="清空搜索"
                  className="absolute right-2.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-[#9B9B96] transition-colors hover:bg-[#EFEFED] hover:text-[#141413]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>

          {dropdownOpen && results.length > 0 && (
            <ul
              role="listbox"
              className="absolute left-0 right-0 z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-[#EAEAE7] bg-white p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.07)]"
            >
              {results.map((item, idx) => {
                const badge = getItemKindBadge(item);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectCandidate(item);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                        idx === activeIndex ? 'bg-[#F5F5F3]' : 'hover:bg-[#FAFAFA]'
                      }`}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#EAEAE7] bg-[#FAFAFA] p-1">
                        {item.thumb ? (
                          <img
                            src={item.thumb}
                            alt=""
                            className="block max-h-full max-w-full object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-[10px] text-[#9B9B96]">WF</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium text-[#141413]">
                          {item.zhName}
                        </div>
                        <div className="truncate text-[11.5px] text-[#9B9B96]">{item.enName}</div>
                      </div>
                      {badge && (
                        <span className="shrink-0 rounded-md border border-[#EAEAE7] bg-[#FAFAFA] px-2 py-0.5 text-[11px] text-[#5E5E5A]">
                          {badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {dropdownOpen && !searching && query.trim() && results.length === 0 && !selectedItem && (
            <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl border border-[#EAEAE7] bg-white px-4 py-3 text-[13px] text-[#9B9B96] shadow-[0_14px_36px_rgba(0,0,0,0.07)]">
              未找到匹配的物品，请尝试英文名或更短关键词
            </div>
          )}
        </div>

        {/* Selected item confirmation chip */}
        {selectedItem && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#EAEAE7] bg-white p-1">
                {selectedItem.thumb ? (
                  <img
                    src={selectedItem.thumb}
                    alt={selectedItem.zhName}
                    className="block max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] text-[#9B9B96]">WF</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-[13.5px] font-semibold text-[#141413]">
                    {selectedItem.zhName}
                  </span>
                  {selectedBadge && (
                    <span className="rounded-md border border-[#E4E4E0] bg-white px-1.5 py-0.5 text-[11px] text-[#5E5E5A]">
                      {selectedBadge}
                    </span>
                  )}
                </div>
                <p className="truncate text-[11.5px] text-[#8A8A85]">
                  {selectedItem.enName}
                  {hasRankOptions ? ` · 已选：${getRankSummaryLabel(rankFilter, maxRank)}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearSelection}
              className="shrink-0 rounded-lg px-2 py-1 text-[12px] text-[#7A7A75] transition-colors hover:bg-white hover:text-[#141413]"
            >
              更换
            </button>
          </div>
        )}

        {/* Tier 2: Rank filter (left) + Target price & submit (right) */}
        <div className="mt-4 flex flex-col gap-4 border-t border-[#F2F2EF] pt-4 lg:flex-row lg:items-end lg:justify-between">
          {/* Rank filter area */}
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-[#5E5E5A]">
              <Layers className="h-3.5 w-3.5 text-[#8A8A85]" />
              <span>等级筛选</span>
              {hasRankOptions && (
                <span className="ml-1 font-normal text-[#9B9B96]">
                  · 可点选快捷预设或任意精确等级
                </span>
              )}
            </div>

            {hasRankOptions ? (
              <div className="space-y-2">
                {/* Quick presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRankFilter(null)}
                    className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
                      rankFilter === null
                        ? 'border-[#18181B] bg-[#18181B] text-white'
                        : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#D4D4CF] hover:bg-white hover:text-[#141413]'
                    }`}
                  >
                    不限等级
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankFilter(0)}
                    className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
                      rankFilter === 0
                        ? 'border-[#18181B] bg-[#18181B] text-white'
                        : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#D4D4CF] hover:bg-white hover:text-[#141413]'
                    }`}
                  >
                    0 级（未升级）
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankFilter(maxRank)}
                    className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
                      rankFilter === maxRank
                        ? 'border-[#18181B] bg-[#18181B] text-white'
                        : 'border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A] hover:border-[#D4D4CF] hover:bg-white hover:text-[#141413]'
                    }`}
                  >
                    满级（R{maxRank}）
                  </button>
                </div>

                {/* Exact rank pill strip */}
                <div
                  role="group"
                  aria-label="精确等级选择"
                  className="flex flex-wrap items-center gap-1"
                >
                  {Array.from({ length: maxRank + 1 }, (_, r) => {
                    const active = rankFilter === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRankFilter(r)}
                        title={r === maxRank ? `满级 (等级 ${r})` : `等级 ${r}`}
                        className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md border px-1.5 font-mono text-[11.5px] tabular-nums transition-colors ${
                          active
                            ? 'border-[#18181B] bg-[#18181B] font-semibold text-white'
                            : 'border-[#EAEAE7] bg-white text-[#6B6B68] hover:border-[#141413] hover:text-[#141413]'
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex h-10 items-center rounded-xl border border-dashed border-[#E6E6E2] bg-[#FAFAFA] px-3.5 text-[12px] text-[#9B9B96]">
                {selectedItem
                  ? '该物品无等级区分，将监控所有符合价格的在线卖单'
                  : '选中 Mod 或赋能后，将在此展开 0 级 / 满级 / 指定等级选项'}
              </div>
            )}
          </div>

          {/* Price + Submit */}
          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="sm:w-40">
              <label
                htmlFor="target-price-input"
                className="mb-2 block text-[12px] font-medium text-[#5E5E5A]"
              >
                价格基准（≤ 白金）
              </label>
              <div className="relative">
                <input
                  id="target-price-input"
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] pr-9 pl-3 font-mono text-[14px] tabular-nums text-[#141413] transition-colors focus:border-[#141413] focus:bg-white focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[#9B9B96]">
                  pt
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#2C2C30] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>添加监控</span>
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-3 text-[12px] text-red-600" role="alert">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
