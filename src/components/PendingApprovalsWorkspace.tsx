import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  FileText,
  Clock,
  AlertTriangle,
  Paperclip,
  RefreshCw,
  Award,
  CheckSquare,
  Square,
  ExternalLink,
  Eye,
} from 'lucide-react';
import { UserProfile } from './LoginModal';
import { DepartmentItem, AdminAccount } from './AdminPanelModal';
import { WorkflowFilterBar, WorkflowFilterState, INITIAL_WORKFLOW_FILTERS } from './WorkflowFilterBar';
import { WorkflowDonutChart, WorkflowStackedBarChart } from './WorkflowCharts';
import { FilePreviewModal, PreviewFileItem } from './FilePreviewModal';
import { applyWorkflowFilters, getIsoWeekInfoSimple, parseProofFiles } from '../utils/workflowFilterUtils';
import { getUserTier } from '../utils/permissions';
import { useToast } from '../context/ToastContext';
import {
  fetchWorkflowTasksApi,
  fetchDirectoryAccounts,
  reviewWorkflowTaskApi,
} from '../services/api';

interface PendingApprovalsWorkspaceProps {
  currentUser: UserProfile | null;
  departments: DepartmentItem[];
  onOpenTask?: (taskId: string) => void;
  onPendingCountChange?: (count: number) => void;
}

export const PendingApprovalsWorkspace: React.FC<PendingApprovalsWorkspaceProps> = ({
  currentUser,
  departments,
  onOpenTask,
  onPendingCountChange,
}) => {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [returnTargetId, setReturnTargetId] = useState<string | null>(null);
  const [returnNote, setReturnNote] = useState('');
  const [quickRatings, setQuickRatings] = useState<Record<string, { score: number; rating: string; note: string }>>({});
  const [previewState, setPreviewState] = useState<{ files: PreviewFileItem[]; index: number; taskTitle: string } | null>(null);

  const [filters, setFilters] = useState<WorkflowFilterState>(INITIAL_WORKFLOW_FILTERS);
  const [kpiMode, setKpiMode] = useState<'PENDING' | 'LATE_SUBMIT' | 'WITH_FILES' | 'APPROVED'>('PENDING');

  const now = useMemo(() => new Date(), []);
  const currentIso = useMemo(() => getIsoWeekInfoSimple(now), [now]);
  const nextWeekIso = useMemo(() => getIsoWeekInfoSimple(new Date(now.getTime() + 7 * 86400000)), [now]);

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
      const [tasksRes, accRes] = await Promise.all([
        fetchWorkflowTasksApi(),
        fetchDirectoryAccounts(),
      ]);
      if (tasksRes.success) {
        const list = tasksRes.tasks || [];
        setTasks(list);
        const pendingCount = list.filter((t: any) => t.status === 'CHO_DUYET' && canApproveTask(t)).length;
        onPendingCountChange?.(pendingCount);
      }
      if (accRes.success) setAccounts(accRes.accounts || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id]);

  const approvableTasks = useMemo(
    () => tasks.filter((t) => canApproveTask(t)),
    [tasks, currentUser?.id]
  );

  const pendingPool = useMemo(
    () => approvableTasks.filter((t) => t.status === 'CHO_DUYET'),
    [approvableTasks]
  );

  const approvedPool = useMemo(
    () => approvableTasks.filter((t) => t.status === 'HOAN_THANH'),
    [approvableTasks]
  );

  const isLateSubmission = (t: any) => {
    if (!t.due_date) return false;
    const due = String(t.due_date).slice(0, 10);
    const actual = t.completed_at ? String(t.completed_at).slice(0, 10) : new Date().toISOString().slice(0, 10);
    return actual > due;
  };

  const baseListForView = useMemo(() => {
    if (kpiMode === 'APPROVED') return approvedPool;
    if (kpiMode === 'LATE_SUBMIT') return pendingPool.filter(isLateSubmission);
    if (kpiMode === 'WITH_FILES') return pendingPool.filter((t) => parseProofFiles(t.proof_file_url).length > 0);
    return pendingPool;
  }, [kpiMode, pendingPool, approvedPool]);

  const filteredTasks = useMemo(
    () => applyWorkflowFilters(baseListForView, filters),
    [baseListForView, filters]
  );

  // Charts data based on pendingPool
  const deptChartItems = useMemo(() => {
    return departments
      .map((d) => {
        const list = pendingPool.filter((t) => t.department_id === d.id);
        let late = 0;
        let onTime = 0;
        for (const t of list) {
          if (isLateSubmission(t)) late++;
          else onTime++;
        }
        return {
          id: d.id,
          label: d.name,
          done: 0,
          pendingApproval: onTime,
          inProgress: 0,
          overdue: late,
        };
      })
      .filter((x) => x.pendingApproval + x.overdue > 0);
  }, [departments, pendingPool]);

  const qualityDonutSegments = useMemo(() => {
    let onTimeWithProof = 0;
    let onTimeNoFile = 0;
    let late = 0;
    for (const t of pendingPool) {
      if (isLateSubmission(t)) late++;
      else if (parseProofFiles(t.proof_file_url).length > 0) onTimeWithProof++;
      else onTimeNoFile++;
    }
    return [
      { label: 'Đúng hạn & Có tệp minh chứng', value: onTimeWithProof, color: '#10b981' },
      { label: 'Đúng hạn (Chưa đính kèm tệp)', value: onTimeNoFile, color: '#f59e0b' },
      { label: 'Nộp trễ so với hạn', value: late, color: '#f43f5e' },
    ];
  }, [pendingPool]);

  const handleQuickApprove = async (task: any) => {
    const cfg = quickRatings[task.id] || { score: 9, rating: 'Tốt', note: 'Đã kiểm tra và phê duyệt hoàn thành' };
    setSubmittingId(task.id);
    try {
      const res = await reviewWorkflowTaskApi(task.id, {
        action: 'APPROVE',
        score: cfg.score,
        rating: cfg.rating,
        review_note: cfg.note,
        ...(task.completed_at ? { actual_completed_at: String(task.completed_at).slice(0, 10) } : {}),
      });
      if (res.success) {
        showToast(`Đã phê duyệt hoàn thành ${task.task_code}`, 'success');
        setSelectedIds((prev) => prev.filter((id) => id !== task.id));
        await loadData();
      } else {
        showToast(res.error || 'Không thể phê duyệt', 'error');
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleReturnTask = async (taskId: string) => {
    if (!returnNote.trim()) {
      showToast('Vui lòng nhập lý do trả lại bổ sung', 'error');
      return;
    }
    setSubmittingId(taskId);
    try {
      const res = await reviewWorkflowTaskApi(taskId, {
        action: 'RETURN',
        review_note: returnNote.trim(),
      });
      if (res.success) {
        showToast('Đã trả lại bổ sung kèm bút phê', 'success');
        setReturnTargetId(null);
        setReturnNote('');
        await loadData();
      } else {
        showToast(res.error || 'Lỗi trả lại nhiệm vụ', 'error');
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleBatchApprove = async () => {
    if (selectedIds.length === 0) return;
    setSubmittingId('BATCH');
    let ok = 0;
    try {
      for (const id of selectedIds) {
        const task = pendingPool.find((t) => t.id === id);
        if (!task) continue;
        const cfg = quickRatings[id] || { score: 9, rating: 'Tốt', note: 'Phê duyệt hàng loạt' };
        const res = await reviewWorkflowTaskApi(id, {
          action: 'APPROVE',
          score: cfg.score,
          rating: cfg.rating,
          review_note: cfg.note,
          ...(task.completed_at ? { actual_completed_at: String(task.completed_at).slice(0, 10) } : {}),
        });
        if (res.success) ok++;
      }
      showToast(`Đã phê duyệt hoàn thành ${ok}/${selectedIds.length} nhiệm vụ`, 'success');
      setSelectedIds([]);
      await loadData();
    } finally {
      setSubmittingId(null);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredTasks.length) setSelectedIds([]);
    else setSelectedIds(filteredTasks.map((t) => t.id));
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            Trung tâm Phê duyệt Nhiệm vụ Hoàn thành
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Rà soát sản phẩm thực tế, ngày hoàn thành và tệp minh chứng để phê duyệt hoặc trả lại bổ sung.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && kpiMode !== 'APPROVED' && (
            <button
              type="button"
              disabled={submittingId === 'BATCH'}
              onClick={handleBatchApprove}
              className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Duyệt nhanh ({selectedIds.length}) đã chọn
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setKpiMode('PENDING')}
          className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
            kpiMode === 'PENDING'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300'
          }`}
        >
          <div className="text-xs text-slate-500 font-semibold">Đang chờ tôi duyệt</div>
          <div className="text-2xl font-black text-amber-600 mt-1">{pendingPool.length}</div>
        </button>

        <button
          type="button"
          onClick={() => setKpiMode('LATE_SUBMIT')}
          className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
            kpiMode === 'LATE_SUBMIT'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-700'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-300'
          }`}
        >
          <div className="text-xs text-slate-500 font-semibold">Sản phẩm nộp trễ hạn</div>
          <div className="text-2xl font-black text-rose-600 mt-1">
            {pendingPool.filter(isLateSubmission).length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiMode('WITH_FILES')}
          className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
            kpiMode === 'WITH_FILES'
              ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-300'
          }`}
        >
          <div className="text-xs text-slate-500 font-semibold">Đã có tệp minh chứng</div>
          <div className="text-2xl font-black text-blue-600 mt-1">
            {pendingPool.filter((t) => parseProofFiles(t.proof_file_url).length > 0).length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiMode('APPROVED')}
          className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
            kpiMode === 'APPROVED'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
          }`}
        >
          <div className="text-xs text-slate-500 font-semibold">Đã duyệt hoàn thành</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{approvedPool.length}</div>
        </button>
      </div>

      {/* 2 Biểu đồ phân tích */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WorkflowStackedBarChart
          title="Hồ sơ chờ duyệt theo Bộ phận (Bấm để lọc)"
          items={deptChartItems}
          onSelectItem={(deptId) => setFilters((prev) => ({ ...prev, deptIds: [deptId] }))}
        />
        <WorkflowDonutChart
          title="Chất lượng & Tiến độ hồ sơ chờ duyệt"
          segments={qualityDonutSegments}
          centerLabel="Chờ duyệt"
        />
      </div>

      {/* Bộ lọc Đa chiều */}
      <WorkflowFilterBar
        filters={filters}
        onChange={setFilters}
        onResetAll={() => {
          setFilters(INITIAL_WORKFLOW_FILTERS);
          setKpiMode('PENDING');
        }}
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
        totalCount={baseListForView.length}
      />

      {/* Danh sách hồ sơ chờ duyệt */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        {kpiMode !== 'APPROVED' && filteredTasks.length > 0 && (
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {selectedIds.length === filteredTasks.length ? (
                <CheckSquare className="w-4 h-4 text-blue-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              Chọn tất cả ({filteredTasks.length})
            </button>
            <span className="text-slate-400">Hiển thị sản phẩm nộp thực tế, tệp minh chứng &amp; thao tác duyệt</span>
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Đang tải danh sách chờ duyệt...</div>
        ) : filteredTasks.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            {kpiMode === 'APPROVED'
              ? 'Chưa có nhiệm vụ đã duyệt hoàn thành nào khớp bộ lọc.'
              : 'Tuyệt vời! Hiện không có nhiệm vụ nào đang chờ bạn phê duyệt.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((t) => {
              const files = parseProofFiles(t.proof_file_url);
              const late = isLateSubmission(t);
              const checked = selectedIds.includes(t.id);
              const q = quickRatings[t.id] || { score: 9, rating: 'Tốt', note: '' };

              return (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      {kpiMode !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => toggleSelect(t.id)}
                          className="mt-0.5 cursor-pointer text-slate-500 hover:text-blue-600"
                        >
                          {checked ? <CheckSquare className="w-4 h-4 text-blue-600" /> : <Square className="w-4 h-4" />}
                        </button>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono font-bold text-blue-600">{t.task_code}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 font-semibold">
                            {t.department_name}
                          </span>
                          {late ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Nộp trễ hạn
                            </span>
                          ) : (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                              ✓ Đúng hạn
                            </span>
                          )}
                        </div>
                        <h4
                          onClick={() => onOpenTask?.(t.id)}
                          className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                        >
                          {t.title}
                        </h4>
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                          <span>👤 Người nộp: <b>{t.assignee_name || 'Chưa gán'}</b></span>
                          <span>📅 Hạn chót: <b>{t.due_date ? String(t.due_date).slice(0, 10) : 'Không cố định'}</b></span>
                          <span>✅ Ngày hoàn thành thực tế: <b className="text-emerald-600">{t.completed_at ? String(t.completed_at).slice(0, 10) : 'Chưa ghi'}</b></span>
                          {t.output_doc_number && (
                            <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                              <FileText className="w-3 h-3" /> Số VB: {t.output_doc_number}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenTask?.(t.id)}
                      className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      Chi tiết <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Nội dung sản phẩm & tệp đính kèm */}
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-600 dark:text-slate-400">Sản phẩm thực tế: </span>
                      <span className="text-slate-800 dark:text-slate-200">{t.completion_proof || 'Chưa nhập mô tả'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
                        <Paperclip className="w-3.5 h-3.5" /> Minh chứng ({files.length}):
                      </span>
                      {files.length === 0 ? (
                        <span className="text-slate-400 italic">Không có tệp đính kèm</span>
                      ) : (
                        files.map((f, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPreviewState({ files, index: idx, taskTitle: `${t.task_code} - ${t.title}` })}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 font-semibold cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> {f.name}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Thao tác phê duyệt nhanh */}
                  {t.status === 'CHO_DUYET' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={q.score}
                          onChange={(e) =>
                            setQuickRatings((prev) => ({
                              ...prev,
                              [t.id]: { ...q, score: Number(e.target.value) },
                            }))
                          }
                          title="Điểm đánh giá (1-10)"
                          className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <select
                          value={q.rating}
                          onChange={(e) =>
                            setQuickRatings((prev) => ({
                              ...prev,
                              [t.id]: { ...q, rating: e.target.value },
                            }))
                          }
                          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="Xuất sắc">Xuất sắc (A+)</option>
                          <option value="Tốt">Tốt (A)</option>
                          <option value="Đạt">Đạt (B)</option>
                        </select>
                        <input
                          value={q.note}
                          onChange={(e) =>
                            setQuickRatings((prev) => ({
                              ...prev,
                              [t.id]: { ...q, note: e.target.value },
                            }))
                          }
                          placeholder="Bút phê nhanh..."
                          className="w-48 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={submittingId === t.id}
                          onClick={() => handleQuickApprove(t)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Duyệt hoàn thành
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReturnTargetId(returnTargetId === t.id ? null : t.id);
                            setReturnNote('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Trả lại
                        </button>
                      </div>
                    </div>
                  )}

                  {returnTargetId === t.id && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-rose-200 dark:border-rose-900">
                      <input
                        type="text"
                        value={returnNote}
                        onChange={(e) => setReturnNote(e.target.value)}
                        placeholder="Nhập lý do yêu cầu bổ sung..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-rose-300 bg-white dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        disabled={submittingId === t.id}
                        onClick={() => handleReturnTask(t.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Xác nhận trả lại
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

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
