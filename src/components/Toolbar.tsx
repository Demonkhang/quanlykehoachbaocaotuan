import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Save,
  ChevronDown,
  FileText,
  FileSpreadsheet,
  Printer,
  Download,
  Upload,
  History,
  Share2,
  Send,
  FileSignature,
  ArrowRight,
  RotateCcw,
  Trash2,
  MoreHorizontal,
  RefreshCw,
  Undo2,
  Redo2,
  CheckCircle2,
  Clock,
  MessageCircle,
  ClipboardList,
  Sparkles,
  CalendarRange
} from 'lucide-react';
import { ReportMetadata, toInputDate } from '../utils/reportUtils';
import { getNextIsoWeek, getPrevIsoWeek, getIsoWeekDateRange } from '../utils/weekUtils';
import { UserProfile } from './LoginModal';

interface ToolbarProps {
  metadata: ReportMetadata;
  setMetadata: React.Dispatch<React.SetStateAction<ReportMetadata>>;
  recentlyCreatedWeek?: number | null;
  onSync: () => void;
  onReset: () => void;
  onRestore: () => void;
  syncedAt: string;
  totalTasks: number;
  onGenerateWord: () => void;
  onOpenPreview: () => void;
  onOpenGuide: () => void;
  isLoading: boolean;
  onImportFile: (file: File) => void;
  onExportExcel: () => void;
  onClearAll?: () => void;
  onOpenSendZalo?: () => void;

  currentUser: UserProfile | null;
  userPermission?: 'OWNER' | 'ADMIN' | 'EDIT' | 'VIEW' | 'NO_ACCESS';
  onOpenLogin: () => void;
  onOpenHistory: () => void;
  onOpenCarryOver: () => void;
  onOpenKanbanPlanner?: () => void;
  onOpenStandaloneTaskKanban?: () => void;
  onOpenAdmin: () => void;
  onOpenShare?: () => void;
  onSave: () => void;
  onSwitchToPersonalReport?: () => void;

  reportType?: 'SINGLE' | 'CONSOLIDATED_OFFICE';
  activeTeamCode?: 'VAN_THU' | 'CDS' | 'OFFICE_MASTER';
  onOpenReportChoice?: () => void;
  onSelectTeamCode?: (teamCode: 'VAN_THU' | 'CDS' | 'OFFICE_MASTER') => void;
  onOpenDocInspectionModal?: () => void;
  onOpenApprovalChain?: () => void;
  onOpenDigitalSignature?: () => void;
  onOpenSignatureSetup?: () => void;
  onOpenMonthlyReport?: () => void;

  // Phase 3 & 4 additions
  isDirty?: boolean;
  isAutoSaving?: boolean;
  approvalStatus?: string;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onOpenAiAssistant?: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  metadata,
  setMetadata,
  onSync,
  onRestore,
  syncedAt,
  onGenerateWord,
  onOpenPreview,
  isLoading,
  onImportFile,
  onExportExcel,
  onClearAll,
  onOpenSendZalo,
  currentUser,
  userPermission,
  onOpenHistory,
  onOpenCarryOver,
  onOpenShare,
  onSave,
  onSwitchToPersonalReport,
  reportType = 'SINGLE',
  activeTeamCode = 'OFFICE_MASTER',
  onOpenReportChoice,
  onSelectTeamCode,
  onOpenDocInspectionModal,
  onOpenApprovalChain,
  onOpenDigitalSignature,
  onOpenMonthlyReport,
  isDirty = false,
  isAutoSaving = false,
  approvalStatus = 'DRAFT',
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onOpenAiAssistant
}) => {
  const [openMenu, setOpenMenu] = useState<'meta' | 'workflow' | 'export' | 'more' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const isReadOnly = userPermission === 'VIEW' || (approvalStatus === 'APPROVED' && currentUser?.role !== 'ADMIN');
  const isSharedOther =
    metadata.account_id && currentUser && metadata.account_id !== currentUser.id;

  const updateWeekAndYear = (nextWeek: number, nextYear: number) => {
    const range = getIsoWeekDateRange(nextWeek, nextYear);
    const nextIso = getNextIsoWeek(nextWeek, nextYear);
    setMetadata((prev) => ({
      ...prev,
      tuan: nextWeek,
      nam: nextYear,
      tuan_tiep: nextIso.week,
      tu_ngay: range.tu_ngay,
      den_ngay: range.den_ngay
    }));
  };

  const handlePrevWeek = () => {
    const prev = getPrevIsoWeek(Number(metadata.tuan || 1), Number(metadata.nam || new Date().getFullYear()));
    updateWeekAndYear(prev.week, prev.year);
  };

  const handleNextWeek = () => {
    const next = getNextIsoWeek(Number(metadata.tuan || 1), Number(metadata.nam || new Date().getFullYear()));
    updateWeekAndYear(next.week, next.year);
  };

  const statusBadge = () => {
    if (approvalStatus === 'APPROVED') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          Đã phê duyệt
        </span>
      );
    }
    if (approvalStatus === 'PENDING_APPROVAL' || approvalStatus === 'PARTIALLY_SIGNED') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          Chờ duyệt
        </span>
      );
    }
    if (approvalStatus === 'RETURNED') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
          Trả lại sửa
        </span>
      );
    }
    return null;
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => currentYear - 2 + i);

  return (
    <div ref={barRef} className="shrink-0 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
      {/* Shared Report Context Strip (chỉ hiển thị khi đang mở báo cáo của người khác) */}
      {isSharedOther && (
        <div className="px-4 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-200/80 dark:border-indigo-900 flex items-center justify-between gap-2 text-xs text-indigo-800 dark:text-indigo-200">
          <span>
            Đang mở báo cáo của <strong>{metadata.nguoi_lap || 'đồng nghiệp'}</strong> (Quyền:{' '}
            <strong>{userPermission === 'EDIT' ? 'Chỉnh sửa' : userPermission === 'ADMIN' ? 'Quản trị' : 'Chỉ xem'}</strong>)
          </span>
          {onSwitchToPersonalReport && (
            <button
              type="button"
              onClick={onSwitchToPersonalReport}
              className="px-2.5 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer"
            >
              Về báo cáo của tôi
            </button>
          )}
        </div>
      )}

      {/* Single-Row Clean 56px Action Bar */}
      <div className="min-h-[54px] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* LEFT: Week Stepper + Form Switcher + Metadata Popover */}
        <div className="flex flex-wrap items-center gap-2">
          {/* ISO Week Stepper */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5">
            <button
              type="button"
              onClick={handlePrevWeek}
              title="Tuần trước"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="px-2 text-xs font-extrabold text-slate-900 dark:text-white whitespace-nowrap select-none">
              Tuần {metadata.tuan} / {metadata.nam}
            </div>
            <button
              type="button"
              onClick={handleNextWeek}
              title="Tuần tiếp theo"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Form Mode Pill */}
          {onOpenReportChoice && (
            <button
              type="button"
              onClick={onOpenReportChoice}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                reportType === 'CONSOLIDATED_OFFICE'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Đổi mẫu báo cáo (Cá nhân / Tổng hợp NĐ30)"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {reportType === 'CONSOLIDATED_OFFICE' ? 'Tổng hợp NĐ30' : 'Báo cáo Đơn'}
              </span>
            </button>
          )}

          {/* Team Selector when Consolidated */}
          {reportType === 'CONSOLIDATED_OFFICE' && onSelectTeamCode && (
            <select
              value={activeTeamCode}
              onChange={(e) => onSelectTeamCode(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="OFFICE_MASTER">Master 2 Tổ</option>
              <option value="VAN_THU">Tổ Văn thư</option>
              <option value="CDS">Tổ CĐS</option>
            </select>
          )}

          {/* Metadata Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'meta' ? null : 'meta')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                openMenu === 'meta'
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Thông tin chung</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {openMenu === 'meta' && (
              <div className="absolute left-0 mt-2 w-80 sm:w-96 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl z-40 space-y-3 text-xs animate-fadeIn">
                <div className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                  <span>Thông tin kỳ báo cáo</span>
                  <span className="text-[11px] font-normal text-slate-400">Tuần {metadata.tuan}/{metadata.nam}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Tuần</label>
                    <input
                      type="number"
                      min={1}
                      max={53}
                      value={metadata.tuan}
                      onChange={(e) => {
                        const w = Math.max(1, Math.min(53, parseInt(e.target.value, 10) || 1));
                        updateWeekAndYear(w, Number(metadata.nam || currentYear));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Năm</label>
                    <select
                      value={metadata.nam}
                      onChange={(e) => updateWeekAndYear(Number(metadata.tuan || 1), parseInt(e.target.value, 10))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Từ ngày</label>
                    <input
                      type="text"
                      value={metadata.tu_ngay || ''}
                      onChange={(e) => setMetadata((p) => ({ ...p, tu_ngay: e.target.value }))}
                      placeholder="dd/MM/yyyy"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Đến ngày</label>
                    <input
                      type="text"
                      value={metadata.den_ngay || ''}
                      onChange={(e) => setMetadata((p) => ({ ...p, den_ngay: e.target.value }))}
                      placeholder="dd/MM/yyyy"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Ngày lập</label>
                    <input
                      type="date"
                      value={toInputDate(metadata.ngay_lap)}
                      onChange={(e) => setMetadata((p) => ({ ...p, ngay_lap: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Người lập</label>
                    <input
                      type="text"
                      value={metadata.nguoi_lap || ''}
                      onChange={(e) => setMetadata((p) => ({ ...p, nguoi_lap: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Kính gửi</label>
                  <input
                    type="text"
                    value={metadata.kinh_gui || ''}
                    onChange={(e) => setMetadata((p) => ({ ...p, kinh_gui: e.target.value }))}
                    placeholder="Lãnh đạo Văn Phòng."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                {reportType === 'CONSOLIDATED_OFFICE' && onOpenDocInspectionModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenDocInspectionModal();
                    }}
                    className="w-full py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                  >
                    Mở Mục III — Kiểm tra Thể thức Văn bản
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Status & Autosave indicator */}
          <div className="hidden xl:flex items-center gap-2 pl-1 text-[11px]">
            {statusBadge()}
            {isAutoSaving ? (
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                <RefreshCw className="w-3 h-3 animate-spin" /> Đang tự lưu...
              </span>
            ) : isDirty ? (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                <Clock className="w-3 h-3" /> Chưa lưu
              </span>
            ) : syncedAt ? (
              <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Đã lưu {syncedAt}
              </span>
            ) : null}
          </div>
        </div>

        {/* RIGHT: Undo/Redo + 1 Primary Save CTA + Workflow Menu + Export Menu + Overflow */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Undo / Redo */}
          {!isReadOnly && (onUndo || onRedo) && (
            <div className="hidden sm:inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title="Hoàn tác (Ctrl+Z)"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title="Làm lại (Ctrl+Y)"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* PRIMARY CTA: Lưu Báo Cáo */}
          {!isReadOnly && (
            <button
              type="button"
              onClick={onSave}
              disabled={isLoading}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
              title="Lưu báo cáo lên máy chủ (Ctrl+S)"
            >
              {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Lưu</span>
            </button>
          )}

          {/* WORKFLOW MENU: Trình duyệt / Ký số / Kế thừa / Chia sẻ */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'workflow' ? null : 'workflow')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileSignature className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">Quy trình</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {openMenu === 'workflow' && (
              <div className="absolute right-0 mt-2 w-56 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-40 space-y-0.5 text-xs animate-fadeIn">
                {onOpenApprovalChain && (
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); onOpenApprovalChain(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    <Send className="w-4 h-4 text-indigo-500" />
                    <span>Trình duyệt Lãnh đạo</span>
                  </button>
                )}
                {onOpenDigitalSignature && (
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); onOpenDigitalSignature(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    <FileSignature className="w-4 h-4 text-emerald-500" />
                    <span>Ký số PIN / Trả lại</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setOpenMenu(null); onOpenCarryOver(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4 text-amber-500" />
                  <span>Kế thừa sang tuần mới</span>
                </button>
                {onOpenShare && (
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); onOpenShare(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-sky-500" />
                    <span>Chia sẻ báo cáo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setOpenMenu(null); onOpenHistory(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <History className="w-4 h-4 text-slate-400" />
                  <span>Lịch sử các tuần trước</span>
                </button>
              </div>
            )}
          </div>

          {/* EXPORT MENU: Preview / Word / PDF / Excel / Zalo */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">Xuất bản</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {openMenu === 'export' && (
              <div className="absolute right-0 mt-2 w-56 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-40 space-y-0.5 text-xs animate-fadeIn">
                <button
                  type="button"
                  onClick={() => { setOpenMenu(null); onOpenPreview(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-indigo-500" />
                  <span>Xem trước A4 &amp; In / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setOpenMenu(null); onGenerateWord(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Tải file Word (.docx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setOpenMenu(null); onExportExcel(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>Xuất bảng Excel (.xlsx)</span>
                </button>
                {onOpenSendZalo && (
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); onOpenSendZalo(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-sky-500" />
                    <span>Gửi tóm tắt Zalo / Webhook</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* OVERFLOW MORE MENU */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}
              aria-label="Thao tác khác"
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {openMenu === 'more' && (
              <div className="absolute right-0 mt-2 w-56 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-40 space-y-0.5 text-xs animate-fadeIn">
                <button
                  type="button"
                  onClick={() => { setOpenMenu(null); onSync(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-indigo-500" />
                  <span>Tải lại dữ liệu từ máy chủ</span>
                </button>
                {onOpenAiAssistant && !isReadOnly && (
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); onOpenAiAssistant(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50 font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Trợ lý AI NĐ30</span>
                  </button>
                )}
                {onOpenMonthlyReport && (
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); onOpenMonthlyReport(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    <CalendarRange className="w-4 h-4 text-emerald-500" />
                    <span>Mở Báo cáo Tháng</span>
                  </button>
                )}
                {!isReadOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        fileInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-sky-500" />
                      <span>Nhập từ file Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setOpenMenu(null); onRestore(); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4 text-amber-500" />
                      <span>Khôi phục bản gần nhất</span>
                    </button>
                    {onClearAll && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => { setOpenMenu(null); onClearAll(); }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Làm trống bảng tuần này</span>
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                onImportFile(f);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>
    </div>
  );
};
