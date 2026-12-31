import fs from 'node:fs';
import path from 'node:path';
import PizZip from 'pizzip';
import { db } from '../db.js';
import { logAudit } from '../services/auditService.js';

/* ==========================================================================
   HELPERS: PHÂN QUYỀN 3 CẤP, NGÀY LÀM VIỆC THỰC TẾ & XẾP HẠNG TỰ ĐỘNG
   ========================================================================== */

export function getIsoWeekAndYear(dateInput = new Date()) {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return getIsoWeekAndYear(new Date());
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((target.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return { week, year: target.getUTCFullYear() };
}

export function getPositionRank(user) {
  if (!user) return 1;
  const username = String(user.username || '').toLowerCase();
  const pos = String(user.position_level || '').toUpperCase();
  const role = String(user.role || '').toUpperCase();

  if (username === 'admin' || ['GIAM_DOC', 'PHO_GIAM_DOC', 'CHANH_VAN_PHONG', 'TRUONG_PHONG'].includes(pos)) {
    return 4;
  }
  if (['PHO_CHANH_VAN_PHONG', 'PHO_PHONG'].includes(pos)) {
    return 3;
  }
  if (['TO_TRUONG', 'PHU_TRACH_BO_PHAN'].includes(pos)) {
    return 2;
  }
  if (['CHUYEN_VIEN', 'VAN_THU'].includes(pos)) {
    return 1;
  }
  if (role === 'ADMIN') return 4;
  if (role === 'LEADER') return 2;
  return 1;
}

async function validateAssignmentPermission({ actor, assigneeId, approverId, targetDeptId }) {
  const actorRank = getPositionRank(actor);
  const isSystemAdmin = String(actor?.username || '').toLowerCase() === 'admin';

  const assignee = await db
    .prepare('SELECT id, username, full_name, role, position_level, department_id, team_id, is_active FROM accounts WHERE id = ?')
    .get(assigneeId);
  if (!assignee || !assignee.is_active) {
    return { ok: false, status: 400, error: 'Không tìm thấy cá nhân Chủ trì hợp lệ.' };
  }

  const assigneeRank = getPositionRank(assignee);

  if (!isSystemAdmin) {
    if (actorRank === 1) {
      if (assignee.id !== actor.id) {
        return { ok: false, status: 403, error: 'Chuyên viên chỉ được tự tạo việc cá nhân, không có quyền giao việc cho người khác.' };
      }
    } else if (actorRank === 2) {
      if (actor.team_id && targetDeptId && targetDeptId !== actor.team_id) {
        return { ok: false, status: 403, error: 'Bạn chỉ được phép giao việc trong phạm vi Bộ phận/Tổ mình phụ trách.' };
      }
      if (actor.team_id && assignee.team_id !== actor.team_id && assignee.id !== actor.id) {
        return { ok: false, status: 403, error: `Bạn chỉ được phép giao việc cho nhân sự thuộc Bộ phận/Tổ mình phụ trách.` };
      }
      if (assigneeRank >= actorRank && assignee.id !== actor.id) {
        return { ok: false, status: 403, error: 'Không thể giao việc cho người có cấp bậc ngang bằng hoặc cao hơn mình.' };
      }
    } else if (actorRank === 3) {
      if (actor.department_id && assignee.department_id !== actor.department_id) {
        return { ok: false, status: 403, error: 'Chỉ được giao việc cho nhân sự thuộc Phòng mình phụ trách.' };
      }
      if (assigneeRank > actorRank && assignee.id !== actor.id) {
        return { ok: false, status: 403, error: 'Không thể giao việc ngược lên lãnh đạo cấp cao hơn.' };
      }
    } else if (actorRank >= 4) {
      if (actor.department_id && assignee.department_id && assignee.department_id !== actor.department_id) {
        return { ok: false, status: 403, error: 'Chỉ được giao việc cho nhân sự thuộc Phòng mình phụ trách.' };
      }
    }
  }

  if (approverId) {
    const approver = await db
      .prepare('SELECT id, username, full_name, role, position_level, department_id, team_id, is_active FROM accounts WHERE id = ?')
      .get(approverId);
    if (!approver || !approver.is_active) {
      return { ok: false, status: 400, error: 'Không tìm thấy Người nhận báo cáo & Phê duyệt hợp lệ.' };
    }
    if (getPositionRank(approver) < 2) {
      return { ok: false, status: 403, error: 'Người nhận báo cáo & Phê duyệt phải có chức vụ từ Tổ trưởng / Phụ trách bộ phận trở lên.' };
    }
  }

  return { ok: true };
}

export function getUserTier(user) {
  if (!user) return 'CHUYEN_VIEN';
  const role = String(user.role || '').toUpperCase();
  const pos = String(user.position_level || '').toUpperCase();
  const username = String(user.username || '').toLowerCase();
  if (
    ['CHANH_VAN_PHONG', 'PHO_CHANH_VAN_PHONG', 'GIAM_DOC', 'PHO_GIAM_DOC', 'TRUONG_PHONG', 'PHO_PHONG'].includes(pos)
  ) {
    return 'LANH_DAO';
  }
  if (pos === 'TO_TRUONG' || pos === 'PHU_TRACH_BO_PHAN') {
    return 'PHU_TRACH';
  }
  if (pos === 'CHUYEN_VIEN' || pos === 'VAN_THU') {
    return 'CHUYEN_VIEN';
  }
  if (role === 'ADMIN' || username === 'admin') {
    return 'LANH_DAO';
  }
  if (role === 'LEADER') {
    return 'PHU_TRACH';
  }
  return 'CHUYEN_VIEN';
}

export function normalizePriority(priority) {
  const p = String(priority || '').toUpperCase();
  if (p === 'HOA_TOC' || p === 'KHAN' || p === 'CAP_BACH') return 'HOA_TOC';
  if (p === 'TRONG_TAM' || p === 'CAO') return 'TRONG_TAM';
  if (p === 'DINH_KY') return 'DINH_KY';
  return 'THUONG_XUYEN';
}

export function getPriorityRank(priority) {
  const norm = normalizePriority(priority);
  if (norm === 'HOA_TOC') return 1;
  if (norm === 'TRONG_TAM') return 2;
  if (norm === 'THUONG_XUYEN') return 3;
  return 4;
}

/**
 * Tính số ngày làm việc thực tế (trừ Thứ 7 và Chủ Nhật) từ hôm nay đến dueDateStr (YYYY-MM-DD)
 * Trả về null nếu không có hạn.
 * < 0: Đã quá hạn (trả về số âm ngày làm việc trễ)
 * 0 hoặc 1: Còn <= 1 ngày làm việc (24h)
 * 2 hoặc 3: Còn 2-3 ngày làm việc
 * > 3: Còn > 3 ngày làm việc
 */
export function computeWorkingDaysRemaining(dueDateStr, nowDate = new Date()) {
  if (!dueDateStr || String(dueDateStr).trim() === '') return null;
  const parsed = new Date(String(dueDateStr).slice(0, 10) + 'T00:00:00');
  if (isNaN(parsed.getTime())) return null;

  const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  if (parsed.getTime() === today.getTime()) return 0;

  const isFuture = parsed.getTime() > today.getTime();
  let count = 0;
  const cursor = new Date(today);

  if (isFuture) {
    while (cursor < parsed) {
      cursor.setDate(cursor.getDate() + 1);
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) count++;
    }
    return count;
  } else {
    while (cursor > parsed) {
      cursor.setDate(cursor.getDate() - 1);
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) count++;
    }
    return -count;
  }
}

export function computeAlertTier(task, nowDate = new Date()) {
  const status = String(task.status || '').toUpperCase();
  if (status === 'HOAN_THANH' || status === 'HUY_BO') {
    return { tier: 'DONE', workingDays: null, overdueDays: 0 };
  }
  const workingDays = computeWorkingDaysRemaining(task.due_date, nowDate);
  if (workingDays === null) {
    return { tier: 'NORMAL', workingDays: null, overdueDays: 0 };
  }
  if (workingDays < 0) {
    return { tier: 'OVERDUE', workingDays, overdueDays: Math.abs(workingDays) };
  }
  if (workingDays <= 1) {
    return { tier: 'CRITICAL_24H', workingDays, overdueDays: 0 };
  }
  if (workingDays <= 3) {
    return { tier: 'WARNING_3D', workingDays, overdueDays: 0 };
  }
  return { tier: 'NORMAL', workingDays, overdueDays: 0 };
}

export function sortTasksByFormula(tasks) {
  return [...tasks].sort((a, b) => {
    // Đẩy việc đã hoàn thành xuống cuối
    const aDone = a.status === 'HOAN_THANH' ? 1 : 0;
    const bDone = b.status === 'HOAN_THANH' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const rankA = getPriorityRank(a.priority);
    const rankB = getPriorityRank(b.priority);
    if (rankA !== rankB) return rankA - rankB;

    // Cùng mức ưu tiên: sắp theo trạng thái trễ hạn -> sát hạn -> số ngày còn lại tăng dần
    const wdA = a.working_days_remaining !== null && a.working_days_remaining !== undefined ? a.working_days_remaining : 9999;
    const wdB = b.working_days_remaining !== null && b.working_days_remaining !== undefined ? b.working_days_remaining : 9999;
    if (wdA !== wdB) return wdA - wdB;

    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

/**
 * Tự động cộng dồn tiến độ cây 3 tầng từ việc con lên việc cha và việc ông
 */
export async function rollupParentProgress(parentId) {
  if (!parentId) return;
  let currentParentId = parentId;
  let depth = 0;
  while (currentParentId && depth < 4) {
    const children = await db
      .prepare(`SELECT status, progress_percent FROM standalone_tasks WHERE parent_task_id = ?`)
      .all(currentParentId);
    if (children.length === 0) break;

    const totalPct = children.reduce((acc, c) => {
      if (c.status === 'HOAN_THANH') return acc + 100;
      return acc + Number(c.progress_percent || 0);
    }, 0);
    const avgPct = Math.round(totalPct / children.length);
    const allDone = children.every((c) => c.status === 'HOAN_THANH');

    const parentRow = await db.prepare(`SELECT id, parent_task_id, status FROM standalone_tasks WHERE id = ?`).get(currentParentId);
    if (!parentRow) break;

    const nextStatus = allDone
      ? 'HOAN_THANH'
      : avgPct > 0 && parentRow.status === 'MOI_GIAO'
        ? 'DANG_THUC_HIEN'
        : parentRow.status;

    await db
      .prepare(`UPDATE standalone_tasks SET progress_percent = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(avgPct, nextStatus, currentParentId);

    currentParentId = parentRow.parent_task_id;
    depth++;
  }
}

async function generateUniqueTaskCode(year, offset = 0) {
  const row = await db.prepare('SELECT COUNT(*) as c FROM standalone_tasks').get();
  const base = Number(row?.c || 0) + 1 + offset;
  const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `NV-${year}-${String(base).padStart(3, '0')}-${suffix}`;
}

async function logTaskProgress({ taskId, actorId, actorName, oldStatus, newStatus, progressPercent, milestoneStage, note }) {
  const id = `tpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  await db
    .prepare(
      `INSERT INTO task_progress_logs (id, task_id, actor_id, actor_name, old_status, new_status, progress_percent, milestone_stage, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, taskId, actorId, actorName || '', oldStatus || '', newStatus || '', Number(progressPercent || 0), milestoneStage || '', note || '');
}

/* ==========================================================================
   1. LẤY DANH SÁCH NHIỆM VỤ THEO PHÂN QUYỀN 3 CẤP & SẮP XẾP TỰ ĐỘNG
   ========================================================================== */

/**
 * Xác định Năm và Quý (1..4) của một nhiệm vụ theo thứ tự ưu tiên:
 * 1. due_date (YYYY-MM-DD)
 * 2. task_code (dạng NV-YYYY-Q#-)
 * 3. assigned_year + assigned_week
 * 4. created_at
 */
function getTaskYearQuarter(t) {
  const dueStr = String(t.due_date || '').trim();
  const dueMatch = dueStr.match(/^(\d{4})-(\d{2})/);
  if (dueMatch) {
    const year = Number(dueMatch[1]);
    const month = Number(dueMatch[2]);
    if (year > 2000 && month >= 1 && month <= 12) {
      return { year, quarter: Math.ceil(month / 3) };
    }
  }

  const codeStr = String(t.task_code || '').trim();
  const codeMatch = codeStr.match(/^NV-(\d{4})-Q([1-4])-/i);
  if (codeMatch) {
    return { year: Number(codeMatch[1]), quarter: Number(codeMatch[2]) };
  }

  if (t.assigned_year && t.assigned_week) {
    const year = Number(t.assigned_year);
    const week = Number(t.assigned_week);
    if (year > 2000 && week >= 1 && week <= 53) {
      return { year, quarter: Math.min(4, Math.ceil(week / 13)) };
    }
  }

  const createdStr = String(t.created_at || '').trim();
  const createdMatch = createdStr.match(/^(\d{4})-(\d{2})/);
  if (createdMatch) {
    const year = Number(createdMatch[1]);
    const month = Number(createdMatch[2]);
    if (year > 2000 && month >= 1 && month <= 12) {
      return { year, quarter: Math.ceil(month / 3) };
    }
  }

  const now = new Date();
  return { year: now.getFullYear(), quarter: Math.ceil((now.getMonth() + 1) / 3) };
}

function parseYearQuarterParams(query = {}) {
  const rawYear = String(query.year || 'ALL').trim().toUpperCase();
  const rawQuarter = String(query.quarter || 'ALL').trim().toUpperCase().replace(/^Q/, '');
  const targetYear = rawYear === 'ALL' || !rawYear ? 'ALL' : Number(rawYear);
  const targetQuarter = rawQuarter === 'ALL' || !rawQuarter ? 'ALL' : Number(rawQuarter);
  const includeCarryover = query.include_carryover === '1' || query.include_carryover === 'true';
  return {
    targetYear: Number.isFinite(targetYear) ? targetYear : 'ALL',
    targetQuarter: [1, 2, 3, 4].includes(targetQuarter) ? targetQuarter : 'ALL',
    includeCarryover
  };
}

function matchesQuarterFilter(t, { targetYear, targetQuarter, includeCarryover }, yqCached) {
  if (targetYear === 'ALL' && targetQuarter === 'ALL') return true;
  const yq = yqCached || getTaskYearQuarter(t);
  const isDone = t.status === 'HOAN_THANH';

  if (targetYear !== 'ALL' && targetQuarter !== 'ALL') {
    if (yq.year === targetYear && yq.quarter === targetQuarter) return true;
    if (includeCarryover && !isDone && (yq.year < targetYear || (yq.year === targetYear && yq.quarter < targetQuarter))) {
      return true;
    }
    return false;
  }

  if (targetYear !== 'ALL') {
    if (yq.year === targetYear) return true;
    if (includeCarryover && !isDone && yq.year < targetYear) return true;
    return false;
  }

  return yq.quarter === targetQuarter;
}

export async function getWorkflowTasks(req, res) {
  try {
    const user = req.user;
    const tier = getUserTier(user);
    const { department_id, task_group, priority, alert_tier, status, briefing_mode, search } = req.query;
    const quarterFilter = parseYearQuarterParams(req.query);

    let query = `
      SELECT t.*,
             d.name as department_name,
             d.code as department_code,
             u_creator.full_name as creator_name,
             u_assignee.full_name as assignee_name,
             u_assignee.position_level as assignee_position,
             u_assigner.full_name as assigner_name,
             u_approver.full_name as report_approver_name
      FROM standalone_tasks t
      LEFT JOIN departments d ON t.department_id = d.id
      LEFT JOIN accounts u_creator ON t.created_by = u_creator.id
      LEFT JOIN accounts u_assignee ON t.current_assignee_id = u_assignee.id
      LEFT JOIN accounts u_assigner ON t.current_assigner_id = u_assigner.id
      LEFT JOIN accounts u_approver ON t.report_approver_id = u_approver.id
      WHERE 1=1
    `;
    const params = [];

    if (tier === 'PHU_TRACH') {
      query += ` AND (t.department_id = ? OR t.current_assignee_id = ? OR t.created_by = ? OR t.report_approver_id = ? OR t.assigned_assignees LIKE ?)`;
      params.push(user.department_id || 'dept_hc_tc', user.id, user.id, user.id, `%"${user.id}"%`);
    } else if (tier === 'CHUYEN_VIEN') {
      query += ` AND (t.current_assignee_id = ? OR t.assigned_assignees LIKE ? OR t.created_by = ? OR t.report_approver_id = ?)`;
      params.push(user.id, `%"${user.id}"%`, user.id, user.id);
    }

    if (department_id && department_id !== 'ALL') {
      query += ` AND t.department_id = ?`;
      params.push(department_id);
    }
    if (task_group && task_group !== 'ALL') {
      query += ` AND t.task_group = ?`;
      params.push(task_group);
    }
    if (status && status !== 'ALL') {
      query += ` AND t.status = ?`;
      params.push(status);
    }

    query += ` ORDER BY t.created_at DESC LIMIT 3000`;
    const allRawTasks = await db.prepare(query).all(...params);

    // Tính thống kê theo Năm / Quý trước khi lọc để hiển thị bộ đếm trên Quarter Switcher
    const yearSet = new Set();
    const quarterCounts = { total: 0, q1: 0, q2: 0, q3: 0, q4: 0 };
    const yqById = new Map();
    for (const t of allRawTasks) {
      const yq = getTaskYearQuarter(t);
      yqById.set(t.id, yq);
      yearSet.add(yq.year);
      if (quarterFilter.targetYear === 'ALL' || yq.year === quarterFilter.targetYear) {
        quarterCounts.total++;
        quarterCounts[`q${yq.quarter}`]++;
      }
    }
    const quarter_summary = {
      ...quarterCounts,
      years: Array.from(yearSet).sort((a, b) => b - a)
    };

    const rawTasks = allRawTasks.filter((t) => matchesQuarterFilter(t, quarterFilter, yqById.get(t.id)));

    if (rawTasks.length === 0) {
      return res.json({ success: true, user_tier: tier, tasks: [], quarter_summary });
    }

    const taskIds = rawTasks.map((t) => t.id);
    const placeholders = taskIds.map(() => '?').join(',');

    const [allLogs, allExtensions] = await Promise.all([
      db.prepare(`SELECT * FROM task_progress_logs WHERE task_id IN (${placeholders}) ORDER BY created_at DESC`).all(...taskIds),
      db.prepare(`SELECT e.*, u.full_name as requester_name FROM task_extensions e LEFT JOIN accounts u ON e.requester_id = u.id WHERE e.task_id IN (${placeholders}) ORDER BY e.created_at DESC`).all(...taskIds)
    ]);

    const logsByTask = new Map();
    for (const l of allLogs) {
      if (!logsByTask.has(l.task_id)) logsByTask.set(l.task_id, []);
      logsByTask.get(l.task_id).push(l);
    }
    const extByTask = new Map();
    for (const e of allExtensions) {
      if (!extByTask.has(e.task_id)) extByTask.set(e.task_id, []);
      extByTask.get(e.task_id).push(e);
    }

    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    let enriched = rawTasks.map((t) => {
      const alertInfo = computeAlertTier(t, now);
      const normPriority = normalizePriority(t.priority);
      const yq = yqById.get(t.id) || getTaskYearQuarter(t);
      return {
        ...t,
        priority: normPriority,
        task_year: yq.year,
        task_quarter: yq.quarter,
        alert_tier: alertInfo.tier,
        working_days_remaining: alertInfo.workingDays,
        overdue_days: alertInfo.overdueDays,
        progress_logs: logsByTask.get(t.id) || [],
        extensions: extByTask.get(t.id) || []
      };
    });

    if (priority && priority !== 'ALL') {
      enriched = enriched.filter((t) => t.priority === normalizePriority(priority));
    }
    if (alert_tier && alert_tier !== 'ALL') {
      enriched = enriched.filter((t) => t.alert_tier === alert_tier);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      enriched = enriched.filter(
        (t) =>
          String(t.title || '').toLowerCase().includes(q) ||
          String(t.task_code || '').toLowerCase().includes(q) ||
          String(t.doc_symbol || '').toLowerCase().includes(q) ||
          String(t.assignee_name || '').toLowerCase().includes(q)
      );
    }

    if (briefing_mode === 'COMPLETED_WEEK') {
      enriched = enriched.filter((t) => t.status === 'HOAN_THANH' && (!t.completed_at || t.completed_at.slice(0, 10) >= weekAgo));
    } else if (briefing_mode === 'OVERDUE_BLOCKED') {
      enriched = enriched.filter((t) => t.alert_tier === 'OVERDUE' || (t.blocker_note && t.blocker_note.trim() !== ''));
    } else if (briefing_mode === 'NEXT_WEEK_FOCUS') {
      enriched = enriched.filter((t) => t.status !== 'HOAN_THANH' && (t.priority === 'HOA_TOC' || t.priority === 'TRONG_TAM'));
    }

    const sorted = sortTasksByFormula(enriched);
    return res.json({ success: true, user_tier: tier, tasks: sorted, quarter_summary });
  } catch (error) {
    console.error('Lỗi getWorkflowTasks:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   2. TẠO NHIỆM VỤ CHUẨN HÓA (3 NGUỒN, 1 CHỦ TRÌ, 3 LOẠI HẠN, CÂY 3 TẦNG)
   ========================================================================== */

export async function createWorkflowTask(req, res) {
  try {
    const user = req.user;
    const {
      title,
      description,
      department_id,
      task_group,
      urgency_sublevel,
      priority,
      source_type,
      incoming_number,
      doc_symbol,
      doc_summary,
      directive_note,
      meeting_source,
      current_assignee_id,
      report_approver_id,
      collaborator_ids,
      deadline_type,
      due_date,
      assigned_week,
      assigned_year,
      recurrence_rule,
      deadline_note,
      parent_task_id
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, error: 'Vui lòng nhập tên nhiệm vụ.' });
    }

    // Nguyên tắc "1 đầu mối chịu trách nhiệm": bắt buộc chọn 1 cá nhân Chủ trì
    if (!current_assignee_id || !String(current_assignee_id).trim()) {
      return res.status(400).json({
        success: false,
        error: 'Nguyên tắc 1 đầu mối: Bắt buộc chọn 1 cá nhân Chủ trì chịu trách nhiệm (không được để trống).'
      });
    }

    let treeLevel = 1;
    if (parent_task_id) {
      const parent = await db.prepare('SELECT tree_level FROM standalone_tasks WHERE id = ?').get(parent_task_id);
      if (!parent) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ cha.' });
      }
      treeLevel = Math.min(3, Number(parent.tree_level || 1) + 1);
    }

    const taskId = `task_wf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const taskCode = await generateUniqueTaskCode(new Date().getFullYear());
    const normPriority = normalizePriority(priority);
    const collabs = Array.isArray(collaborator_ids) ? collaborator_ids.filter((id) => id !== current_assignee_id) : [];
    const safeDept = department_id || user.team_id || user.department_id || 'dept_hc_tc';
    const approverId = report_approver_id && String(report_approver_id).trim() ? String(report_approver_id).trim() : null;

    const permCheck = await validateAssignmentPermission({
      actor: user,
      assigneeId: current_assignee_id,
      approverId,
      targetDeptId: safeDept
    });
    if (!permCheck.ok) {
      return res.status(permCheck.status || 403).json({ success: false, error: permCheck.error });
    }

    const finalApproverId = approverId || user.id;
    const isoDefault = getIsoWeekAndYear(due_date ? new Date(String(due_date).slice(0, 10) + 'T00:00:00') : new Date());
    const safeWeek = assigned_week ? Number(assigned_week) : isoDefault.week;
    const safeYear = assigned_year ? Number(assigned_year) : isoDefault.year;

    // Chống tạo trùng nhiệm vụ đang mở cho cùng người chủ trì trong cùng tuần
    if (!req.body.allow_duplicate) {
      const dupTask = await db
        .prepare(
          `SELECT id, task_code FROM standalone_tasks
           WHERE LOWER(TRIM(title)) = LOWER(TRIM(?))
             AND current_assignee_id = ?
             AND assigned_week = ?
             AND assigned_year = ?
             AND status NOT IN ('HOAN_THANH', 'HUY_BO')
           LIMIT 1`
        )
        .get(String(title).trim(), current_assignee_id, safeWeek, safeYear);
      if (dupTask) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_WEEK_TASK',
          error: `Nhiệm vụ này đã tồn tại trong tuần ${safeWeek}/${safeYear} (${dupTask.task_code}) cho cùng người chủ trì.`
        });
      }
    }

    await db
      .prepare(
        `INSERT INTO standalone_tasks (
          id, task_code, title, description, created_by, current_assignee_id, current_assigner_id, report_approver_id,
          priority, status, due_date, assigned_week, assigned_year, assigned_assignees, is_dispatched,
          department_id, task_group, urgency_sublevel, parent_task_id, tree_level,
          source_type, incoming_number, doc_symbol, doc_summary, directive_note, meeting_source,
          deadline_type, recurrence_rule, deadline_note, progress_percent, milestone_stage
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MOI_GIAO', ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'Mới giao')`
      )
      .run(
        taskId,
        taskCode,
        String(title).trim(),
        description || '',
        user.id,
        current_assignee_id,
        user.id,
        finalApproverId,
        normPriority,
        due_date || null,
        safeWeek,
        safeYear,
        JSON.stringify(collabs),
        safeDept,
        task_group || 'TRONG_TAM',
        urgency_sublevel || 'UU_TIEN_CAP_BACH',
        parent_task_id || null,
        treeLevel,
        source_type || 'KE_HOACH',
        incoming_number || '',
        doc_symbol || '',
        doc_summary || '',
        directive_note || '',
        meeting_source || '',
        deadline_type || 'CO_DINH',
        recurrence_rule || '',
        deadline_note || ''
      );

    await logTaskProgress({
      taskId,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: '',
      newStatus: 'MOI_GIAO',
      progressPercent: 0,
      milestoneStage: 'Mới giao',
      note: `Khởi tạo nhiệm vụ (${source_type || 'KE_HOACH'})`
    });

    // Thông báo cho người chủ trì & người phối hợp
    if (current_assignee_id !== user.id) {
      await db
        .prepare(
          `INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          current_assignee_id,
          user.id,
          normPriority === 'HOA_TOC' ? 'URGENT_TASK' : 'TASK_ASSIGNED',
          normPriority === 'HOA_TOC' ? `🔥 [HỎA TỐC] Giao việc mới [${taskCode}]` : `📋 Giao việc mới [${taskCode}]`,
          `Bạn được phân công Chủ trì nhiệm vụ: "${String(title).trim()}". Hạn xử lý: ${due_date || deadline_note || 'Chưa chốt'}`
        );
    }

    if (parent_task_id) {
      await rollupParentProgress(parent_task_id);
    }

    await logAudit({
      actorAccountId: user.id,
      actorUsername: user.username,
      action: 'CREATE_WORKFLOW_TASK',
      entityType: 'standalone_tasks',
      entityId: taskId,
      details: { taskCode, normPriority, safeDept }
    });

    return res.json({ success: true, task_id: taskId, task_code: taskCode });
  } catch (error) {
    console.error('Lỗi createWorkflowTask:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   3. CẬP NHẬT TIẾN ĐỘ THỜI GIAN THỰC, VƯỚNG MẮC & GIẢI TRÌNH QUÁ HẠN
   ========================================================================== */

export async function updateTaskProgress(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;
    const {
      progress_percent,
      milestone_stage,
      status,
      blocker_note,
      overdue_explanation,
      committed_due_date
    } = req.body;

    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });

    const alert = computeAlertTier(task);
    if (alert.tier === 'OVERDUE') {
      const hasExplanation = (overdue_explanation && overdue_explanation.trim()) || (task.overdue_explanation && task.overdue_explanation.trim());
      const hasCommittedDate = (committed_due_date && committed_due_date.trim()) || (task.committed_due_date && task.committed_due_date.trim());
      if (!hasExplanation || !hasCommittedDate) {
        return res.status(400).json({
          success: false,
          error: 'Nhiệm vụ đã quá hạn! Bắt buộc nhập Lý do giải trình và Cam kết ngày hoàn thành mới.'
        });
      }
    }

    const nextPct = Math.max(0, Math.min(100, Number(progress_percent ?? task.progress_percent ?? 0)));
    const nextStatus = status || (nextPct > 0 && task.status === 'MOI_GIAO' ? 'DANG_THUC_HIEN' : task.status);
    const nextStage = milestone_stage !== undefined ? milestone_stage : task.milestone_stage;

    await db
      .prepare(
        `UPDATE standalone_tasks
         SET progress_percent = ?,
             milestone_stage = ?,
             status = ?,
             blocker_note = ?,
             overdue_explanation = ?,
             committed_due_date = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(
        nextPct,
        nextStage || 'Đang thực hiện',
        nextStatus,
        blocker_note !== undefined ? blocker_note : task.blocker_note || '',
        overdue_explanation !== undefined ? overdue_explanation : task.overdue_explanation || '',
        committed_due_date !== undefined ? committed_due_date : task.committed_due_date || '',
        id
      );

    await logTaskProgress({
      taskId: id,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: task.status,
      newStatus: nextStatus,
      progressPercent: nextPct,
      milestoneStage: nextStage,
      note: blocker_note ? `Vướng mắc: ${blocker_note}` : `Cập nhật tiến độ ${nextPct}%`
    });

    if (task.parent_task_id) {
      await rollupParentProgress(task.parent_task_id);
    }

    return res.json({ success: true, progress_percent: nextPct, status: nextStatus });
  } catch (error) {
    console.error('Lỗi updateTaskProgress:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   4. TRÌNH DUYỆT SẢN PHẨM ĐẦU RA, SƠ DUYỆT & PHÊ DUYỆT / CHẤM ĐIỂM
   ========================================================================== */

export async function submitTaskForApproval(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;
    const { output_doc_number, output_doc_date, completion_proof, proof_file_url, actual_completed_at } = req.body;

    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });

    const parseFileFlag = (val) => {
      if (!val || !String(val).trim()) return false;
      const trimmed = String(val).trim();
      if (trimmed.startsWith('[')) {
        try {
          const arr = JSON.parse(trimmed);
          return Array.isArray(arr) && arr.length > 0;
        } catch {
          return false;
        }
      }
      return true;
    };

    const hasDoc = output_doc_number && String(output_doc_number).trim() && output_doc_date && String(output_doc_date).trim();
    const hasFile = parseFileFlag(proof_file_url) || parseFileFlag(task.proof_file_url);
    const hasActualProof = Boolean(completion_proof && String(completion_proof).trim() && actual_completed_at && String(actual_completed_at).trim());

    if (!hasDoc && !hasFile && !hasActualProof) {
      return res.status(400).json({
        success: false,
        error: 'Khi trình duyệt sản phẩm, vui lòng nhập Nội dung kết quả + Ngày hoàn thành thực tế, hoặc Số văn bản, hoặc đính kèm tệp minh chứng.'
      });
    }

    const nextCompletedAt = actual_completed_at && String(actual_completed_at).trim()
      ? String(actual_completed_at).trim()
      : (task.completed_at || null);

    await db
      .prepare(
        `UPDATE standalone_tasks
         SET status = 'CHO_DUYET',
             progress_percent = 95,
             milestone_stage = 'Chờ duyệt sản phẩm',
             output_doc_number = ?,
             output_doc_date = ?,
             completion_proof = ?,
             proof_file_url = ?,
             completed_at = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(
        output_doc_number !== undefined ? output_doc_number : (task.output_doc_number || ''),
        output_doc_date !== undefined ? output_doc_date : (task.output_doc_date || ''),
        completion_proof !== undefined ? completion_proof : (task.completion_proof || ''),
        proof_file_url !== undefined ? proof_file_url : (task.proof_file_url || ''),
        nextCompletedAt,
        id
      );

    await logTaskProgress({
      taskId: id,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: task.status,
      newStatus: 'CHO_DUYET',
      progressPercent: 95,
      milestoneStage: 'Chờ duyệt sản phẩm',
      note: `Trình duyệt sản phẩm (Số VB: ${output_doc_number || 'Đính kèm file'})`
    });

    const targetApproverId = task.report_approver_id || task.current_assigner_id;
    if (targetApproverId && targetApproverId !== user.id) {
      await db
        .prepare(`INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, ?, 'TASK_APPROVAL', ?, ?)`)
        .run(
          `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          targetApproverId,
          user.id,
          `📋 Chờ duyệt hoàn thành [${task.task_code}]`,
          `${user.full_name} đã trình duyệt sản phẩm nhiệm vụ "${task.title}".`
        );
    }

    return res.json({ success: true, status: 'CHO_DUYET' });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function preApproveTask(req, res) {
  try {
    const user = req.user;
    const tier = getUserTier(user);
    if (tier === 'CHUYEN_VIEN') {
      return res.status(403).json({ success: false, error: 'Chỉ Phụ trách bộ phận hoặc Lãnh đạo phòng mới có quyền sơ duyệt.' });
    }
    const { id } = req.params;
    const { review_note } = req.body;
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });

    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `UPDATE standalone_tasks
         SET pre_approved_by = ?,
             pre_approved_at = ?,
             milestone_stage = 'Đã sơ duyệt - Chờ Lãnh đạo phòng',
             review_note = COALESCE(NULLIF(?, ''), review_note),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(user.id, nowIso, review_note || '', id);

    await logTaskProgress({
      taskId: id,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: task.status,
      newStatus: task.status,
      progressPercent: task.progress_percent,
      milestoneStage: 'Đã sơ duyệt - Chờ Lãnh đạo phòng',
      note: review_note ? `Sơ duyệt: ${review_note}` : 'Phụ trách bộ phận đã sơ duyệt sản phẩm'
    });

    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function reviewTaskOutput(req, res) {
  try {
    const user = req.user;
    const tier = getUserTier(user);
    const { id } = req.params;
    const { action, score, rating, review_note, actual_completed_at } = req.body; // action: 'APPROVE' | 'RETURN'
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });

    const isDesignatedApprover = Boolean(task.report_approver_id && task.report_approver_id === user.id);
    if (tier !== 'LANH_DAO' && !isDesignatedApprover) {
      return res.status(403).json({
        success: false,
        error: 'Chỉ Lãnh đạo phòng hoặc Người chủ trì nhận báo cáo được chỉ định mới có quyền phê duyệt hoàn thành.'
      });
    }

    if (action === 'APPROVE') {
      const completedAt = (actual_completed_at && String(actual_completed_at).trim())
        || (task.completed_at && String(task.completed_at).trim())
        || new Date().toISOString().slice(0, 10);
      await db
        .prepare(
          `UPDATE standalone_tasks
           SET status = 'HOAN_THANH',
               progress_percent = 100,
               milestone_stage = 'Hoàn thành',
               completed_at = ?,
               approved_by = ?,
               score = ?,
               rating = ?,
               review_note = ?,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
        .run(
          completedAt,
          user.id,
          score !== undefined && score !== '' ? Number(score) : 10,
          rating || 'Tốt',
          review_note || 'Đã phê duyệt hoàn thành',
          id
        );

      await logTaskProgress({
        taskId: id,
        actorId: user.id,
        actorName: user.full_name,
        oldStatus: task.status,
        newStatus: 'HOAN_THANH',
        progressPercent: 100,
        milestoneStage: 'Hoàn thành',
        note: `Lãnh đạo duyệt hoàn thành (${score || 10} điểm - ${rating || 'Tốt'}): ${review_note || ''}`
      });

      if (task.parent_task_id) {
        await rollupParentProgress(task.parent_task_id);
      }

      return res.json({ success: true, status: 'HOAN_THANH', completed_at: completedAt });
    } else {
      await db
        .prepare(
          `UPDATE standalone_tasks
           SET status = 'DANG_THUC_HIEN',
               milestone_stage = 'Trả lại bổ sung',
               review_note = ?,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
        .run(review_note || 'Yêu cầu chỉnh sửa, bổ sung sản phẩm', id);

      await logTaskProgress({
        taskId: id,
        actorId: user.id,
        actorName: user.full_name,
        oldStatus: task.status,
        newStatus: 'DANG_THUC_HIEN',
        progressPercent: task.progress_percent,
        milestoneStage: 'Trả lại bổ sung',
        note: `Trả lại bổ sung: ${review_note || ''}`
      });

      if (task.current_assignee_id) {
        await db
          .prepare(
            `INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
             VALUES (?, ?, ?, 'TASK_RETURNED', ?, ?)`
          )
          .run(
            `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            task.current_assignee_id,
            user.id,
            `↩️ Trả lại bổ sung [${task.task_code}]`,
            `Lãnh đạo yêu cầu bổ sung nhiệm vụ "${task.title}": ${review_note || 'Xem chi tiết'}`
          );
      }

      return res.json({ success: true, status: 'DANG_THUC_HIEN' });
    }
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function reassignWorkflowTask(req, res) {
  try {
    const user = req.user;
    const tier = getUserTier(user);
    if (tier === 'CHUYEN_VIEN') {
      return res.status(403).json({ success: false, error: 'Bạn không có quyền điều chuyển hoặc điều chỉnh hạn nhiệm vụ.' });
    }

    const { id } = req.params;
    const { current_assignee_id, due_date, priority, department_id, note } = req.body;
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });

    const nextAssignee = current_assignee_id || task.current_assignee_id;
    const nextDue = due_date !== undefined ? due_date : task.due_date;
    const nextPriority = priority ? normalizePriority(priority) : task.priority;
    const nextDept = department_id || task.department_id;

    const permCheck = await validateAssignmentPermission({
      actor: user,
      assigneeId: nextAssignee,
      approverId: null,
      targetDeptId: nextDept
    });
    if (!permCheck.ok) {
      return res.status(permCheck.status || 403).json({ success: false, error: permCheck.error });
    }

    await db
      .prepare(
        `UPDATE standalone_tasks
         SET current_assignee_id = ?,
             due_date = ?,
             priority = ?,
             department_id = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(nextAssignee, nextDue, nextPriority, nextDept, id);

    await logTaskProgress({
      taskId: id,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: task.status,
      newStatus: task.status,
      progressPercent: task.progress_percent,
      milestoneStage: task.milestone_stage,
      note: note || `Điều chuyển / cập nhật: Ưu tiên=${nextPriority}, Hạn=${nextDue || 'Không đổi'}`
    });

    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   5. BẢNG ĐIỀU KHIỂN LÃNH ĐẠO, WORKLOAD & CHỐT KỲ GIAO BAN
   ========================================================================== */

export async function getLeadershipDashboard(req, res) {
  try {
    const user = req.user;
    const tier = getUserTier(user);
    const quarterFilter = parseYearQuarterParams(req.query);

    let whereClause = 'WHERE 1=1';
    const params = [];
    if (tier === 'PHU_TRACH') {
      whereClause += ` AND t.department_id = ?`;
      params.push(user.department_id || 'dept_hc_tc');
    } else if (tier === 'CHUYEN_VIEN') {
      whereClause += ` AND (t.current_assignee_id = ? OR t.assigned_assignees LIKE ?)`;
      params.push(user.id, `%"${user.id}"%`);
    }

    const allTasks = await db
      .prepare(
        `SELECT t.*, d.name as department_name, d.code as department_code, u.full_name as assignee_name
         FROM standalone_tasks t
         LEFT JOIN departments d ON t.department_id = d.id
         LEFT JOIN accounts u ON t.current_assignee_id = u.id
         ${whereClause}`
      )
      .all(...params);

    const tasks = allTasks.filter((t) => matchesQuarterFilter(t, quarterFilter));

    const accounts = await db
      .prepare(
        `SELECT a.id, a.full_name, a.position_level, a.department_id, d.name as department_name
         FROM accounts a
         LEFT JOIN departments d ON a.department_id = d.id
         WHERE a.is_active = 1`
      )
      .all();

    const now = new Date();
    let activeCount = 0;
    let urgentCriticalCount = 0;
    let overdueCount = 0;
    let pendingApprovalCount = 0;

    const workloadMap = new Map();
    for (const acc of accounts) {
      workloadMap.set(acc.id, {
        account_id: acc.id,
        full_name: acc.full_name,
        department_id: acc.department_id,
        department_name: acc.department_name || 'Văn phòng',
        total_active: 0,
        trong_tam_count: 0,
        overdue_count: 0,
        completed_count: 0
      });
    }

    const deptMap = new Map();

    for (const t of tasks) {
      const alert = computeAlertTier(t, now);
      const normP = normalizePriority(t.priority);
      const isDone = t.status === 'HOAN_THANH';

      if (!isDone) activeCount++;
      if (!isDone && (normP === 'HOA_TOC' || alert.tier === 'CRITICAL_24H')) urgentCriticalCount++;
      if (!isDone && alert.tier === 'OVERDUE') overdueCount++;
      if (t.status === 'CHO_DUYET') pendingApprovalCount++;

      if (t.current_assignee_id && workloadMap.has(t.current_assignee_id)) {
        const w = workloadMap.get(t.current_assignee_id);
        if (isDone) {
          w.completed_count++;
        } else {
          w.total_active++;
          if (normP === 'HOA_TOC' || normP === 'TRONG_TAM') w.trong_tam_count++;
          if (alert.tier === 'OVERDUE') w.overdue_count++;
        }
      }

      const dKey = t.department_id || 'dept_hc_tc';
      if (!deptMap.has(dKey)) {
        deptMap.set(dKey, {
          department_id: dKey,
          department_name: t.department_name || dKey,
          total: 0,
          active: 0,
          overdue: 0,
          done: 0
        });
      }
      const dStat = deptMap.get(dKey);
      dStat.total++;
      if (isDone) dStat.done++;
      else {
        dStat.active++;
        if (alert.tier === 'OVERDUE') dStat.overdue++;
      }
    }

    const workload = Array.from(workloadMap.values())
      .filter((w) => w.total_active > 0 || w.completed_count > 0)
      .sort((a, b) => b.total_active - a.total_active);

    return res.json({
      success: true,
      user_tier: tier,
      kpis: {
        activeCount,
        urgentCriticalCount,
        overdueCount,
        pendingApprovalCount
      },
      workload,
      departments: Array.from(deptMap.values())
    });
  } catch (error) {
    console.error('Lỗi getLeadershipDashboard:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function createWeeklySnapshot(req, res) {
  try {
    const user = req.user;
    const { department_id, week_number, year: bodyYear } = req.body || {};
    const now = new Date();
    const target = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const dayNr = target.getUTCDay() || 7;
    target.setUTCDate(target.getUTCDate() + 4 - dayNr);
    const jan1 = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
    const defaultWeek = Math.ceil(((target.getTime() - jan1.getTime()) / 86400000 + 1) / 7);
    const weekNumber = week_number ? Number(week_number) : defaultWeek;
    const year = bodyYear ? Number(bodyYear) : target.getUTCFullYear();

    let sql = `SELECT t.*, d.name as department_name, u.full_name as assignee_name
         FROM standalone_tasks t
         LEFT JOIN departments d ON t.department_id = d.id
         LEFT JOIN accounts u ON t.current_assignee_id = u.id`;
    const params = [];
    if (department_id && department_id !== 'ALL') {
      sql += ` WHERE t.department_id = ?`;
      params.push(department_id);
    }
    const tasks = await db.prepare(sql).all(...params);

    const summary = {
      department_id: department_id || 'ALL',
      total: tasks.length,
      done: tasks.filter((t) => t.status === 'HOAN_THANH').length,
      overdue: tasks.filter((t) => computeAlertTier(t, now).tier === 'OVERDUE').length,
      pending_approval: tasks.filter((t) => t.status === 'CHO_DUYET').length,
      captured_at: now.toISOString()
    };

    const deptSuffix = department_id && department_id !== 'ALL' ? `_${department_id}` : '';
    const id = `snap_${year}_W${weekNumber}${deptSuffix}`;
    await db
      .prepare(
        `INSERT INTO weekly_snapshots (id, week_number, year, created_by, summary_json, tasks_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(week_number, year) DO UPDATE SET
           snapshot_at = CURRENT_TIMESTAMP,
           created_by = excluded.created_by,
           summary_json = excluded.summary_json,
           tasks_json = excluded.tasks_json`
      )
      .run(id, weekNumber, year, user?.id || 'SYSTEM', JSON.stringify(summary), JSON.stringify(tasks));

    return res.json({ success: true, snapshot_id: id, week_number: weekNumber, year, summary });
  } catch (error) {
    console.error('Lỗi createWeeklySnapshot:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function getWeeklySnapshots(req, res) {
  try {
    const rows = await db
      .prepare(`SELECT id, week_number, year, snapshot_at, created_by, summary_json FROM weekly_snapshots ORDER BY year DESC, week_number DESC LIMIT 20`)
      .all();
    return res.json({
      success: true,
      snapshots: rows.map((r) => ({ ...r, summary: JSON.parse(r.summary_json || '{}') }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Tự động quét cảnh báo đa tầng + Escalation + Sinh việc định kỳ
 */
export async function scanRemindersAndRecurring(req, res) {
  try {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    // 1. Sinh việc định kỳ (DAILY / WEEKLY / MONTHLY) nếu chưa sinh trong chu kỳ hiện tại
    const recurringTasks = await db
      .prepare(
        `SELECT * FROM standalone_tasks
         WHERE deadline_type = 'DINH_KY' AND recurrence_rule != '' AND parent_task_id IS NULL`
      )
      .all();

    let generatedCount = 0;
    for (const rt of recurringTasks) {
      const last = rt.last_recurred_at ? rt.last_recurred_at.slice(0, 10) : '';
      let shouldGenerate = false;
      if (rt.recurrence_rule === 'DAILY' && last !== todayStr) {
        shouldGenerate = true;
      } else if (rt.recurrence_rule === 'WEEKLY') {
        const diffDays = last ? Math.floor((now.getTime() - new Date(last).getTime()) / 86400000) : 99;
        if (diffDays >= 7) shouldGenerate = true;
      } else if (rt.recurrence_rule === 'MONTHLY') {
        if (!last || last.slice(0, 7) !== todayStr.slice(0, 7)) shouldGenerate = true;
      }

      if (shouldGenerate && rt.current_assignee_id) {
        // Chống đẻ thẻ trùng: Nếu kỳ trước vẫn đang mở (chưa hoàn thành), KHÔNG sinh thêm thẻ mới
        const openChild = await db
          .prepare(
            `SELECT id FROM standalone_tasks
             WHERE parent_task_id = ?
               AND status IN ('MOI_GIAO', 'DANG_THUC_HIEN', 'CHO_DUYET', 'TAM_DUNG')
             LIMIT 1`
          )
          .get(rt.id);
        if (openChild) {
          continue;
        }

        const currentIso = getIsoWeekAndYear(now);
        const childId = `task_rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const childCode = await generateUniqueTaskCode(now.getFullYear(), generatedCount + 1);
        await db
          .prepare(
            `INSERT INTO standalone_tasks (
              id, task_code, title, description, created_by, current_assignee_id, current_assigner_id,
              priority, status, due_date, assigned_week, assigned_year, parent_task_id, tree_level,
              department_id, task_group, source_type, deadline_type, progress_percent, milestone_stage
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'DINH_KY', 'MOI_GIAO', ?, ?, ?, ?, 2, ?, ?, 'KE_HOACH', 'CO_DINH', 0, 'Mới giao')`
          )
          .run(
            childId,
            childCode,
            `[Định kỳ ${todayStr}] ${rt.title}`,
            rt.description || '',
            rt.created_by,
            rt.current_assignee_id,
            rt.current_assigner_id || rt.created_by,
            todayStr,
            currentIso.week,
            currentIso.year,
            rt.id,
            rt.department_id || 'dept_hc_tc',
            rt.task_group || 'THUONG_XUYEN'
          );
        await db.prepare(`UPDATE standalone_tasks SET last_recurred_at = ? WHERE id = ?`).run(todayStr, rt.id);
        generatedCount++;
      }
    }

    // 2. Quét cảnh báo đa tầng & Escalation lên Lãnh đạo phòng
    const activeTasks = await db
      .prepare(`SELECT * FROM standalone_tasks WHERE status NOT IN ('HOAN_THANH', 'HUY_BO') AND due_date IS NOT NULL AND due_date != ''`)
      .all();

    const leaders = await db
      .prepare(
        `SELECT id FROM accounts WHERE is_active = 1 AND (role = 'ADMIN' OR position_level IN ('CHANH_VAN_PHONG', 'PHO_CHANH_VAN_PHONG', 'GIAM_DOC', 'TRUONG_PHONG'))`
      )
      .all();

    let alertsSent = 0;
    for (const t of activeTasks) {
      const alert = computeAlertTier(t, now);
      if (alert.tier === 'WARNING_3D' && t.current_assignee_id) {
        await db
          .prepare(`INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, 'SYSTEM', 'DEADLINE_WARNING', ?, ?)`)
          .run(
            `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            t.current_assignee_id,
            `🟠 Sắp đến hạn (${alert.workingDays} ngày làm việc) [${t.task_code}]`,
            `Nhiệm vụ "${t.title}" còn ${alert.workingDays} ngày làm việc đến hạn (${t.due_date}).`
          );
        alertsSent++;
      } else if (alert.tier === 'CRITICAL_24H' && t.current_assignee_id) {
        await db
          .prepare(`INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, 'SYSTEM', 'DEADLINE_CRITICAL', ?, ?)`)
          .run(
            `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            t.current_assignee_id,
            `🔴 KHẨN CẤP SÁT HẠN (≤ 24h) [${t.task_code}]`,
            `Nhiệm vụ "${t.title}" còn ≤ 1 ngày làm việc (${t.due_date}). Vui lòng cập nhật tiến độ hoặc trình sản phẩm ngay!`
          );
        alertsSent++;
      } else if (alert.tier === 'OVERDUE') {
        if (t.current_assignee_id) {
          await db
            .prepare(`INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, 'SYSTEM', 'DEADLINE_OVERDUE', ?, ?)`)
            .run(
              `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              t.current_assignee_id,
              `🚨 QUÁ HẠN ${alert.overdueDays} NGÀY [${t.task_code}]`,
              `Nhiệm vụ "${t.title}" đã quá hạn. Bắt buộc nhập giải trình & cam kết ngày hoàn thành mới!`
            );
          alertsSent++;
        }
        // Escalation lên Lãnh đạo phòng nếu chưa escalate
        if (!t.is_escalated) {
          await db.prepare(`UPDATE standalone_tasks SET is_escalated = 1 WHERE id = ?`).run(t.id);
          for (const ld of leaders) {
            await db
              .prepare(`INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, 'SYSTEM', 'ESCALATION', ?, ?)`)
              .run(
                `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                ld.id,
                `🚨 Vượt cấp: [${t.task_code}] quá hạn ${alert.overdueDays} ngày`,
                `Nhiệm vụ "${t.title}" đã quá hạn xử lý (${t.due_date}). Cần đôn đốc hoặc điều chuyển.`
              );
          }
        }
      }
    }

    return res.json({ success: true, generated_recurring: generatedCount, alerts_sent: alertsSent });
  } catch (error) {
    console.error('Lỗi scanRemindersAndRecurring:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   9. CẬP NHẬT THÔNG TIN & XÓA NHIỆM VỤ WORKFLOW
   ========================================================================== */

function canModifyWorkflowTask(user, task) {
  if (!user || !task) return false;
  const role = String(user.role || '').toUpperCase();
  const tier = getUserTier(user);
  return role === 'ADMIN' || tier === 'LANH_DAO' || tier === 'PHU_TRACH' || task.created_by === user.id;
}

export async function updateWorkflowTask(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }
    if (!canModifyWorkflowTask(user, task)) {
      return res.status(403).json({ success: false, error: 'Bạn không có quyền chỉnh sửa nhiệm vụ này' });
    }

    const {
      title,
      description,
      department_id,
      task_group,
      urgency_sublevel,
      priority,
      source_type,
      incoming_number,
      doc_symbol,
      doc_summary,
      directive_note,
      meeting_source,
      current_assignee_id,
      report_approver_id,
      collaborator_ids,
      deadline_type,
      due_date,
      assigned_week,
      assigned_year,
      recurrence_rule,
      deadline_note
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, error: 'Vui lòng nhập tên đầu việc / nhiệm vụ' });
    }
    const cleanAssignee = current_assignee_id || task.current_assignee_id;
    if (!cleanAssignee) {
      return res.status(400).json({ success: false, error: 'Bắt buộc chọn 1 cá nhân Chủ trì' });
    }

    const normPriority = priority ? normalizePriority(priority) : normalizePriority(task.priority);
    const collabsJson = Array.isArray(collaborator_ids)
      ? JSON.stringify(collaborator_ids.filter((cid) => cid && cid !== cleanAssignee))
      : task.assigned_assignees || '[]';

    const cleanApprover = report_approver_id !== undefined
      ? (String(report_approver_id).trim() || task.report_approver_id || user.id)
      : (task.report_approver_id || task.current_assigner_id || user.id);
    const nextWeek = assigned_week !== undefined && assigned_week !== '' ? Number(assigned_week) : task.assigned_week;
    const nextYear = assigned_year !== undefined && assigned_year !== '' ? Number(assigned_year) : task.assigned_year;

    await db
      .prepare(
        `UPDATE standalone_tasks SET
          title = ?, description = ?, department_id = ?, task_group = ?, urgency_sublevel = ?,
          priority = ?, source_type = ?, incoming_number = ?, doc_symbol = ?, doc_summary = ?,
          directive_note = ?, meeting_source = ?, current_assignee_id = ?, report_approver_id = ?, assigned_assignees = ?,
          deadline_type = ?, due_date = ?, assigned_week = ?, assigned_year = ?, recurrence_rule = ?, deadline_note = ?,
          updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(
        String(title).trim(),
        description !== undefined ? String(description) : task.description || '',
        department_id || task.department_id || 'dept_hc_tc',
        task_group || task.task_group || 'TRONG_TAM',
        urgency_sublevel || task.urgency_sublevel || 'UU_TIEN_CAP_BACH',
        normPriority,
        source_type || task.source_type || 'KE_HOACH',
        incoming_number !== undefined ? String(incoming_number) : task.incoming_number || '',
        doc_symbol !== undefined ? String(doc_symbol) : task.doc_symbol || '',
        doc_summary !== undefined ? String(doc_summary) : task.doc_summary || '',
        directive_note !== undefined ? String(directive_note) : task.directive_note || '',
        meeting_source !== undefined ? String(meeting_source) : task.meeting_source || '',
        cleanAssignee,
        cleanApprover,
        collabsJson,
        deadline_type || task.deadline_type || 'CO_DINH',
        due_date !== undefined ? (due_date || null) : task.due_date,
        nextWeek || null,
        nextYear || null,
        recurrence_rule !== undefined ? String(recurrence_rule) : task.recurrence_rule || '',
        deadline_note !== undefined ? String(deadline_note) : task.deadline_note || '',
        id
      );

    await logTaskProgress({
      taskId: id,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: task.status,
      newStatus: task.status,
      progressPercent: task.progress_percent || 0,
      milestoneStage: task.milestone_stage || 'Mới giao',
      note: 'Cập nhật thông tin nhiệm vụ'
    });

    await logAudit({
      req,
      action: 'WORKFLOW_TASK_UPDATED',
      entityType: 'standalone_task',
      entityId: id,
      details: { task_code: task.task_code, title: String(title).trim() }
    });

    return res.json({ success: true, message: `Đã cập nhật nhiệm vụ ${task.task_code}` });
  } catch (error) {
    console.error('Lỗi updateWorkflowTask:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function deleteWorkflowTask(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }
    if (!canModifyWorkflowTask(user, task)) {
      return res.status(403).json({ success: false, error: 'Bạn không có quyền xóa nhiệm vụ này' });
    }

    // Thu thập toàn bộ cây con (tối đa 3 cấp) để xóa sạch
    const toDelete = [id];
    let frontier = [id];
    for (let depth = 0; depth < 3 && frontier.length > 0; depth++) {
      const ph = frontier.map(() => '?').join(',');
      const children = await db.prepare(`SELECT id FROM standalone_tasks WHERE parent_task_id IN (${ph})`).all(...frontier);
      frontier = children.map((c) => c.id).filter((cid) => !toDelete.includes(cid));
      toDelete.push(...frontier);
    }

    const delPh = toDelete.map(() => '?').join(',');
    await db.prepare(`DELETE FROM standalone_tasks WHERE id IN (${delPh})`).run(...toDelete);

    await logAudit({
      req,
      action: 'WORKFLOW_TASK_DELETED',
      entityType: 'standalone_task',
      entityId: id,
      details: { task_code: task.task_code, deleted_count: toDelete.length }
    });

    return res.json({ success: true, message: `Đã xóa nhiệm vụ ${task.task_code}` });
  } catch (error) {
    console.error('Lỗi deleteWorkflowTask:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   10. NHÂN BẢN, NHẬP NHANH HÀNG LOẠT & ĐỒNG BỘ SANG BÁO CÁO TUẦN
   ========================================================================== */

export async function cloneWorkflowTask(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;
    const { shift_next_week } = req.body || {};
    const src = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!src) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ gốc' });
    }

    let nextDueDate = src.due_date || null;
    if (shift_next_week && nextDueDate) {
      const d = new Date(String(nextDueDate).slice(0, 10) + 'T00:00:00');
      if (!isNaN(d.getTime())) {
        d.setDate(d.getDate() + 7);
        nextDueDate = d.toISOString().slice(0, 10);
      }
    }

    const baseIso = getIsoWeekAndYear(nextDueDate ? new Date(nextDueDate + 'T00:00:00') : new Date());
    let nextWeek = src.assigned_week ? Number(src.assigned_week) : baseIso.week;
    let nextYear = src.assigned_year ? Number(src.assigned_year) : baseIso.year;
    if (shift_next_week) {
      if (nextWeek >= 52) {
        nextWeek = 1;
        nextYear += 1;
      } else {
        nextWeek += 1;
      }
    }

    const existingClone = await db
      .prepare(
        `SELECT id, task_code FROM standalone_tasks
         WHERE LOWER(TRIM(title)) = LOWER(TRIM(?))
           AND current_assignee_id = ?
           AND assigned_week = ?
           AND assigned_year = ?
           AND status NOT IN ('HOAN_THANH', 'HUY_BO')
         LIMIT 1`
      )
      .get(src.title, src.current_assignee_id, nextWeek, nextYear);
    if (existingClone) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_WEEK_TASK',
        error: `Nhiệm vụ này đã có trong tuần ${nextWeek}/${nextYear} (${existingClone.task_code}).`
      });
    }

    const taskId = `task_wf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const taskCode = await generateUniqueTaskCode(nextYear);

    await db
      .prepare(
        `INSERT INTO standalone_tasks (
          id, task_code, title, description, created_by, current_assignee_id, current_assigner_id, report_approver_id,
          priority, status, due_date, assigned_week, assigned_year, assigned_assignees, is_dispatched,
          department_id, task_group, urgency_sublevel, parent_task_id, tree_level,
          source_type, incoming_number, doc_symbol, doc_summary, directive_note, meeting_source,
          deadline_type, recurrence_rule, deadline_note, progress_percent, milestone_stage
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MOI_GIAO', ?, ?, ?, ?, 1, ?, ?, ?, NULL, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'Mới giao')`
      )
      .run(
        taskId,
        taskCode,
        src.title,
        src.description || '',
        user.id,
        src.current_assignee_id,
        user.id,
        src.report_approver_id || user.id,
        normalizePriority(src.priority),
        nextDueDate,
        nextWeek,
        nextYear,
        src.assigned_assignees || '[]',
        src.department_id || 'dept_hc_tc',
        src.task_group || 'TRONG_TAM',
        src.urgency_sublevel || 'UU_TIEN_CAP_BACH',
        src.source_type || 'KE_HOACH',
        src.incoming_number || '',
        src.doc_symbol || '',
        src.doc_summary || '',
        src.directive_note || '',
        src.meeting_source || '',
        src.deadline_type || 'CO_DINH',
        src.recurrence_rule || '',
        src.deadline_note || ''
      );

    await logTaskProgress({
      taskId,
      actorId: user.id,
      actorName: user.full_name,
      oldStatus: '',
      newStatus: 'MOI_GIAO',
      progressPercent: 0,
      milestoneStage: 'Mới giao',
      note: `Nhân bản từ [${src.task_code}]`
    });

    return res.json({ success: true, id: taskId, task_code: taskCode, message: `Đã nhân bản thành ${taskCode}` });
  } catch (error) {
    console.error('Lỗi cloneWorkflowTask:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function batchCreateWorkflowTasks(req, res) {
  try {
    const user = req.user;
    const {
      tasks: rowItems,
      titles,
      department_id,
      task_group,
      priority,
      current_assignee_id,
      report_approver_id,
      due_date,
      assigned_week,
      assigned_year
    } = req.body || {};

    const normalizedRows = Array.isArray(rowItems) && rowItems.length > 0
      ? rowItems
          .map((item) => ({
            title: String(item?.title || '').trim(),
            description: String(item?.description || '').trim(),
            department_id: item?.department_id || department_id || user.department_id || 'dept_hc_tc',
            task_group: item?.task_group || task_group || 'TRONG_TAM',
            priority: normalizePriority(item?.priority || priority || 'TRONG_TAM'),
            current_assignee_id: item?.current_assignee_id || current_assignee_id,
            report_approver_id: item?.report_approver_id || report_approver_id || user.id,
            due_date: item?.due_date || due_date || null,
            assigned_week: item?.assigned_week ? Number(item.assigned_week) : (assigned_week ? Number(assigned_week) : null),
            assigned_year: item?.assigned_year ? Number(item.assigned_year) : (assigned_year ? Number(assigned_year) : null)
          }))
          .filter((r) => r.title)
      : (Array.isArray(titles) ? titles : [])
          .map((t) => String(t || '').trim())
          .filter(Boolean)
          .map((t) => ({
            title: t,
            description: '',
            department_id: department_id || user.department_id || 'dept_hc_tc',
            task_group: task_group || 'TRONG_TAM',
            priority: normalizePriority(priority || 'TRONG_TAM'),
            current_assignee_id,
            report_approver_id: report_approver_id || user.id,
            due_date: due_date || null,
            assigned_week: assigned_week ? Number(assigned_week) : null,
            assigned_year: assigned_year ? Number(assigned_year) : null
          }));

    if (normalizedRows.length === 0) {
      return res.status(400).json({ success: false, error: 'Vui lòng nhập ít nhất 1 đầu việc.' });
    }
    if (normalizedRows.some((r) => !r.current_assignee_id)) {
      return res.status(400).json({ success: false, error: 'Mỗi nhiệm vụ bắt buộc có Cá nhân Chủ trì.' });
    }

    for (const r of normalizedRows) {
      const permCheck = await validateAssignmentPermission({
        actor: user,
        assigneeId: r.current_assignee_id,
        approverId: r.report_approver_id || null,
        targetDeptId: r.department_id
      });
      if (!permCheck.ok) {
        return res.status(permCheck.status || 403).json({ success: false, error: permCheck.error });
      }
    }

    const createdCodes = [];
    for (let i = 0; i < normalizedRows.length; i++) {
      const r = normalizedRows[i];
      const isoDefault = getIsoWeekAndYear(r.due_date ? new Date(String(r.due_date).slice(0, 10) + 'T00:00:00') : new Date());
      const safeWeek = r.assigned_week || isoDefault.week;
      const safeYear = r.assigned_year || isoDefault.year;
      const taskId = `task_wf_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`;
      const taskCode = await generateUniqueTaskCode(safeYear, i);
      await db
        .prepare(
          `INSERT INTO standalone_tasks (
            id, task_code, title, description, created_by, current_assignee_id, current_assigner_id, report_approver_id,
            priority, status, due_date, assigned_week, assigned_year, assigned_assignees, is_dispatched,
            department_id, task_group, urgency_sublevel, tree_level, source_type, deadline_type, progress_percent, milestone_stage
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MOI_GIAO', ?, ?, ?, '[]', 1, ?, ?, 'UU_TIEN_CAP_BACH', 1, 'KE_HOACH', 'CO_DINH', 0, 'Mới giao')`
        )
        .run(
          taskId,
          taskCode,
          r.title,
          r.description,
          user.id,
          r.current_assignee_id,
          user.id,
          r.report_approver_id,
          r.priority,
          r.due_date,
          safeWeek,
          safeYear,
          r.department_id,
          r.task_group
        );
      createdCodes.push(taskCode);
    }

    return res.json({
      success: true,
      count: createdCodes.length,
      task_codes: createdCodes,
      message: `Đã tạo nhanh ${createdCodes.length} nhiệm vụ!`
    });
  } catch (error) {
    console.error('Lỗi batchCreateWorkflowTasks:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function syncTaskToWeeklyReport(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;
    const { table_type = 1, week_number, year } = req.body || {};
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    const iso = getIsoWeekAndYear(new Date());
    const targetWeek = Number(week_number || task.assigned_week || iso.week);
    const targetYear = Number(year || task.assigned_year || iso.year);
    const targetTable = Number(table_type) === 2 ? 2 : 1;

    let report = await db
      .prepare(`SELECT id FROM reports WHERE account_id = ? AND report_type = 'SINGLE' AND week_number = ? AND year = ?`)
      .get(user.id, targetWeek, targetYear);

    if (!report) {
      const repId = `rep_${user.id}_${targetYear}_w${targetWeek}_${Date.now()}`;
      await db
        .prepare(
          `INSERT INTO reports (id, department_id, account_id, week_number, year, status, report_type, last_edited_by)
           VALUES (?, ?, ?, ?, ?, 'DRAFT', 'SINGLE', ?)`
        )
        .run(repId, user.department_id || task.department_id || 'dept_hc_tc', user.id, targetWeek, targetYear, user.full_name || user.username);
      report = { id: repId };
    }

    const existing = await db
      .prepare(`SELECT id FROM tasks WHERE report_id = ? AND table_type = ? AND noi_dung = ?`)
      .get(report.id, targetTable, task.title);

    if (existing) {
      return res.json({
        success: true,
        already_exists: true,
        message: `Nhiệm vụ đã có trong Bảng ${targetTable === 1 ? 'I' : 'II'} Báo cáo Tuần ${targetWeek}/${targetYear}.`
      });
    }

    const countRow = await db
      .prepare(`SELECT COUNT(*) as c FROM tasks WHERE report_id = ? AND table_type = ?`)
      .get(report.id, targetTable);
    const nextIndex = Number(countRow?.c || 0);
    const category = task.source_type === 'DOT_XUAT' ? 'Đột xuất' : 'Thường xuyên';
    const progressText =
      task.status === 'HOAN_THANH'
        ? 'Hoàn thành'
        : Number(task.progress_percent || 0) > 0
          ? `Đang thực hiện (${task.progress_percent}%)`
          : 'Đang thực hiện';

    await db
      .prepare(
        `INSERT INTO tasks (id, report_id, table_type, category, noi_dung, thoi_gian, trien_khai, tien_do, san_pham, order_index)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `tsk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        report.id,
        targetTable,
        category,
        task.title,
        task.due_date || task.deadline_note || `Tuần ${targetWeek}`,
        task.description || task.milestone_stage || 'Triển khai theo kế hoạch',
        progressText,
        task.output_doc_number ? `VB ${task.output_doc_number}` : '',
        nextIndex
      );

    return res.json({
      success: true,
      week_number: targetWeek,
      year: targetYear,
      table_type: targetTable,
      message: `Đã đưa vào Bảng ${targetTable === 1 ? 'I' : 'II'} Báo cáo Tuần ${targetWeek}/${targetYear}!`
    });
  } catch (error) {
    console.error('Lỗi syncTaskToWeeklyReport:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Lấy danh sách thông báo của một thành viên (phục vụ màn hình Theo dõi theo Tổ)
 * Phân quyền: ADMIN/LANH_DAO xem toàn bộ, PHU_TRACH xem cùng bộ phận, CHUYEN_VIEN chỉ xem của chính mình.
 */
export async function getMemberNotifications(req, res) {
  try {
    const user = req.user;
    const { accountId } = req.params;
    const tier = getUserTier(user);

    const targetAcc = await db.prepare('SELECT id, full_name, department_id FROM accounts WHERE id = ?').get(accountId);
    if (!targetAcc) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản' });
    }

    const isSelf = user.id === accountId;
    const isAdminOrLeader = tier === 'LANH_DAO' || String(user.role || '').toUpperCase() === 'ADMIN';
    const isSameDeptHead = tier === 'PHU_TRACH' && user.department_id === targetAcc.department_id;

    if (!isSelf && !isAdminOrLeader && !isSameDeptHead) {
      return res.status(403).json({
        success: false,
        error: 'Bạn chỉ có quyền xem thông báo của chính mình hoặc thành viên thuộc bộ phận phụ trách.'
      });
    }

    const rows = await db
      .prepare(
        `SELECT n.*, a.full_name as sender_name
         FROM notifications n
         LEFT JOIN accounts a ON n.sender_account_id = a.id
         WHERE n.recipient_account_id = ?
         ORDER BY n.created_at DESC
         LIMIT 50`
      )
      .all(accountId);

    return res.json({ success: true, notifications: rows });
  } catch (error) {
    console.error('Lỗi getMemberNotifications:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Xem trước nội dung file .docx đã upload (chỉ đọc an toàn trong uploads/)
 */
export async function previewDocxFile(req, res) {
  try {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      return res.status(400).json({ success: false, error: 'Thiếu đường dẫn tệp' });
    }

    // Chỉ cho phép đọc tệp nằm trong /uploads/<filename> để chống path traversal
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    const fileName = path.basename(rawUrl.split('?')[0]);
    const targetPath = path.resolve(uploadsDir, fileName);

    if (!targetPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tệp minh chứng trên máy chủ' });
    }

    const buf = fs.readFileSync(targetPath);
    const zip = new PizZip(buf);
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) {
      return res.status(400).json({ success: false, error: 'Tệp Word không hợp lệ hoặc không đọc được nội dung' });
    }

    const xml = docEntry.asText();
    const decodeXml = (s) =>
      s
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");

    // Trích xuất từng đoạn văn bản theo thẻ <w:p>
    const paragraphs = [];
    for (const pm of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
      const texts = [];
      for (const tm of pm[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
        texts.push(decodeXml(tm[1]));
      }
      const line = texts.join('').trim();
      if (line) paragraphs.push(line);
    }

    return res.json({ success: true, paragraphs });
  } catch (error) {
    console.error('Lỗi previewDocxFile:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
