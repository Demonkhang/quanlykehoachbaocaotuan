import { db } from '../db.js';
import { logAudit } from '../services/auditService.js';

/* ==========================================================================
   1. THƯ VIỆN NHIỆM VỤ LẶP LẠI (DB-BACKED RECURRING TEMPLATES)
   ========================================================================== */

export async function getRecurringTemplates(req, res) {
  try {
    const userId = req.user.id;
    const deptId = req.user.department_id || 'dept_vp';
    const rows = await db.prepare(`
      SELECT * FROM recurring_task_templates
      WHERE is_active = 1 AND (account_id = ? OR (scope = 'DEPARTMENT' AND department_id = ?))
      ORDER BY created_at DESC
    `).all(userId, deptId);
    return res.json({ success: true, templates: rows });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function createRecurringTemplate(req, res) {
  try {
    const { noi_dung, category, thoi_gian, trien_khai, san_pham, team_code, table_type, scope } = req.body;
    if (!noi_dung || !String(noi_dung).trim()) {
      return res.status(400).json({ success: false, error: 'Vui lòng nhập nội dung nhiệm vụ mẫu' });
    }
    const id = `rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const safeScope = scope === 'DEPARTMENT' && (req.user.role === 'ADMIN' || req.user.role === 'LEADER') ? 'DEPARTMENT' : 'PERSONAL';

    await db.prepare(`
      INSERT INTO recurring_task_templates (
        id, account_id, department_id, scope, table_type, category, noi_dung, thoi_gian, trien_khai, san_pham, team_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user.id,
      req.user.department_id || 'dept_vp',
      safeScope,
      Number(table_type || 1),
      category || 'Thường xuyên',
      String(noi_dung).trim(),
      thoi_gian || 'Thường xuyên',
      trien_khai || '',
      san_pham || '',
      team_code || ''
    );

    const created = await db.prepare('SELECT * FROM recurring_task_templates WHERE id = ?').get(id);
    return res.json({ success: true, template: created, message: 'Đã lưu vào Thư viện nhiệm vụ lặp lại!' });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function deleteRecurringTemplate(req, res) {
  try {
    const { id } = req.params;
    const row = await db.prepare('SELECT * FROM recurring_task_templates WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ success: false, error: 'Không tìm thấy nhiệm vụ mẫu' });
    if (row.account_id !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: 'Không có quyền xóa nhiệm vụ mẫu này' });
    }
    await db.prepare('DELETE FROM recurring_task_templates WHERE id = ?').run(id);
    return res.json({ success: true, message: 'Đã xóa khỏi thư viện nhiệm vụ lặp lại' });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   2. BÌNH LUẬN & TRAO ĐỔI TRÊN BÁO CÁO / NHIỆM VỤ
   ========================================================================== */

export async function getReportComments(req, res) {
  try {
    const { report_id } = req.query;
    if (!report_id) return res.status(400).json({ success: false, error: 'Thiếu report_id' });

    const comments = await db.prepare(`
      SELECT * FROM report_comments
      WHERE report_id = ?
      ORDER BY created_at ASC
    `).all(report_id);
    return res.json({ success: true, comments });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function addReportComment(req, res) {
  try {
    const { report_id, task_id, content } = req.body;
    if (!report_id || !content || !String(content).trim()) {
      return res.status(400).json({ success: false, error: 'Vui lòng nhập nội dung ghi chú/bình luận' });
    }
    const id = `cmt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    await db.prepare(`
      INSERT INTO report_comments (id, report_id, task_id, author_account_id, author_name, content)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, report_id, task_id || '', req.user.id, req.user.full_name, String(content).trim());

    const comment = await db.prepare('SELECT * FROM report_comments WHERE id = ?').get(id);
    return res.json({ success: true, comment });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function deleteReportComment(req, res) {
  try {
    const { id } = req.params;
    const row = await db.prepare('SELECT * FROM report_comments WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ success: false, error: 'Không tìm thấy bình luận' });
    if (row.author_account_id !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: 'Không có quyền xóa bình luận này' });
    }
    await db.prepare('DELETE FROM report_comments WHERE id = ?').run(id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   3. CẤU HÌNH HỆ THỐNG (ĐƠN VỊ, NGƯỜI KÝ, LỊCH NHẮC, WEBHOOK ZALO)
   ========================================================================== */

export async function getSystemSettings(req, res) {
  try {
    const rows = await db.prepare('SELECT key, value, updated_at FROM system_settings').all();
    const settings = {};
    for (const r of rows) {
      settings[r.key] = r.value;
    }
    return res.json({ success: true, settings });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function updateSystemSettings(req, res) {
  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ success: false, error: 'Dữ liệu cấu hình không hợp lệ' });
    }

    const statements = Object.entries(settings).map(([key, value]) => ({
      sql: `
        INSERT INTO system_settings (key, value, updated_by, updated_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_by = excluded.updated_by,
          updated_at = CURRENT_TIMESTAMP
      `,
      params: [String(key), String(value ?? ''), req.user.id]
    }));

    if (statements.length > 0) {
      await db.batch(statements);
    }

    await logAudit({ req, action: 'ADMIN_UPDATE_SETTINGS', entityType: 'system_settings', details: { keys: Object.keys(settings) } });
    return res.json({ success: true, message: 'Đã lưu cấu hình hệ thống thành công!' });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   4. NHẬT KÝ KIỂM TOÁN (AUDIT LOGS - CHỈ ADMIN)
   ========================================================================== */

export async function getAuditLogs(req, res) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit || '100', 10), 1), 500);
    const action = req.query.action ? String(req.query.action).trim() : '';

    let logs;
    if (action) {
      logs = await db.prepare(`
        SELECT * FROM audit_logs WHERE action = ? ORDER BY created_at DESC LIMIT ?
      `).all(action, limit);
    } else {
      logs = await db.prepare(`
        SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?
      `).all(limit);
    }

    return res.json({ success: true, logs });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   5. THỐNG KÊ XU HƯỚNG 8 TUẦN & SLA ĐƠN VỊ (ANALYTICS)
   ========================================================================== */

export async function getWeeklyAnalytics(req, res) {
  try {
    const isManager = req.user.role === 'ADMIN' || req.user.role === 'LEADER';
    let rows;
    if (isManager) {
      rows = await db.prepare(`
        SELECT
          r.year,
          r.week_number,
          COUNT(DISTINCT r.id) as report_count,
          SUM(CASE WHEN t.table_type = 1 THEN 1 ELSE 0 END) as total_tasks,
          SUM(CASE WHEN t.table_type = 1 AND (t.tien_do = 'Hoàn thành' OR t.tien_do LIKE 'Hoàn thành%') THEN 1 ELSE 0 END) as done_tasks,
          SUM(CASE WHEN t.table_type = 1 AND t.tien_do LIKE '%trễ%' THEN 1 ELSE 0 END) as late_tasks
        FROM reports r
        LEFT JOIN tasks t ON t.report_id = r.id
        GROUP BY r.year, r.week_number
        ORDER BY r.year DESC, r.week_number DESC
        LIMIT 8
      `).all();
    } else {
      rows = await db.prepare(`
        SELECT
          r.year,
          r.week_number,
          COUNT(DISTINCT r.id) as report_count,
          SUM(CASE WHEN t.table_type = 1 THEN 1 ELSE 0 END) as total_tasks,
          SUM(CASE WHEN t.table_type = 1 AND (t.tien_do = 'Hoàn thành' OR t.tien_do LIKE 'Hoàn thành%') THEN 1 ELSE 0 END) as done_tasks,
          SUM(CASE WHEN t.table_type = 1 AND t.tien_do LIKE '%trễ%' THEN 1 ELSE 0 END) as late_tasks
        FROM reports r
        LEFT JOIN tasks t ON t.report_id = r.id
        WHERE r.account_id = ?
        GROUP BY r.year, r.week_number
        ORDER BY r.year DESC, r.week_number DESC
        LIMIT 8
      `).all(req.user.id);
    }

    const trend = rows.reverse().map((r) => {
      const total = Number(r.total_tasks || 0);
      const done = Number(r.done_tasks || 0);
      return {
        label: `T${r.week_number}`,
        week: Number(r.week_number),
        year: Number(r.year),
        reportCount: Number(r.report_count || 0),
        total,
        done,
        late: Number(r.late_tasks || 0),
        completionRate: total > 0 ? Math.round((done / total) * 100) : 0
      };
    });

    // Thống kê quá hạn từ standalone_tasks
    const today = new Date().toISOString().slice(0, 10);
    const overdueRow = await db.prepare(`
      SELECT COUNT(*) as c FROM standalone_tasks
      WHERE due_date IS NOT NULL AND due_date != '' AND due_date < ?
        AND COALESCE(status, 'KHO_VIEC') NOT IN ('HOAN_THANH', 'HUY_BO')
    `).get(today);

    return res.json({
      success: true,
      trend,
      overdue_standalone_count: Number(overdueRow?.c || 0)
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

/* ==========================================================================
   6. NHẮC HẠN TỰ ĐỘNG (CRON) & GỬI THÔNG BÁO NGOÀI (ZALO / WEBHOOK)
   ========================================================================== */

export async function runReminderJob(req, res) {
  try {
    // Cho phép gọi từ Vercel Cron (CRON_SECRET) hoặc ADMIN
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.authorization || '';
    const isCronAuthorized = cronSecret && authHeader === `Bearer ${cronSecret}`;
    const isAdmin = req.user?.role === 'ADMIN';

    if (!isCronAuthorized && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Không có quyền kích hoạt tác vụ nhắc hạn tự động' });
    }

    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    // 1. Quét nhiệm vụ sắp đến hạn / quá hạn
    const urgentTasks = await db.prepare(`
      SELECT id, task_code, title, current_assignee_id, due_date
      FROM standalone_tasks
      WHERE due_date IS NOT NULL AND due_date != ''
        AND due_date <= ?
        AND COALESCE(status, 'KHO_VIEC') NOT IN ('HOAN_THANH', 'HUY_BO')
        AND current_assignee_id IS NOT NULL
    `).all(tomorrow);

    let sentCount = 0;
    for (const t of urgentTasks) {
      const isOverdue = t.due_date < todayStr;
      const title = isOverdue
        ? `⚠️ Nhiệm vụ [${t.task_code}] đã quá hạn`
        : `⏰ Nhiệm vụ [${t.task_code}] sắp đến hạn`;
      const message = isOverdue
        ? `Nhiệm vụ "${t.title}" đã quá hạn xử lý (${t.due_date}). Vui lòng cập nhật tiến độ hoặc đề xuất gia hạn.`
        : `Nhiệm vụ "${t.title}" sẽ đến hạn vào ngày ${t.due_date}.`;

      await db.prepare(`
        INSERT INTO notifications (id, recipient_account_id, sender_account_id, type, title, message)
        VALUES (?, ?, 'system', ?, ?, ?)
      `).run(
        `notif_rem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        t.current_assignee_id,
        isOverdue ? 'TASK_OVERDUE' : 'TASK_DUE_SOON',
        title,
        message
      );
      sentCount++;
    }

    await logAudit({ req, action: 'REMINDER_JOB_EXECUTED', entityType: 'notifications', details: { sentCount } });
    return res.json({
      success: true,
      sent_count: sentCount,
      message: `Đã quét và gửi ${sentCount} thông báo nhắc hạn tự động.`
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}

export async function sendExternalNotification(req, res) {
  try {
    const { channel = 'webhook', title, message, report_summary } = req.body;
    const settingRow = await db.prepare("SELECT value FROM system_settings WHERE key = 'webhook_zalo_url'").get();
    const webhookUrl = settingRow?.value?.trim();

    if (!webhookUrl) {
      return res.json({
        success: true,
        delivered: false,
        fallback_text: `${title || 'Báo cáo tuần'}\n${message || ''}\n${report_summary || ''}`.trim(),
        message: 'Chưa cấu hình Webhook Zalo/Teams trong Cài đặt Hệ thống. Đã chuẩn bị nội dung sẵn sàng sao chép để gửi nhanh!'
      });
    }

    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel,
        sender: req.user?.full_name || 'Hệ thống Báo cáo Tuần',
        title: title || 'Thông báo Báo cáo Tuần',
        text: `${title || 'Báo cáo tuần'}\n${message || ''}\n${report_summary || ''}`.trim(),
        timestamp: new Date().toISOString()
      })
    });

    if (!resp.ok) {
      return res.status(502).json({ success: false, error: `Webhook trả về mã lỗi HTTP ${resp.status}` });
    }

    await logAudit({ req, action: 'EXTERNAL_NOTIFICATION_SENT', entityType: 'webhook', details: { channel } });
    return res.json({ success: true, delivered: true, message: 'Đã gửi thông báo qua kênh tích hợp thành công!' });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Lỗi gửi thông báo ngoài: ' + error.message });
  }
}
