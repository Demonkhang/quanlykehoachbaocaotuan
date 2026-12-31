import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import multer from 'multer';

// Controllers & Middleware
import * as reportController from './controllers/reportController.js';
import * as standaloneTaskController from './controllers/standaloneTaskController.js';
import * as taskWorkflowController from './controllers/taskWorkflowController.js';
import * as enterpriseController from './controllers/enterpriseController.js';
import * as aiController from './controllers/aiController.js';
import {
  securityHeaders,
  requireAuth,
  requireRole,
  createRateLimiter,
  validateUploadFile
} from './middleware/auth.js';

const app = express();

app.use(securityHeaders);

// CORS hardening: tôn trọng ALLOWED_ORIGINS nếu được cấu hình, hỗ trợ credentials
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin không được phép truy cập API'));
    },
    credentials: true
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploads serving với headers chống Stored XSS
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
  } catch (e) {}
}
app.use(
  '/uploads',
  express.static(uploadsDir, {
    setHeaders(res, filePath) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const ext = path.extname(filePath).toLowerCase();
      const inlineSafe = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf'];
      if (!inlineSafe.includes(ext)) {
        res.setHeader('Content-Disposition', 'attachment');
      }
    }
  })
);

// Multer memory storage với allowlist định dạng an toàn (tối đa 15MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const check = validateUploadFile(file);
    if (!check.ok) {
      return cb(new Error(check.error));
    }
    return cb(null, true);
  }
});

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: 'login',
  message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ 15 phút trước khi thử lại.'
});

const signLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'sign',
  message: 'Bạn đã nhập PIN ký số quá nhiều lần. Vui lòng thử lại sau 15 phút.'
});

const aiLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 25,
  keyPrefix: 'ai',
  message: 'Bạn đang gửi quá nhiều yêu cầu Trợ lý AI. Vui lòng đợi ít phút.'
});

/* ==========================================================================
   PUBLIC ENDPOINTS (Health, Auth Login/Logout, Scheduled Cron)
   ========================================================================== */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Fullstack Weekly Report System',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/auth/login', loginLimiter, reportController.login);
app.post('/api/auth/logout', reportController.logout);
app.get('/api/auth/me', requireAuth, reportController.getCurrentSession);

// Cron endpoint hỗ trợ Vercel Cron (CRON_SECRET) hoặc kích hoạt bởi ADMIN
app.get('/api/cron/reminders', (req, res, next) => {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.authorization === `Bearer ${cronSecret}`) {
    return enterpriseController.runReminderJob(req, res);
  }
  return requireAuth(req, res, () => requireRole('ADMIN')(req, res, () => enterpriseController.runReminderJob(req, res)));
});
app.post('/api/cron/reminders', requireAuth, requireRole('ADMIN'), enterpriseController.runReminderJob);

/* ==========================================================================
   AUTHENTICATED ENDPOINTS (Yêu cầu JWT / Session hợp lệ)
   ========================================================================== */

// File Upload Endpoint
app.post('/api/upload-evidence', requireAuth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
    return next();
  });
}, reportController.uploadEvidence);

// Directory & Departments (An toàn cho mọi người dùng đã đăng nhập)
app.get('/api/departments', requireAuth, reportController.getDepartments);
app.get('/api/directory/accounts', requireAuth, reportController.getDirectoryAccounts);
app.get('/api/roles', requireAuth, reportController.getRoles);

// User Profile
app.put('/api/user/profile', requireAuth, reportController.updateUserProfile);

// Admin Management (Bắt buộc quyền ADMIN)
app.get('/api/admin/accounts', requireAuth, requireRole('ADMIN'), reportController.getAccounts);
app.post('/api/admin/accounts', requireAuth, requireRole('ADMIN'), reportController.createAccount);
app.post('/api/admin/accounts/bulk-import', requireAuth, requireRole('ADMIN'), reportController.bulkImportAccounts);
app.put('/api/admin/accounts/:id', requireAuth, requireRole('ADMIN'), reportController.updateAccount);
app.post('/api/admin/accounts/:id/toggle-status', requireAuth, requireRole('ADMIN'), reportController.toggleAccountStatus);
app.delete('/api/admin/accounts/:id', requireAuth, requireRole('ADMIN'), reportController.deleteAccount);
app.post('/api/admin/departments', requireAuth, requireRole('ADMIN'), reportController.createDepartment);
app.put('/api/admin/departments/:id', requireAuth, requireRole('ADMIN'), reportController.updateDepartment);
app.delete('/api/admin/departments/:id', requireAuth, requireRole('ADMIN'), reportController.deleteDepartment);
app.get('/api/admin/roles', requireAuth, requireRole('ADMIN'), reportController.getRoles);
app.post('/api/admin/roles', requireAuth, requireRole('ADMIN'), reportController.createRole);
app.put('/api/admin/roles/:id', requireAuth, requireRole('ADMIN'), reportController.updateRole);
app.delete('/api/admin/roles/:id', requireAuth, requireRole('ADMIN'), reportController.deleteRole);
app.delete('/api/admin/tasks/clear-all', requireAuth, requireRole('ADMIN'), reportController.clearAllTasks);
app.get('/api/admin/audit-logs', requireAuth, requireRole('ADMIN'), enterpriseController.getAuditLogs);

// System Settings
app.get('/api/settings', requireAuth, enterpriseController.getSystemSettings);
app.put('/api/settings', requireAuth, requireRole('ADMIN'), enterpriseController.updateSystemSettings);

// Analytics
app.get('/api/analytics/weekly-trend', requireAuth, enterpriseController.getWeeklyAnalytics);

// Recurring Task Templates (DB-backed)
app.get('/api/recurring-templates', requireAuth, enterpriseController.getRecurringTemplates);
app.post('/api/recurring-templates', requireAuth, enterpriseController.createRecurringTemplate);
app.delete('/api/recurring-templates/:id', requireAuth, enterpriseController.deleteRecurringTemplate);

// Standalone Task Pool (Kho Nhiệm Vụ Chung Phân Cấp)
app.get('/api/standalone-tasks', requireAuth, standaloneTaskController.getTasks);
app.get('/api/standalone-tasks/accounts-by-position', requireAuth, standaloneTaskController.getAccountsByPosition);
app.get('/api/standalone-tasks/pending-extensions', requireAuth, standaloneTaskController.getPendingExtensions);
app.post('/api/standalone-tasks', requireAuth, standaloneTaskController.createTask);
app.post('/api/standalone-tasks/assign', requireAuth, standaloneTaskController.assignTask);
app.post('/api/standalone-tasks/stage-assignee', requireAuth, standaloneTaskController.stageAssignee);
app.post('/api/standalone-tasks/unstage-assignee', requireAuth, standaloneTaskController.unstageAssignee);
app.post('/api/standalone-tasks/request-extension', requireAuth, standaloneTaskController.requestExtension);
app.post('/api/standalone-tasks/approve-extension', requireAuth, standaloneTaskController.approveExtension);
app.post('/api/standalone-tasks/dismiss-pool', requireAuth, standaloneTaskController.dismissPoolTask);
app.delete('/api/standalone-tasks/:id', requireAuth, standaloneTaskController.deleteTask);
app.post('/api/standalone-tasks/publish-plan', requireAuth, standaloneTaskController.publishPlan);
app.get('/api/standalone-tasks/synced-directive', requireAuth, standaloneTaskController.getSyncedDirectiveTasks);
app.post('/api/standalone-tasks/batch-import', requireAuth, standaloneTaskController.batchImportTasks);
app.post('/api/standalone-tasks/bulk-stage-assignee', requireAuth, standaloneTaskController.bulkStageAssignee);
app.post('/api/standalone-tasks/bulk-delete', requireAuth, standaloneTaskController.bulkDeleteTasks);
app.post('/api/standalone-tasks/complete', requireAuth, standaloneTaskController.completeTask);
app.post('/api/standalone-tasks/:id/source-doc', requireAuth, standaloneTaskController.attachSourceDoc);

// Unified Task Workflow (4 Bộ phận, 3 Cấp phân quyền, Cây 3 tầng, Cảnh báo đa tầng, Giao ban)
app.get('/api/workflow/tasks', requireAuth, taskWorkflowController.getWorkflowTasks);
app.post('/api/workflow/tasks', requireAuth, taskWorkflowController.createWorkflowTask);
app.post('/api/workflow/tasks/batch', requireAuth, taskWorkflowController.batchCreateWorkflowTasks);
app.put('/api/workflow/tasks/:id', requireAuth, taskWorkflowController.updateWorkflowTask);
app.delete('/api/workflow/tasks/:id', requireAuth, taskWorkflowController.deleteWorkflowTask);
app.post('/api/workflow/tasks/:id/clone', requireAuth, taskWorkflowController.cloneWorkflowTask);
app.post('/api/workflow/tasks/:id/sync-report', requireAuth, taskWorkflowController.syncTaskToWeeklyReport);
app.post('/api/workflow/tasks/:id/progress', requireAuth, taskWorkflowController.updateTaskProgress);
app.post('/api/workflow/tasks/:id/submit-approval', requireAuth, taskWorkflowController.submitTaskForApproval);
app.post('/api/workflow/tasks/:id/pre-approve', requireAuth, taskWorkflowController.preApproveTask);
app.post('/api/workflow/tasks/:id/review', requireAuth, taskWorkflowController.reviewTaskOutput);
app.post('/api/workflow/tasks/:id/reassign', requireAuth, taskWorkflowController.reassignWorkflowTask);
app.get('/api/workflow/dashboard', requireAuth, taskWorkflowController.getLeadershipDashboard);
app.post('/api/workflow/snapshot', requireAuth, taskWorkflowController.createWeeklySnapshot);
app.get('/api/workflow/snapshots', requireAuth, taskWorkflowController.getWeeklySnapshots);
app.post('/api/workflow/scan-reminders', requireAuth, taskWorkflowController.scanRemindersAndRecurring);
app.get('/api/workflow/members/:accountId/notifications', requireAuth, taskWorkflowController.getMemberNotifications);
app.get('/api/workflow/preview-docx', requireAuth, taskWorkflowController.previewDocxFile);

// Reports & History & Carry-Over Core
app.get('/api/reports/history', requireAuth, reportController.getReportHistory);
app.get('/api/reports/detail', requireAuth, reportController.getReportDetail);
app.get('/api/reports/candidate-tasks', requireAuth, reportController.getCandidateTasks);
app.post('/api/reports/save', requireAuth, reportController.saveReport);
app.post('/api/reports/carry-over', requireAuth, reportController.carryOverNextWeek);

// Report Comments
app.get('/api/reports/comments', requireAuth, enterpriseController.getReportComments);
app.post('/api/reports/comments', requireAuth, enterpriseController.addReportComment);
app.delete('/api/reports/comments/:id', requireAuth, enterpriseController.deleteReportComment);

// Consolidated Office Reports (Nghị định 30)
app.get('/api/reports/consolidated/detail', requireAuth, reportController.getConsolidatedReportDetail);
app.post('/api/reports/consolidated/save', requireAuth, reportController.saveConsolidatedReport);
app.post('/api/generate-word-consolidated', requireAuth, reportController.generateConsolidatedWord);

// Monthly Office Reports (Báo Cáo Tháng - Độc lập 100%)
app.get('/api/reports/monthly/detail', requireAuth, reportController.getMonthlyReportDetail);
app.get('/api/reports/monthly/history', requireAuth, reportController.getMonthlyReportHistory);
app.post('/api/reports/monthly/save', requireAuth, reportController.saveMonthlyReport);
app.post('/api/reports/monthly/auto-aggregate', requireAuth, reportController.autoAggregateMonthlyReport);
app.post('/api/generate-word-monthly', requireAuth, reportController.generateMonthlyWord);

// Report Sharing & Permissions
app.post('/api/reports/share', requireAuth, reportController.shareReport);
app.get('/api/reports/shares', requireAuth, reportController.getReportShares);
app.delete('/api/reports/shares/:id', requireAuth, reportController.revokeReportShare);

// Notifications System & External Channels
app.get('/api/notifications', requireAuth, reportController.getNotifications);
app.post('/api/notifications/mark-read', requireAuth, reportController.markNotificationRead);
app.post('/api/notifications/send-external', requireAuth, enterpriseController.sendExternalNotification);

// Digital Signature & Approval Workflow
app.post('/api/user/signature-pin', requireAuth, reportController.updateSignatureAndPin);
app.post('/api/reports/submit-approval', requireAuth, reportController.submitReportForApproval);
app.get('/api/reports/pending-approval', requireAuth, reportController.getPendingReports);
app.post('/api/reports/sign', requireAuth, signLimiter, reportController.signReportWithPin);
app.post('/api/reports/reject', requireAuth, reportController.rejectReport);
app.post('/api/reports/reopen', requireAuth, requireRole('ADMIN'), reportController.reopenReport);
app.get('/api/reports/signatures', requireAuth, reportController.getReportSignatures);
app.post('/api/reports/finalize', requireAuth, reportController.finalizeReport);

// Sync & Export Endpoints
app.get('/api/sync', requireAuth, reportController.syncData);
app.post('/api/sync', requireAuth, reportController.syncData);
app.post('/api/generate-word', requireAuth, reportController.generateWord);
app.post('/api/generate-pdf', requireAuth, reportController.generatePdf);

export default app;
