import React, { useState, useEffect } from 'react';
import { FileSignature, Eye, RefreshCw, CheckCircle2, Calendar, User, Building2, ShieldCheck } from 'lucide-react';
import { UserProfile } from './LoginModal';
import { fetchPendingReportsApi } from '../services/api';
import { ExtensionApprovalPanel } from './ExtensionApprovalPanel';
import { useToast } from '../context/ToastContext';

interface ApprovalsWorkspaceProps {
  currentUser: UserProfile | null;
  onOpenReportForReview: (report: any) => void;
  onOpenDigitalSign: (report: any) => void;
  onPendingCountChange?: (count: number) => void;
}

export const ApprovalsWorkspace: React.FC<ApprovalsWorkspaceProps> = ({
  currentUser,
  onOpenReportForReview,
  onOpenDigitalSign,
  onPendingCountChange
}) => {
  const { showToast } = useToast();
  const [pendingReports, setPendingReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPending = async () => {
    if (!currentUser?.id) return;
    setLoading(true);
    try {
      const res = await fetchPendingReportsApi(currentUser.id);
      if (res && res.success && Array.isArray(res.reports)) {
        setPendingReports(res.reports);
        onPendingCountChange?.(res.reports.length);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPending();
  }, [currentUser?.id]);

  if (!currentUser) return null;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 pb-16">
      {/* Báo cáo tuần chờ bạn ký duyệt */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <FileSignature className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Báo Cáo Tuần Chờ Bạn Phê Duyệt &amp; Ký Số
                {pendingReports.length > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-600 text-white">
                    {pendingReports.length}
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Xem nội dung chi tiết, ký số bằng Mã PIN 6 số hoặc trả lại kèm lý do chỉnh sửa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadPending}
            disabled={loading}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
            title="Tải lại"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : pendingReports.length === 0 ? (
            <div className="text-center py-10 text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="w-9 h-9 mx-auto mb-2 text-emerald-500 opacity-75" />
              <p className="text-xs font-semibold">Hiện không có báo cáo tuần nào chờ bạn ký duyệt.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingReports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        Tuần {r.week_number}/{r.year}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
                        {r.approval_status === 'PARTIALLY_SIGNED' ? 'Đang ký tiếp nối' : 'Chờ phê duyệt'}
                      </span>
                      {r.report_type === 'CONSOLIDATED_OFFICE' && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                          Tổng hợp NĐ30
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {r.author_name || r.nguoi_lap || 'Cán bộ'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {r.department_name || 'Văn phòng'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenReportForReview(r)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Mở xem</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDigitalSign(r)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Ký số / Trả lại</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Đề xuất gia hạn tiến độ chờ lãnh đạo duyệt */}
      <ExtensionApprovalPanel
        currentUserId={currentUser.id}
        onNotify={(msg, type) => showToast(msg, type)}
      />
    </div>
  );
};
