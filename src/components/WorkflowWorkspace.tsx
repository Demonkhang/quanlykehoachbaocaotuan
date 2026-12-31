import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle, Flame, Clock, CheckCircle2, Plus, Search, Filter,
  ChevronDown, ChevronRight, GitFork, Users, BarChart3, Download,
  Camera, RefreshCw, Send, Award, RotateCcw, Upload, FileText,
  Sliders, ShieldAlert, ArrowRightLeft, Layers, X, Check, Eye, Edit3, Trash2,
  Calendar, Copy, ListPlus, FilePlus2, FileSpreadsheet
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { getPositionLabel } from '../utils/permissions';
import { UserProfile } from './LoginModal';
import { DepartmentItem, AdminAccount } from './AdminPanelModal';
import { WorkflowFilterBar, WorkflowFilterState, INITIAL_WORKFLOW_FILTERS } from './WorkflowFilterBar';
import { FilePreviewModal, PreviewFileItem } from './FilePreviewModal';
import { useToast } from '../context/ToastContext';
import {
  authFetch,
  fetchDirectoryAccounts,
  fetchWorkflowTasksApi,
  createWorkflowTaskApi,
  updateWorkflowTaskApi,
  deleteWorkflowTaskApi,
  cloneWorkflowTaskApi,
  batchCreateWorkflowTasksApi,
  syncWorkflowTaskToReportApi,
  updateWorkflowTaskProgressApi,
  submitWorkflowTaskApprovalApi,
  preApproveWorkflowTaskApi,
  reviewWorkflowTaskApi,
  reassignWorkflowTaskApi,
  fetchLeadershipDashboardApi,
  createWeeklySnapshotApi,
  scanRemindersAndRecurringApi
} from '../services/api';

export interface WorkflowFillReportPayload {
  week: number;
  year: number;
  departmentId: string;
  departmentName: string;
  table1Tasks: any[];
  table2Tasks: any[];
}

interface WorkflowWorkspaceProps {
  currentUser: UserProfile | null;
  departments: DepartmentItem[];
  onFillWeeklyReport?: (payload: WorkflowFillReportPayload) => void;
  initialTaskId?: string | null;
  onClearInitialTaskId?: () => void;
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

export const WorkflowWorkspace: React.FC<WorkflowWorkspaceProps> = ({
  currentUser,
  departments,
  onFillWeeklyReport,
  initialTaskId,
  onClearInitialTaskId
}) => {
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [userTier, setUserTier] = useState<'LANH_DAO' | 'PHU_TRACH' | 'CHUYEN_VIEN'>('CHUYEN_VIEN');
  const [loading, setLoading] = useState(true);

  // Views & Filters
  const nowInit = new Date();
  const [selectedYear, setSelectedYear] = useState<string>(String(nowInit.getFullYear()));
  const [selectedQuarter, setSelectedQuarter] = useState<string>(String(Math.ceil((nowInit.getMonth() + 1) / 3)));
  const [includeCarryover, setIncludeCarryover] = useState<boolean>(false);
  const [quarterSummary, setQuarterSummary] = useState<{
    total: number;
    q1: number;
    q2: number;
    q3: number;
    q4: number;
    years: number[];
  }>({ total: 0, q1: 0, q2: 0, q3: 0, q4: 0, years: [nowInit.getFullYear()] });
  const [groupByQuarter, setGroupByQuarter] = useState<boolean>(true);
  const [collapsedQuarters, setCollapsedQuarters] = useState<Record<string, boolean>>({});

  const [viewMode, setViewMode] = useState<'LIST' | 'TREE' | 'CALENDAR' | 'DASHBOARD'>('LIST');
  const [filters, setFilters] = useState<WorkflowFilterState>(INITIAL_WORKFLOW_FILTERS);
  const [calendarWeekOffset, setCalendarWeekOffset] = useState<0 | 1>(0);
  const [kpiFilter, setKpiFilter] = useState<'ALL' | 'ACTIVE' | 'URGENT' | 'OVERDUE' | 'PENDING_APPROVAL'>('ALL');
  const [briefingMode, setBriefingMode] = useState<'NONE' | 'COMPLETED_WEEK' | 'OVERDUE_BLOCKED' | 'NEXT_WEEK_FOCUS'>('NONE');
  const [collapsePeriodic, setCollapsePeriodic] = useState(true);

  // Quick Bulk Add Modal
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkLines, setBulkLines] = useState('');
  const [bulkDept, setBulkDept] = useState('dept_hc_tc');
  const [bulkPriority, setBulkPriority] = useState('TRONG_TAM');
  const [bulkAssigneeId, setBulkAssigneeId] = useState('');
  const [bulkApproverId, setBulkApproverId] = useState('');
  const [bulkDueDate, setBulkDueDate] = useState('');
  const [bulkWeek, setBulkWeek] = useState<number>(1);

  // Collaborator Search
  const [collabSearch, setCollabSearch] = useState('');

  // Excel Import Modal
  const [isExcelImportOpen, setIsExcelImportOpen] = useState(false);
  const [excelRows, setExcelRows] = useState<any[]>([]);
  const [excelDefaultDept, setExcelDefaultDept] = useState('dept_hc_tc');
  const [excelDefaultAssignee, setExcelDefaultAssignee] = useState('');
  const [excelDefaultApprover, setExcelDefaultApprover] = useState('');
  const [excelImporting, setExcelImporting] = useState(false);

  // Weekly Snapshot & Review-to-Report Modal
  const [isSnapshotModalOpen, setIsSnapshotModalOpen] = useState(false);
  const [snapshotDeptId, setSnapshotDeptId] = useState<string>('ALL');
  const [snapshotWeek, setSnapshotWeek] = useState<number>(1);
  const [snapshotYear, setSnapshotYear] = useState<number>(new Date().getFullYear());
  const [snapshotSelections, setSnapshotSelections] = useState<Record<string, { checked: boolean; table: 1 | 2 }>>({});

  // Create / Edit Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createParentTask, setCreateParentTask] = useState<any | null>(null);
  const [editingTask, setEditingTask] = useState<any | null>(null);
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
  const [formReportApproverId, setFormReportApproverId] = useState('');
  const [formCollaborators, setFormCollaborators] = useState<string[]>([]);
  const [formDeadlineType, setFormDeadlineType] = useState<'CO_DINH' | 'DINH_KY' | 'THUC_TE_CO_MOC'>('CO_DINH');
  const [formDueDate, setFormDueDate] = useState('');
  const [formAssignedWeek, setFormAssignedWeek] = useState<number>(1);
  const [formAssignedYear, setFormAssignedYear] = useState<number>(new Date().getFullYear());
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
  const [actualCompletedAt, setActualCompletedAt] = useState('');
  const [outProofNote, setOutProofNote] = useState('');
  const [proofFiles, setProofFiles] = useState<{ name: string; url: string; size?: number }[]>([]);
  const [isDraggingProof, setIsDraggingProof] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewState, setPreviewState] = useState<{ files: PreviewFileItem[]; index: number } | null>(null);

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
      const quarterParams: Record<string, string> = {
        year: selectedYear,
        quarter: selectedQuarter,
        include_carryover: includeCarryover ? '1' : '0',
      };
      const taskQueryParams: Record<string, string> = {
        ...quarterParams,
        ...(briefingMode !== 'NONE' ? { briefing_mode: briefingMode } : {}),
      };
      const [tasksRes, dashRes, accRes] = await Promise.all([
        fetchWorkflowTasksApi(taskQueryParams),
        fetchLeadershipDashboardApi(quarterParams),
        accounts.length === 0 ? fetchDirectoryAccounts() : Promise.resolve(null)
      ]);
      if (tasksRes?.success) {
        setTasks(tasksRes.tasks || []);
        if (tasksRes.user_tier) {
          setUserTier(tasksRes.user_tier);
        }
        if (tasksRes.quarter_summary) {
          setQuarterSummary(tasksRes.quarter_summary);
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
    if (currentUser?.id) {
      loadAll();
    }
  }, [briefingMode, currentUser?.id, selectedYear, selectedQuarter, includeCarryover]);

  useEffect(() => {
    if (userTier === 'LANH_DAO') {
      setViewMode('DASHBOARD');
    }
  }, [userTier]);

  useEffect(() => {
    if (initialTaskId && tasks.length > 0) {
      const target = tasks.find((t) => t.id === initialTaskId);
      if (target) {
        openTaskModal(target);
        onClearInitialTaskId?.();
      }
    }
  }, [initialTaskId, tasks]);

  const getIsoWeekInfo = (dateInput: Date = new Date()) => {
    const target = new Date(Date.UTC(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate()));
    const dayNum = target.getUTCDay() || 7;
    target.setUTCDate(target.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((target.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return { week, year: target.getUTCFullYear() };
  };

  const currentIso = useMemo(() => getIsoWeekInfo(new Date()), []);
  const nextWeekIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return getIsoWeekInfo(d);
  }, []);

  const assigneeWorkloadMap = useMemo(() => {
    const map: Record<string, { active: number; overdue: number }> = {};
    for (const t of tasks) {
      if (!t.current_assignee_id || t.status === 'HOAN_THANH') continue;
      if (!map[t.current_assignee_id]) map[t.current_assignee_id] = { active: 0, overdue: 0 };
      map[t.current_assignee_id].active += 1;
      if (t.alert_tier === 'OVERDUE') map[t.current_assignee_id].overdue += 1;
    }
    return map;
  }, [tasks]);

  const criticalBannerTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'HOAN_THANH' && (t.alert_tier === 'OVERDUE' || t.alert_tier === 'CRITICAL_24H')),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const nowIso = new Date().toISOString().slice(0, 10);
    const nowMonthPrefix = nowIso.slice(0, 7);
    const norm = (s: string) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

    const parseFileCount = (val?: string) => {
      if (!val || !String(val).trim()) return 0;
      const tr = String(val).trim();
      if (tr.startsWith('[')) {
        try {
          const arr = JSON.parse(tr);
          return Array.isArray(arr) ? arr.length : 0;
        } catch {
          return 0;
        }
      }
      return 1;
    };

    return tasks.filter((t) => {
      if (filters.deptIds.length > 0 && !filters.deptIds.includes(t.department_id)) return false;
      if (filters.assigneeIds.length > 0 && !filters.assigneeIds.includes(t.current_assignee_id)) return false;
      if (filters.statuses.length > 0 && !filters.statuses.includes(t.status)) return false;
      if (filters.groupFilter !== 'ALL' && t.task_group !== filters.groupFilter) return false;
      if (filters.priorityFilter !== 'ALL' && t.priority !== filters.priorityFilter) return false;
      if (filters.sourceFilter !== 'ALL' && t.source_type !== filters.sourceFilter) return false;
      if (filters.collaboratorId !== 'ALL') {
        const collabs = Array.isArray(t.assigned_assignees)
          ? t.assigned_assignees
          : (() => {
              try {
                return JSON.parse(t.assigned_assignees || '[]');
              } catch {
                return [];
              }
            })();
        if (!Array.isArray(collabs) || !collabs.includes(filters.collaboratorId)) return false;
      }
      if (filters.approverId !== 'ALL' && t.report_approver_id !== filters.approverId) return false;
      if (filters.treeLevelFilter !== 'ALL' && String(t.tree_level || 1) !== filters.treeLevelFilter) return false;
      if (filters.onlyWithBlocker && !String(t.blocker_note || '').trim() && !String(t.overdue_explanation || '').trim()) return false;
      if (filters.onlyNoDueDate && Boolean(t.due_date)) return false;
      if (filters.onlyNoProof && (String(t.completion_proof || '').trim() || parseFileCount(t.proof_file_url) > 0)) return false;

      if (filters.deadlineHealth === 'OVERDUE') {
        if (!(t.status !== 'HOAN_THANH' && t.alert_tier === 'OVERDUE')) return false;
      } else if (filters.deadlineHealth === 'CRITICAL_24H') {
        if (!(t.status !== 'HOAN_THANH' && t.alert_tier === 'CRITICAL_24H')) return false;
      } else if (filters.deadlineHealth === 'ON_TRACK') {
        if (!(t.status !== 'HOAN_THANH' && t.due_date && t.alert_tier !== 'OVERDUE' && t.alert_tier !== 'CRITICAL_24H')) return false;
      } else if (filters.deadlineHealth === 'PERIODIC_OR_NONE') {
        if (!(t.priority === 'DINH_KY' || !t.due_date)) return false;
      }

      if (filters.periodFilter === 'TODAY') {
        if (String(t.due_date || '').slice(0, 10) !== nowIso) return false;
      } else if (filters.periodFilter === 'THIS_WEEK') {
        const w = Number(t.assigned_week || 0);
        const y = Number(t.assigned_year || 0);
        const dueMatch = t.due_date ? (() => {
          const di = getIsoWeekInfo(new Date(String(t.due_date).slice(0, 10) + 'T00:00:00'));
          return di.week === currentIso.week && di.year === currentIso.year;
        })() : false;
        if (!((w === currentIso.week && y === currentIso.year) || dueMatch)) return false;
      } else if (filters.periodFilter === 'NEXT_WEEK') {
        const w = Number(t.assigned_week || 0);
        const y = Number(t.assigned_year || 0);
        const dueMatch = t.due_date ? (() => {
          const di = getIsoWeekInfo(new Date(String(t.due_date).slice(0, 10) + 'T00:00:00'));
          return di.week === nextWeekIso.week && di.year === nextWeekIso.year;
        })() : false;
        if (!((w === nextWeekIso.week && y === nextWeekIso.year) || dueMatch)) return false;
      } else if (filters.periodFilter === 'THIS_MONTH') {
        const due = String(t.due_date || '');
        const created = String(t.created_at || '');
        if (!due.startsWith(nowMonthPrefix) && !created.startsWith(nowMonthPrefix)) return false;
      } else if (filters.periodFilter === 'THIS_QUARTER' || filters.periodFilter === 'LAST_QUARTER') {
        const nowD = new Date();
        let q = Math.ceil((nowD.getMonth() + 1) / 3);
        let y = nowD.getFullYear();
        if (filters.periodFilter === 'LAST_QUARTER') {
          q -= 1;
          if (q === 0) {
            q = 4;
            y -= 1;
          }
        }
        const tYear = Number(t.task_year || 0);
        const tQuarter = Number(t.task_quarter || 0);
        if (tYear && tQuarter) {
          if (tYear !== y || tQuarter !== q) return false;
        } else {
          const startMonth = String((q - 1) * 3 + 1).padStart(2, '0');
          const endMonth = String(q * 3).padStart(2, '0');
          const endDay = q === 1 || q === 4 ? '31' : '30';
          const due = String(t.due_date || '').slice(0, 10);
          if (due && (due < `${y}-${startMonth}-01` || due > `${y}-${endMonth}-${endDay}`)) return false;
        }
      }

      if (filters.dateFrom || filters.dateTo) {
        const due = String(t.due_date || '').slice(0, 10);
        if (!due) return false;
        if (filters.dateFrom && due < filters.dateFrom) return false;
        if (filters.dateTo && due > filters.dateTo) return false;
      }

      if (kpiFilter === 'ACTIVE' && t.status === 'HOAN_THANH') return false;
      if (kpiFilter === 'URGENT' && !(t.status !== 'HOAN_THANH' && (t.priority === 'HOA_TOC' || t.alert_tier === 'CRITICAL_24H'))) return false;
      if (kpiFilter === 'OVERDUE' && !(t.status !== 'HOAN_THANH' && t.alert_tier === 'OVERDUE')) return false;
      if (kpiFilter === 'PENDING_APPROVAL' && t.status !== 'CHO_DUYET') return false;

      if (filters.searchQuery.trim()) {
        const q = norm(filters.searchQuery.trim());
        const match =
          norm(t.title).includes(q) ||
          norm(t.task_code).includes(q) ||
          norm(t.assignee_name).includes(q) ||
          norm(t.doc_symbol).includes(q) ||
          norm(t.incoming_number).includes(q) ||
          norm(t.completion_proof).includes(q) ||
          norm(t.output_doc_number).includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [tasks, filters, kpiFilter, currentIso, nextWeekIso]);

  const periodicTasks = useMemo(() => filteredTasks.filter((t) => t.priority === 'DINH_KY'), [filteredTasks]);
  const mainTasks = useMemo(() => filteredTasks.filter((t) => t.priority !== 'DINH_KY'), [filteredTasks]);

  const canModifyTask = (task: any) => {
    if (!currentUser || !task) return false;
    return (
      currentUser.role === 'ADMIN' ||
      userTier === 'LANH_DAO' ||
      userTier === 'PHU_TRACH' ||
      task.created_by === currentUser.id
    );
  };

  const getPositionRank = (u: any) => {
    if (!u) return 1;
    const uname = String(u.username || '').toLowerCase();
    const pos = String(u.position_level || '').toUpperCase();
    const role = String(u.role || '').toUpperCase();
    if (uname === 'admin' || ['GIAM_DOC', 'PHO_GIAM_DOC', 'CHANH_VAN_PHONG', 'TRUONG_PHONG'].includes(pos)) return 4;
    if (['PHO_CHANH_VAN_PHONG', 'PHO_PHONG'].includes(pos)) return 3;
    if (['TO_TRUONG', 'PHU_TRACH_BO_PHAN'].includes(pos)) return 2;
    if (['CHUYEN_VIEN', 'VAN_THU'].includes(pos)) return 1;
    if (role === 'ADMIN') return 4;
    if (role === 'LEADER') return 2;
    return 1;
  };

  const actorRank = useMemo(() => getPositionRank(currentUser), [currentUser]);
  const isSystemAdmin = useMemo(() => String(currentUser?.username || '').toLowerCase() === 'admin', [currentUser]);

  const assignableDepartments = useMemo(() => {
    if (isSystemAdmin) return departments;
    const myTeam = (currentUser as any)?.team_id;
    const myDept = currentUser?.department_id;
    if (actorRank >= 3) {
      const scoped = departments.filter((d: any) => !myDept || d.id === myDept || d.parent_id === myDept);
      return scoped.length > 0 ? scoped : departments;
    }
    const targetId = myTeam || myDept;
    const scoped = departments.filter((d: any) => d.id === targetId);
    return scoped.length > 0 ? scoped : departments;
  }, [departments, currentUser, actorRank, isSystemAdmin]);

  const getAssignableAccounts = (deptId: string) => {
    if (!currentUser) return [];
    if (actorRank === 1) {
      return accounts.filter((a) => a.id === currentUser.id);
    }
    const myTeam = (currentUser as any)?.team_id;
    const myDept = currentUser?.department_id;
    return accounts.filter((a) => {
      const aRank = getPositionRank(a);
      if (actorRank === 2) {
        const sameTeam = myTeam ? a.team_id === myTeam : a.team_id === deptId || a.department_id === deptId;
        return sameTeam && (aRank < actorRank || a.id === currentUser.id);
      }
      const inTargetDept = a.team_id === deptId || (!a.team_id && a.department_id === deptId) || (deptId === myDept && a.department_id === myDept);
      if (!inTargetDept) return false;
      if (!isSystemAdmin && myDept && a.department_id !== myDept) return false;
      if (actorRank === 3 && aRank > actorRank && a.id !== currentUser.id) return false;
      return true;
    });
  };

  const eligibleApprovers = useMemo(() => {
    const myDept = currentUser?.department_id;
    return accounts
      .filter((a) => {
        if (getPositionRank(a) < 2) return false;
        if (!isSystemAdmin && myDept && a.department_id && a.department_id !== myDept) return false;
        return true;
      })
      .sort((a, b) => getPositionRank(b) - getPositionRank(a));
  }, [accounts, currentUser, isSystemAdmin]);

  const deptAccounts = useMemo(
    () => getAssignableAccounts(formDept),
    [accounts, formDept, currentUser, actorRank, isSystemAdmin]
  );

  const handleDeptChange = (nextDeptId: string) => {
    setFormDept(nextDeptId);
    const matching = getAssignableAccounts(nextDeptId);
    if (!matching.some((a) => a.id === formAssigneeId)) {
      setFormAssigneeId(matching[0]?.id || '');
    }
    setFormCollaborators((prev) => prev.filter((id) => id !== (matching[0]?.id || '')));
  };

  const openCreateModal = (parentTask: any = null) => {
    setEditingTask(null);
    setCreateParentTask(parentTask);
    setFormTitle('');
    setFormDesc('');
    const fallbackDept = assignableDepartments[0]?.id || currentUser?.department_id || departments[0]?.id || 'dept_hc_tc';
    const initDept =
      parentTask?.department_id && assignableDepartments.some((d) => d.id === parentTask.department_id)
        ? parentTask.department_id
        : (currentUser as any)?.team_id && assignableDepartments.some((d) => d.id === (currentUser as any).team_id)
          ? (currentUser as any).team_id
          : fallbackDept;
    setFormDept(initDept);
    setFormGroup(parentTask?.task_group || 'TRONG_TAM');
    setFormUrgencySub('UU_TIEN_CAP_BACH');
    setFormPriority(parentTask?.priority || 'TRONG_TAM');
    setFormSourceType('KE_HOACH');
    setFormIncomingNo('');
    setFormDocSymbol('');
    setFormDocSummary('');
    setFormDirectiveNote('');
    setFormMeetingSource('');
    const deptMatches = getAssignableAccounts(initDept);
    const defaultAssignee =
      deptMatches.find((a) => a.id === currentUser?.id)?.id || deptMatches[0]?.id || '';
    setFormAssigneeId(defaultAssignee);
    const defaultApprover =
      (actorRank >= 2 && eligibleApprovers.find((a) => a.id === currentUser?.id)?.id) ||
      eligibleApprovers.find((a) => (a as any).team_id === initDept)?.id ||
      eligibleApprovers[0]?.id ||
      '';
    setFormReportApproverId(defaultApprover);
    setFormCollaborators([]);
    setFormDeadlineType('CO_DINH');
    setFormDueDate('');
    setFormAssignedWeek(currentIso.week);
    setFormAssignedYear(currentIso.year);
    setFormRecurrence('WEEKLY');
    setFormDeadlineNote('');
    setIsCreateOpen(true);
  };

  const openEditModal = (task: any) => {
    setEditingTask(task);
    setCreateParentTask(null);
    setFormTitle(task.title || '');
    setFormDesc(task.description || '');
    setFormDept(task.department_id || 'dept_hc_tc');
    setFormGroup(task.task_group || 'TRONG_TAM');
    setFormUrgencySub(task.urgency_sublevel || 'UU_TIEN_CAP_BACH');
    setFormPriority(task.priority || 'TRONG_TAM');
    setFormSourceType((task.source_type as any) || 'KE_HOACH');
    setFormIncomingNo(task.incoming_number || '');
    setFormDocSymbol(task.doc_symbol || '');
    setFormDocSummary(task.doc_summary || '');
    setFormDirectiveNote(task.directive_note || '');
    setFormMeetingSource(task.meeting_source || '');
    setFormAssigneeId(task.current_assignee_id || '');
    setFormReportApproverId(task.report_approver_id || task.current_assigner_id || currentUser?.id || '');
    try {
      const parsed = JSON.parse(task.assigned_assignees || '[]');
      setFormCollaborators(Array.isArray(parsed) ? parsed : []);
    } catch {
      setFormCollaborators([]);
    }
    setFormDeadlineType((task.deadline_type as any) || 'CO_DINH');
    setFormDueDate(task.due_date ? String(task.due_date).slice(0, 10) : '');
    setFormAssignedWeek(Number(task.assigned_week || currentIso.week));
    setFormAssignedYear(Number(task.assigned_year || currentIso.year));
    setFormRecurrence(task.recurrence_rule || 'WEEKLY');
    setFormDeadlineNote(task.deadline_note || '');
    setIsCreateOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAssigneeId) {
      showToast('Bắt buộc chọn 1 cá nhân Chủ trì chịu trách nhiệm!', 'error');
      return;
    }
    const payload = {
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
      report_approver_id: formReportApproverId,
      collaborator_ids: formCollaborators,
      deadline_type: formDeadlineType,
      due_date: formDueDate || null,
      assigned_week: formAssignedWeek,
      assigned_year: formAssignedYear,
      recurrence_rule: formDeadlineType === 'DINH_KY' ? formRecurrence : '',
      deadline_note: formDeadlineNote,
      parent_task_id: createParentTask?.id || null
    };

    const res = editingTask
      ? await updateWorkflowTaskApi(editingTask.id, payload)
      : await createWorkflowTaskApi(payload);

    if (res.success) {
      showToast(editingTask ? (res.message || 'Đã cập nhật nhiệm vụ') : `Đã tạo nhiệm vụ ${res.task_code}`, 'success');
      setIsCreateOpen(false);
      setEditingTask(null);
      if (selectedTask && editingTask && selectedTask.id === editingTask.id) {
        setSelectedTask(null);
      }
      loadAll();
    } else {
      showToast(res.error || (editingTask ? 'Lỗi cập nhật nhiệm vụ' : 'Lỗi tạo nhiệm vụ'), 'error');
    }
  };

  const handleDeleteTask = async (task: any) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa nhiệm vụ [${task.task_code}] "${task.title}"?`)) {
      return;
    }
    const res = await deleteWorkflowTaskApi(task.id);
    if (res.success) {
      showToast(res.message || `Đã xóa nhiệm vụ ${task.task_code}`, 'success');
      if (selectedTask?.id === task.id) {
        setSelectedTask(null);
      }
      loadAll();
    } else {
      showToast(res.error || 'Không thể xóa nhiệm vụ', 'error');
    }
  };

  const handleCloneTask = async (task: any, shiftNextWeek = false) => {
    const res = await cloneWorkflowTaskApi(task.id, shiftNextWeek);
    if (res.success) {
      showToast(res.message || `Đã nhân bản thành ${res.task_code}`, 'success');
      loadAll();
    } else {
      showToast(res.error || 'Không thể nhân bản nhiệm vụ', 'error');
    }
  };

  const handleSyncToReport = async (task: any, tableType: 1 | 2) => {
    const targetWeek = tableType === 2 ? nextWeekIso.week : (Number(task.assigned_week) || currentIso.week);
    const targetYear = tableType === 2 ? nextWeekIso.year : (Number(task.assigned_year) || currentIso.year);
    const res = await syncWorkflowTaskToReportApi(task.id, {
      table_type: tableType,
      week_number: targetWeek,
      year: targetYear
    });
    if (res.success) {
      showToast(res.message || 'Đã đồng bộ sang Báo cáo Tuần!', 'success');
    } else {
      showToast(res.error || 'Lỗi đồng bộ Báo cáo Tuần', 'error');
    }
  };

  const openBulkModal = () => {
    const fallbackDept = assignableDepartments[0]?.id || currentUser?.department_id || departments[0]?.id || 'dept_hc_tc';
    const initDept =
      currentUser?.team_id && assignableDepartments.some((d) => d.id === currentUser.team_id)
        ? currentUser.team_id
        : fallbackDept;
    const matches = getAssignableAccounts(initDept);
    const defaultApprover =
      (actorRank >= 2 && eligibleApprovers.find((a) => a.id === currentUser?.id)?.id) ||
      eligibleApprovers.find((a) => (a as any).team_id === initDept)?.id ||
      eligibleApprovers[0]?.id ||
      '';
    setBulkDept(initDept);
    setBulkAssigneeId(matches.find((a) => a.id === currentUser?.id)?.id || matches[0]?.id || '');
    setBulkApproverId(defaultApprover);
    setBulkPriority('TRONG_TAM');
    setBulkDueDate('');
    setBulkWeek(currentIso.week);
    setBulkLines('');
    setIsBulkOpen(true);
  };

  const handleBulkCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const titles = bulkLines.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (titles.length === 0) {
      showToast('Vui lòng nhập ít nhất 1 dòng đầu việc!', 'error');
      return;
    }
    const res = await batchCreateWorkflowTasksApi({
      titles,
      department_id: bulkDept,
      priority: bulkPriority,
      current_assignee_id: bulkAssigneeId,
      report_approver_id: bulkApproverId,
      due_date: bulkDueDate || null,
      assigned_week: bulkWeek,
      assigned_year: currentIso.year
    });
    if (res.success) {
      showToast(res.message || `Đã tạo nhanh ${res.count} nhiệm vụ!`, 'success');
      setIsBulkOpen(false);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi tạo hàng loạt', 'error');
    }
  };

  const openExcelImportModal = () => {
    const fallbackDept = assignableDepartments[0]?.id || currentUser?.department_id || departments[0]?.id || 'dept_hc_tc';
    const initDept =
      currentUser?.team_id && assignableDepartments.some((d) => d.id === currentUser.team_id)
        ? currentUser.team_id
        : fallbackDept;
    const matches = getAssignableAccounts(initDept);
    const defaultApprover =
      (actorRank >= 2 && eligibleApprovers.find((a) => a.id === currentUser?.id)?.id) ||
      eligibleApprovers.find((a) => (a as any).team_id === initDept)?.id ||
      eligibleApprovers[0]?.id ||
      '';
    setExcelDefaultDept(initDept);
    setExcelDefaultAssignee(matches.find((a) => a.id === currentUser?.id)?.id || matches[0]?.id || '');
    setExcelDefaultApprover(defaultApprover);
    setExcelRows([]);
    setIsExcelImportOpen(true);
  };

  const handleDownloadExcelSample = () => {
    const sampleData = [
      {
        'Tên nhiệm vụ': 'Tổng hợp báo cáo tuần Văn phòng',
        'Bộ phận': departments[0]?.name || 'Văn phòng Ban Quản lý',
        'Mức độ ưu tiên': 'TRONG_TAM',
        'Chủ trì': accounts[0]?.full_name || '',
        'Người phê duyệt': currentUser?.full_name || '',
        'Ngày đến hạn': new Date().toISOString().slice(0, 10),
        'Tuần kế hoạch': currentIso.week,
        'Mô tả': 'Rà soát số liệu và tổng hợp báo cáo'
      },
      {
        'Tên nhiệm vụ': 'Xử lý văn bản chỉ đạo đến trong ngày',
        'Bộ phận': departments[0]?.name || 'Văn phòng Ban Quản lý',
        'Mức độ ưu tiên': 'HOA_TOC',
        'Chủ trì': accounts[1]?.full_name || accounts[0]?.full_name || '',
        'Người phê duyệt': currentUser?.full_name || '',
        'Ngày đến hạn': new Date().toISOString().slice(0, 10),
        'Tuần kế hoạch': currentIso.week,
        'Mô tả': 'Báo cáo kết quả trước 16h00'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DanhSachNhiemVu');
    XLSX.writeFile(wb, 'Mau_import_nhiem_vu.xlsx');
    showToast('Đã tải file Excel mẫu!', 'success');
  };

  const parseExcelDateValue = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'number') {
      const parsed = XLSX.SSF.parse_date_code(val);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      }
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
      const [d, m, y] = str.split('/');
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return '';
  };

  const handleExcelFileChange = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const raw: any[] = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      if (raw.length === 0) {
        showToast('File Excel không có dữ liệu!', 'error');
        return;
      }

      const mapped = raw
        .map((r) => {
          const title = String(
            r['Tên nhiệm vụ'] || r['Tên đầu việc'] || r['Nội dung'] || r['title'] || Object.values(r)[0] || ''
          ).trim();
          if (!title) return null;

          const deptText = String(r['Bộ phận'] || r['Mã bộ phận'] || r['department'] || '').trim().toLowerCase();
          const matchedDept = departments.find(
            (d) => d.name.toLowerCase().includes(deptText) || d.code.toLowerCase() === deptText
          );
          const deptId = matchedDept?.id || excelDefaultDept;

          const assigneeText = String(r['Chủ trì'] || r['Cá nhân chủ trì'] || r['assignee'] || '').trim().toLowerCase();
          const matchedAssignee = assigneeText
            ? accounts.find(
                (a) =>
                  a.full_name.toLowerCase().includes(assigneeText) ||
                  a.username.toLowerCase() === assigneeText
              )
            : null;
          const deptFallbackAssignee =
            accounts.find((a) => a.team_id === deptId || a.department_id === deptId)?.id || excelDefaultAssignee;

          const approverText = String(r['Người phê duyệt'] || r['Người nhận báo cáo'] || r['approver'] || '').trim().toLowerCase();
          const matchedApprover = approverText
            ? accounts.find(
                (a) =>
                  a.full_name.toLowerCase().includes(approverText) ||
                  a.username.toLowerCase() === approverText
              )
            : null;

          const priText = String(r['Mức độ ưu tiên'] || r['Ưu tiên'] || r['priority'] || '').trim().toUpperCase();
          const priority = priText.includes('HOA') || priText.includes('KHAN') || priText.includes('1')
            ? 'HOA_TOC'
            : priText.includes('THUONG') || priText.includes('3')
              ? 'THUONG_XUYEN'
              : priText.includes('DINH') || priText.includes('4')
                ? 'DINH_KY'
                : 'TRONG_TAM';

          const dueDate = parseExcelDateValue(r['Ngày đến hạn'] || r['Hạn'] || r['due_date']);
          const weekVal = Number(r['Tuần kế hoạch'] || r['Tuần'] || currentIso.week) || currentIso.week;
          const description = String(r['Mô tả'] || r['Ghi chú'] || r['description'] || '').trim();

          return {
            title,
            description,
            department_id: deptId,
            priority,
            current_assignee_id: matchedAssignee?.id || deptFallbackAssignee,
            report_approver_id: matchedApprover?.id || excelDefaultApprover,
            due_date: dueDate || null,
            assigned_week: weekVal,
            assigned_year: currentIso.year
          };
        })
        .filter(Boolean);

      setExcelRows(mapped);
      showToast(`Đã đọc ${mapped.length} nhiệm vụ từ file Excel`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể đọc file Excel', 'error');
    }
  };

  const handleConfirmExcelImport = async () => {
    if (excelRows.length === 0) {
      showToast('Chưa có dữ liệu hợp lệ để import!', 'error');
      return;
    }
    setExcelImporting(true);
    const res = await batchCreateWorkflowTasksApi({
      tasks: excelRows,
      department_id: excelDefaultDept,
      current_assignee_id: excelDefaultAssignee,
      report_approver_id: excelDefaultApprover
    });
    setExcelImporting(false);
    if (res.success) {
      showToast(res.message || `Đã import thành công ${res.count} nhiệm vụ!`, 'success');
      setIsExcelImportOpen(false);
      loadAll();
    } else {
      showToast(res.error || 'Lỗi khi import nhiệm vụ', 'error');
    }
  };

  const parseProofFiles = (raw?: string): { name: string; url: string; size?: number }[] => {
    if (!raw || !String(raw).trim()) return [];
    const trimmed = String(raw).trim();
    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        return Array.isArray(arr) ? arr.filter((x) => x && x.url) : [];
      } catch {
        return [];
      }
    }
    const baseName = trimmed.split('/').pop() || 'Tệp minh chứng';
    return [{ name: baseName, url: trimmed }];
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
    setActualCompletedAt(task.completed_at ? String(task.completed_at).slice(0, 10) : new Date().toISOString().slice(0, 10));
    setOutProofNote(task.completion_proof || '');
    setProofFiles(parseProofFiles(task.proof_file_url));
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

  const handleUploadProofFiles = async (fileList: FileList | File[]) => {
    const filesArr = Array.from(fileList || []);
    if (filesArr.length === 0) return;
    setUploading(true);
    try {
      const uploaded: { name: string; url: string; size?: number }[] = [];
      for (const file of filesArr) {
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

  const handleSubmitApproval = async () => {
    if (!selectedTask) return;
    if (!actualCompletedAt) {
      showToast('Vui lòng chọn Ngày hoàn thành thực tế', 'error');
      return;
    }
    if (!outProofNote.trim() && proofFiles.length === 0 && !outDocNo.trim()) {
      showToast('Vui lòng nhập Nội dung kết quả thực tế hoặc đính kèm tệp minh chứng', 'error');
      return;
    }
    const serializedFiles = proofFiles.length > 0 ? JSON.stringify(proofFiles) : '';
    const res = await submitWorkflowTaskApprovalApi(selectedTask.id, {
      output_doc_number: outDocNo,
      output_doc_date: outDocDate,
      actual_completed_at: actualCompletedAt,
      completion_proof: outProofNote,
      proof_file_url: serializedFiles
    });
    if (res.success) {
      showToast('Đã nộp sản phẩm thực tế & trình duyệt thành công', 'success');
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
      review_note: reviewNote,
      ...(actualCompletedAt ? { actual_completed_at: actualCompletedAt } : {})
    } as any);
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
      'Ngày hoàn thành thực tế': t.completed_at ? String(t.completed_at).slice(0, 10) : '',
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

  const snapshotCandidateTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (snapshotDeptId !== 'ALL' && t.department_id !== snapshotDeptId) return false;
      const w = Number(t.assigned_week || 0);
      const y = Number(t.assigned_year || 0);
      const weekMatch = w === snapshotWeek && y === snapshotYear;
      const dueMatch = t.due_date
        ? (() => {
            const di = getIsoWeekInfo(new Date(String(t.due_date).slice(0, 10) + 'T00:00:00'));
            return di.week === snapshotWeek && di.year === snapshotYear;
          })()
        : false;
      return weekMatch || dueMatch || t.status !== 'HOAN_THANH';
    });
  }, [tasks, snapshotDeptId, snapshotWeek, snapshotYear]);

  const initSnapshotSelections = (deptId: string, week: number, year: number) => {
    const next: Record<string, { checked: boolean; table: 1 | 2 }> = {};
    tasks.forEach((t) => {
      if (deptId !== 'ALL' && t.department_id !== deptId) return;
      const w = Number(t.assigned_week || 0);
      const isNextWeek = w > week && Number(t.assigned_year || year) >= year;
      const defaultTable: 1 | 2 = isNextWeek || t.status === 'MOI_GIAO' && t.progress_percent === 0 && t.task_group === 'TRONG_TAM' && w > currentIso.week ? 2 : 1;
      next[t.id] = { checked: true, table: defaultTable };
    });
    setSnapshotSelections(next);
  };

  const handleSnapshot = () => {
    const initDept = filters.deptIds.length === 1 ? filters.deptIds[0] : (currentUser?.department_id || 'ALL');
    setSnapshotDeptId(initDept);
    setSnapshotWeek(currentIso.week);
    setSnapshotYear(currentIso.year);
    initSnapshotSelections(initDept, currentIso.week, currentIso.year);
    setIsSnapshotModalOpen(true);
  };

  const handleConfirmSnapshot = async (fillReport: boolean) => {
    const res = await createWeeklySnapshotApi({
      department_id: snapshotDeptId,
      week_number: snapshotWeek,
      year: snapshotYear
    });
    if (!res.success) {
      showToast(res.error || 'Lỗi chốt kỳ', 'error');
      return;
    }

    if (fillReport && onFillWeeklyReport) {
      const selected = snapshotCandidateTasks.filter((t) => snapshotSelections[t.id]?.checked ?? true);
      const table1Tasks: any[] = [];
      const table2Tasks: any[] = [];

      selected.forEach((t, idx) => {
        const targetTable = snapshotSelections[t.id]?.table || 1;
        const nhom = t.source_type === 'DOT_XUAT' ? 'Đột xuất' : 'Thường xuyên';
        if (targetTable === 1) {
          table1Tasks.push({
            id: `t1_wf_${t.id}_${idx}`,
            noi_dung: t.title,
            nhom,
            thoi_gian: t.due_date || t.deadline_note || `Tuần ${snapshotWeek}`,
            trien_khai: t.description || t.milestone_stage || 'Triển khai theo kế hoạch',
            tien_do:
              t.status === 'HOAN_THANH'
                ? 'Hoàn thành'
                : Number(t.progress_percent || 0) > 0
                  ? `Đang thực hiện (${t.progress_percent}%)`
                  : 'Đang thực hiện',
            san_pham: t.output_doc_number ? `VB ${t.output_doc_number}` : '',
            is_starred: t.priority === 'HOA_TOC',
            is_recurring: t.priority === 'DINH_KY',
            team_code: t.department_code || 'VP',
            parent_task_id: t.parent_task_id || null
          });
        } else {
          table2Tasks.push({
            id: `t2_wf_${t.id}_${idx}`,
            noi_dung: t.title,
            nhom,
            thoi_gian_du_kien: t.due_date || t.deadline_note || `Tuần ${snapshotWeek + 1}`,
            san_pham_du_kien: t.description || 'Hoàn thành theo kế hoạch',
            is_starred: t.priority === 'HOA_TOC',
            is_recurring: t.priority === 'DINH_KY',
            team_code: t.department_code || 'VP',
            parent_task_id: t.parent_task_id || null
          });
        }
      });

      const deptName =
        snapshotDeptId === 'ALL'
          ? 'Tất cả Bộ phận'
          : departments.find((d) => d.id === snapshotDeptId)?.name || 'Văn phòng';

      setIsSnapshotModalOpen(false);
      onFillWeeklyReport({
        week: snapshotWeek,
        year: snapshotYear,
        departmentId: snapshotDeptId,
        departmentName: deptName,
        table1Tasks,
        table2Tasks
      });
      return;
    }

    setIsSnapshotModalOpen(false);
    showToast(`Đã chốt dữ liệu Tuần ${res.week_number}/${res.year}`, 'success');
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

            <div className="flex items-center gap-1.5 flex-wrap justify-end">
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
              {canModifyTask(t) && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCloneTask(t, false)}
                    title="Nhân bản nhiệm vụ"
                    className="p-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncToReport(t, 1)}
                    title="Đưa vào Bảng I Báo cáo Tuần"
                    className="p-1.5 text-xs rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(t)}
                    title="Chỉnh sửa thông tin nhiệm vụ"
                    className="p-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(t)}
                    title="Xóa nhiệm vụ"
                    className="p-1.5 text-xs rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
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

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* 2. HEADER & ACTION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            Điều hành Nhiệm vụ Thống nhất ({departments.length} Bộ phận)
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
            <button
              type="button"
              onClick={() => setViewMode('CALENDAR')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1 ${viewMode === 'CALENDAR' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Lịch Tuần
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
            onClick={openExcelImportModal}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-teal-300 bg-teal-50 text-teal-700 hover:bg-teal-100 flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Import Excel
          </button>

          <button
            type="button"
            onClick={openBulkModal}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex items-center gap-1.5 cursor-pointer"
          >
            <ListPlus className="w-4 h-4" /> Nhập nhanh
          </button>

          <button
            type="button"
            onClick={() => openCreateModal(null)}
            className="px-3.5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Giao / Tạo nhiệm vụ
          </button>
        </div>
      </div>

      {/* 2b. THANH CHỌN QUÝ / NĂM TOÀN CỤC (GLOBAL QUARTER SWITCHER) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Kỳ theo dõi theo Quý:
          </span>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <option value="ALL">Tất cả năm</option>
            {Array.from(new Set([new Date().getFullYear(), new Date().getFullYear() + 1, ...quarterSummary.years]))
              .sort((a, b) => b - a)
              .map((yr) => (
                <option key={yr} value={String(yr)}>
                  Năm {yr}
                </option>
              ))}
          </select>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-800 p-1 gap-1">
            {[
              { key: 'ALL', label: 'Tất cả', count: quarterSummary.total },
              { key: '1', label: 'Quý I', count: quarterSummary.q1 },
              { key: '2', label: 'Quý II', count: quarterSummary.q2 },
              { key: '3', label: 'Quý III', count: quarterSummary.q3 },
              { key: '4', label: 'Quý IV', count: quarterSummary.q4 },
            ].map((q) => {
              const active = selectedQuarter === q.key;
              return (
                <button
                  key={q.key}
                  type="button"
                  onClick={() => setSelectedQuarter(q.key)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{q.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {q.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedQuarter !== 'ALL' && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={includeCarryover}
                onChange={(e) => setIncludeCarryover(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Kèm việc tồn quý trước</span>
            </label>
          )}

          {viewMode === 'LIST' && (
            <button
              type="button"
              onClick={() => setGroupByQuarter((v) => !v)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer flex items-center gap-1.5 ${
                groupByQuarter
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Nhóm theo Quý
            </button>
          )}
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
                      <button
                        key={w.account_id}
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({ ...prev, assigneeIds: [w.account_id] }));
                          setViewMode('LIST');
                        }}
                        title="Bấm để lọc toàn bộ nhiệm vụ của cán bộ này"
                        className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                      >
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600">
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
                      </button>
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
                      onClick={() => {
                        setFilters((prev) => ({ ...prev, deptIds: [d.department_id] }));
                        setViewMode('LIST');
                      }}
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

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* 4. BỘ LỌC ĐA CHIỀU CHUYÊN NGHIỆP */}
      <WorkflowFilterBar
        filters={filters}
        onChange={setFilters}
        onResetAll={() => {
          setFilters(INITIAL_WORKFLOW_FILTERS);
          setKpiFilter('ALL');
          setBriefingMode('NONE');
        }}
        departments={departments}
        accounts={accounts}
        currentUserId={currentUser?.id}
        currentWeek={currentIso.week}
        nextWeek={nextWeekIso.week}
        kpiFilter={kpiFilter}
        onClearKpiFilter={() => setKpiFilter('ALL')}
        briefingMode={briefingMode}
        onClearBriefingMode={() => setBriefingMode('NONE')}
        filteredCount={filteredTasks.length}
        totalCount={tasks.length}
      />

      {/* 5. DANH SÁCH / LỊCH TUẦN / CÂY 3 TẦNG */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Đang tải dữ liệu nhiệm vụ...</div>
      ) : viewMode === 'CALENDAR' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Lịch Kế hoạch &amp; Hạn hoàn thành ({calendarWeekOffset === 0 ? `Tuần ${currentIso.week}/${currentIso.year}` : `Tuần ${nextWeekIso.week}/${nextWeekIso.year}`})
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
              <button
                type="button"
                onClick={() => setCalendarWeekOffset(0)}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${calendarWeekOffset === 0 ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-white' : 'text-slate-600'}`}
              >
                Tuần này (W{currentIso.week})
              </button>
              <button
                type="button"
                onClick={() => setCalendarWeekOffset(1)}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${calendarWeekOffset === 1 ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-white' : 'text-slate-600'}`}
              >
                Tuần tới (W{nextWeekIso.week})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {[
              { dayIndex: 1, label: 'Thứ 2' },
              { dayIndex: 2, label: 'Thứ 3' },
              { dayIndex: 3, label: 'Thứ 4' },
              { dayIndex: 4, label: 'Thứ 5' },
              { dayIndex: 5, label: 'Thứ 6' }
            ].map((col) => {
              const targetIso = calendarWeekOffset === 0 ? currentIso : nextWeekIso;
              const colTasks = filteredTasks.filter((t) => {
                if (!t.due_date) return false;
                const d = new Date(String(t.due_date).slice(0, 10) + 'T00:00:00');
                if (isNaN(d.getTime())) return false;
                const info = getIsoWeekInfo(d);
                return info.week === targetIso.week && info.year === targetIso.year && d.getDay() === col.dayIndex;
              });
              return (
                <div key={col.dayIndex} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2 min-h-[220px]">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{col.label}</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{colTasks.length}</span>
                  </div>
                  {colTasks.length === 0 ? (
                    <div className="text-[11px] text-slate-400 italic py-4 text-center">Không có hạn</div>
                  ) : (
                    colTasks.map((ct) => (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => openTaskModal(ct)}
                        className={`text-left p-2.5 rounded-xl border text-xs transition hover:shadow-sm cursor-pointer ${
                          ct.status === 'HOAN_THANH'
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : ct.alert_tier === 'OVERDUE'
                              ? 'bg-red-50 border-red-300'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="font-mono text-[10px] text-blue-600 font-bold">{ct.task_code}</div>
                        <div className="font-semibold text-slate-900 dark:text-white line-clamp-2 mt-0.5">{ct.title}</div>
                        <div className="text-[10px] text-slate-500 mt-1 flex justify-between">
                          <span className="truncate">{ct.assignee_name || 'Chưa gán'}</span>
                          <span className="font-bold">{ct.progress_percent || 0}%</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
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
              {groupByQuarter
                ? (() => {
                    const groupsMap = new Map<string, { year: number; quarter: number; items: any[] }>();
                    for (const t of mainTasks) {
                      const yr = Number(t.task_year || new Date().getFullYear());
                      const qr = Number(t.task_quarter || 4);
                      const key = `${yr}-Q${qr}`;
                      if (!groupsMap.has(key)) groupsMap.set(key, { year: yr, quarter: qr, items: [] });
                      groupsMap.get(key)!.items.push(t);
                    }
                    const sortedGroups = Array.from(groupsMap.entries()).sort((a, b) => {
                      if (b[1].year !== a[1].year) return b[1].year - a[1].year;
                      return b[1].quarter - a[1].quarter;
                    });
                    const roman = ['', 'I', 'II', 'III', 'IV'];
                    return sortedGroups.map(([key, grp]) => {
                      const isCollapsed = Boolean(collapsedQuarters[key]);
                      const doneCnt = grp.items.filter((x) => x.status === 'HOAN_THANH').length;
                      const overdueCnt = grp.items.filter((x) => x.status !== 'HOAN_THANH' && x.alert_tier === 'OVERDUE').length;
                      const activeCnt = grp.items.length - doneCnt;
                      return (
                        <div key={key} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setCollapsedQuarters((prev) => ({ ...prev, [key]: !prev[key] }))}
                            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                              {isCollapsed ? <ChevronRight className="w-4 h-4 text-indigo-500" /> : <ChevronDown className="w-4 h-4 text-indigo-500" />}
                              <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                                Quý {roman[grp.quarter] || grp.quarter} / {grp.year}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                                ({grp.items.length} nhiệm vụ)
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                                Đang chạy: {activeCnt}
                              </span>
                              {overdueCnt > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                  Quá hạn: {overdueCnt}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                Hoàn thành: {doneCnt}
                              </span>
                            </div>
                          </button>
                          {!isCollapsed && (
                            <div className="p-3 space-y-2">
                              {grp.items.map((t) => renderTaskRow(t, 0))}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()
                : mainTasks.map((t) => renderTaskRow(t, 0))}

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
                {editingTask
                  ? `Cập nhật nhiệm vụ [${editingTask.task_code}]`
                  : createParentTask
                    ? `Chia nhỏ việc con từ [${createParentTask.task_code}]`
                    : 'Khởi tạo & Chuẩn hóa Nhiệm vụ mới'}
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

              <div>
                <label className="font-semibold block mb-1">Mô tả / Hướng dẫn triển khai (tùy chọn)</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  placeholder="Ghi chú yêu cầu đầu ra, căn cứ văn bản hoặc lưu ý thực hiện..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Bộ phận / Lĩnh vực *</label>
                  <select value={formDept} onChange={(e) => handleDeptChange(e.target.value)} disabled={assignableDepartments.length <= 1} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-75">
                    {assignableDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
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

              {/* Nguyên tắc 1 đầu mối & Người phê duyệt nhận báo cáo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-3">
                  <div>
                    <label className="font-semibold block mb-1 text-red-600 dark:text-red-400">
                      Cá nhân Chủ trì (1 đầu mối) *
                    </label>
                    <select required value={formAssigneeId} onChange={(e) => setFormAssigneeId(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                      <option value="">
                        {deptAccounts.length === 0 ? '-- Bộ phận này chưa có nhân sự --' : '-- Chọn 1 cá nhân chủ trì --'}
                      </option>
                      {deptAccounts.map((a) => {
                        const wl = assigneeWorkloadMap[a.id] || { active: 0, overdue: 0 };
                        return (
                          <option key={a.id} value={a.id}>
                            {a.full_name} · {getPositionLabel(a)} ({wl.active} việc{wl.overdue > 0 ? `, ${wl.overdue} trễ` : ''})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1 text-indigo-700 dark:text-indigo-400">
                      Người nhận báo cáo &amp; Phê duyệt *
                    </label>
                    <select required value={formReportApproverId} onChange={(e) => setFormReportApproverId(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800">
                      <option value="">-- Chọn người nhận báo cáo &amp; phê duyệt --</option>
                      {eligibleApprovers.map((a) => (
                        <option key={a.id} value={a.id}>{a.full_name} · {getPositionLabel(a)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold">
                      Người phối hợp ({formCollaborators.length} đã chọn)
                    </label>
                    {formCollaborators.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setFormCollaborators([])}
                        className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                      >
                        Bỏ chọn
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={collabSearch}
                    onChange={(e) => setCollabSearch(e.target.value)}
                    placeholder="Tìm nhanh người phối hợp..."
                    className="w-full px-2.5 py-1 mb-1.5 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <div className="border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 h-[92px] overflow-y-auto p-1.5 space-y-0.5">
                    {accounts
                      .filter((a) => a.id !== formAssigneeId && (!collabSearch.trim() || a.full_name.toLowerCase().includes(collabSearch.toLowerCase())))
                      .map((a) => {
                        const checked = formCollaborators.includes(a.id);
                        return (
                          <label
                            key={a.id}
                            className={`flex items-center gap-2 px-2 py-1 rounded-lg cursor-pointer text-[11px] ${
                              checked ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-700/60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setFormCollaborators((prev) =>
                                  e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)
                                )
                              }
                              className="rounded"
                            />
                            <span className="truncate">{a.full_name}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* 3 Loại thời hạn & Tuần kế hoạch */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent [color-scheme:light] dark:[color-scheme:dark]"
                  />
                  <div className="flex flex-wrap gap-1 mt-1">
                    {[
                      { label: 'Hôm nay', offsetDays: 0 },
                      { label: 'Ngày mai', offsetDays: 1 },
                      {
                        label: 'T6 tuần này',
                        getDate: () => {
                          const d = new Date();
                          const diff = (5 - d.getDay() + 7) % 7;
                          d.setDate(d.getDate() + diff);
                          return d;
                        }
                      }
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => {
                          const d = q.getDate ? q.getDate() : (() => { const x = new Date(); x.setDate(x.getDate() + (q.offsetDays || 0)); return x; })();
                          setFormDueDate(d.toISOString().slice(0, 10));
                        }}
                        className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                  {formDueDate && (() => {
                    const day = new Date(formDueDate + 'T00:00:00').getDay();
                    if (day === 0 || day === 6) {
                      return <div className="text-[10px] text-amber-600 font-semibold mt-1">⚠️ Rơi vào cuối tuần (T7/CN)</div>;
                    }
                    return null;
                  })()}
                </div>
                <div>
                  <label className="font-semibold block mb-1">Tuần kế hoạch</label>
                  <select value={formAssignedWeek} onChange={(e) => setFormAssignedWeek(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value={currentIso.week}>Tuần này (W{currentIso.week})</option>
                    <option value={nextWeekIso.week}>Tuần tới (W{nextWeekIso.week})</option>
                    {Array.from({ length: 52 }, (_, i) => i + 1)
                      .filter((w) => w !== currentIso.week && w !== nextWeekIso.week)
                      .map((w) => (
                        <option key={w} value={w}>Tuần {w}</option>
                      ))}
                  </select>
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
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">
                  {editingTask ? 'Lưu cập nhật' : 'Lưu & Giao việc'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* MODAL CHI TIẾT, TIẾN ĐỘ SLIDER %, SẢN PHẨM & PHÊ DUYỆT */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-mono text-blue-600 font-bold">{selectedTask.task_code}</span>
                <h3 className="font-bold text-base text-slate-900 dark:text-white mt-0.5">{selectedTask.title}</h3>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>👤 Chủ trì: <b>{selectedTask.assignee_name || 'Chưa gán'}</b></span>
                  <span>🏢 Bộ phận: <b>{selectedTask.department_name || 'Chưa phân'}</b></span>
                  <span>📅 Hạn chót: <b>{selectedTask.due_date ? String(selectedTask.due_date).slice(0, 10) : (selectedTask.deadline_note || 'Không cố định')}</b></span>
                  <span>📩 Người duyệt: <b className="text-indigo-600 dark:text-indigo-400">{selectedTask.report_approver_name || selectedTask.assigner_name || 'Chưa chỉ định'}</b></span>
                  {selectedTask.alert_tier === 'OVERDUE' && selectedTask.status !== 'HOAN_THANH' && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold">
                      Quá hạn
                    </span>
                  )}
                  {selectedTask.status === 'HOAN_THANH' && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                      Đã hoàn thành
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => handleSyncToReport(selectedTask, 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer transition-colors"
                  title="Đưa vào Bảng I (Thực hiện trong tuần)"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  BC Tuần (Bảng I)
                </button>
                <button
                  type="button"
                  onClick={() => handleSyncToReport(selectedTask, 2)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer transition-colors"
                  title="Đưa vào Bảng II (Kế hoạch tuần tới)"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  KH Tuần tới (Bảng II)
                </button>
                {canModifyTask(selectedTask) && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedTask)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Cập nhật
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(selectedTask)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Xóa
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setSelectedTask(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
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

            {/* 2. Nộp Sản phẩm thực tế & Trình duyệt */}
            <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-amber-900 dark:text-amber-200">
                  2. Nộp Sản phẩm thực tế &amp; Trình duyệt
                </h4>
                {actualCompletedAt && selectedTask.due_date && (() => {
                  const dueStr = String(selectedTask.due_date).slice(0, 10);
                  const diffMs = new Date(actualCompletedAt + 'T00:00:00').getTime() - new Date(dueStr + 'T00:00:00').getTime();
                  const diffDays = Math.round(diffMs / 86400000);
                  if (diffDays <= 0) {
                    return (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
                        ✓ Hoàn thành đúng hạn
                      </span>
                    );
                  }
                  return (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[11px]">
                      ⚠ Trễ {diffDays} ngày so với hạn ({dueStr})
                    </span>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                    Ngày hoàn thành thực tế <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={actualCompletedAt}
                    onChange={(e) => setActualCompletedAt(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                    Số ký hiệu văn bản (nếu có)
                  </label>
                  <input
                    value={outDocNo}
                    onChange={(e) => setOutDocNo(e.target.value)}
                    placeholder="VD: 2377/BQLKLH-VP"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                    Ngày ban hành văn bản
                  </label>
                  <input
                    type="date"
                    value={outDocDate}
                    onChange={(e) => setOutDocDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                  Nội dung kết quả / Sản phẩm thực tế <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={outProofNote}
                  onChange={(e) => setOutProofNote(e.target.value)}
                  placeholder="Mô tả chi tiết sản phẩm đã hoàn thành (VD: Đã soạn và trình ký Công văn số..., hoàn tất cài đặt...)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 resize-y"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                  Tệp đính kèm minh chứng thực tế (hỗ trợ nhiều file: PDF, Word, Excel, Ảnh)
                </label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDraggingProof(true); }}
                  onDragLeave={() => setIsDraggingProof(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingProof(false);
                    if (e.dataTransfer.files?.length) handleUploadProofFiles(e.dataTransfer.files);
                  }}
                  className={`p-3 rounded-xl border-2 border-dashed transition-colors ${
                    isDraggingProof
                      ? 'border-amber-500 bg-amber-100/50 dark:bg-amber-900/30'
                      : 'border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Kéo thả tệp vào đây hoặc bấm chọn từ máy tính
                    </span>
                    <label className="px-3 py-1.5 rounded-xl border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 font-semibold cursor-pointer inline-flex items-center gap-1.5 hover:bg-amber-100">
                      <Upload className="w-3.5 h-3.5" />
                      {uploading ? 'Đang tải lên...' : 'Chọn tệp đính kèm'}
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.length) handleUploadProofFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {proofFiles.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {proofFiles.map((f, idx) => (
                        <div
                          key={`${f.url}-${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                            <span className="font-medium truncate text-slate-800 dark:text-slate-200">{f.name}</span>
                            {f.size ? (
                              <span className="text-[10px] text-slate-400 shrink-0">
                                ({(f.size / 1024).toFixed(1)} KB)
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewState({ files: proofFiles, index: idx })}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:bg-blue-100 font-semibold cursor-pointer"
                            >
                              <Eye className="w-3 h-3" /> Xem trước
                            </button>
                            <a
                              href={f.url}
                              download={f.name}
                              className="text-slate-500 hover:text-slate-700 font-medium"
                            >
                              Tải
                            </a>
                            <button
                              type="button"
                              onClick={() => setProofFiles((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:text-rose-700 cursor-pointer"
                              title="Gỡ tệp này"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  onClick={handleSubmitApproval}
                  disabled={uploading}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Nộp sản phẩm &amp; Trình duyệt
                </button>
              </div>
            </div>

            {/* 3. Kiểm duyệt, Chấm điểm & Điều chuyển */}
            {(userTier !== 'CHUYEN_VIEN' || (selectedTask.report_approver_id && selectedTask.report_approver_id === currentUser?.id)) && (
              <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 space-y-3.5 text-xs">
                <h4 className="font-bold text-sm text-emerald-900 dark:text-emerald-200">
                  3. Kiểm duyệt, Chấm điểm &amp; Điều chuyển ({selectedTask.report_approver_id === currentUser?.id ? 'Người chủ trì nhận báo cáo' : userTier === 'LANH_DAO' ? 'Lãnh đạo phòng' : 'Phụ trách bộ phận'})
                </h4>

                {(actualCompletedAt || proofFiles.length > 0) && (
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-800/70 flex flex-wrap items-center gap-3 text-[11px]">
                    <span>📅 Ngày hoàn thành nộp: <b>{actualCompletedAt || 'Chưa ghi nhận'}</b></span>
                    <span>📎 Minh chứng đính kèm: <b>{proofFiles.length} tệp</b></span>
                    {proofFiles.map((f, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPreviewState({ files: proofFiles, index: idx })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 font-semibold cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> {f.name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Điểm đánh giá (1–10)</label>
                    <input type="number" min={1} max={10} value={reviewScore} onChange={(e) => setReviewScore(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Xếp loại chất lượng</label>
                    <select value={reviewRating} onChange={(e) => setReviewRating(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                      <option value="Xuất sắc">Xuất sắc (A+)</option>
                      <option value="Tốt">Tốt (A)</option>
                      <option value="Đạt">Đạt (B)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Bút phê / Nhận xét</label>
                    <input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Nhập ý kiến phê duyệt..." className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {userTier === 'PHU_TRACH' && selectedTask.report_approver_id !== currentUser?.id && (
                    <button type="button" onClick={handlePreApprove} className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer">
                      Sơ duyệt trình Lãnh đạo
                    </button>
                  )}
                  {(userTier === 'LANH_DAO' || (selectedTask.report_approver_id && selectedTask.report_approver_id === currentUser?.id)) && (
                    <>
                      <button type="button" onClick={() => handleLeaderReview('APPROVE')} className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
                        ✓ Xác nhận hoàn thành &amp; Chấm điểm
                      </button>
                      <button type="button" onClick={() => handleLeaderReview('RETURN')} className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer">
                        ↩ Trả lại bổ sung
                      </button>
                    </>
                  )}
                </div>

                {/* Điều chuyển nhanh */}
                <div className="pt-3 border-t border-emerald-200 dark:border-emerald-800 space-y-2">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide">
                    Điều chuyển đầu mối &amp; Gia hạn thời gian
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                    <div>
                      <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Chuyển người chủ trì</label>
                      <select value={reassignUserId} onChange={(e) => setReassignUserId(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                        {getAssignableAccounts(selectedTask?.department_id || formDept).map((a) => (
                          <option key={a.id} value={a.id}>{a.full_name} · {getPositionLabel(a)}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Gia hạn đến ngày</label>
                      <input type="date" value={reassignDueDate} onChange={(e) => setReassignDueDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    </div>
                    <div>
                      <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Mức độ ưu tiên mới</label>
                      <select value={reassignPriority} onChange={(e) => setReassignPriority(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                        <option value="HOA_TOC">Hỏa tốc / Cấp bách</option>
                        <option value="TRONG_TAM">Trọng tâm</option>
                        <option value="THUONG_XUYEN">Thường xuyên</option>
                        <option value="DINH_KY">Định kỳ</option>
                      </select>
                    </div>
                    <button type="button" onClick={handleReassign} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold cursor-pointer h-[34px]">
                      Điều chuyển / Đổi hạn
                    </button>
                  </div>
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

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* MODAL NHẬP NHANH NHIỀU ĐẦU VIỆC (QUICK BULK ADD) */}
      {isBulkOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <ListPlus className="w-5 h-5 text-indigo-600" />
                Nhập nhanh nhiều đầu việc kế hoạch
              </h3>
              <button type="button" onClick={() => setIsBulkOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkCreate} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Danh sách đầu việc (mỗi dòng 1 nhiệm vụ) *</label>
                <textarea
                  rows={5}
                  required
                  value={bulkLines}
                  onChange={(e) => setBulkLines(e.target.value)}
                  placeholder={"VD:\nTổng hợp báo cáo tuần 51\nRà soát văn bản trình Chánh Văn phòng\nCập nhật dữ liệu chuyển đổi số"}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Bộ phận / Tổ *</label>
                  <select
                    value={bulkDept}
                    disabled={assignableDepartments.length <= 1}
                    onChange={(e) => {
                      const next = e.target.value;
                      setBulkDept(next);
                      const matches = getAssignableAccounts(next);
                      setBulkAssigneeId(matches[0]?.id || '');
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-75"
                  >
                    {assignableDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Cá nhân Chủ trì (theo tổ) *</label>
                  <select required value={bulkAssigneeId} onChange={(e) => setBulkAssigneeId(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="">-- Chọn cá nhân chủ trì --</option>
                    {getAssignableAccounts(bulkDept).map((a) => (
                      <option key={a.id} value={a.id}>{a.full_name} · {getPositionLabel(a)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Người nhận báo cáo *</label>
                  <select required value={bulkApproverId} onChange={(e) => setBulkApproverId(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    {eligibleApprovers.map((a) => <option key={a.id} value={a.id}>{a.full_name} · {getPositionLabel(a)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Mức độ ưu tiên</label>
                  <select value={bulkPriority} onChange={(e) => setBulkPriority(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="HOA_TOC">1. Hỏa tốc / Cấp bách</option>
                    <option value="TRONG_TAM">2. Trọng tâm</option>
                    <option value="THUONG_XUYEN">3. Thường xuyên</option>
                    <option value="DINH_KY">4. Định kỳ</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Tuần kế hoạch</label>
                  <select value={bulkWeek} onChange={(e) => setBulkWeek(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value={currentIso.week}>Tuần này (W{currentIso.week})</option>
                    <option value={nextWeekIso.week}>Tuần tới (W{nextWeekIso.week})</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Hạn hoàn thành chung (tùy chọn)</label>
                <input type="date" value={bulkDueDate} onChange={(e) => setBulkDueDate(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setIsBulkOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer">Hủy</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer">Tạo hàng loạt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* MODAL CHỐT KỲ & RÀ SOÁT ĐIỀN FORM BÁO CÁO TUẦN */}
      {isSnapshotModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Camera className="w-5 h-5 text-purple-600" />
                  Chốt kỳ Tuần &amp; Rà soát điền Form Báo cáo Tuần
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chọn bộ phận, rà soát các nhiệm vụ trong tuần và đưa trực tiếp vào Bảng I / Bảng II của Báo cáo Tuần.
                </p>
              </div>
              <button type="button" onClick={() => setIsSnapshotModalOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="sm:col-span-2">
                <label className="font-semibold block mb-1">Chọn Bộ phận / Tổ cần chốt &amp; rà soát</label>
                <select
                  value={snapshotDeptId}
                  onChange={(e) => {
                    const nextDept = e.target.value;
                    setSnapshotDeptId(nextDept);
                    initSnapshotSelections(nextDept, snapshotWeek, snapshotYear);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                >
                  <option value="ALL">Tất cả {departments.length} Bộ phận (Toàn Văn phòng)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Tuần chốt báo cáo</label>
                <select
                  value={snapshotWeek}
                  onChange={(e) => {
                    const nextW = Number(e.target.value);
                    setSnapshotWeek(nextW);
                    initSnapshotSelections(snapshotDeptId, nextW, snapshotYear);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                >
                  <option value={currentIso.week}>Tuần này (Tuần {currentIso.week}/{currentIso.year})</option>
                  <option value={nextWeekIso.week}>Tuần tới (Tuần {nextWeekIso.week}/{nextWeekIso.year})</option>
                  {Array.from({ length: 52 }, (_, i) => i + 1)
                    .filter((w) => w !== currentIso.week && w !== nextWeekIso.week)
                    .map((w) => (
                      <option key={w} value={w}>Tuần {w}/{snapshotYear}</option>
                    ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  Danh sách nhiệm vụ rà soát ({snapshotCandidateTasks.length} đầu việc)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...snapshotSelections };
                      snapshotCandidateTasks.forEach((t) => {
                        next[t.id] = { checked: true, table: next[t.id]?.table || 1 };
                      });
                      setSnapshotSelections(next);
                    }}
                    className="text-blue-600 font-semibold hover:underline cursor-pointer"
                  >
                    Chọn tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...snapshotSelections };
                      snapshotCandidateTasks.forEach((t) => {
                        next[t.id] = { checked: false, table: next[t.id]?.table || 1 };
                      });
                      setSnapshotSelections(next);
                    }}
                    className="text-slate-500 font-semibold hover:underline cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
                {snapshotCandidateTasks.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Không có nhiệm vụ nào thuộc bộ phận này trong Tuần {snapshotWeek}.
                  </div>
                ) : (
                  snapshotCandidateTasks.map((t) => {
                    const sel = snapshotSelections[t.id] || { checked: true, table: 1 };
                    return (
                      <div key={t.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <label className="flex items-start gap-2.5 flex-1 min-w-[220px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sel.checked}
                            onChange={(e) =>
                              setSnapshotSelections((prev) => ({
                                ...prev,
                                [t.id]: { checked: e.target.checked, table: sel.table }
                              }))
                            }
                            className="mt-1 rounded"
                          />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              <span className="font-mono text-[11px] text-blue-600 mr-1.5">[{t.task_code}]</span>
                              {t.title}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Chủ trì: <b>{t.assignee_name || 'Chưa gán'}</b> · Tiến độ: <b>{t.progress_percent || 0}%</b> · {STATUS_META[t.status]?.label || t.status}
                            </div>
                          </div>
                        </label>

                        <select
                          value={sel.table}
                          disabled={!sel.checked}
                          onChange={(e) =>
                            setSnapshotSelections((prev) => ({
                              ...prev,
                              [t.id]: { checked: sel.checked, table: Number(e.target.value) === 2 ? 2 : 1 }
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold"
                        >
                          <option value={1}>Đưa vào Bảng I (Tuần này)</option>
                          <option value={2}>Đưa vào Bảng II (Tuần tới)</option>
                        </select>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsSnapshotModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => handleConfirmSnapshot(false)}
                className="px-4 py-2 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold cursor-pointer"
              >
                Chỉ chốt kỳ Snapshot
              </button>
              {onFillWeeklyReport && (
                <button
                  type="button"
                  onClick={() => handleConfirmSnapshot(true)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <FilePlus2 className="w-4 h-4" />
                  Chốt kỳ &amp; Điền vào Form Báo cáo Tuần
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* MODAL IMPORT NHIỆM VỤ BẰNG FILE EXCEL */}
      {isExcelImportOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-teal-600" />
                  Import Nhiệm vụ từ File Excel (.xlsx / .xls / .csv)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tải file mẫu hoặc chọn file Excel chứa danh sách đầu việc để nhập hàng loạt vào phần mềm.
                </p>
              </div>
              <button type="button" onClick={() => setIsExcelImportOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div>
                <label className="font-semibold block mb-1">Bộ phận mặc định (nếu file thiếu)</label>
                <select
                  value={excelDefaultDept}
                  onChange={(e) => {
                    const next = e.target.value;
                    setExcelDefaultDept(next);
                    const matches = accounts.filter((a) => a.department_id === next);
                    setExcelDefaultAssignee(matches[0]?.id || '');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {assignableDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Chủ trì mặc định (theo tổ)</label>
                <select value={excelDefaultAssignee} onChange={(e) => setExcelDefaultAssignee(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="">-- Chọn chủ trì mặc định --</option>
                  {getAssignableAccounts(excelDefaultDept).map((a) => (
                    <option key={a.id} value={a.id}>{a.full_name} · {getPositionLabel(a)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Người nhận báo cáo mặc định</label>
                <select value={excelDefaultApprover} onChange={(e) => setExcelDefaultApprover(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {eligibleApprovers.map((a) => <option key={a.id} value={a.id}>{a.full_name} · {getPositionLabel(a)}</option>)}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer shadow-sm">
                <Upload className="w-4 h-4" />
                Chọn File Excel (.xlsx, .xls, .csv)
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleExcelFileChange(e.target.files[0])}
                />
              </label>

              <button
                type="button"
                onClick={handleDownloadExcelSample}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4 text-teal-600" />
                Tải file Excel mẫu
              </button>
            </div>

            {excelRows.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Xem trước dữ liệu ({excelRows.length} nhiệm vụ sẽ được tạo):
                </div>
                <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                      <tr>
                        <th className="p-2">#</th>
                        <th className="p-2">Tên nhiệm vụ</th>
                        <th className="p-2">Bộ phận</th>
                        <th className="p-2">Chủ trì</th>
                        <th className="p-2">Ưu tiên</th>
                        <th className="p-2">Hạn / Tuần</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {excelRows.map((row, idx) => {
                        const deptName = departments.find((d) => d.id === row.department_id)?.name || row.department_id;
                        const assigneeName = accounts.find((a) => a.id === row.current_assignee_id)?.full_name || 'Chưa gán';
                        return (
                          <tr key={idx}>
                            <td className="p-2 text-slate-500">{idx + 1}</td>
                            <td className="p-2 font-medium text-slate-900 dark:text-white">{row.title}</td>
                            <td className="p-2 text-slate-600 dark:text-slate-300">{deptName}</td>
                            <td className="p-2 text-slate-600 dark:text-slate-300">{assigneeName}</td>
                            <td className="p-2 font-mono text-[11px]">{row.priority}</td>
                            <td className="p-2 text-slate-500">{row.due_date || `Tuần ${row.assigned_week}`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsExcelImportOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={excelImporting || excelRows.length === 0}
                onClick={handleConfirmExcelImport}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {excelImporting ? 'Đang import...' : `Xác nhận Import (${excelRows.length} nhiệm vụ)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewState && (
        <FilePreviewModal
          files={previewState.files}
          initialIndex={previewState.index}
          taskTitle={selectedTask ? `${selectedTask.task_code} - ${selectedTask.title}` : undefined}
          onClose={() => setPreviewState(null)}
        />
      )}
    </div>
  );
};
