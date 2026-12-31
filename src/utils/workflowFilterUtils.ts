import { WorkflowFilterState } from '../components/WorkflowFilterBar';

export function normalizeViText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function parseProofFiles(raw?: string): { name: string; url: string; size?: number }[] {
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
}

export function getIsoWeekInfoSimple(dateInput: Date): { week: number; year: number } {
  const date = new Date(Date.UTC(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return { week, year: date.getUTCFullYear() };
}

export function applyWorkflowFilters(tasks: any[], filters: WorkflowFilterState): any[] {
  const now = new Date();
  const nowIso = now.toISOString().slice(0, 10);
  const nowMonthPrefix = nowIso.slice(0, 7);
  const currentIso = getIsoWeekInfoSimple(now);
  const nextWeekDate = new Date(now.getTime() + 7 * 86400000);
  const nextWeekIso = getIsoWeekInfoSimple(nextWeekDate);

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
    if (filters.onlyNoProof && (String(t.completion_proof || '').trim() || parseProofFiles(t.proof_file_url).length > 0)) return false;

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
      const dueMatch = t.due_date
        ? (() => {
            const di = getIsoWeekInfoSimple(new Date(String(t.due_date).slice(0, 10) + 'T00:00:00'));
            return di.week === currentIso.week && di.year === currentIso.year;
          })()
        : false;
      if (!((w === currentIso.week && y === currentIso.year) || dueMatch)) return false;
    } else if (filters.periodFilter === 'NEXT_WEEK') {
      const w = Number(t.assigned_week || 0);
      const y = Number(t.assigned_year || 0);
      const dueMatch = t.due_date
        ? (() => {
            const di = getIsoWeekInfoSimple(new Date(String(t.due_date).slice(0, 10) + 'T00:00:00'));
            return di.week === nextWeekIso.week && di.year === nextWeekIso.year;
          })()
        : false;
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

    if (filters.searchQuery.trim()) {
      const q = normalizeViText(filters.searchQuery.trim());
      const match =
        normalizeViText(t.title).includes(q) ||
        normalizeViText(t.task_code).includes(q) ||
        normalizeViText(t.assignee_name).includes(q) ||
        normalizeViText(t.doc_symbol).includes(q) ||
        normalizeViText(t.incoming_number).includes(q) ||
        normalizeViText(t.completion_proof).includes(q) ||
        normalizeViText(t.output_doc_number).includes(q);
      if (!match) return false;
    }

    return true;
  });
}

const REGULAR_KEYWORDS = [
  'thuong xuyen',
  'hang ngay',
  'hang tuan',
  'hang thang',
  'dinh ky',
  'truc ban',
  'tiep nhan van ban',
  'van hanh tram can',
  'bao cao tuan',
  'bao cao thang',
  'giam sat can',
  'doi chieu so lieu'
];

/**
 * Chuẩn hóa tiêu đề nhiệm vụ để phát hiện trùng lặp (loại bỏ tiền tố [Định kỳ YYYY-MM-DD], [T51]...)
 */
export function normalizeTaskTitleForDedup(title: string): string {
  const cleaned = String(title || '')
    .replace(/^\[(?:Định kỳ|Dinh ky|T\d+|Tuần\s*\d+)[^\]]*\]\s*/i, '')
    .trim();
  return normalizeViText(cleaned).replace(/\s+/g, ' ');
}

/**
 * Bộ nhận định Nhiệm vụ Thường xuyên / Định kỳ vs Trọng tâm / Hỏa tốc
 */
export function classifyRegularTask(task: any): {
  isRegular: boolean;
  category: 'THUONG_XUYEN_DINH_KY' | 'TRONG_TAM_HOA_TOC';
  label: string;
} {
  const priority = String(task?.priority || '').toUpperCase();
  const taskGroup = String(task?.task_group || '').toUpperCase();
  const deadlineType = String(task?.deadline_type || '').toUpperCase();
  const recurrenceRule = String(task?.recurrence_rule || '').toUpperCase();

  if (priority === 'HOA_TOC') {
    return {
      isRegular: false,
      category: 'TRONG_TAM_HOA_TOC',
      label: 'Hỏa tốc / Khẩn'
    };
  }

  if (
    priority === 'THUONG_XUYEN' ||
    priority === 'DINH_KY' ||
    taskGroup === 'THUONG_XUYEN' ||
    deadlineType === 'DINH_KY' ||
    Boolean(recurrenceRule)
  ) {
    const ruleLabel =
      recurrenceRule === 'DAILY'
        ? 'Định kỳ hằng ngày'
        : recurrenceRule === 'WEEKLY'
        ? 'Định kỳ hằng tuần'
        : recurrenceRule === 'MONTHLY'
        ? 'Định kỳ hằng tháng'
        : priority === 'DINH_KY' || deadlineType === 'DINH_KY'
        ? 'Định kỳ'
        : 'Thường xuyên';
    return {
      isRegular: true,
      category: 'THUONG_XUYEN_DINH_KY',
      label: ruleLabel
    };
  }

  const normTitle = normalizeViText(task?.title || '');
  const matchedKeyword = REGULAR_KEYWORDS.some((kw) => normTitle.includes(kw));
  if (matchedKeyword && priority !== 'TRONG_TAM') {
    return {
      isRegular: true,
      category: 'THUONG_XUYEN_DINH_KY',
      label: 'Thường xuyên (Nhận định tự động)'
    };
  }

  return {
    isRegular: false,
    category: 'TRONG_TAM_HOA_TOC',
    label: 'Trọng tâm'
  };
}

/**
 * Khử trùng lặp thẻ trên Kanban Tuần:
 * Gom các bản sao cùng parent_task_id hoặc cùng (tiêu đề chuẩn hóa + người chủ trì),
 * ưu tiên giữ 1 thẻ đại diện đang mở hoặc mới nhất, đính kèm _duplicateCount.
 */
export function deduplicateKanbanTasks(tasks: any[]): any[] {
  const statusRank: Record<string, number> = {
    DANG_THUC_HIEN: 5,
    CHO_DUYET: 4,
    MOI_GIAO: 3,
    TAM_DUNG: 2,
    HOAN_THANH: 1
  };

  const groups = new Map<string, any[]>();
  for (const t of tasks) {
    const normTitle = normalizeTaskTitleForDedup(t.title || '');
    const assigneeKey = String(t.current_assignee_id || 'UNASSIGNED');
    const rootKey = t.parent_task_id
      ? `parent:${t.parent_task_id}:${assigneeKey}`
      : `title:${normTitle}:${assigneeKey}`;
    if (!groups.has(rootKey)) groups.set(rootKey, []);
    groups.get(rootKey)!.push(t);
  }

  const result: any[] = [];
  for (const items of groups.values()) {
    if (items.length === 1) {
      result.push({ ...items[0], _duplicateCount: 1 });
      continue;
    }
    const sorted = [...items].sort((a, b) => {
      const ra = statusRank[String(a.status || '')] || 0;
      const rb = statusRank[String(b.status || '')] || 0;
      if (rb !== ra) return rb - ra;
      const da = String(a.updated_at || a.created_at || '');
      const db = String(b.updated_at || b.created_at || '');
      return db.localeCompare(da);
    });
    result.push({
      ...sorted[0],
      _duplicateCount: items.length
    });
  }
  return result;
}
