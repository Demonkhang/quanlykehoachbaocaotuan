import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle, Flame, Clock, CheckCircle2, Plus, Search, Filter,
  ChevronDown, ChevronRight, GitFork, Users, BarChart3, Download,
  Camera, RefreshCw, Send, Award, RotateCcw, Upload, FileText,
  Sliders, ShieldAlert, ArrowRightLeft, Layers, X, Check, Eye
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { UserProfile } from './LoginModal';
import { DepartmentItem, AdminAccount } from './AdminPanelModal';
import { useToast } from '../context/ToastContext';
import {
  authFetch,
  fetchDirectoryAccounts,
  fetchWorkflowTasksApi,
  createWorkflowTaskApi,
  updateWorkflowTaskProgressApi,
  submitWorkflowTaskApprovalApi,
  preApproveWorkflowTaskApi,
  reviewWorkflowTaskApi,
  reassignWorkflowTaskApi,
  fetchLeadershipDashboardApi,
  createWeeklySnapshotApi,
  scanRemindersAndRecurringApi
} from '../services/api';

interface WorkflowWorkspaceProps {
  currentUser: UserProfile | null;
  departments: DepartmentItem[];
}

const PRIORITY_META: Record<string, { label: string; badge: string; rank: number }> = {
  HOA_TOC: { label: '1. Hỏa tốc / Cấp bách', badge: 'bg-red-600 text-white border-red-700', rank: 1 },
  TRONG_TAM: { label: '2. Trọng tâm', badge: 'bg-orange-500 text-white border-orange-600', rank: 2 },
  THUONG_XUYEN: { label: '3. Thường xuyên', badge: 'bg-blue-600 text-white border-blue-700', rank: 3 },
  DINH_KY: { label: '4. Định kỳ / Vận hành', badge: 'bg-slate-500 text-white border-slate-600', rank: 4 }
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  MOI_GIAO: { label: 'Mới giao', cls: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' },
  DANG_THUC_HIEN: { label: 'Đang thực hiện', cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800' },
  CHO_DUYET: { label: 'Chờ duyệt sản phẩm', cls: 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' },
  HOAN_THANH: { label: 'Hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' },
  TAM_DUNG: { label: 'Tạm dừng / Gia hạn', cls: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800' }
};

const TASK_GROUP_LABELS: Record<string, string> = {
  TRONG_TAM: '1. Nhiệm vụ trọng tâm',
  THUONG_XUYEN: '2. Nhiệm vụ thường xuyên',
  BUT_PHE_CHI_DAO: '3. Bút phê chỉ đạo trên luồng'
};

const MILESTONE_OPTIONS = [
  'Mới giao',
  'Đang dự thảo',
  'Đã trình Phó Chánh VP',
  'Đã trình Chánh Văn phòng',
  'Đã trình BGĐ',
  'Chờ duyệt sản phẩm',
  'Đã ký ban hành'
];

export const WorkflowWorkspace: React.FC<WorkflowWorkspaceProps> = ({ currentUser, departments }) => {
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [userTier, setUserTier] = useState<'LANH_DAO' | 'PHU_TRACH' | 'CHUYEN_VIEN'>('CHUYEN_VIEN');
  const [loading, setLoading] = useState(true);

  // Views & Filters
  const [viewMode, setViewMode] = useState<'LIST' | 'TREE' | 'DASHBOARD'>('LIST');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [kpiFilter, setKpiFilter] = useState<'ALL' | 'ACTIVE' | 'URGENT' | 'OVERDUE' | 'PENDING_APPROVAL'>('ALL');
  const [briefingMode, setBriefingMode] = useState<'NONE' | 'COMPLETED_WEEK' | 'OVERDUE_BLOCKED' | 'NEXT_WEEK_FOCUS'>('NONE');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsePeriodic, setCollapsePeriodic] = useState(true);

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createParentTask, setCreateParentTask] = useState<any | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formDept, setFormDept] = useState('dept_hc_tc');
  const [formGroup, setFormGroup] = useState('TRONG_TAM');
  const [formUrgencySub, setFormUrgencySub] = useState('UU_TIEN_CAP_BACH');
  const [formPriority, setFormPriority] = useState('TRONG_TAM');
  const [formSourceType, setFormSourceType] = useState<'KE_HOACH' | 'VAN_BAN' | 'DOT_XUAT'>('KE_HOACH');
  const [formIncomingNo, setFormIncomingNo] = useState('');
  const [formDocSymbol, setFormDocSymbol] = useState('');
  const [formDocSummary, setFormDocSummary] = useState('');
  const [formDirectiveNote, setFormDirectiveNote] = useState('');
  const [formMeetingSource, setFormMeetingSource] = useState('');
  const [formAssigneeId, setFormAssigneeId] = useState('');
  const [formCollaborators, setFormCollaborators] = useState<string[]>([]);
  const [formDeadlineType, setFormDeadlineType] = useState<'CO_DINH' | 'DINH_KY' | 'THUC_TE_CO_MOC'>('CO_DINH');
  const [formDueDate, setFormDueDate] = useState('');
  const [formRecurrence, setFormRecurrence] = useState('WEEKLY');
  const [formDeadlineNote, setFormDeadlineNote] = useState('');

  // Detail / Progress / Review Modal
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [editProgress, setEditProgress] = useState(0);
  const [editMilestone, setEditMilestone] = useState('Mới giao');
  const [editStatus, setEditStatus] = useState('DANG_THUC_HIEN');
  const [editBlocker, setEditBlocker] = useState('');
  const [editOverdueReason, setEditOverdueReason] = useState('');
  const [editCommittedDate, setEditCommittedDate] = useState('');

  // Submit Product State
  const [outDocNo, setOutDocNo] = useState('');
  const [outDocDate, setOutDocDate] = useState('');
  const [outProofNote, setOutProofNote] = useState('');
  const [outProofUrl, setOutProofUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  // Leader Review / Reassign State
  const [reviewScore, setReviewScore] = useState(9);
  const [reviewRating, setReviewRating] = useState('Tốt');
  const [reviewNote, setReviewNote] = useState('');
  const [reassignUserId, setReassignUserId] = useState('');
  const [reassignDueDate, setReassignDueDate] = useState('');
  const [reassignPriority, setReassignPriority] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tasksRes, dashRes, accRes] = await Promise.all([
        fetchWorkflowTasksApi(briefingMode !== 'NONE' ? { briefing_mode: briefingMode } : undefined),
        fetchLeadershipDashboardApi(),
        accounts.length === 0 ? fetchDirectoryAccounts() : Promise.resolve(null)
      ]);
      if (tasksRes?.success) {
        setTasks(tasksRes.tasks || []);
        if (tasksRes.user_tier) {
          setUserTier(tasksRes.user_tier);
        }
      }
      if (dashRes?.success) {
        setDashboard(dashRes);
      }
      if (accRes?.success) {
        setAccounts(accRes.accounts || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [briefingMode]);

  useEffect(() => {
    if (userTier === 'LANH_DAO') {
      setViewMode('DASHBOARD');
    }
  }, [userTier]);

  const criticalBannerTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'HOAN_THANH' && (t.alert_tier === 'OVERDUE' || t.alert_tier === 'CRITICAL_24H')),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (deptFilter !== 'ALL' && t.department_id !== deptFilter) return false;
      if (groupFilter !== 'ALL' && t.task_group !== groupFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (kpiFilter === 'ACTIVE' && t.status === 'HOAN_THANH') return false;
      if (kpiFilter === 'URGENT' && !(t.status !== 'HOAN_THANH' && (t.priority === 'HOA_TOC' || t.alert_tier === 'CRITICAL_24H'))) return false;
      if (kpiFilter === 'OVERDUE' && !(t.status !== 'HOAN_THANH' && t.alert_tier === 'OVERDUE')) return false;
      if (kpiFilter === 'PENDING_APPROVAL' && t.status !== 'CHO_DUYET') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          String(t.title || '').toLowerCase().includes(q) ||
          String(t.task_code || '').toLowerCase().includes(q) ||
          String(t.assignee_name || '').toLowerCase().includes(q) ||
          String(t.doc_symbol || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [tasks, deptFilter, groupFilter, priorityFilter, kpiFilter, searchQuery]);

  const periodicTasks = useMemo(() => filteredTasks.filter((t) => t.priority === 'DINH_KY'), [filteredTasks]);
  const mainTasks = useMemo(() => filteredTasks.filter((t) => t.priority !== 'DINH_KY'), [filteredTasks]);

  const openCreateModal = (parentTask: any = null) => {
    setCreateParentTask(parentTask);
    setFormTitle('');
    setFormDesc('');
    setFormDept(parentTask?.department_id || currentUser?.department_id || 'dept_hc_tc');
    setFormGroup(parentTask?.task_group || 'TRONG_TAM');
    setFormPriority(parentTask?.priority || 'TRONG_TAM');
    setFormSourceType('KE_HOACH');
    setFormAssigneeId(currentUser?.id || accounts[0]?.id || '');
    setFormCollaborators([]);
    setFormDeadlineType('CO_DINH');
    setFormDueDate('');
    setFormDeadlineNote('');
    setIsCreateOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAssigneeId) {
      showToast('Bắt buộc chọn 1 cá nhân Chủ trì chịu trách nhiệm!', 'error');
      return;
    }
    const res = await createWorkflowTaskApi({
      title: formTitle,
      description: formDesc,
      department_id: formDept,
      task_group: formGroup,
      urgency_sublevel: formUrgencySub,
      priority: formPriority,
      source_type: formSourceType,
      incoming_number: formIncomingNo,
      doc_symbol: formDocSymbol,
      doc_summary: formDocSummary,
      directive_note: formDirectiveNote,
      meeting_source: formMeetingSource,
      current_assignee_id: formAssigneeId,
      collaborator_ids: formCollaborators,
      deadline_type: formDeadlineType,
      due_date: formDueDate || null,
      recurrence_rule: formDeadlineType === 'DINH_KY' ? formRecurrence : '',
      deadline_note: formDeadlineNote,
      parent_task_id: createParentTask?.id || null
    });
    if (res.success) {
      showToast(`Đã tạo nhiệm vụ ${res.task_code}`, 'success');
      setIsCreateOpen(false);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi tạo nhiệm vụ', 'error');
    }
  };

  const openTaskModal = (task: any) => {
    setSelectedTask(task);
    setEditProgress(Number(task.progress_percent || 0));
    setEditMilestone(task.milestone_stage || 'Mới giao');
    setEditStatus(task.status || 'DANG_THUC_HIEN');
    setEditBlocker(task.blocker_note || '');
    setEditOverdueReason(task.overdue_explanation || '');
    setEditCommittedDate(task.committed_due_date || '');
    setOutDocNo(task.output_doc_number || '');
    setOutDocDate(task.output_doc_date || '');
    setOutProofNote(task.completion_proof || '');
    setOutProofUrl(task.proof_file_url || '');
    setReviewScore(task.score || 9);
    setReviewRating(task.rating || 'Tốt');
    setReviewNote(task.review_note || '');
    setReassignUserId(task.current_assignee_id || '');
    setReassignDueDate(task.due_date || '');
    setReassignPriority(task.priority || 'THUONG_XUYEN');
  };

  const handleSaveProgress = async () => {
    if (!selectedTask) return;
    const res = await updateWorkflowTaskProgressApi(selectedTask.id, {
      progress_percent: editProgress,
      milestone_stage: editMilestone,
      status: editStatus,
      blocker_note: editBlocker,
      overdue_explanation: editOverdueReason,
      committed_due_date: editCommittedDate
    });
    if (res.success) {
      showToast('Đã cập nhật tiến độ thời gian thực', 'success');
      setSelectedTask(null);
      loadAll();
    } else {
      showToast(res.error || 'Không thể cập nhật tiến độ', 'error');
    }
  };

  const handleUploadProof = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await authFetch('/api/upload-evidence', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success && data.url) {
        setOutProofUrl(data.url);
        showToast('Đã tải lên tệp minh chứng', 'success');
      } else {
        showToast(data.error || 'Lỗi tải tệp', 'error');
      }
    } catch {
      showToast('Lỗi kết nối khi tải tệp', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitApproval = async () => {
    if (!selectedTask) return;
    const res = await submitWorkflowTaskApprovalApi(selectedTask.id, {
      output_doc_number: outDocNo,
      output_doc_date: outDocDate,
      completion_proof: outProofNote,
      proof_file_url: outProofUrl
    });
    if (res.success) {
      showToast('Đã trình sản phẩm chờ duyệt', 'success');
      setSelectedTask(null);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi trình duyệt', 'error');
    }
  };

  const handlePreApprove = async () => {
    if (!selectedTask) return;
    const res = await preApproveWorkflowTaskApi(selectedTask.id, reviewNote);
    if (res.success) {
      showToast('Đã sơ duyệt sản phẩm trình Lãnh đạo phòng', 'success');
      setSelectedTask(null);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi sơ duyệt', 'error');
    }
  };

  const handleLeaderReview = async (action: 'APPROVE' | 'RETURN') => {
    if (!selectedTask) return;
    const res = await reviewWorkflowTaskApi(selectedTask.id, {
      action,
      score: reviewScore,
      rating: reviewRating,
      review_note: reviewNote
    });
    if (res.success) {
      showToast(action === 'APPROVE' ? 'Đã phê duyệt hoàn thành & chấm điểm!' : 'Đã trả lại bổ sung kèm bút phê', 'success');
      setSelectedTask(null);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi phê duyệt', 'error');
    }
  };

  const handleReassign = async () => {
    if (!selectedTask) return;
    const res = await reassignWorkflowTaskApi(selectedTask.id, {
      current_assignee_id: reassignUserId,
      due_date: reassignDueDate,
      priority: reassignPriority
    });
    if (res.success) {
      showToast('Đã điều chuyển / cập nhật thông tin giao việc', 'success');
      setSelectedTask(null);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi điều chuyển', 'error');
    }
  };

  const handleExportBriefingExcel = () => {
    const rows = filteredTasks.map((t, idx) => ({
      STT: idx + 1,
      'Mã việc': t.task_code,
      'Bộ phận': t.department_name || '',
      'Mục nhiệm vụ': TASK_GROUP_LABELS[t.task_group] || t.task_group,
      'Mức ưu tiên': PRIORITY_META[t.priority]?.label || t.priority,
      'Nội dung nhiệm vụ': t.title,
      'Chủ trì': t.assignee_name || '',
      'Hạn xử lý': t.due_date || t.deadline_note || '',
      'Tiến độ (%)': `${t.progress_percent || 0}%`,
      'Mốc xử lý': t.milestone_stage || '',
      'Trạng thái': STATUS_META[t.status]?.label || t.status,
      'Vướng mắc': t.blocker_note || '',
      'Số văn bản đầu ra': t.output_doc_number || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCaoGiaoBan');
    XLSX.writeFile(wb, `Bao_cao_giao_ban_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Đã xuất Excel báo cáo giao ban!', 'success');
  };

  const handleSnapshot = async () => {
    const res = await createWeeklySnapshotApi();
    if (res.success) {
      showToast(`Đã chốt dữ liệu Tuần ${res.week_number}/${res.year}`, 'success');
    } else {
      showToast(res.error || 'Lỗi chốt kỳ', 'error');
    }
  };

  const handleRunScan = async () => {
    const res = await scanRemindersAndRecurringApi();
    if (res.success) {
      showToast(`Đã quét nhắc hạn (${res.alerts_sent} cảnh báo, ${res.generated_recurring} việc định kỳ)`, 'success');
      loadAll();
    }
  };

  const getRowHighlightClass = (task: any) => {
    if (task.status === 'HOAN_THANH') return 'bg-white dark:bg-slate-900 opacity-80';
    if (task.alert_tier === 'OVERDUE') return 'bg-red-100/90 dark:bg-red-950/60 border-l-4 border-l-red-600';
    if (task.alert_tier === 'CRITICAL_24H') return 'bg-red-50 dark:bg-red-950/30 border-l-4 border-l-red-500';
    if (task.alert_tier === 'WARNING_3D') return 'bg-amber-50/70 dark:bg-amber-950/20 border-l-4 border-l-amber-500';
    return 'bg-white dark:bg-slate-900 border-l-4 border-l-emerald-500';
  };

  const renderTaskRow = (t: any, indent = 0) => {
    const pMeta = PRIORITY_META[t.priority] || PRIORITY_META.THUONG_XUYEN;
    const sMeta = STATUS_META[t.status] || STATUS_META.MOI_GIAO;
    return (
      <div
        key={t.id}
        style={{ marginLeft: `${indent * 24}px` }}
        className={`rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 transition hover:shadow-md ${getRowHighlightClass(t)}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-[260px]">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {t.task_code}
              </span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${pMeta.badge}`}>
                {pMeta.label}
              </span>
              <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${sMeta.cls}`}>
                {sMeta.label}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                {t.department_name || 'Văn phòng'}
              </span>
              {t.alert_tier === 'OVERDUE' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white animate-pulse">
                  <AlertTriangle className="w-3 h-3" /> Trễ {t.overdue_days} ngày làm việc
                </span>
              )}
              {t.alert_tier === 'CRITICAL_24H' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300">
                  <Flame className="w-3 h-3" /> Sát hạn ≤ 24h
                </span>
              )}
              {t.alert_tier === 'WARNING_3D' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                  <Clock className="w-3 h-3" /> Còn {t.working_days_remaining} ngày làm việc
                </span>
              )}
            </div>

            <h4 className="font-semibold text-slate-900 dark:text-white text-sm leading-snug">
              {t.title}
            </h4>

            {t.source_type === 'VAN_BAN' && (t.doc_symbol || t.directive_note) && (
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                📄 VB: <b>{t.doc_symbol || t.incoming_number}</b> {t.directive_note ? `— Bút phê: "${t.directive_note}"` : ''}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-slate-600 dark:text-slate-400">
              <span>👤 Chủ trì: <b className="text-slate-800 dark:text-slate-200">{t.assignee_name || 'Chưa gán'}</b></span>
              <span>📅 Hạn: <b>{t.due_date || t.deadline_note || 'Chưa chốt'}</b></span>
              <span>🚩 Mốc: <b>{t.milestone_stage || 'Mới giao'}</b></span>
              {t.blocker_note && (
                <span className="text-red-600 dark:text-red-400 font-medium">⚠️ Vướng mắc: {t.blocker_note}</span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-end gap-2 min-w-[160px]">
            <div className="w-full">
              <div className="flex justify-between text-[11px] font-semibold mb-1">
                <span>Tiến độ</span>
                <span>{t.progress_percent || 0}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${t.status === 'HOAN_THANH' ? 'bg-emerald-500' : 'bg-blue-600'}`}
                  style={{ width: `${t.progress_percent || 0}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {userTier !== 'CHUYEN_VIEN' && (t.tree_level || 1) < 3 && (
                <button
                  type="button"
                  onClick={() => openCreateModal(t)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  + Chia việc con
                </button>
              )}
              <button
                type="button"
                onClick={() => openTaskModal(t)}
                className="px-3 py-1 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
              >
                Cập nhật / Chi tiết
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Tree Builder (3 levels)
  const rootTasks = useMemo(() => {
    const idSet = new Set(filteredTasks.map((t) => t.id));
    return filteredTasks.filter((t) => !t.parent_task_id || !idSet.has(t.parent_task_id));
  }, [filteredTasks]);

  const getChildren = (parentId: string) => filteredTasks.filter((t) => t.parent_task_id === parentId);

  return (
    <div className="space-y-4">
      {/* 1. THANH CẢNH BÁO ĐỎ GHIM TRÊN CÙNG MÀN HÌNH */}
      {criticalBannerTasks.length > 0 && (
        <div className="rounded-xl border border-red-400 bg-red-600 text-white px-4 py-3 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 animate-bounce shrink-0" />
              <span>
                CẢNH BÁO KHẨN: Có {criticalBannerTasks.length} nhiệm vụ ĐÃ QUÁ HẠN hoặc SÁT HẠN (≤ 24 giờ làm việc) cần xử lý ngay!
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {criticalBannerTasks.slice(0, 3).map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => openTaskModal(ct)}
                  className="text-xs bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                >
                  [{ct.task_code}] {ct.title.slice(0, 28)}...
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. HEADER & ACTION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            Điều hành Nhiệm vụ Thống nhất (4 Bộ phận)
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {userTier === 'LANH_DAO' ? 'Cấp 1: Lãnh đạo phòng' : userTier === 'PHU_TRACH' ? 'Cấp 2: Phụ trách bộ phận' : 'Cấp 3: Việc của tôi cần làm'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tự động xếp hạng theo Hỏa tốc → Trọng tâm → Thường xuyên → Định kỳ & Cảnh báo ngày làm việc thực tế
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {userTier === 'LANH_DAO' && (
              <button
                type="button"
                onClick={() => setViewMode('DASHBOARD')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${viewMode === 'DASHBOARD' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                Dashboard & Giao ban
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${viewMode === 'LIST' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {userTier === 'CHUYEN_VIEN' ? 'Việc của tôi cần làm' : 'Danh sách ưu tiên'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TREE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${viewMode === 'TREE' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Cây 3 tầng
            </button>
          </div>

          <button
            type="button"
            onClick={handleRunScan}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Quét nhắc hạn
          </button>

          <button
            type="button"
            onClick={handleExportBriefingExcel}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel Giao ban
          </button>

          {userTier === 'LANH_DAO' && (
            <button
              type="button"
              onClick={handleSnapshot}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100 flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" /> Chốt kỳ tuần
            </button>
          )}

          <button
            type="button"
            onClick={() => openCreateModal(null)}
            className="px-3.5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Giao / Tạo nhiệm vụ
          </button>
        </div>
      </div>

      {/* 3. BẢNG ĐIỀU KHIỂN LÃNH ĐẠO (4 THẺ + WORKLOAD + GIAO BAN) */}
      {viewMode === 'DASHBOARD' && dashboard && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => { setKpiFilter('ACTIVE'); setViewMode('LIST'); }}
              className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-slate-500">Tổng việc đang chạy</div>
              <div className="text-3xl font-extrabold text-blue-600 mt-1">{dashboard.kpis.activeCount}</div>
              <div className="text-[11px] text-slate-400 mt-1">Bấm để xem danh sách →</div>
            </button>

            <button
              type="button"
              onClick={() => { setKpiFilter('URGENT'); setViewMode('LIST'); }}
              className="text-left p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 hover:border-red-500 transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-red-700 dark:text-red-300">Cấp bách & Sát hạn (Tô đỏ)</div>
              <div className="text-3xl font-extrabold text-red-600 mt-1">{dashboard.kpis.urgentCriticalCount}</div>
              <div className="text-[11px] text-red-500 mt-1">Bấm để lọc việc khẩn →</div>
            </button>

            <button
              type="button"
              onClick={() => { setKpiFilter('OVERDUE'); setViewMode('LIST'); }}
              className="text-left p-4 rounded-2xl bg-rose-100/70 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 hover:border-rose-500 transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-rose-800 dark:text-rose-200">Quá hạn chưa xong</div>
              <div className="text-3xl font-extrabold text-rose-700 dark:text-rose-400 mt-1">{dashboard.kpis.overdueCount}</div>
              <div className="text-[11px] text-rose-600 mt-1">Đã bật cảnh báo vượt cấp →</div>
            </button>

            <button
              type="button"
              onClick={() => { setKpiFilter('PENDING_APPROVAL'); setViewMode('LIST'); }}
              className="text-left p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 hover:border-amber-500 transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">Chờ lãnh đạo duyệt</div>
              <div className="text-3xl font-extrabold text-amber-600 mt-1">{dashboard.kpis.pendingApprovalCount}</div>
              <div className="text-[11px] text-amber-600 mt-1">Bấm để duyệt sản phẩm →</div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Bản đồ tải công việc Workload */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-blue-600" /> Bản đồ Tải công việc (Workload) theo nhân sự
              </h3>
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                {(dashboard.workload || []).length === 0 ? (
                  <p className="text-xs text-slate-400">Chưa có dữ liệu phân công.</p>
                ) : (
                  dashboard.workload.map((w: any) => {
                    const pct = Math.min(100, w.total_active * 12);
                    return (
                      <div key={w.account_id} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {w.full_name} <span className="text-slate-400 font-normal">({w.department_name})</span>
                          </span>
                          <span className="text-slate-600 dark:text-slate-300">
                            <b>{w.total_active}</b> đang làm · <span className="text-orange-600">{w.trong_tam_count} trọng tâm</span> ·{' '}
                            <span className="text-red-600">{w.overdue_count} trễ</span>
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${w.overdue_count > 0 ? 'bg-red-500' : w.total_active >= 6 ? 'bg-orange-500' : 'bg-blue-600'}`}
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Phân bổ 4 Bộ phận & Chế độ Giao ban */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 mb-2.5">
                  <Users className="w-4 h-4 text-indigo-600" /> Tổng hợp theo 4 Mảng lĩnh vực / Bộ phận
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(dashboard.departments || []).map((d: any) => (
                    <button
                      key={d.department_id}
                      type="button"
                      onClick={() => { setDeptFilter(d.department_id); setViewMode('LIST'); }}
                      className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{d.department_name}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Đang chạy: <b>{d.active}</b> · Trễ: <b className="text-red-600">{d.overdue}</b> · Xong: <b className="text-emerald-600">{d.done}</b>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-2">Chế độ Lọc Giao ban nhanh</h3>
                <div className="flex flex-wrap gap-2">
                  {[
                    { key: 'COMPLETED_WEEK', label: '1. Đã hoàn thành trong tuần' },
                    { key: 'OVERDUE_BLOCKED', label: '2. Trễ hạn & Vướng mắc cần chỉ đạo' },
                    { key: 'NEXT_WEEK_FOCUS', label: '3. Trọng tâm tuần tới' }
                  ].map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => { setBriefingMode(b.key as any); setViewMode('LIST'); }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                        briefingMode === b.key
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. BỘ LỌC ĐA CHIỀU */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã việc, nội dung, số văn bản, chủ trì..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">Tất cả 4 Bộ phận</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>

        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">Tất cả Mục nhiệm vụ</option>
          <option value="TRONG_TAM">1. Nhiệm vụ trọng tâm</option>
          <option value="THUONG_XUYEN">2. Nhiệm vụ thường xuyên</option>
          <option value="BUT_PHE_CHI_DAO">3. Bút phê chỉ đạo trên luồng</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">Tất cả Mức ưu tiên</option>
          <option value="HOA_TOC">1. Hỏa tốc / Cấp bách</option>
          <option value="TRONG_TAM">2. Trọng tâm</option>
          <option value="THUONG_XUYEN">3. Thường xuyên</option>
          <option value="DINH_KY">4. Định kỳ / Vận hành</option>
        </select>

        {(kpiFilter !== 'ALL' || briefingMode !== 'NONE') && (
          <button
            type="button"
            onClick={() => { setKpiFilter('ALL'); setBriefingMode('NONE'); }}
            className="px-2.5 py-1.5 text-xs rounded-xl bg-slate-200 dark:bg-slate-700 font-semibold cursor-pointer"
          >
            Xóa lọc nhanh ({kpiFilter !== 'ALL' ? kpiFilter : briefingMode}) ×
          </button>
        )}
      </div>

      {/* 5. DANH SÁCH / CÂY 3 TẦNG */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Đang tải dữ liệu nhiệm vụ...</div>
      ) : viewMode === 'TREE' ? (
        <div className="space-y-3">
          {rootTasks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Chưa có nhiệm vụ nào phù hợp bộ lọc.
            </div>
          ) : (
            rootTasks.map((r) => (
              <div key={r.id} className="space-y-2">
                {renderTaskRow(r, 0)}
                {getChildren(r.id).map((c) => (
                  <div key={c.id} className="space-y-2">
                    {renderTaskRow(c, 1)}
                    {getChildren(c.id).map((gc) => renderTaskRow(gc, 2))}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {mainTasks.length === 0 && periodicTasks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Không có nhiệm vụ nào. Nhấn "Giao / Tạo nhiệm vụ" để khởi tạo.
            </div>
          ) : (
            <>
              {mainTasks.map((t) => renderTaskRow(t, 0))}

              {periodicTasks.length > 0 && (
                <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                  <button
                    type="button"
                    onClick={() => setCollapsePeriodic(!collapsePeriodic)}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <span>4. Nhiệm vụ Định kỳ / Vận hành ({periodicTasks.length} đầu việc)</span>
                    {collapsePeriodic ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {!collapsePeriodic && (
                    <div className="mt-3 space-y-2">
                      {periodicTasks.map((t) => renderTaskRow(t, 0))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* MODAL TẠO NHIỆM VỤ CHUẨN HÓA */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {createParentTask ? `Chia nhỏ việc con từ [${createParentTask.task_code}]` : 'Khởi tạo & Chuẩn hóa Nhiệm vụ mới'}
              </h3>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold block mb-1">Tên đầu việc / Nhiệm vụ *</label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  placeholder="Nhập nội dung nhiệm vụ cụ thể..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Bộ phận / Lĩnh vực *</label>
                  <select value={formDept} onChange={(e) => setFormDept(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Mục nhiệm vụ *</label>
                  <select value={formGroup} onChange={(e) => setFormGroup(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="TRONG_TAM">1. Nhiệm vụ trọng tâm</option>
                    <option value="THUONG_XUYEN">2. Nhiệm vụ thường xuyên</option>
                    <option value="BUT_PHE_CHI_DAO">3. Bút phê chỉ đạo trên luồng</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Mức độ ưu tiên *</label>
                  <select value={formPriority} onChange={(e) => setFormPriority(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="HOA_TOC">1. Hỏa tốc / Cấp bách</option>
                    <option value="TRONG_TAM">2. Trọng tâm</option>
                    <option value="THUONG_XUYEN">3. Thường xuyên</option>
                    <option value="DINH_KY">4. Định kỳ / Vận hành</option>
                  </select>
                </div>
              </div>

              {(formGroup === 'TRONG_TAM' || formGroup === 'BUT_PHE_CHI_DAO') && (
                <div>
                  <label className="font-semibold block mb-1">Phân mức trong nhóm</label>
                  <select value={formUrgencySub} onChange={(e) => setFormUrgencySub(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="UU_TIEN_CAP_BACH">Cấp bách, ưu tiên (Nhắc liên tục trên hệ thống)</option>
                    <option value="CHUA_UU_TIEN">Có thể chưa ưu tiên làm sau</option>
                    <option value="THAM_MUU_SAU">Nhiệm vụ tham mưu có thể làm sau</option>
                  </select>
                </div>
              )}

              {/* 3 Nguồn phát sinh */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <label className="font-bold block">Nguồn phát sinh nhiệm vụ</label>
                <div className="flex flex-wrap gap-3">
                  {[
                    { k: 'KE_HOACH', l: '1. Kế hoạch Quý/Năm' },
                    { k: 'VAN_BAN', l: '2. Văn bản chỉ đạo đến' },
                    { k: 'DOT_XUAT', l: '3. Đột xuất (Cuộc họp giao ban)' }
                  ].map((s) => (
                    <label key={s.k} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="radio" checked={formSourceType === s.k} onChange={() => setFormSourceType(s.k as any)} />
                      <span>{s.l}</span>
                    </label>
                  ))}
                </div>

                {formSourceType === 'VAN_BAN' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <input value={formIncomingNo} onChange={(e) => setFormIncomingNo(e.target.value)} placeholder="Số đến..." className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    <input value={formDocSymbol} onChange={(e) => setFormDocSymbol(e.target.value)} placeholder="Số ký hiệu văn bản..." className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    <input value={formDocSummary} onChange={(e) => setFormDocSummary(e.target.value)} placeholder="Trích yếu nội dung..." className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    <input value={formDirectiveNote} onChange={(e) => setFormDirectiveNote(e.target.value)} placeholder="Bút phê chỉ đạo..." className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </div>
                )}

                {formSourceType === 'DOT_XUAT' && (
                  <input value={formMeetingSource} onChange={(e) => setFormMeetingSource(e.target.value)} placeholder="Tên cuộc họp giao ban / chỉ đạo trực tiếp..." className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                )}
              </div>

              {/* Nguyên tắc 1 đầu mối */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1 text-red-600 dark:text-red-400">Cá nhân Chủ trì (1 đầu mối bắt buộc) *</label>
                  <select required value={formAssigneeId} onChange={(e) => setFormAssigneeId(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="">-- Chọn 1 cá nhân chủ trì --</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.full_name} ({a.position_level})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Người phối hợp (tùy chọn)</label>
                  <select
                    multiple
                    value={formCollaborators}
                    onChange={(e) => setFormCollaborators(Array.from(e.target.selectedOptions, (o: HTMLOptionElement) => o.value))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 h-[72px]"
                  >
                    {accounts.filter((a) => a.id !== formAssigneeId).map((a) => (
                      <option key={a.id} value={a.id}>{a.full_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3 Loại thời hạn */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Loại thời hạn *</label>
                  <select value={formDeadlineType} onChange={(e) => setFormDeadlineType(e.target.value as any)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="CO_DINH">1. Hạn cố định</option>
                    <option value="DINH_KY">2. Lặp lại định kỳ</option>
                    <option value="THUC_TE_CO_MOC">3. Thực tế có mốc chặn trên</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">
                    {formDeadlineType === 'THUC_TE_CO_MOC' ? 'Mốc chặn trên (đếm ngược)' : 'Ngày đến hạn'}
                  </label>
                  <input type="date" value={formDueDate} onChange={(e) => setFormDueDate(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
                </div>
                {formDeadlineType === 'DINH_KY' ? (
                  <div>
                    <label className="font-semibold block mb-1">Chu kỳ tự sinh</label>
                    <select value={formRecurrence} onChange={(e) => setFormRecurrence(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                      <option value="DAILY">Hàng ngày</option>
                      <option value="WEEKLY">Hàng tuần</option>
                      <option value="MONTHLY">Hàng tháng</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="font-semibold block mb-1">Ghi chú thời hạn</label>
                    <input value={formDeadlineNote} onChange={(e) => setFormDeadlineNote(e.target.value)} placeholder="VD: Trước ngày 17/01/2027" className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setIsCreateOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer">Hủy</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">Lưu & Giao việc</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CHI TIẾT, TIẾN ĐỘ SLIDER %, SẢN PHẨM & PHÊ DUYỆT */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-mono text-blue-600 font-bold">{selectedTask.task_code}</span>
                <h3 className="font-bold text-base text-slate-900 dark:text-white mt-0.5">{selectedTask.title}</h3>
              </div>
              <button type="button" onClick={() => setSelectedTask(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cập nhật tiến độ thời gian thực */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
              <h4 className="font-bold text-sm">1. Cập nhật tiến độ thời gian thực</h4>
              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span>Thanh trượt % hoàn thành</span>
                  <span className="text-blue-600 font-bold">{editProgress}%</span>
                </div>
                <input type="range" min={0} max={100} step={5} value={editProgress} onChange={(e) => setEditProgress(Number(e.target.value))} className="w-full" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Mốc xử lý</label>
                  <select value={editMilestone} onChange={(e) => setEditMilestone(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    {MILESTONE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Trạng thái vòng đời</label>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <option value="MOI_GIAO">Mới giao</option>
                    <option value="DANG_THUC_HIEN">Đang thực hiện</option>
                    <option value="TAM_DUNG">Tạm dừng / Xin gia hạn</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Báo cáo vướng mắc (nếu cần Lãnh đạo tháo gỡ)</label>
                <input value={editBlocker} onChange={(e) => setEditBlocker(e.target.value)} placeholder="Nhập khó khăn, vướng mắc..." className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>

              {selectedTask.alert_tier === 'OVERDUE' && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 space-y-2">
                  <div className="font-bold text-red-700 dark:text-red-300">⚠️ BẮT BUỘC GIẢI TRÌNH QUÁ HẠN</div>
                  <input value={editOverdueReason} onChange={(e) => setEditOverdueReason(e.target.value)} placeholder="Lý do trễ hạn..." className="w-full px-2.5 py-1.5 rounded-lg border border-red-300 bg-white dark:bg-slate-900" />
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Cam kết ngày hoàn thành mới:</span>
                    <input type="date" value={editCommittedDate} onChange={(e) => setEditCommittedDate(e.target.value)} className="px-2.5 py-1 rounded-lg border border-red-300 bg-white dark:bg-slate-900" />
                  </div>
                </div>
              )}

              <button type="button" onClick={handleSaveProgress} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">
                Lưu tiến độ
              </button>
            </div>

            {/* Trình duyệt sản phẩm đầu ra */}
            <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2.5 text-xs">
              <h4 className="font-bold text-sm">2. Trình duyệt Sản phẩm đầu ra</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input value={outDocNo} onChange={(e) => setOutDocNo(e.target.value)} placeholder="Số văn bản (VD: 123/BC-VP)..." className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input type="date" value={outDocDate} onChange={(e) => setOutDocDate(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <input value={outProofNote} onChange={(e) => setOutProofNote(e.target.value)} placeholder="Ghi chú sản phẩm / kết quả..." className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'Đang tải...' : 'Đính kèm file dự thảo / minh chứng'}
                  <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadProof(e.target.files[0])} />
                </label>
                {outProofUrl && (
                  <a href={outProofUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">Xem tệp đính kèm</a>
                )}
              </div>
              <button type="button" onClick={handleSubmitApproval} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer">
                Trình duyệt sản phẩm
              </button>
            </div>

            {/* Sơ duyệt & Phê duyệt Lãnh đạo */}
            {userTier !== 'CHUYEN_VIEN' && (
              <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 space-y-3 text-xs">
                <h4 className="font-bold text-sm">3. Kiểm duyệt, Chấm điểm & Điều chuyển ({userTier === 'LANH_DAO' ? 'Lãnh đạo phòng' : 'Phụ trách bộ phận'})</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="number" min={1} max={10} value={reviewScore} onChange={(e) => setReviewScore(Number(e.target.value))} placeholder="Điểm (1-10)" className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <select value={reviewRating} onChange={(e) => setReviewRating(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <option value="Xuất sắc">Xuất sắc (A+)</option>
                    <option value="Tốt">Tốt (A)</option>
                    <option value="Đạt">Đạt (B)</option>
                  </select>
                  <input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Bút phê / nhận xét..." className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                </div>
                <div className="flex flex-wrap gap-2">
                  {userTier === 'PHU_TRACH' && (
                    <button type="button" onClick={handlePreApprove} className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer">
                      Sơ duyệt trình Lãnh đạo
                    </button>
                  )}
                  {userTier === 'LANH_DAO' && (
                    <>
                      <button type="button" onClick={() => handleLeaderReview('APPROVE')} className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
                        ✓ Xác nhận hoàn thành & Chấm điểm
                      </button>
                      <button type="button" onClick={() => handleLeaderReview('RETURN')} className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer">
                        ↩ Trả lại bổ sung
                      </button>
                    </>
                  )}
                </div>

                {/* Điều chuyển nhanh */}
                <div className="pt-2 border-t border-emerald-200 dark:border-emerald-800 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                  <select value={reassignUserId} onChange={(e) => setReassignUserId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
                  </select>
                  <input type="date" value={reassignDueDate} onChange={(e) => setReassignDueDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <select value={reassignPriority} onChange={(e) => setReassignPriority(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <option value="HOA_TOC">Hỏa tốc / Cấp bách</option>
                    <option value="TRONG_TAM">Trọng tâm</option>
                    <option value="THUONG_XUYEN">Thường xuyên</option>
                    <option value="DINH_KY">Định kỳ</option>
                  </select>
                  <button type="button" onClick={handleReassign} className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer">
                    Điều chuyển / Đổi hạn
                  </button>
                </div>
              </div>
            )}

            {/* Audit Log */}
            {(selectedTask.progress_logs || []).length > 0 && (
              <div className="text-xs space-y-1.5">
                <h4 className="font-bold">Lịch sử cập nhật (Audit Log)</h4>
                <div className="max-h-32 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
                  {selectedTask.progress_logs.map((l: any) => (
                    <div key={l.id} className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400">
                      <span><b>{l.actor_name}</b>: {l.note} ({l.progress_percent}%)</span>
                      <span>{String(l.created_at).slice(0, 16)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
