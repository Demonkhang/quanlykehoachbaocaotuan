import { db } from '../db.js';
import { logAudit } from '../services/auditService.js';
import { isAiConfigured, analyzeIncomingDocWithAi } from '../services/aiService.js';
import fs from 'fs';
import path from 'path';

async function generateUniqueTaskCode(year, offset = 0) {
  const row = await db.prepare('SELECT COUNT(*) as c FROM standalone_tasks').get();
  const base = Number(row?.c || 0) + 1 + offset;
  const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `NV-${year}-${String(base).padStart(3, '0')}-${suffix}`;
}

/**
 * Lấy danh sách nhiệm vụ từ Kho Nhiệm Vụ Chung Độc Lập (đã tối ưu bỏ N+1 query)
 */
export async function getTasks(req, res) {
  try {
    const { account_id } = req.query;

    let query = `
      SELECT t.*, 
             u_creator.full_name as creator_name,
             u_assignee.full_name as assignee_name,
             u_assignee.position_level as assignee_position,
             u_assigner.full_name as assigner_name
      FROM standalone_tasks t
      LEFT JOIN accounts u_creator ON t.created_by = u_creator.id
      LEFT JOIN accounts u_assignee ON t.current_assignee_id = u_assignee.id
      LEFT JOIN accounts u_assigner ON t.current_assigner_id = u_assigner.id
    `;

    const params = [];
    if (account_id) {
      query += ` WHERE (t.current_assignee_id = ? OR t.assigned_assignees LIKE ? OR t.created_by = ? OR t.current_assigner_id = ?)`;
      params.push(account_id, `%"${account_id}"%`, account_id, account_id);
    }

    query += ` ORDER BY t.created_at DESC LIMIT 300`;

    const tasks = await db.prepare(query).all(...params);
    if (tasks.length === 0) {
      return res.json({ success: true, tasks: [] });
    }

    const [allHistory, allExtensions] = await Promise.all([
      db.prepare(`
        SELECT h.*, u_from.full_name as assigner_name, u_to.full_name as assignee_name
        FROM task_assignment_history h
        LEFT JOIN accounts u_from ON h.assigner_id = u_from.id
        LEFT JOIN accounts u_to ON h.assignee_id = u_to.id
        ORDER BY h.assigned_at ASC
      `).all(),
      db.prepare(`
        SELECT e.*, u.full_name as requester_name
        FROM task_extensions e
        LEFT JOIN accounts u ON e.requester_id = u.id
        ORDER BY e.created_at DESC
      `).all()
    ]);

    const historyByTask = new Map();
    for (const h of allHistory) {
      if (!historyByTask.has(h.task_id)) historyByTask.set(h.task_id, []);
      historyByTask.get(h.task_id).push(h);
    }

    const extByTask = new Map();
    for (const e of allExtensions) {
      if (!extByTask.has(e.task_id)) extByTask.set(e.task_id, []);
      extByTask.get(e.task_id).push(e);
    }

    const result = tasks.map((task) => ({
      ...task,
      history: historyByTask.get(task.id) || [],
      extensions: extByTask.get(task.id) || []
    }));

    res.json({ success: true, tasks: result });
  } catch (error) {
    console.error('Lỗi getTasks standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Lấy danh sách nhân sự theo Cấp bậc (Position Level)
 */
export async function getAccountsByPosition(req, res) {
  try {
    const { position_level } = req.query;
    let accounts;
    if (position_level) {
      accounts = await db.prepare(`
        SELECT id, username, full_name, role, position_level, department_id 
        FROM accounts 
        WHERE position_level = ? AND is_active = 1
      `).all(position_level);
    } else {
      accounts = await db.prepare(`
        SELECT id, username, full_name, role, position_level, department_id 
        FROM accounts 
        WHERE is_active = 1
      `).all();
    }
    res.json({ success: true, accounts });
  } catch (error) {
    console.error('Lỗi getAccountsByPosition:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Tạo mới 1 Nhiệm vụ vào Kho Chung
 */
export async function createTask(req, res) {
  try {
    const { title, description, priority, due_date } = req.body;
    const created_by = req.user?.id || req.body.created_by;
    if (!title || !created_by) {
      return res.status(400).json({ success: false, error: 'Thiếu tên nhiệm vụ hoặc người tạo' });
    }

    const taskId = 'task_st_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const taskCode = await generateUniqueTaskCode(new Date().getFullYear());

    const stmt = db.prepare(`
      INSERT INTO standalone_tasks (
        id, task_code, title, description, created_by, priority, status, due_date
      ) VALUES (?, ?, ?, ?, ?, ?, 'KHO_VIEC', ?)
    `);

    await stmt.run(taskId, taskCode, title.trim(), description || '', created_by, priority || 'THUONG', due_date || null);

    res.json({ success: true, task_id: taskId, task_code: taskCode });
  } catch (error) {
    console.error('Lỗi createTask standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Giao việc Phân Cấp (Khi kéo thả card vào Cột Cấp Bậc)
 */
export async function assignTask(req, res) {
  try {
    const { task_id, assigner_id, assignee_id, target_position_level, instruction_note, due_date } = req.body;

    if (!task_id || !assignee_id || !target_position_level) {
      return res.status(400).json({ success: false, error: 'Thông tin giao việc không đầy đủ' });
    }

    // Calculate Week & Year if due_date provided
    let assignedWeek = null;
    let assignedYear = null;
    if (due_date) {
      const d = new Date(due_date);
      if (!isNaN(d.getTime())) {
        assignedYear = d.getFullYear();
        // Compute ISO Week
        const target = new Date(d.valueOf());
        const dayNr = (d.getDay() + 6) % 7;
        target.setDate(target.getDate() - dayNr + 3);
        const firstThursday = target.valueOf();
        target.setMonth(0, 1);
        if (target.getDay() !== 4) {
          target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
        }
        assignedWeek = 1 + Math.round((firstThursday - target.valueOf()) / 604800000);
      }
    }

    // Get old position/assignee if any
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(task_id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    // Update Task
    await db.prepare(`
      UPDATE standalone_tasks 
      SET current_assignee_id = ?,
          current_assigner_id = ?,
          target_position_level = ?,
          status = 'DA_GIAO',
          due_date = COALESCE(?, due_date),
          assigned_week = COALESCE(?, assigned_week),
          assigned_year = COALESCE(?, assigned_year),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(assignee_id, assigner_id, target_position_level, due_date || null, assignedWeek, assignedYear, task_id);

    // Record History
    const historyId = 'hist_' + Date.now();
    await db.prepare(`
      INSERT INTO task_assignment_history (
        id, task_id, assigner_id, assignee_id, from_position_level, to_position_level, instruction_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(historyId, task_id, assigner_id, assignee_id, task.target_position_level || 'KHO_VIEC', target_position_level, instruction_note || '');

    // Send Notification to Assignee
    const notifId = 'notif_' + Date.now();
    const assignerUser = await db.prepare('SELECT full_name FROM accounts WHERE id = ?').get(assigner_id);
    const assignerName = assignerUser ? assignerUser.full_name : 'Cấp trên';
    await db.prepare(`
      INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
      VALUES (?, ?, ?, 'TASK_ASSIGNED', ?, ?)
    `).run(
      notifId,
      assignee_id,
      assigner_id,
      `Bạn nhận được Nhiệm vụ phân cấp mới [${task.task_code}]`,
      `${assignerName} đã giao cho bạn nhiệm vụ: "${task.title}". Hạn xử lý: ${due_date || 'Chưa định'}.`
    );

    res.json({ success: true, message: 'Giao việc thành công' });
  } catch (error) {
    console.error('Lỗi assignTask standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Đề xuất Gia Hạn (Khi kéo thả vào Drop Zone 1: Gia hạn)
 */
export async function requestExtension(req, res) {
  try {
    const { task_id, requester_id, requested_due_date, reason } = req.body;
    if (!task_id || !requester_id || !requested_due_date || !reason) {
      return res.status(400).json({ success: false, error: 'Thiếu thông tin đề xuất gia hạn' });
    }

    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(task_id);
    if (!task) return res.status(404).json({ success: false, error: 'Nhiệm vụ không tồn tại' });

    const extId = 'ext_' + Date.now();
    const approverId = task.current_assigner_id || task.created_by;

    await db.prepare(`
      INSERT INTO task_extensions (id, task_id, requester_id, approver_id, old_due_date, requested_due_date, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(extId, task_id, requester_id, approverId, task.due_date || 'Chưa đặt', requested_due_date, reason);

    // Update Task status
    await db.prepare(`
      UPDATE standalone_tasks 
      SET status = 'DE_XUAT_GIA_HAN', updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).run(task_id);

    // Send Notification to Approver
    const requester = await db.prepare('SELECT full_name FROM accounts WHERE id = ?').get(requester_id);
    await db.prepare(`
      INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
      VALUES (?, ?, ?, 'EXTENSION_REQUESTED', ?, ?)
    `).run(
      'notif_' + Date.now(),
      approverId,
      requester_id,
      `Đề xuất gia hạn nhiệm vụ [${task.task_code}]`,
      `${requester ? requester.full_name : 'Cấp dưới'} xin gia hạn nhiệm vụ "${task.title}" đến ngày ${requested_due_date}. Lý do: ${reason}`
    );

    res.json({ success: true, message: 'Đã gửi đề xuất gia hạn thành công' });
  } catch (error) {
    console.error('Lỗi requestExtension standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Lấy danh sách đề xuất gia hạn đang chờ duyệt (dành cho Lãnh đạo / Admin)
 */
export async function getPendingExtensions(req, res) {
  try {
    const userId = req.user?.id || req.query.account_id;
    const isAdmin = req.user?.role === 'ADMIN';
    let rows;
    if (isAdmin) {
      rows = await db.prepare(`
        SELECT e.*, st.task_code, st.title as task_title, st.due_date as current_due_date,
               u_req.full_name as requester_name, u_app.full_name as approver_name
        FROM task_extensions e
        JOIN standalone_tasks st ON e.task_id = st.id
        LEFT JOIN accounts u_req ON e.requester_id = u_req.id
        LEFT JOIN accounts u_app ON e.approver_id = u_app.id
        WHERE e.status = 'PENDING'
        ORDER BY e.created_at DESC
      `).all();
    } else {
      rows = await db.prepare(`
        SELECT e.*, st.task_code, st.title as task_title, st.due_date as current_due_date,
               u_req.full_name as requester_name, u_app.full_name as approver_name
        FROM task_extensions e
        JOIN standalone_tasks st ON e.task_id = st.id
        LEFT JOIN accounts u_req ON e.requester_id = u_req.id
        LEFT JOIN accounts u_app ON e.approver_id = u_app.id
        WHERE e.status = 'PENDING' AND (e.approver_id = ? OR st.current_assigner_id = ?)
        ORDER BY e.created_at DESC
      `).all(userId, userId);
    }
    return res.json({ success: true, extensions: rows });
  } catch (error) {
    console.error('Lỗi getPendingExtensions:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Duyệt Đề xuất Gia Hạn (Kiểm tra quyền người duyệt + Atomic Batch)
 */
export async function approveExtension(req, res) {
  try {
    const { extension_id, action } = req.body;
    const approver_id = req.user?.id || req.body.approver_id;
    const ext = await db.prepare('SELECT * FROM task_extensions WHERE id = ?').get(extension_id);
    if (!ext) return res.status(404).json({ success: false, error: 'Đề xuất không tồn tại' });

    if (req.user && ext.approver_id !== req.user.id && req.user.role !== 'ADMIN' && req.user.role !== 'LEADER') {
      return res.status(403).json({ success: false, error: 'Bạn không có quyền phê duyệt đề xuất gia hạn này' });
    }

    const statements = [];
    if (action === 'APPROVE') {
      statements.push({ sql: "UPDATE task_extensions SET status = 'APPROVED' WHERE id = ?", params: [extension_id] });
      statements.push({
        sql: "UPDATE standalone_tasks SET due_date = ?, status = 'DANG_THUC_HIEN', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        params: [ext.requested_due_date, ext.task_id]
      });
      statements.push({
        sql: "INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, ?, 'EXTENSION_APPROVED', ?, ?)",
        params: [
          'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          ext.requester_id,
          approver_id,
          'Gia hạn nhiệm vụ đã được phê duyệt',
          `Đề xuất gia hạn nhiệm vụ của bạn đã được chấp thuận. Hạn mới: ${ext.requested_due_date}.`
        ]
      });
    } else {
      statements.push({ sql: "UPDATE task_extensions SET status = 'REJECTED' WHERE id = ?", params: [extension_id] });
      statements.push({
        sql: "UPDATE standalone_tasks SET status = 'DANG_THUC_HIEN', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        params: [ext.task_id]
      });
      statements.push({
        sql: "INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message) VALUES (?, ?, ?, 'EXTENSION_REJECTED', ?, ?)",
        params: [
          'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          ext.requester_id,
          approver_id,
          'Gia hạn nhiệm vụ bị từ chối',
          `Đề xuất gia hạn nhiệm vụ của bạn đã bị từ chối. Hạn cũ vẫn giữ nguyên: ${ext.old_due_date}.`
        ]
      });
    }

    await db.batch(statements);
    await logAudit({ req, action: action === 'APPROVE' ? 'EXTENSION_APPROVED' : 'EXTENSION_REJECTED', entityType: 'task_extension', entityId: extension_id });

    res.json({ success: true, message: action === 'APPROVE' ? 'Đã duyệt gia hạn' : 'Đã từ chối gia hạn' });
  } catch (error) {
    console.error('Lỗi approveExtension:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Báo cáo Hoàn Thành Nhiệm Vụ & Tự động đồng bộ (Đã sửa status 'HOAN_THANH' khớp CHECK constraint)
 */
export async function completeTask(req, res) {
  try {
    const { task_id, completion_proof, proof_file_url } = req.body;
    const account_id = req.user?.id || req.body.account_id;
    if (!task_id) {
      return res.status(400).json({ success: false, error: 'Thiếu mã nhiệm vụ' });
    }

    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(task_id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    await db.prepare(`
      UPDATE standalone_tasks 
      SET status = 'HOAN_THANH',
          completion_proof = ?,
          proof_file_url = COALESCE(NULLIF(?, ''), proof_file_url),
          completed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(completion_proof || '', proof_file_url || '', task_id);

    // Synchronize linked tasks in weekly reports (tasks table)
    try {
      await db.prepare(`
        UPDATE tasks 
        SET tien_do = 'Hoàn thành',
            san_pham = COALESCE(NULLIF(?, ''), san_pham),
            file_minh_chung = COALESCE(NULLIF(?, ''), file_minh_chung)
        WHERE parent_task_id = ? OR id = ? OR (noi_dung = ? AND report_id IN (SELECT id FROM reports WHERE account_id = ?))
      `).run(completion_proof || '', proof_file_url || '', task_id, task_id, task.title, task.current_assignee_id);
    } catch (e) {
      console.warn('Sync tasks error:', e);
    }

    // Send notifications to assigner & assigned assignees
    const completer = await db.prepare('SELECT full_name FROM accounts WHERE id = ?').get(account_id);
    const completerName = completer ? completer.full_name : 'Cán bộ';

    let assignees = [];
    try {
      assignees = JSON.parse(task.assigned_assignees || '[]');
    } catch (e) {
      assignees = [];
    }

    const recipientIds = new Set();
    const assignerId = task.current_assigner_id || task.created_by;
    if (assignerId && assignerId !== account_id) {
      recipientIds.add(assignerId);
    }
    assignees.forEach(a => {
      if (a.account_id && a.account_id !== account_id) {
        recipientIds.add(a.account_id);
      }
    });

    for (const recipientId of recipientIds) {
      const notifId = 'notif_cmp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
      await db.prepare(`
        INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
        VALUES (?, ?, ?, 'TASK_COMPLETED', ?, ?)
      `).run(
        notifId,
        recipientId,
        account_id || 'acc_admin',
        `✅ Nhiệm vụ [${task.task_code}] đã được hoàn thành`,
        `${completerName} đã nộp báo cáo hoàn thành nhiệm vụ: "${task.title}".`
      );
    }

    res.json({ success: true, message: 'Đã hoàn thành nhiệm vụ và đồng bộ tự động tới tất cả các tài khoản liên quan!' });
  } catch (error) {
    console.error('Lỗi completeTask standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}


/**
 * Đồng bộ danh sách Nhiệm vụ Phân cấp dành riêng cho Báo cáo Tuần của Chuyên viên
 */
export async function getSyncedDirectiveTasks(req, res) {
  try {
    const { account_id, week, year } = req.query;
    if (!account_id) {
      return res.status(400).json({ success: false, error: 'Thiếu account_id' });
    }

    // Retrieve active tasks assigned to this account
    let tasks = await db.prepare(`
      SELECT t.*, 
             u_assigner.full_name as assigner_name,
             u_assigner.position_level as assigner_position
      FROM standalone_tasks t
      LEFT JOIN accounts u_assigner ON t.current_assigner_id = u_assigner.id
      WHERE (t.current_assignee_id = ? OR t.assigned_assignees LIKE '%' || ? || '%') 
        AND t.status IN ('DA_GIAO', 'DANG_THUC_HIEN', 'DE_XUAT_GIA_HAN', 'CHO_DUYET_HOAN_THANH', 'HOAN_THANH')
      ORDER BY t.due_date ASC
    `).all(account_id, account_id);

    // Filter by week & year if passed
    if (week && year) {
      const w = parseInt(week, 10);
      const y = parseInt(year, 10);
      tasks = tasks.filter(t => {
        if (!t.assigned_week || !t.assigned_year) return true; // Show unassigned week tasks as candidate
        return t.assigned_week === w && t.assigned_year === y;
      });
    }

    res.json({ success: true, directive_tasks: tasks });
  } catch (error) {
    console.error('Lỗi getSyncedDirectiveTasks:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Xóa hoặc Thu hồi Nhiệm Vụ (Khi kéo thả vào Drop Zone 3: Xóa)
 */
export async function deleteTask(req, res) {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ success: false, error: 'Thiếu ID nhiệm vụ' });

    await db.prepare('DELETE FROM standalone_tasks WHERE id = ?').run(id);
    res.json({ success: true, message: 'Đã xóa / thu hồi nhiệm vụ thành công' });
  } catch (error) {
    console.error('Lỗi deleteTask standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Ban Hành Kế Hoạch Giao Việc (Khi Cấp trên bấm nút Ban Hành Kế Hoạch)
 */
/**
 * Ban Hành Kế Hoạch Giao Việc (Nút Phát Hành Kế Hoạch Giao Việc là trigger DUY NHẤT để giao việc)
 */
export async function publishPlan(req, res) {
  try {
    const { assigner_id } = req.body;
    if (!assigner_id) {
      return res.status(400).json({ success: false, error: 'Thiếu ID người ban hành' });
    }

    // Find all tasks that have staged assignees with is_dispatched = 0 for this assigner (or admin)
    const tasks = await db.prepare(`
      SELECT * FROM standalone_tasks 
      WHERE assigned_assignees IS NOT NULL AND assigned_assignees != '[]'
    `).all();

    const eligibleTasks = tasks.filter(t => {
      try {
        const assignees = JSON.parse(t.assigned_assignees || '[]');
        return assignees.some(a => 
          (a.assigner_id === assigner_id || assigner_id === 'acc_admin') && (!a.is_dispatched || a.is_dispatched === 0)
        );
      } catch (e) {
        return false;
      }
    });

    if (eligibleTasks.length === 0) {
      return res.status(400).json({ success: false, error: 'Chưa có nhiệm vụ nào được chọn giao người nhận mới để ban hành.' });
    }

    const assignerUser = await db.prepare('SELECT full_name FROM accounts WHERE id = ?').get(assigner_id);
    const assignerName = assignerUser ? assignerUser.full_name : 'Lãnh đạo';

    let publishedCount = 0;

    for (const t of eligibleTasks) {
      let assignees = [];
      try {
        assignees = JSON.parse(t.assigned_assignees || '[]');
      } catch (e) {
        assignees = [];
      }

      if (assignees.length === 0) continue;

      let newlyDispatchedAssignees = [];
      for (const item of assignees) {
        if ((item.assigner_id === assigner_id || assigner_id === 'acc_admin') && (!item.is_dispatched || item.is_dispatched === 0)) {
          item.is_dispatched = 1;
          newlyDispatchedAssignees.push(item);
        }
      }

      if (newlyDispatchedAssignees.length === 0) continue;

      // Calculate Week & Year if due_date present
      let assignedWeek = t.assigned_week || null;
      let assignedYear = t.assigned_year || null;
      if (t.due_date) {
        const d = new Date(t.due_date);
        if (!isNaN(d.getTime())) {
          assignedYear = d.getFullYear();
          const target = new Date(d.valueOf());
          const dayNr = (d.getDay() + 6) % 7;
          target.setDate(target.getDate() - dayNr + 3);
          const firstThursday = target.valueOf();
          target.setMonth(0, 1);
          if (target.getDay() !== 4) {
            target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
          }
          assignedWeek = 1 + Math.round((firstThursday - target.valueOf()) / 604800000);
        }
      }

      const primaryAssignee = newlyDispatchedAssignees[0] || assignees[0];
      const targetLevels = Array.from(new Set(assignees.map(a => a.position_level))).join(',');

      // Update Task to DA_GIAO & is_dispatched = 1
      await db.prepare(`
        UPDATE standalone_tasks 
        SET current_assignee_id = ?,
            current_assigner_id = ?,
            target_position_level = ?,
            assigned_assignees = ?,
            status = 'DA_GIAO',
            is_dispatched = 1,
            assigned_week = COALESCE(?, assigned_week),
            assigned_year = COALESCE(?, assigned_year),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(primaryAssignee.account_id, assigner_id, targetLevels, JSON.stringify(assignees), assignedWeek, assignedYear, t.id);

      // Record History & Notifications for newly dispatched assignees
      for (const item of newlyDispatchedAssignees) {
        const historyId = 'hist_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
        await db.prepare(`
          INSERT INTO task_assignment_history (
            id, task_id, assigner_id, assignee_id, from_position_level, to_position_level, instruction_note
          ) VALUES (?, ?, ?, ?, 'KHO_VIEC', ?, ?)
        `).run(historyId, t.id, assigner_id, item.account_id, item.position_level, item.instruction_note || '');

        const notifId = 'notif_pub_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
        await db.prepare(`
          INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
          VALUES (?, ?, ?, 'TASK_ASSIGNED', ?, ?)
        `).run(
          notifId,
          item.account_id,
          assigner_id,
          `🚀 Kế hoạch giao việc [${t.task_code}] chính thức được ban hành`,
          `${assignerName} đã chính thức giao cho bạn nhiệm vụ: "${t.title}". Hạn xử lý: ${t.due_date || 'Chưa định'}.`
        );
      }

      publishedCount++;
    }

    res.json({ 
      success: true, 
      message: `Đã phát hành thành công kế hoạch giao ${publishedCount} nhiệm vụ!`,
      publishedCount 
    });
  } catch (error) {
    console.error('Lỗi publishPlan standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Thêm 1 người nhận vào danh sách tạm ứng (Staging) cho nhiệm vụ chưa chốt
 */
export async function stageAssignee(req, res) {
  try {
    const { task_id, assignee_id, position_level, instruction_note, assigner_id, assigned_date } = req.body;
    if (!task_id || !assignee_id || !position_level) {
      return res.status(400).json({ success: false, error: 'Thiếu thông tin tạm ứng người nhận' });
    }

    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(task_id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    let assignees = [];
    try {
      assignees = JSON.parse(task.assigned_assignees || '[]');
    } catch (e) {
      assignees = [];
    }

    const assigneeAccount = await db.prepare('SELECT id, full_name, position_level FROM accounts WHERE id = ?').get(assignee_id);
    if (!assigneeAccount) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản người nhận' });
    }

    let assignerName = 'Cấp trên';
    if (assigner_id) {
      const assignerAcc = await db.prepare('SELECT full_name FROM accounts WHERE id = ?').get(assigner_id);
      if (assignerAcc) {
        assignerName = assignerAcc.full_name;
      }
    }

    const todayDate = assigned_date || new Date().toISOString().split('T')[0];

    const exists = assignees.some(a => a.account_id === assignee_id);
    if (!exists) {
      assignees.push({
        account_id: assignee_id,
        full_name: assigneeAccount.full_name,
        position_level: position_level || assigneeAccount.position_level,
        instruction_note: instruction_note || '',
        assigner_id: assigner_id || null,
        assigner_name: assignerName,
        assigned_date: todayDate,
        is_primary: assignees.length === 0,
        is_dispatched: 0
      });
    }

    const targetLevels = Array.from(new Set(assignees.map(a => a.position_level))).join(',');

    await db.prepare(`
      UPDATE standalone_tasks 
      SET assigned_assignees = ?, 
          target_position_level = ?, 
          current_assigner_id = COALESCE(?, current_assigner_id),
          is_dispatched = 0,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(JSON.stringify(assignees), targetLevels, assigner_id || null, task_id);

    res.json({ success: true, message: 'Đã tạm chọn người nhận', assignees });
  } catch (error) {
    console.error('Lỗi stageAssignee:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Giao hàng loạt danh sách nhiệm vụ (Bulk Stage Assignee)
 */
export async function bulkStageAssignee(req, res) {
  try {
    const { task_ids, assignee_id, position_level, instruction_note, assigner_id, assigned_date, due_date } = req.body;

    if (!Array.isArray(task_ids) || task_ids.length === 0 || !assignee_id || !position_level) {
      return res.status(400).json({ success: false, error: 'Thông tin giao việc hàng loạt không đầy đủ' });
    }

    const assigneeAccount = await db.prepare('SELECT id, full_name, position_level FROM accounts WHERE id = ?').get(assignee_id);
    if (!assigneeAccount) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản người nhận' });
    }

    let assignerName = 'Cấp trên';
    if (assigner_id) {
      const assignerAcc = await db.prepare('SELECT full_name FROM accounts WHERE id = ?').get(assigner_id);
      if (assignerAcc) {
        assignerName = assignerAcc.full_name;
      }
    }

    const todayDate = assigned_date || new Date().toISOString().split('T')[0];
    let updatedCount = 0;

    db.exec('BEGIN TRANSACTION;');

    try {
      for (const taskId of task_ids) {
        const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(taskId);
        if (!task) continue;

        let assignees = [];
        try {
          assignees = JSON.parse(task.assigned_assignees || '[]');
        } catch (e) {
          assignees = [];
        }

        const exists = assignees.some(a => a.account_id === assignee_id);
        if (!exists) {
          assignees.push({
            account_id: assignee_id,
            full_name: assigneeAccount.full_name,
            position_level: position_level || assigneeAccount.position_level,
            instruction_note: instruction_note || '',
            assigner_id: assigner_id || null,
            assigner_name: assignerName,
            assigned_date: todayDate,
            is_primary: assignees.length === 0,
            is_dispatched: 0
          });
        }

        const targetLevels = Array.from(new Set(assignees.map(a => a.position_level))).join(',');

        await db.prepare(`
          UPDATE standalone_tasks 
          SET assigned_assignees = ?, 
              target_position_level = ?, 
              current_assigner_id = COALESCE(?, current_assigner_id),
              due_date = COALESCE(?, due_date),
              is_dispatched = 0,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(JSON.stringify(assignees), targetLevels, assigner_id || null, due_date || null, taskId);

        updatedCount++;
      }

      db.exec('COMMIT;');
      res.json({ success: true, count: updatedCount, message: `Đã giao thành công ${updatedCount} nhiệm vụ cho ${assigneeAccount.full_name}` });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (error) {
    console.error('Lỗi bulkStageAssignee:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Xóa hàng loạt nhiệm vụ khỏi Kho Chung (Bulk Delete Tasks)
 */
export async function bulkDeleteTasks(req, res) {
  try {
    const { task_ids } = req.body;
    if (!Array.isArray(task_ids) || task_ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Thiếu mảng ID nhiệm vụ cần xóa' });
    }

    db.exec('BEGIN TRANSACTION;');

    try {
      const placeholders = task_ids.map(() => '?').join(',');
      await db.prepare(`DELETE FROM standalone_tasks WHERE id IN (${placeholders})`).run(...task_ids);
      db.exec('COMMIT;');
      res.json({ success: true, count: task_ids.length, message: `Đã xóa thành công ${task_ids.length} nhiệm vụ khỏi Kho Chung` });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (error) {
    console.error('Lỗi bulkDeleteTasks:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}


/**
 * Xóa 1 người nhận khỏi danh sách tạm ứng (Unstaging)
 * Nếu không còn người nhận nào (danh sách = 0), nhiệm vụ tự động quay về Kho Chung
 */
export async function unstageAssignee(req, res) {
  try {
    const { task_id, assignee_id } = req.body;
    if (!task_id || !assignee_id) {
      return res.status(400).json({ success: false, error: 'Thiếu task_id hoặc assignee_id' });
    }

    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(task_id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    let assignees = [];
    try {
      assignees = JSON.parse(task.assigned_assignees || '[]');
    } catch (e) {
      assignees = [];
    }

    assignees = assignees.filter(a => a.account_id !== assignee_id);

    let targetLevels = '';
    let status = task.status;
    let isDispatched = task.is_dispatched;

    if (assignees.length > 0) {
      assignees[0].is_primary = true;
      targetLevels = Array.from(new Set(assignees.map(a => a.position_level))).join(',');
      await db.prepare(`
        UPDATE standalone_tasks 
        SET assigned_assignees = ?, 
            target_position_level = ?,
            current_assignee_id = ?,
            status = ?,
            is_dispatched = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(JSON.stringify(assignees), targetLevels, assignees[0].account_id, status, isDispatched, task_id);
    } else {
      // 0 assignees left -> Return to global task pool & clear current assignee/assigner!
      await db.prepare(`
        UPDATE standalone_tasks 
        SET assigned_assignees = '[]', 
            target_position_level = '',
            current_assignee_id = NULL,
            current_assigner_id = NULL,
            status = 'KHO_VIEC',
            is_dispatched = 0,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(task_id);
    }

    res.json({ success: true, message: 'Đã rút người nhận khỏi nhiệm vụ', assignees });
  } catch (error) {
    console.error('Lỗi unstageAssignee:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Dọn dẹp / Ẩn nhiệm vụ đã được giao hoàn tất khỏi Kho Nhiệm Vụ Chung
 */
export async function dismissPoolTask(req, res) {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ success: false, error: 'Thiếu ID nhiệm vụ' });

    await db.prepare(`UPDATE standalone_tasks SET is_pool_hidden = 1 WHERE id = ?`).run(id);
    res.json({ success: true, message: 'Đã dọn dẹp ẩn nhiệm vụ khỏi kho chung' });
  } catch (error) {
    console.error('Lỗi dismissPoolTask:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Import hàng loạt nhiệm vụ từ Excel Sổ Văn Bản Đến vào Kho Chung (Atomic Batch + Kiểm tra quyền thực tế)
 */
export async function batchImportTasks(req, res) {
  try {
    const { tasks } = req.body;
    const created_by = req.user?.id || req.body.created_by;
    if (!Array.isArray(tasks) || tasks.length === 0 || !created_by) {
      return res.status(400).json({ success: false, error: 'Thiếu danh sách nhiệm vụ hoặc người tạo' });
    }

    const creator = await db.prepare('SELECT id, role, position_level, username, department_id, team_id FROM accounts WHERE id = ?').get(created_by);
    const isAllowed = creator && (creator.position_level === 'VAN_THU' || creator.role === 'VAN_THU' || creator.role === 'ADMIN' || creator.username === 'vanthu' || creator.department_id === 'dept_vt_lt' || creator.team_id === 'dept_vt_lt');
    if (!isAllowed) {
      return res.status(403).json({ success: false, error: 'Chỉ tài khoản có vai trò Văn thư hoặc Quản trị mới có quyền import dữ liệu từ Excel' });
    }

    const currentYear = new Date().getFullYear();
    const countRow = await db.prepare('SELECT COUNT(*) as c FROM standalone_tasks').get();
    let seq = Number(countRow?.c || 0);

    const statements = [];
    let importedCount = 0;

    for (const t of tasks) {
      if (!t.title || !t.title.trim()) continue;
      seq += 1;
      const taskId = 'task_st_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '_' + importedCount;
      const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
      const taskCode = t.task_code || `NV-${currentYear}-${String(seq).padStart(3, '0')}-${suffix}`;

      statements.push({
        sql: `
          INSERT INTO standalone_tasks (
            id, task_code, title, description, created_by, priority, status, due_date, current_assignee_id
          ) VALUES (?, ?, ?, ?, ?, ?, 'KHO_VIEC', ?, ?)
        `,
        params: [
          taskId,
          taskCode,
          t.title.trim(),
          t.description || '',
          created_by,
          t.priority || 'THUONG',
          t.due_date || null,
          t.assignee_id || null
        ]
      });
      importedCount++;
    }

    if (statements.length > 0) {
      await db.batch(statements);
    }

    await logAudit({ req, action: 'BATCH_IMPORT_TASKS', entityType: 'standalone_tasks', details: { count: importedCount } });
    res.json({ success: true, count: importedCount, message: `Đã import thành công ${importedCount} nhiệm vụ vào Kho Chung!` });
  } catch (error) {
    console.error('Lỗi batchImportTasks standalone:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Đính kèm file Công văn đầu vào cho nhiệm vụ trong Kho
 */
export async function attachSourceDoc(req, res) {
  try {
    const { id } = req.params;
    const { source_doc_url, source_doc_name } = req.body || {};

    if (!id || !source_doc_url) {
      return res.status(400).json({ success: false, error: 'Thiếu mã nhiệm vụ hoặc đường dẫn file công văn' });
    }

    const existing = await db.prepare('SELECT id FROM standalone_tasks WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    await db
      .prepare('UPDATE standalone_tasks SET source_doc_url = ?, source_doc_name = ? WHERE id = ?')
      .run(String(source_doc_url).trim(), String(source_doc_name || '').trim(), id);

    const updated = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    await logAudit({
      req,
      action: 'ATTACH_SOURCE_DOC',
      entityType: 'standalone_tasks',
      entityId: id,
      details: { source_doc_name: source_doc_name || source_doc_url }
    });

    return res.json({ success: true, task: updated, message: 'Đã đính kèm file công văn thành công' });
  } catch (error) {
    console.error('Lỗi attachSourceDoc:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Phân tích Công văn đính kèm bằng AI: kiểm tra liên quan MBS & đề xuất 1 trong 6 phòng chuyên môn
 */
export async function analyzeTaskWithAi(req, res) {
  try {
    const { id } = req.params;
    const task = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ' });
    }

    // Bắt buộc phải có file Công văn đính kèm trước khi chạy phân tích AI
    const docUrl = String(task.source_doc_url || '').trim();
    if (!docUrl) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_SOURCE_DOC',
        error: 'Nhiệm vụ chưa có file Công văn đính kèm. Vui lòng tải lên file Công văn (PDF, Ảnh hoặc Word) để AI phân tích.'
      });
    }

    let fileBuffer = null;
    if (docUrl.startsWith('http://') || docUrl.startsWith('https://')) {
      const resp = await fetch(docUrl);
      if (!resp.ok) {
        return res.status(400).json({
          success: false,
          code: 'MISSING_SOURCE_DOC',
          error: 'Không thể tải file Công văn từ liên kết lưu trữ. Vui lòng đính kèm lại file.'
        });
      }
      fileBuffer = Buffer.from(await resp.arrayBuffer());
    } else {
      const uploadsDir = path.resolve(process.cwd(), 'uploads');
      const fileName = path.basename(docUrl.split('?')[0]);
      const targetPath = path.resolve(uploadsDir, fileName);
      if (!targetPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(targetPath)) {
        return res.status(400).json({
          success: false,
          code: 'MISSING_SOURCE_DOC',
          error: 'Không tìm thấy file Công văn trên máy chủ. Vui lòng đính kèm lại file Công văn.'
        });
      }
      fileBuffer = fs.readFileSync(targetPath);
    }

    if (!isAiConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'Tính năng AI chưa được kích hoạt. Quản trị viên cần cấu hình GEMINI_API_KEY trong tệp .env trên máy chủ.'
      });
    }

    const analysis = await analyzeIncomingDocWithAi(
      task,
      fileBuffer,
      task.source_doc_name || docUrl
    );

    const analyzedAt = new Date().toISOString();
    await db
      .prepare(
        `UPDATE standalone_tasks
         SET ai_analysis_json = ?,
             ai_is_mbs_related = ?,
             ai_suggested_dept = ?,
             ai_analyzed_at = ?
         WHERE id = ?`
      )
      .run(
        JSON.stringify(analysis),
        analysis.is_related_to_mbs ? 1 : 0,
        analysis.suggested_department_code || 'NONE',
        analyzedAt,
        id
      );

    const updatedTask = await db.prepare('SELECT * FROM standalone_tasks WHERE id = ?').get(id);
    await logAudit({
      req,
      action: 'AI_ANALYZE_INCOMING_DOC',
      entityType: 'standalone_tasks',
      entityId: id,
      details: {
        is_related_to_mbs: analysis.is_related_to_mbs,
        suggested_department_code: analysis.suggested_department_code,
        confidence_score: analysis.confidence_score
      }
    });

    return res.json({
      success: true,
      analysis,
      task: updatedTask
    });
  } catch (error) {
    console.error('Lỗi analyzeTaskWithAi:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}




