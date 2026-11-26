import { Loader2, Plus, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MarketItemSummary } from '../../../shared/types';
import { api } from '../api';

interface AddItemBarProps {
  onAdded: () => void;
}

export function AddItemBar({ onAdded }: AddItemBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MarketItemSummary[]>([]);
  const [selectedItem, setSelectedItem] = useState<MarketItemSummary | null>(null);
  const [targetPrice, setTargetPrice] = useState('50');
  const [rankFilter, setRankFilter] = useState<string>('');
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
    setRankFilter('');
    setDropdownOpen(false);
    setError(null);
  };

  const clearSelection = () => {
    setSelectedItem(null);
    setQuery('');
    setResults([]);
    setRankFilter('');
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

    setSubmitting(true);
    try {
      await api.addWatchItem({
        slug: candidate.slug,
        targetPrice: Math.round(parsedPrice),
        rankFilter: rankFilter === '' ? null : Number(rankFilter),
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

  const hasRankOptions =
    selectedItem?.maxRank !== undefined && selectedItem.maxRank > 0;

  return (
    <section className="rounded-2xl border border-[#EAEAE7] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] sm:p-5">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div ref={containerRef} className="relative flex-1">
          <label
            htmlFor="item-search-input"
            className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]"
          >
            搜索物品（支持中 / 英文）
          </label>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#9B9B96]" />
            <input
              id="item-search-input"
              type="text"
              value={query}
              onFocus={() => {
                if (results.length > 0 && !selectedItem) setDropdownOpen(true);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selectedItem) setSelectedItem(null);
                setError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="例如：Equinox Prime 一套 / Arcane Energize"
              autoComplete="off"
              className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] py-2.5 pr-9 pl-9 text-[14px] text-[#141413] placeholder:text-[#A8A8A3] transition-colors focus:border-[#141413] focus:bg-white focus:outline-none"
            />
            {searching ? (
              <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-[#9B9B96]" />
            ) : (
              query && (
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="清空搜索"
                  className="absolute right-2.5 rounded-md p-0.5 text-[#9B9B96] hover:bg-[#EFEFED] hover:text-[#141413]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>

          {dropdownOpen && results.length > 0 && (
            <ul
              role="listbox"
              className="absolute left-0 right-0 z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#EAEAE7] bg-white p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.06)]"
            >
              {results.map((item, idx) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectCandidate(item);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      idx === activeIndex ? 'bg-[#F5F5F3]' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#EAEAE7] bg-[#FAFAFA]">
                      {item.thumb ? (
                        <img
                          src={item.thumb}
                          alt=""
                          className="h-6 w-6 object-contain"
                          loading="lazy"
                        />
                      ) : (
                        <span className="text-[10px] text-[#9B9B96]">WF</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-[#141413]">
                        {item.zhName}
                      </div>
                      <div className="truncate text-[11px] text-[#9B9B96]">{item.enName}</div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {dropdownOpen && !searching && query.trim() && results.length === 0 && !selectedItem && (
            <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl border border-[#EAEAE7] bg-white px-4 py-3 text-[13px] text-[#9B9B96] shadow-[0_12px_32px_rgba(0,0,0,0.06)]">
              未找到匹配的物品，请尝试英文名或更短关键词
            </div>
          )}
        </div>

        {hasRankOptions && (
          <div className="sm:w-28">
            <label
              htmlFor="item-rank-select"
              className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]"
            >
              等级筛选
            </label>
            <select
              id="item-rank-select"
              value={rankFilter}
              onChange={(e) => setRankFilter(e.target.value)}
              className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] px-3 py-2.5 text-[14px] text-[#141413] transition-colors focus:border-[#141413] focus:bg-white focus:outline-none"
            >
              <option value="">不限</option>
              {Array.from({ length: (selectedItem.maxRank ?? 0) + 1 }, (_, r) => (
                <option key={r} value={String(r)}>
                  等级 {r}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="sm:w-36">
          <label
            htmlFor="target-price-input"
            className="mb-1.5 block text-[12px] font-medium text-[#5E5E5A]"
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
              className="w-full rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] py-2.5 pr-9 pl-3 font-mono text-[14px] tabular-nums text-[#141413] transition-colors focus:border-[#141413] focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[#9B9B96]">
              pt
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#2C2C30] disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          <span>添加监控</span>
        </button>
      </form>

      {error && (
        <p className="mt-2.5 text-[12px] text-red-600" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
