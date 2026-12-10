import { db } from '../db.js';

/**
 * Ghi nhật ký kiểm toán (Audit Log) cho các thao tác quan trọng/nhạy cảm.
 * Không làm gián đoạn luồng chính nếu gặp lỗi ghi log.
 */
export async function logAudit({
  req = null,
  actorId = '',
  actorUsername = '',
  action,
  entityType = '',
  entityId = '',
  details = ''
}) {
  try {
    const id = `aud_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const ip =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.ip ||
      req?.socket?.remoteAddress ||
      '';
    const userId = actorId || req?.user?.id || '';
    const username = actorUsername || req?.user?.username || '';
    const detailsStr = typeof details === 'string' ? details : JSON.stringify(details || {});

    await db.prepare(`
      INSERT INTO audit_logs (id, actor_account_id, actor_username, action, entity_type, entity_id, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, username, action, entityType, entityId, detailsStr, ip);
  } catch (err) {
    console.warn('⚠️ [AuditLog] Không thể ghi nhật ký:', err.message);
  }
}
