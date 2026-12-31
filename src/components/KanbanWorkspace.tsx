import React, { useState, useEffect, useMemo } from 'react';
import {
  KanbanSquare,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Paperclip,
  Send,
  Award,
  Upload,
  X,
  FileText,
  Eye,
  Play,
  PauseCircle,
  FilePlus2,
  ExternalLink,
} from 'lucide-react';
import { UserProfile } from './LoginModal';
import { DepartmentItem, AdminAccount } from './AdminPanelModal';
import { WorkflowFilterBar, WorkflowFilterState, INITIAL_WORKFLOW_FILTERS } from './WorkflowFilterBar';
import { FilePreviewModal, PreviewFileItem } from './FilePreviewModal';
import { applyWorkflowFilters, getIsoWeekInfoSimple, parseProofFiles, classifyRegularTask, deduplicateKanbanTasks } from '../utils/workflowFilterUtils';
import { getUserTier } from '../utils/permissions';
import { useToast } from '../context/ToastContext';
import {
  authFetch,
  fetchWorkflowTasksApi,
  fetchDirectoryAccounts,
  updateWorkflowTaskProgressApi,
  submitWorkflowTaskApprovalApi,
  reviewWorkflowTaskApi,
} from '../services/api';

export interface KanbanWeeklyReportPayload {
  week: number;
  year: number;
  departmentName?: string;
  table1Tasks: any[];
  table2Tasks: any[];
}

interface KanbanWorkspaceProps {
  currentUser: UserProfile | null;
  departments: DepartmentItem[];
  onOpenTask?: (taskId: string) => void;
  onFillWeeklyReport?: (payload: KanbanWeeklyReportPayload) => void;
}

type KanbanColumnId = 'MOI_GIAO' | 'DANG_THUC_HIEN' | 'CHO_DUYET' | 'HOAN_THANH' | 'TAM_DUNG';

const COLUMNS: {
  id: KanbanColumnId;
  title: string;
  dotColor: string;
  headerBg: string;
}[] = [
  {
    id: 'MOI_GIAO',
    title: 'Mới giao / Cần làm',
    dotColor: 'bg-slate-400',
    headerBg: 'bg-slate-100/80 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700',
  },
  {
    id: 'DANG_THUC_HIEN',
    title: 'Đang thực hiện',
    dotColor: 'bg-blue-500',
    headerBg: 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800',
  },
  {
    id: 'CHO_DUYET',
    title: 'Chờ duyệt sản phẩm',
    dotColor: 'bg-amber-500',
    headerBg: 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
  },
  {
    id: 'HOAN_THANH',
    title: 'Đã hoàn thành',
    dotColor: 'bg-emerald-500',
    headerBg: 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
  },
  {
    id: 'TAM_DUNG',
    title: 'Tạm dừng / Gia hạn',
    dotColor: 'bg-rose-500',
    headerBg: 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
  },
];

const PRIORITY_BADGE: Record<string, { label: string; cls: string }> = {
  HOA_TOC: { label: 'Hỏa tốc', cls: 'bg-red-600 text-white' },
  TRONG_TAM: { label: 'Trọng tâm', cls: 'bg-orange-500 text-white' },
  THUONG_XUYEN: { label: 'Thường xuyên', cls: 'bg-blue-600 text-white' },
  DINH_KY: { label: 'Định kỳ', cls: 'bg-slate-500 text-white' },
};

export const KanbanWorkspace: React.FC<KanbanWorkspaceProps> = ({
  currentUser,
  departments,
  onOpenTask,
  onFillWeeklyReport,
}) => {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [weekMode, setWeekMode] = useState<'THIS_WEEK' | 'NEXT_WEEK' | 'PREV_WEEK' | 'ALL'>('THIS_WEEK');
  const [includeCarryOver, setIncludeCarryOver] = useState<boolean>(true);
  const [taskCategoryMode, setTaskCategoryMode] = useState<'SPLIT' | 'FOCUS_ONLY' | 'REGULAR_ONLY'>('SPLIT');
  const [showPausedCol, setShowPausedCol] = useState(false);
  const [filters, setFilters] = useState<WorkflowFilterState>(INITIAL_WORKFLOW_FILTERS);

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanColumnId | null>(null);

  // Submit Deliverable Modal (triggered when dropping into CHO_DUYET)
  const [submitModalTask, setSubmitModalTask] = useState<any | null>(null);
  const [actualCompletedAt, setActualCompletedAt] = useState('');
  const [outDocNo, setOutDocNo] = useState('');
  const [outDocDate, setOutDocDate] = useState('');
  const [outProofNote, setOutProofNote] = useState('');
  const [proofFiles, setProofFiles] = useState<PreviewFileItem[]>([]);
  const [uploading, setUploading] = useState(false);

  // Quick Approve Modal (triggered when dropping into HOAN_THANH)
  const [approveModalTask, setApproveModalTask] = useState<any | null>(null);
  const [reviewScore, setReviewScore] = useState(9);
  const [reviewRating, setReviewRating] = useState('Tốt');
  const [reviewNote, setReviewNote] = useState('Đã kiểm tra và phê duyệt hoàn thành');

  const [previewState, setPreviewState] = useState<{
    files: PreviewFileItem[];
    index: number;
    taskTitle: string;
  } | null>(null);

  const now = useMemo(() => new Date(), []);
  const currentIso = useMemo(() => getIsoWeekInfoSimple(now), [now]);
  const nextWeekIso = useMemo(() => getIsoWeekInfoSimple(new Date(now.getTime() + 7 * 86400000)), [now]);
  const prevWeekIso = useMemo(() => getIsoWeekInfoSimple(new Date(now.getTime() - 7 * 86400000)), [now]);

  const userTier = getUserTier(currentUser);
  const isAdminOrLeader =
    userTier === 'LANH_DAO' || String(currentUser?.role || '').toUpperCase() === 'ADMIN';

  const canApproveTask = (t: any) => {
    if (!currentUser) return false;
    if (isAdminOrLeader) return true;
    if (t.report_approver_id && t.report_approver_id === currentUser.id) return true;
    if (userTier === 'PHU_TRACH' && t.department_id === currentUser.department_id) return true;
    return false;
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [tRes, aRes] = await Promise.all([
        fetchWorkflowTasksApi(),
        fetchDirectoryAccounts(),
      ]);
      if (tRes.success) setTasks(tRes.tasks || []);
      if (aRes.success) setAccounts(aRes.accounts || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id]);

  // Scope by week switcher first (chuẩn tuần + tùy chọn việc tồn tuần trước)
  const weekScopedTasks = useMemo(() => {
    if (weekMode === 'ALL') return tasks;
    const target =
      weekMode === 'THIS_WEEK'
        ? currentIso
        : weekMode === 'NEXT_WEEK'
        ? nextWeekIso
        : prevWeekIso;

    return tasks
      .map((t) => {
        const w = Number(t.assigned_week || 0);
        const y = Number(t.assigned_year || 0);
        const dueInfo = t.due_date
          ? getIsoWeekInfoSimple(new Date(String(t.due_date).slice(0, 10) + 'T00:00:00'))
          : null;

        // Ưu tiên assigned_week/assigned_year nếu có; fallback sang tuần của due_date
        const primaryMatch = w > 0 && y > 0
          ? w === target.week && y === target.year
          : Boolean(dueInfo && dueInfo.week === target.week && dueInfo.year === target.year);

        if (primaryMatch) {
          return { ...t, _isCarryOver: false };
        }

        // Việc tồn từ tuần trước chuyển sang (chưa hoàn thành & thuộc tuần nhỏ hơn tuần đích)
        if (includeCarryOver && weekMode === 'THIS_WEEK' && t.status !== 'HOAN_THANH') {
          const isEarlierWeek =
            (y > 0 && y < target.year) ||
            (y === target.year && w > 0 && w < target.week) ||
            Boolean(dueInfo && (dueInfo.year < target.year || (dueInfo.year === target.year && dueInfo.week < target.week)));
          if (isEarlierWeek) {
            return { ...t, _isCarryOver: true, _carryFromWeek: w || dueInfo?.week || 0 };
          }
        }
        return null;
      })
      .filter(Boolean) as any[];
  }, [tasks, weekMode, includeCarryOver, currentIso, nextWeekIso, prevWeekIso]);

  const filteredTasks = useMemo(() => {
    const base = applyWorkflowFilters(weekScopedTasks, filters);
    // Khử trùng lặp hiển thị trên Kanban Tuần: mỗi đầu việc chỉ hiện 1 thẻ đại diện
    return deduplicateKanbanTasks(base).map((t) => ({
      ...t,
      _classification: classifyRegularTask(t),
    }));
  }, [weekScopedTasks, filters]);

  const focusTasks = useMemo(
    () => filteredTasks.filter((t) => !t._classification?.isRegular),
    [filteredTasks]
  );

  const regularTasks = useMemo(
    () => filteredTasks.filter((t) => t._classification?.isRegular),
    [filteredTasks]
  );

  const boardTasks = useMemo(() => {
    if (taskCategoryMode === 'FOCUS_ONLY') return focusTasks;
    if (taskCategoryMode === 'REGULAR_ONLY') return regularTasks;
    return focusTasks; // Ở chế độ SPLIT: bảng 5 cột trên dành cho Trọng tâm/Hỏa tốc, Thường xuyên tách ở Swimlane dưới
  }, [taskCategoryMode, focusTasks, regularTasks]);

  const groupedByColumn = useMemo(() => {
    const map: Record<KanbanColumnId, any[]> = {
      MOI_GIAO: [],
      DANG_THUC_HIEN: [],
      CHO_DUYET: [],
      HOAN_THANH: [],
      TAM_DUNG: [],
    };
    for (const t of boardTasks) {
      const st = (t.status || 'DANG_THUC_HIEN') as KanbanColumnId;
      if (map[st]) map[st].push(t);
      else map.DANG_THUC_HIEN.push(t);
    }
    return map;
  }, [boardTasks]);

  const stats = useMemo(() => {
    const total = filteredTasks.length;
    const done = groupedByColumn.HOAN_THANH.length;
    const pending = groupedByColumn.CHO_DUYET.length;
    const overdue = filteredTasks.filter((t) => t.status !== 'HOAN_THANH' && t.alert_tier === 'OVERDUE').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pending, overdue, pct };
  }, [filteredTasks, groupedByColumn]);

  const openSubmitModal = (task: any) => {
    setSubmitModalTask(task);
    setActualCompletedAt(task.completed_at ? String(task.completed_at).slice(0, 10) : new Date().toISOString().slice(0, 10));
    setOutDocNo(task.output_doc_number || '');
    setOutDocDate(task.output_doc_date || '');
    setOutProofNote(task.completion_proof || '');
    setProofFiles(parseProofFiles(task.proof_file_url));
  };

  const openApproveModal = (task: any) => {
    setApproveModalTask(task);
    setReviewScore(task.score || 9);
    setReviewRating(task.rating || 'Tốt');
    setReviewNote(task.review_note || 'Đã kiểm tra và phê duyệt hoàn thành');
  };

  const handleTransitionTask = async (task: any, targetStatus: KanbanColumnId) => {
    if (!task || task.status === targetStatus) return;

    if (targetStatus === 'CHO_DUYET') {
      openSubmitModal(task);
      return;
    }

    if (targetStatus === 'HOAN_THANH') {
      if (!canApproveTask(task)) {
        showToast('Chỉ Lãnh đạo, Phụ trách hoặc Người chủ trì nhận báo cáo mới có quyền chốt Hoàn thành. Hãy chuyển sang "Chờ duyệt sản phẩm".', 'error');
        return;
      }
      openApproveModal(task);
      return;
    }

    // Direct status transition: MOI_GIAO <-> DANG_THUC_HIEN <-> TAM_DUNG
    const nextProgress =
      targetStatus === 'MOI_GIAO'
        ? 0
        : targetStatus === 'DANG_THUC_HIEN'
        ? Math.max(25, Number(task.progress_percent || 50))
        : Number(task.progress_percent || 50);

    const milestoneMap: Record<string, string> = {
      MOI_GIAO: 'Mới giao',
      DANG_THUC_HIEN: 'Đang dự thảo',
      TAM_DUNG: 'Tạm dừng / Xin gia hạn',
    };

    // Optimistic UI update
    const prevTasks = tasks;
    setTasks((prev) =>
      prev.map((x) =>
        x.id === task.id
          ? { ...x, status: targetStatus, progress_percent: nextProgress, milestone_stage: milestoneMap[targetStatus] || x.milestone_stage }
          : x
      )
    );

    const res = await updateWorkflowTaskProgressApi(task.id, {
      status: targetStatus,
      progress_percent: nextProgress,
      milestone_stage: milestoneMap[targetStatus] || task.milestone_stage || 'Đang thực hiện',
    });

    if (res.success) {
      showToast(`Đã chuyển ${task.task_code} sang "${COLUMNS.find((c) => c.id === targetStatus)?.title}"`, 'success');
    } else {
      setTasks(prevTasks);
      showToast(res.error || 'Không thể cập nhật trạng thái', 'error');
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;
    setUploading(true);
    try {
      const uploaded: PreviewFileItem[] = [];
      for (const file of arr) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await authFetch('/api/upload-evidence', { method: 'POST', body: fd });
        const data = await res.json();
        const fileUrl = data.url || data.file?.url;
        if (res.ok && data.success && fileUrl) {
          uploaded.push({ name: file.name, url: fileUrl, size: file.size });
        } else {
          showToast(`Lỗi tải tệp ${file.name}: ${data.error || 'Thất bại'}`, 'error');
        }
      }
      if (uploaded.length > 0) {
        setProofFiles((prev) => [...prev, ...uploaded]);
        showToast(`Đã tải lên ${uploaded.length} tệp minh chứng`, 'success');
      }
    } catch {
      showToast('Lỗi kết nối khi tải tệp', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!submitModalTask) return;
    if (!actualCompletedAt) {
      showToast('Vui lòng chọn Ngày hoàn thành thực tế', 'error');
      return;
    }
    if (!outProofNote.trim() && proofFiles.length === 0 && !outDocNo.trim()) {
      showToast('Vui lòng nhập Nội dung kết quả hoặc đính kèm tệp minh chứng', 'error');
      return;
    }
    const res = await submitWorkflowTaskApprovalApi(submitModalTask.id, {
      output_doc_number: outDocNo,
      output_doc_date: outDocDate,
      actual_completed_at: actualCompletedAt,
      completion_proof: outProofNote,
      proof_file_url: proofFiles.length > 0 ? JSON.stringify(proofFiles) : '',
    });
    if (res.success) {
      showToast('Đã nộp sản phẩm thực tế & chuyển sang Chờ duyệt!', 'success');
      setSubmitModalTask(null);
      loadData();
    } else {
      showToast(res.error || 'Lỗi trình duyệt', 'error');
    }
  };

  const handleConfirmApprove = async () => {
    if (!approveModalTask) return;
    const res = await reviewWorkflowTaskApi(approveModalTask.id, {
      action: 'APPROVE',
      score: reviewScore,
      rating: reviewRating,
      review_note: reviewNote,
      ...(approveModalTask.completed_at
        ? { actual_completed_at: String(approveModalTask.completed_at).slice(0, 10) }
        : {}),
    });
    if (res.success) {
      showToast(`Đã phê duyệt hoàn thành ${approveModalTask.task_code}!`, 'success');
      setApproveModalTask(null);
      loadData();
    } else {
      showToast(res.error || 'Không thể phê duyệt', 'error');
    }
  };

  const handleExportToWeeklyReport = () => {
    if (!onFillWeeklyReport) return;
    const table1Tasks = filteredTasks
      .filter((t) => t.status === 'DANG_THUC_HIEN' || t.status === 'CHO_DUYET' || t.status === 'HOAN_THANH')
      .map((t) => ({
        id: `kbt1_${t.id}`,
        category: classifyRegularTask(t).isRegular ? 'Công việc thường xuyên' : 'Công việc trọng tâm',
        noi_dung: `[${t.task_code}] ${t.title}`,
        thoi_gian: t.due_date ? String(t.due_date).slice(0, 10) : (t.deadline_note || `Tuần ${currentIso.week}`),
        trien_khai: t.completion_proof || t.milestone_stage || 'Đang triển khai',
        tien_do: t.status === 'HOAN_THANH' ? 'Hoàn thành 100%' : `${t.progress_percent || 0}%`,
        san_pham: t.output_doc_number ? `VB ${t.output_doc_number}` : (t.completion_proof || ''),
      }));

    const table2Tasks = filteredTasks
      .filter((t) => t.status === 'MOI_GIAO' || t.status === 'DANG_THUC_HIEN')
      .slice(0, 30)
      .map((t) => ({
        id: `kbt2_${t.id}`,
        category: classifyRegularTask(t).isRegular ? 'Công việc thường xuyên' : 'Công việc trọng tâm',
        noi_dung: `[${t.task_code}] ${t.title}`,
        thoi_gian: t.due_date ? String(t.due_date).slice(0, 10) : (t.deadline_note || `Tuần ${nextWeekIso.week}`),
        trien_khai: t.milestone_stage || 'Tiếp tục triển khai',
        tien_do: 'Kế hoạch',
        san_pham: '',
      }));

    onFillWeeklyReport({
      week: currentIso.week,
      year: currentIso.year,
      departmentName: currentUser?.department_name || '',
      table1Tasks,
      table2Tasks,
    });
  };

  const visibleColumns = showPausedCol ? COLUMNS : COLUMNS.filter((c) => c.id !== 'TAM_DUNG');

  return (
    <div className="space-y-4">
      {/* Header & Week Switcher */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <KanbanSquare className="w-5 h-5 text-indigo-600" />
            Kanban Điều hành Tuần (Đồng bộ Core)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kéo thả trực tiếp theo vòng đời nhiệm vụ · Tự động đồng bộ với Dashboard, Theo dõi theo Tổ &amp; Phê duyệt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800 text-xs">
            {[
              { id: 'PREV_WEEK', label: `◀ Tuần ${prevWeekIso.week}` },
              { id: 'THIS_WEEK', label: `Tuần này (W${currentIso.week})` },
              { id: 'NEXT_WEEK', label: `Tuần ${nextWeekIso.week} ▶` },
              { id: 'ALL', label: 'Tất cả kỳ' },
            ].map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWeekMode(w.id as any)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  weekMode === w.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowPausedCol((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer inline-flex items-center gap-1 ${
              showPausedCol
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-700 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <PauseCircle className="w-3.5 h-3.5" />
            {showPausedCol ? 'Ẩn cột Tạm dừng' : 'Hiện cột Tạm dừng'}
          </button>

          {onFillWeeklyReport && (
            <button
              type="button"
              onClick={handleExportToWeeklyReport}
              className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> Đưa vào Báo cáo Tuần
            </button>
          )}

          <button
            type="button"
            onClick={loadData}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
        </div>
      </div>

      {/* Mini Analytics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 font-semibold">Tổng thẻ trên bảng</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 font-semibold">Tỉ lệ hoàn thành</div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xl font-black text-emerald-600">{stats.pct}%</span>
            <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${stats.pct}%` }} />
            </div>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 font-semibold">Chờ duyệt sản phẩm</div>
          <div className="text-xl font-black text-amber-600 mt-0.5">{stats.pending}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 font-semibold">Đang quá hạn</div>
          <div className="text-xl font-black text-rose-600 mt-0.5">{stats.overdue}</div>
        </div>
      </div>

      {/* Thanh phân loại Trọng tâm vs Thường xuyên + Việc tồn */}
      <div className="bg-white dark:bg-slate-900 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-slate-600 dark:text-slate-300 mr-1">Cấu trúc hiển thị:</span>
          {[
            { id: 'SPLIT', label: `Tách Trọng tâm (${focusTasks.length}) & Thường xuyên (${regularTasks.length})` },
            { id: 'FOCUS_ONLY', label: `Chỉ Trọng tâm / Hỏa tốc (${focusTasks.length})` },
            { id: 'REGULAR_ONLY', label: `Chỉ Thường xuyên / Định kỳ (${regularTasks.length})` },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTaskCategoryMode(m.id as any)}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer border transition-colors ${
                taskCategoryMode === m.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {weekMode === 'THIS_WEEK' && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeCarryOver}
              onChange={(e) => setIncludeCarryOver(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Hiển thị việc tồn từ tuần trước</span>
          </label>
        )}
      </div>

      {/* Bộ lọc Đa chiều */}
      <WorkflowFilterBar
        filters={filters}
        onChange={setFilters}
        onResetAll={() => setFilters(INITIAL_WORKFLOW_FILTERS)}
        departments={departments}
        accounts={accounts}
        currentUserId={currentUser?.id}
        currentWeek={currentIso.week}
        nextWeek={nextWeekIso.week}
        kpiFilter="ALL"
        onClearKpiFilter={() => {}}
        briefingMode="NONE"
        onClearBriefingMode={() => {}}
        filteredCount={filteredTasks.length}
        totalCount={weekScopedTasks.length}
      />

      {/* Bảng Kanban */}
      {loading ? (
        <div className="p-12 text-center text-sm text-slate-500">Đang tải bảng Kanban nhiệm vụ...</div>
      ) : (
        <div className="space-y-4">
        <div
          className={`grid gap-3 pb-2 ${
            visibleColumns.length === 5
              ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-5'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
          }`}
        >
          {visibleColumns.map((col) => {
            const colTasks = groupedByColumn[col.id] || [];
            const isOver = dragOverCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.id);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                  setDraggedTaskId(null);
                  if (!id) return;
                  const target = tasks.find((t) => t.id === id);
                  if (target) handleTransitionTask(target, col.id);
                }}
                className={`rounded-2xl border flex flex-col max-h-[72vh] transition-colors ${
                  isOver
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60'
                }`}
              >
                {/* Column Header */}
                <div className={`px-3.5 py-2.5 rounded-t-2xl border-b flex items-center justify-between ${col.headerBg}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${col.dotColor}`} />
                    <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{col.title}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-[11px] font-black text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                    {colTasks.length}
                  </span>
                </div>

                {/* Cards List */}
                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colTasks.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      Kéo thẻ vào đây
                    </div>
                  ) : (
                    colTasks.slice(0, 80).map((t) => {
                      const prio = PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.THUONG_XUYEN;
                      const files = parseProofFiles(t.proof_file_url);
                      const isOverdue = t.status !== 'HOAN_THANH' && t.alert_tier === 'OVERDUE';
                      const isCritical = t.status !== 'HOAN_THANH' && t.alert_tier === 'CRITICAL_24H';

                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedTaskId(t.id);
                            e.dataTransfer.setData('text/plain', t.id);
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverCol(null);
                          }}
                          className={`p-3 rounded-xl bg-white dark:bg-slate-900 border shadow-sm hover:shadow-md transition-all cursor-grab active:cursor-grabbing space-y-2 ${
                            isOverdue
                              ? 'border-rose-300 dark:border-rose-800'
                              : isCritical
                              ? 'border-amber-300 dark:border-amber-800'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="text-[10px] font-mono font-bold text-blue-600">{t.task_code}</span>
                              {t._isCarryOver && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                  Tồn T{t._carryFromWeek || '?'}
                                </span>
                              )}
                              {t._duplicateCount > 1 && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[9px] font-bold"
                                  title="Đã gom gọn các thẻ lặp cùng đầu việc"
                                >
                                  ×{t._duplicateCount} kỳ
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${prio.cls}`}>
                                {prio.label}
                              </span>
                              {isOverdue && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold inline-flex items-center gap-0.5">
                                  <AlertTriangle className="w-2.5 h-2.5" /> Trễ
                                </span>
                              )}
                              {isCritical && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-bold inline-flex items-center gap-0.5">
                                  <Flame className="w-2.5 h-2.5" /> Sát hạn
                                </span>
                              )}
                            </div>
                          </div>

                          <div
                            onClick={() => onOpenTask?.(t.id)}
                            title={t.title}
                            className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 hover:text-blue-600 cursor-pointer"
                          >
                            {t.title}
                          </div>

                          <div className="text-[10px] text-slate-500 flex items-center justify-between gap-2">
                            <span className="truncate">{t.department_name}</span>
                            <span className="shrink-0 inline-flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              {t.due_date ? String(t.due_date).slice(0, 10) : 'Không hạn'}
                            </span>
                          </div>

                          {/* Progress bar */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-slate-500">
                              <span className="truncate">👤 {t.assignee_name || 'Chưa gán'}</span>
                              <span className="font-bold text-slate-700 dark:text-slate-300">{t.progress_percent || 0}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  t.status === 'HOAN_THANH'
                                    ? 'bg-emerald-500'
                                    : isOverdue
                                    ? 'bg-rose-500'
                                    : 'bg-blue-500'
                                }`}
                                style={{ width: `${t.progress_percent || 0}%` }}
                              />
                            </div>
                          </div>

                          {/* Attachments & Quick actions */}
                          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[10px]">
                            <div className="flex items-center gap-1.5">
                              {files.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewState({
                                      files,
                                      index: 0,
                                      taskTitle: `${t.task_code} - ${t.title}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 font-semibold cursor-pointer"
                                >
                                  <Paperclip className="w-2.5 h-2.5" /> {files.length}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenTask?.(t.id)}
                                className="text-slate-500 hover:text-blue-600 inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                Chi tiết <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              {t.status === 'MOI_GIAO' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransitionTask(t, 'DANG_THUC_HIEN')}
                                  className="px-1.5 py-0.5 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Play className="w-2.5 h-2.5" /> Làm
                                </button>
                              )}
                              {t.status === 'DANG_THUC_HIEN' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransitionTask(t, 'CHO_DUYET')}
                                  className="px-1.5 py-0.5 rounded bg-amber-600 text-white font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Send className="w-2.5 h-2.5" /> Nộp
                                </button>
                              )}
                              {t.status === 'CHO_DUYET' && canApproveTask(t) && (
                                <button
                                  type="button"
                                  onClick={() => handleTransitionTask(t, 'HOAN_THANH')}
                                  className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-2.5 h-2.5" /> Duyệt
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {colTasks.length > 80 && (
                    <div className="text-center text-[11px] text-slate-400 py-2">
                      Đang hiện 80/{colTasks.length} thẻ. Hãy dùng Bộ lọc để thu hẹp.
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* SWIMLANE NHIỆM VỤ THƯỜNG XUYÊN & ĐỊNH KỲ (Chế độ Tách 2 khu vực) */}
        {taskCategoryMode === 'SPLIT' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-blue-50/70 dark:bg-blue-950/30 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Nhiệm vụ Thường xuyên &amp; Định kỳ ({regularTasks.length})
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  · Tự động nhận định &amp; gom gọn 1 thẻ đại diện/đầu việc để không làm rối bảng Trọng tâm
                </span>
              </div>
            </div>

            {regularTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Không có nhiệm vụ Thường xuyên / Định kỳ nào trong kỳ đang chọn.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[360px] overflow-y-auto">
                {regularTasks.slice(0, 60).map((t) => {
                  const isDone = t.status === 'HOAN_THANH';
                  return (
                    <div
                      key={t.id}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold text-blue-600">{t.task_code}</span>
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                            {t._classification?.label || 'Thường xuyên'}
                          </span>
                          {t._duplicateCount > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                              ×{t._duplicateCount} kỳ
                            </span>
                          )}
                          {t._isCarryOver && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Tồn T{t._carryFromWeek || '?'}
                            </span>
                          )}
                        </div>
                        <div
                          onClick={() => onOpenTask?.(t.id)}
                          className="text-xs font-semibold text-slate-900 dark:text-white truncate hover:text-blue-600 cursor-pointer"
                          title={t.title}
                        >
                          {t.title}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-3">
                          <span>👤 {t.assignee_name || 'Chưa gán'}</span>
                          <span>🏢 {t.department_name}</span>
                          <span>Tiến độ: {t.progress_percent || 0}%</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <button
                          type="button"
                          onClick={() => onOpenTask?.(t.id)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                        >
                          Chi tiết
                        </button>
                        {!isDone ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleTransitionTask(
                                t,
                                canApproveTask(t) ? 'HOAN_THANH' : 'CHO_DUYET'
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{canApproveTask(t) ? `Xong kỳ T${currentIso.week}` : 'Nộp kỳ này'}</span>
                          </button>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Đã xong
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        </div>
      )}

      {/* Modal Nộp Sản phẩm Thực tế khi kéo vào Chờ duyệt */}
      {submitModalTask && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3.5 text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <span className="font-mono font-bold text-blue-600">{submitModalTask.task_code}</span>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">{submitModalTask.title}</h3>
              </div>
              <button type="button" onClick={() => setSubmitModalTask(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-semibold block mb-1">Ngày hoàn thành thực tế *</label>
                <input
                  type="date"
                  value={actualCompletedAt}
                  onChange={(e) => setActualCompletedAt(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Số văn bản (nếu có)</label>
                <input
                  value={outDocNo}
                  onChange={(e) => setOutDocNo(e.target.value)}
                  placeholder="VD: 2377/BQLKLH-VP"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Ngày ban hành VB</label>
                <input
                  type="date"
                  value={outDocDate}
                  onChange={(e) => setOutDocDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">Nội dung kết quả / Sản phẩm thực tế *</label>
              <textarea
                rows={3}
                value={outProofNote}
                onChange={(e) => setOutProofNote(e.target.value)}
                placeholder="Tóm tắt sản phẩm đã hoàn thành..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="font-semibold block mb-1">Đính kèm tệp minh chứng</label>
              <label className="px-3 py-1.5 rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Đang tải...' : 'Chọn tệp đính kèm'}
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              {proofFiles.length > 0 && (
                <div className="mt-2 space-y-1">
                  {proofFiles.map((f, idx) => (
                    <div key={idx} className="flex items-center justify-between px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <span className="truncate flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-blue-600" /> {f.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewState({ files: proofFiles, index: idx, taskTitle: submitModalTask.title })}
                          className="text-blue-600 font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" /> Xem
                        </button>
                        <button
                          type="button"
                          onClick={() => setProofFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setSubmitModalTask(null)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer">
                Hủy
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleConfirmSubmit}
                className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Nộp sản phẩm &amp; Trình duyệt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chấm điểm & Phê duyệt nhanh khi kéo vào Hoàn thành */}
      {approveModalTask && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3.5 text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <span className="font-mono font-bold text-emerald-600">{approveModalTask.task_code}</span>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                  Phê duyệt Hoàn thành &amp; Chấm điểm
                </h3>
              </div>
              <button type="button" onClick={() => setApproveModalTask(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-semibold block mb-1">Điểm (1–10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={reviewScore}
                  onChange={(e) => setReviewScore(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Xếp loại</label>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Xuất sắc">Xuất sắc (A+)</option>
                  <option value="Tốt">Tốt (A)</option>
                  <option value="Đạt">Đạt (B)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">Bút phê / Nhận xét</label>
              <input
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setApproveModalTask(null)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer">
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" /> Xác nhận Hoàn thành
              </button>
            </div>
          </div>
        </div>
      )}

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={previewState.taskTitle}
          onClose={() => setPreviewState(null)}
        />
      )}
    </div>
  );
};
