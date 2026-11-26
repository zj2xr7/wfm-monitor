import { Bell, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { NotificationLogEntry } from '../../../shared/types';
import { api } from '../api';

interface NotificationFeedProps {
  logs: NotificationLogEntry[];
}

const ACTION_META: Record<
  NotificationLogEntry['action'],
  { label: string; badgeClass: string }
> = {
  send_new: {
    label: '新通知',
    badgeClass: 'bg-[#18181B] text-white',
  },
  edit_existing: {
    label: '静默更新',
    badgeClass: 'border border-[#EAEAE7] bg-[#FAFAFA] text-[#5E5E5A]',
  },
  test: {
    label: '测试',
    badgeClass: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  error: {
    label: '异常',
    badgeClass: 'border border-red-200 bg-red-50 text-red-700',
  },
};

export function NotificationFeed({ logs }: NotificationFeedProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const handleClear = async () => {
    setClearing(true);
    try {
      await api.clearLogs();
    } finally {
      setClearing(false);
    }
  };

  return (
    <aside className="rounded-2xl border border-[#EAEAE7] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.015)]">
      <div className="flex items-center justify-between border-b border-[#F1F1EE] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#5E5E5A]" />
          <h2 className="text-[14px] font-semibold text-[#141413]">Telegram 推送记录</h2>
          <span className="font-mono text-[11px] text-[#9B9B96]">{logs.length}</span>
        </div>

        {logs.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={clearing}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#9B9B96] transition-colors hover:bg-[#F5F5F3] hover:text-[#141413]"
          >
            <Trash2 className="h-3 w-3" />
            清空
          </button>
        )}
      </div>

      {logs.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-[13px] text-[#8A8A85]">暂无推送记录</p>
          <p className="mt-1 text-[12px] text-[#B0B0AA]">
            配置 Telegram 并触发价格基准后，新增卖家与下线静默更新将在此实时显示。
          </p>
        </div>
      ) : (
        <ul className="max-h-[560px] divide-y divide-[#F1F1EE] overflow-y-auto">
          {logs.map((entry) => {
            const meta = ACTION_META[entry.action];
            const expanded = expandedId === entry.id;
            const timeStr = new Date(entry.timestamp).toLocaleTimeString('zh-CN', {
              hour12: false,
            });

            return (
              <li key={entry.id} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : entry.id)}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="truncate text-[13px] font-medium text-[#141413]">
                        {entry.itemName}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#9B9B96]">
                      <span>{timeStr}</span>
                      {expanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[12px] text-[#6B6B68]">{entry.summary}</p>
                </button>

                {expanded && (
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-[#EAEAE7] bg-[#FAFAFA] p-2.5 font-mono text-[11px] leading-relaxed text-[#444440]">
                    {entry.messagePreview}
                  </pre>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
