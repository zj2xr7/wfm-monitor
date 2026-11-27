import { Bell, ChevronDown, ChevronUp, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { NotificationLogEntry } from '../../../shared/types';
import { api } from '../api';

interface NotificationModalProps {
  open: boolean;
  logs: NotificationLogEntry[];
  telegramReady: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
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

export function NotificationModal({
  open,
  logs,
  telegramReady,
  onClose,
  onOpenSettings,
}: NotificationModalProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleClear = async () => {
    setClearing(true);
    try {
      await api.clearLogs();
      setExpandedId(null);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#EAEAE7] bg-white shadow-[0_24px_64px_rgba(0,0,0,0.10)]">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#F1F1EE] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-[#5E5E5A]" />
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="notification-modal-title"
                  className="text-[15px] font-semibold text-[#141413]"
                >
                  Telegram 推送记录
                </h2>
                <span className="font-mono text-[11.5px] text-[#9B9B96]">
                  {logs.length}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[#9B9B96]">
                保留最近 100 条新卖家推送、下线静默更新与测试回执
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {logs.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClear()}
                disabled={clearing}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] text-[#8A8A85] transition-colors hover:bg-[#F5F5F3] hover:text-[#141413] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>清空</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭推送记录"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#8A8A85] transition-colors hover:bg-[#F5F5F3] hover:text-[#141413]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto">
          {logs.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-[14px] font-medium text-[#141413]">暂无推送记录</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-[#9B9B96]">
                配置 Telegram 并触发价格基准后，新增卖家通知与下线静默更新将在此实时记录。
              </p>
              {!telegramReady && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="mt-4 inline-flex h-8 items-center rounded-lg border border-[#EAEAE7] bg-[#FAFAFA] px-3.5 text-[12px] font-medium text-[#141413] transition-colors hover:border-[#141413] hover:bg-white"
                >
                  前往配置 Telegram
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[#F1F1EE]">
              {logs.map((entry) => {
                const meta = ACTION_META[entry.action];
                const expanded = expandedId === entry.id;
                const timeStr = new Date(entry.timestamp).toLocaleTimeString('zh-CN', {
                  hour12: false,
                });

                return (
                  <li key={entry.id} className="px-6 py-3.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : entry.id)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="truncate text-[13.5px] font-medium text-[#141413]">
                            {entry.itemName}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-[#9B9B96]">
                          <span>{timeStr}</span>
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </div>
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#6B6B68]">{entry.summary}</p>
                    </button>

                    {expanded && (
                      <pre className="mt-2.5 overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-[#EAEAE7] bg-[#FAFAFA] p-3 font-mono text-[11.5px] leading-relaxed text-[#444440]">
                        {entry.messagePreview}
                      </pre>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
