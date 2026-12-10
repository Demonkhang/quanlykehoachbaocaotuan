import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle2, XCircle, RefreshCw, Calendar, User, AlertCircle } from 'lucide-react';
import { fetchPendingExtensionsApi, approveTaskExtensionApi } from '../services/api';

export interface PendingExtensionItem {
  id: string;
  task_id: string;
  task_code: string;
  task_title: string;
  requester_id: string;
  requester_name: string;
  approver_id: string;
  old_due_date: string;
  requested_due_date: string;
  reason: string;
  status: string;
  created_at: string;
}

interface ExtensionApprovalPanelProps {
  currentUserId: string;
  onChanged?: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const ExtensionApprovalPanel: React.FC<ExtensionApprovalPanelProps> = ({
  currentUserId,
  onChanged,
  onNotify
}) => {
  const [items, setItems] = useState<PendingExtensionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadExtensions = async () => {
    setLoading(true);
    try {
      const res = await fetchPendingExtensionsApi();
      if (res.success && Array.isArray(res.extensions)) {
        setItems(res.extensions);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExtensions();
  }, [currentUserId]);

  const handleAction = async (extId: string, action: 'APPROVE' | 'REJECT') => {
    setProcessingId(extId);
    try {
      const res = await approveTaskExtensionApi({
        extension_id: extId,
        approver_id: currentUserId,
        action
      });
      if (res.success) {
        setItems((prev) => prev.filter((item) => item.id !== extId));
        onNotify?.(
          action === 'APPROVE' ? 'Đã phê duyệt gia hạn nhiệm vụ thành công!' : 'Đã từ chối đề xuất gia hạn.',
          'success'
        );
        onChanged?.();
      } else {
        onNotify?.(res.error || 'Không thể xử lý đề xuất gia hạn', 'error');
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Đề Xuất Gia Hạn Tiến Độ Chờ Duyệt
              {items.length > 0 && (
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-500 text-white">
                  {items.length}
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Xem xét lý do và phê duyệt điều chỉnh hạn hoàn thành cho cán bộ
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadExtensions}
          disabled={loading}
          className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          title="Tải lại danh sách"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="p-4">
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-8 text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500 opacity-70" />
            <p className="text-xs font-semibold">Không có đề xuất gia hạn nào đang chờ xử lý.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold font-mono">
                      {item.task_code}
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {item.task_title}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      {item.requester_name}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-amber-500" />
                      Hạn cũ: <strong>{item.old_due_date || 'Chưa đặt'}</strong> → Đề xuất:{' '}
                      <strong className="text-indigo-600 dark:text-indigo-400">{item.requested_due_date}</strong>
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-700 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{item.reason}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => handleAction(item.id, 'REJECT')}
                    className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Từ chối</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => handleAction(item.id, 'APPROVE')}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Duyệt gia hạn</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
