import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Building2,
  ChevronRight,
  Bell,
  Briefcase,
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileText,
  UserCheck,
  Calendar,
} from 'lucide-react';
import { UserProfile } from './LoginModal';
import { DepartmentItem, AdminAccount } from './AdminPanelModal';
import { WorkflowFilterBar, WorkflowFilterState, INITIAL_WORKFLOW_FILTERS } from './WorkflowFilterBar';
import { WorkflowDonutChart, WorkflowStackedBarChart } from './WorkflowCharts';
import { applyWorkflowFilters, getIsoWeekInfoSimple } from '../utils/workflowFilterUtils';
import {
  fetchWorkflowTasksApi,
  fetchDirectoryAccounts,
  fetchDepartmentsApi,
  fetchMemberNotificationsApi,
} from '../services/api';

interface TeamOverviewWorkspaceProps {
  currentUser: UserProfile | null;
  departments: DepartmentItem[];
  onOpenTask?: (taskId: string) => void;
}

export const TeamOverviewWorkspace: React.FC<TeamOverviewWorkspaceProps> = ({
  currentUser,
  departments,
  onOpenTask,
}) => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [localDepartments, setLocalDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberRoleFilter, setMemberRoleFilter] = useState<'ALL' | 'ASSIGNEE' | 'COLLAB' | 'APPROVER'>('ALL');

  const [memberNotifications, setMemberNotifications] = useState<any[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  const [filters, setFilters] = useState<WorkflowFilterState>(INITIAL_WORKFLOW_FILTERS);
  const [kpiQuickFilter, setKpiQuickFilter] = useState<'ALL' | 'ACTIVE' | 'URGENT' | 'OVERDUE' | 'PENDING_APPROVAL'>('ALL');

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState<string>(String(now.getFullYear()));
  const [selectedQuarter, setSelectedQuarter] = useState<string>(String(Math.ceil((now.getMonth() + 1) / 3)));
  const [includeCarryover, setIncludeCarryover] = useState<boolean>(false);
  const [quarterSummary, setQuarterSummary] = useState<{
    total: number;
    q1: number;
    q2: number;
    q3: number;
    q4: number;
    years: number[];
  }>({ total: 0, q1: 0, q2: 0, q3: 0, q4: 0, years: [now.getFullYear()] });
  const currentIso = useMemo(() => getIsoWeekInfoSimple(now), [now]);
  const nextWeekIso = useMemo(() => getIsoWeekInfoSimple(new Date(now.getTime() + 7 * 86400000)), [now]);

  const effectiveDepartments = useMemo(() => {
    const base = localDepartments.length > 0 ? localDepartments : departments;
    if (base.length > 0) return base;
    // Fallback nếu API departments chưa trả về nhưng tasks đã có department_id
    const seen = new Map<string, DepartmentItem>();
    for (const t of tasks) {
      if (t.department_id && !seen.has(t.department_id)) {
        seen.set(t.department_id, {
          id: t.department_id,
          name: t.department_name || t.department_id,
          code: t.department_code || t.department_id,
        } as DepartmentItem);
      }
    }
    return Array.from(seen.values());
  }, [localDepartments, departments, tasks]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [tasksRes, accRes, deptRes] = await Promise.all([
        fetchWorkflowTasksApi({
          year: selectedYear,
          quarter: selectedQuarter,
          include_carryover: includeCarryover ? '1' : '0',
        }),
        accounts.length === 0 ? fetchDirectoryAccounts() : Promise.resolve(null),
        localDepartments.length === 0 ? fetchDepartmentsApi() : Promise.resolve(null),
      ]);
      if (tasksRes?.success) {
        setTasks(tasksRes.tasks || []);
        if (tasksRes.quarter_summary) setQuarterSummary(tasksRes.quarter_summary);
      }
      if (accRes?.success) setAccounts(accRes.accounts || []);
      if (deptRes?.success && Array.isArray(deptRes.departments)) {
        setLocalDepartments(deptRes.departments);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id, selectedYear, selectedQuarter, includeCarryover]);

  useEffect(() => {
    if (!selectedMemberId) {
      setMemberNotifications([]);
      setNotifError(null);
      return;
    }
    let cancelled = false;
    setNotifLoading(true);
    setNotifError(null);
    fetchMemberNotificationsApi(selectedMemberId)
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          setMemberNotifications(res.notifications || []);
        } else {
          setMemberNotifications([]);
          setNotifError(res.error || 'Không có quyền xem thông báo của thành viên này');
        }
      })
      .catch(() => {
        if (!cancelled) setNotifError('Lỗi tải thông báo thành viên');
      })
      .finally(() => {
        if (!cancelled) setNotifLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMemberId]);

  const selectedDept = useMemo(
    () => effectiveDepartments.find((d) => d.id === selectedDeptId) || null,
    [effectiveDepartments, selectedDeptId]
  );

  const selectedMember = useMemo(
    () => accounts.find((a) => a.id === selectedMemberId) || null,
    [accounts, selectedMemberId]
  );

  // Tasks scoped to current drill-down level before WorkflowFilterBar
  const scopedTasks = useMemo(() => {
    let base = tasks;
    if (selectedDeptId) {
      base = base.filter((t) => t.department_id === selectedDeptId);
    }
    if (selectedMemberId) {
      base = base.filter((t) => {
        const isAssignee = t.current_assignee_id === selectedMemberId;
        const isApprover = t.report_approver_id === selectedMemberId;
        const collabs = Array.isArray(t.assigned_assignees)
          ? t.assigned_assignees
          : (() => {
              try {
                return JSON.parse(t.assigned_assignees || '[]');
              } catch {
                return [];
              }
            })();
        const isCollab = Array.isArray(collabs) && collabs.includes(selectedMemberId);

        if (memberRoleFilter === 'ASSIGNEE') return isAssignee;
        if (memberRoleFilter === 'COLLAB') return isCollab;
        if (memberRoleFilter === 'APPROVER') return isApprover;
        return isAssignee || isCollab || isApprover;
      });
    }
    return base;
  }, [tasks, selectedDeptId, selectedMemberId, memberRoleFilter]);

  const filteredTasks = useMemo(() => {
    let res = applyWorkflowFilters(scopedTasks, filters);
    if (kpiQuickFilter === 'ACTIVE') res = res.filter((t) => t.status !== 'HOAN_THANH');
    if (kpiQuickFilter === 'URGENT') res = res.filter((t) => t.status !== 'HOAN_THANH' && (t.priority === 'HOA_TOC' || t.alert_tier === 'CRITICAL_24H'));
    if (kpiQuickFilter === 'OVERDUE') res = res.filter((t) => t.status !== 'HOAN_THANH' && t.alert_tier === 'OVERDUE');
    if (kpiQuickFilter === 'PENDING_APPROVAL') res = res.filter((t) => t.status === 'CHO_DUYET');
    return res;
  }, [scopedTasks, filters, kpiQuickFilter]);

  // Stats helpers
  const summarizeTasks = (list: any[]) => {
    let done = 0;
    let pendingApproval = 0;
    let overdue = 0;
    let inProgress = 0;
    for (const t of list) {
      if (t.status === 'HOAN_THANH') done++;
      else if (t.status === 'CHO_DUYET') pendingApproval++;
      else if (t.alert_tier === 'OVERDUE') overdue++;
      else inProgress++;
    }
    return { done, pendingApproval, overdue, inProgress, total: list.length };
  };

  // Level 1: Department summary
  const deptSummaries = useMemo(() => {
    return effectiveDepartments.map((d) => {
      const deptTasks = applyWorkflowFilters(
        tasks.filter((t) => t.department_id === d.id),
        filters
      );
      const members = accounts.filter((a) => a.team_id === d.id || a.department_id === d.id);
      const stats = summarizeTasks(deptTasks);
      const pct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
      return {
        dept: d,
        memberCount: members.length,
        pct,
        ...stats,
      };
    });
  }, [effectiveDepartments, tasks, accounts, filters]);

  // Level 2: Members in selected department (also include members who have tasks in this dept even if account dept differs)
  const deptMembers = useMemo(() => {
    if (!selectedDeptId) return [];
    const memberIdsInDept = new Set<string>(
      accounts.filter((a) => a.team_id === selectedDeptId || a.department_id === selectedDeptId).map((a) => a.id)
    );
    tasks
      .filter((t) => t.department_id === selectedDeptId && t.current_assignee_id)
      .forEach((t) => memberIdsInDept.add(t.current_assignee_id));

    return Array.from(memberIdsInDept)
      .map((accId) => {
        const acc = accounts.find((a) => a.id === accId);
        if (!acc) return null;
        const mTasks = applyWorkflowFilters(
          tasks.filter((t) => t.department_id === selectedDeptId && t.current_assignee_id === accId),
          filters
        );
        const stats = summarizeTasks(mTasks);
        const pct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
        return { account: acc, pct, ...stats };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b.total - a.total) as any[];
  }, [selectedDeptId, accounts, tasks, filters]);

  const currentStats = useMemo(() => summarizeTasks(filteredTasks), [filteredTasks]);

  const donutSegments = useMemo(
    () => [
      { label: 'Hoàn thành', value: currentStats.done, color: '#10b981' },
      { label: 'Chờ duyệt', value: currentStats.pendingApproval, color: '#f59e0b' },
      { label: 'Đang làm (trong hạn)', value: currentStats.inProgress, color: '#3b82f6' },
      { label: 'Quá hạn', value: currentStats.overdue, color: '#f43f5e' },
    ],
    [currentStats]
  );

  const stackedChartItems = useMemo(() => {
    if (!selectedDeptId) {
      return deptSummaries.map((d) => ({
        id: d.dept.id,
        label: d.dept.name,
        done: d.done,
        pendingApproval: d.pendingApproval,
        inProgress: d.inProgress,
        overdue: d.overdue,
      }));
    }
    if (!selectedMemberId) {
      return deptMembers.map((m) => ({
        id: m.account.id,
        label: m.account.full_name,
        done: m.done,
        pendingApproval: m.pendingApproval,
        inProgress: m.inProgress,
        overdue: m.overdue,
      }));
    }
    // Level 3: group breakdown for selected member
    const groups = [
      { id: 'TRONG_TAM', label: '1. Nhiệm vụ trọng tâm' },
      { id: 'THUONG_XUYEN', label: '2. Nhiệm vụ thường xuyên' },
      { id: 'BUT_PHE_CHI_DAO', label: '3. Bút phê chỉ đạo' },
    ];
    return groups.map((g) => {
      const list = filteredTasks.filter((t) => t.task_group === g.id);
      const st = summarizeTasks(list);
      return { id: g.id, label: g.label, ...st };
    });
  }, [selectedDeptId, selectedMemberId, deptSummaries, deptMembers, filteredTasks]);

  const handleSelectDept = (deptId: string) => {
    setSelectedDeptId(deptId);
    setSelectedMemberId(null);
  };

  const handleSelectMember = (accId: string) => {
    setSelectedMemberId(accId);
  };

  return (
    <div className="space-y-4">
      {/* Header + Breadcrumb */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setSelectedDeptId(null);
                setSelectedMemberId(null);
              }}
              className={`hover:text-blue-600 cursor-pointer font-semibold ${
                !selectedDeptId ? 'text-blue-600 dark:text-blue-400' : ''
              }`}
            >
              Tất cả Tổ / Bộ phận ({effectiveDepartments.length})
            </button>
            {selectedDept && (
              <>
                <ChevronRight className="w-3.5 h-3.5" />
                <button
                  type="button"
                  onClick={() => setSelectedMemberId(null)}
                  className={`hover:text-blue-600 cursor-pointer font-semibold ${
                    !selectedMemberId ? 'text-blue-600 dark:text-blue-400' : ''
                  }`}
                >
                  {selectedDept.name}
                </button>
              </>
            )}
            {selectedMember && (
              <>
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="font-bold text-slate-900 dark:text-white">{selectedMember.full_name}</span>
              </>
            )}
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            {selectedMember
              ? `Hồ sơ công việc & thông báo: ${selectedMember.full_name}`
              : selectedDept
              ? `Thành viên & Tiến độ: ${selectedDept.name}`
              : 'Theo dõi Tiến độ theo Tổ / Bộ phận'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {(selectedDeptId || selectedMemberId) && (
            <button
              type="button"
              onClick={() => {
                if (selectedMemberId) setSelectedMemberId(null);
                else setSelectedDeptId(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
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

      {/* Thanh chọn Quý / Năm toàn cục */}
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
            {Array.from(new Set([now.getFullYear(), now.getFullYear() + 1, ...quarterSummary.years]))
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
      </div>

      {/* Bộ lọc Đa chiều */}
      <WorkflowFilterBar
        filters={filters}
        onChange={setFilters}
        onResetAll={() => {
          setFilters(INITIAL_WORKFLOW_FILTERS);
          setKpiQuickFilter('ALL');
        }}
        departments={effectiveDepartments}
        accounts={accounts}
        currentUserId={currentUser?.id}
        currentWeek={currentIso.week}
        nextWeek={nextWeekIso.week}
        kpiFilter={kpiQuickFilter}
        onClearKpiFilter={() => setKpiQuickFilter('ALL')}
        briefingMode="NONE"
        onClearBriefingMode={() => {}}
        filteredCount={filteredTasks.length}
        totalCount={scopedTasks.length}
      />

      {/* Biểu đồ phân tích theo cấp đang xem */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WorkflowStackedBarChart
          title={
            selectedMember
              ? `Phân bổ nhóm công việc của ${selectedMember.full_name}`
              : selectedDept
              ? `So sánh tải công việc thành viên (${selectedDept.name})`
              : 'So sánh tiến độ giữa các Tổ / Bộ phận'
          }
          items={stackedChartItems}
          onSelectItem={
            !selectedDeptId
              ? handleSelectDept
              : !selectedMemberId
              ? handleSelectMember
              : undefined
          }
        />
        <WorkflowDonutChart
          title={
            selectedMember
              ? `Tỉ lệ trạng thái nhiệm vụ (${selectedMember.full_name})`
              : selectedDept
              ? `Tỉ lệ trạng thái (${selectedDept.name})`
              : 'Tỉ lệ trạng thái toàn bộ các Tổ'
          }
          segments={donutSegments}
          centerLabel="Tổng việc"
        />
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Đang tải dữ liệu Tổ & Thành viên...</div>
      ) : !selectedDeptId ? (
        /* CẤP 1: DANH SÁCH CÁC TỔ / BỘ PHẬN */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {deptSummaries.map((item) => (
            <button
              key={item.dept.id}
              type="button"
              onClick={() => handleSelectDept(item.dept.id)}
              className="text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md transition-all cursor-pointer space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{item.dept.name}</h3>
                    <p className="text-[11px] text-slate-500">{item.memberCount} thành viên · Mã: {item.dept.code}</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold shrink-0">
                  {item.total} việc
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="p-1.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30">
                  <div className="font-black text-blue-600">{item.inProgress}</div>
                  <div className="text-slate-500">Đang làm</div>
                </div>
                <div className="p-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30">
                  <div className="font-black text-amber-600">{item.pendingApproval}</div>
                  <div className="text-slate-500">Chờ duyệt</div>
                </div>
                <div className="p-1.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/30">
                  <div className="font-black text-rose-600">{item.overdue}</div>
                  <div className="text-slate-500">Quá hạn</div>
                </div>
                <div className="p-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30">
                  <div className="font-black text-emerald-600">{item.done}</div>
                  <div className="text-slate-500">Xong</div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-500">Tỉ lệ hoàn thành</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{item.pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${item.pct}%` }} />
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : !selectedMemberId ? (
        /* CẤP 2: DANH SÁCH THÀNH VIÊN TRONG TỔ */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {deptMembers.length === 0 ? (
            <div className="col-span-full p-8 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Tổ này chưa có thành viên hoặc chưa có nhiệm vụ được phân công.
            </div>
          ) : (
            deptMembers.map((m) => (
              <button
                key={m.account.id}
                type="button"
                onClick={() => handleSelectMember(m.account.id)}
                className="text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-md transition-all cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold text-sm flex items-center justify-center shrink-0">
                      {m.account.full_name.split(' ').slice(-1)[0]?.[0] || 'U'}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{m.account.full_name}</h3>
                      <p className="text-[11px] text-slate-500 truncate">{m.account.position || m.account.role}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold shrink-0">
                    {m.total} việc
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                  <div className="p-1.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30">
                    <div className="font-black text-blue-600">{m.inProgress}</div>
                    <div className="text-slate-500">Đang làm</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30">
                    <div className="font-black text-amber-600">{m.pendingApproval}</div>
                    <div className="text-slate-500">Chờ duyệt</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/30">
                    <div className="font-black text-rose-600">{m.overdue}</div>
                    <div className="text-slate-500">Quá hạn</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30">
                    <div className="font-black text-emerald-600">{m.done}</div>
                    <div className="text-slate-500">Xong</div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Xem thông báo &amp; nhiệm vụ cá nhân</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            ))
          )}
        </div>
      ) : (
        /* CẤP 3: THÔNG BÁO & NHIỆM VỤ CỦA THÀNH VIÊN */
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {/* Cột trái: Thông báo của thành viên */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-500" />
                Thông báo của {selectedMember?.full_name}
              </h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold">
                {memberNotifications.filter((n) => !n.is_read).length} chưa đọc
              </span>
            </div>

            {notifLoading ? (
              <p className="text-xs text-slate-400 py-6 text-center">Đang tải thông báo...</p>
            ) : notifError ? (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">{notifError}</div>
            ) : memberNotifications.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Chưa có thông báo nào.</p>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {memberNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      n.is_read
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                        : 'border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{n.title}</span>
                      {!n.is_read && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{n.message}</p>
                    <div className="flex justify-between text-[10px] text-slate-400 pt-0.5">
                      <span>Từ: {n.sender_name || 'Hệ thống'}</span>
                      <span>{String(n.created_at || '').slice(0, 16)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cột phải (2/3): Nhiệm vụ của thành viên */}
          <div className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-blue-600" />
                Nhiệm vụ của {selectedMember?.full_name} ({filteredTasks.length})
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { key: 'ALL', label: 'Tất cả vai trò' },
                  { key: 'ASSIGNEE', label: 'Chủ trì' },
                  { key: 'COLLAB', label: 'Phối hợp' },
                  { key: 'APPROVER', label: 'Nhận báo cáo / Duyệt' },
                ].map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setMemberRoleFilter(r.key as any)}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                      memberRoleFilter === r.key
                        ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">Không có nhiệm vụ nào khớp bộ lọc.</p>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {filteredTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => onOpenTask?.(t.id)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono font-bold text-blue-600">{t.task_code}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === 'HOAN_THANH'
                              ? 'bg-emerald-100 text-emerald-700'
                              : t.status === 'CHO_DUYET'
                              ? 'bg-amber-100 text-amber-700'
                              : t.alert_tier === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {t.status === 'HOAN_THANH'
                            ? 'Hoàn thành'
                            : t.status === 'CHO_DUYET'
                            ? 'Chờ duyệt'
                            : t.alert_tier === 'OVERDUE'
                            ? 'Quá hạn'
                            : 'Đang thực hiện'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">{t.title}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Hạn: {t.due_date ? String(t.due_date).slice(0, 10) : (t.deadline_note || 'Không cố định')}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" /> Duyệt: {t.report_approver_name || 'Chưa gán'}
                        </span>
                        {t.output_doc_number && (
                          <span className="inline-flex items-center gap-1 text-emerald-600">
                            <FileText className="w-3 h-3" /> {t.output_doc_number}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-slate-800 dark:text-slate-200">{t.progress_percent || 0}%</div>
                      <div className="text-[10px] text-blue-600 font-semibold">Mở chi tiết →</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
