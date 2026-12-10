import {
  isAiConfigured,
  polishTasksWithAi,
  summarizeReportWithAi,
  extractTasksFromTextWithAi,
  checkDuplicatesWithAi
} from '../services/aiService.js';
import { logAudit } from '../services/auditService.js';

function formatAiError(error) {
  const raw = String(error?.message || error || 'Lỗi không xác định');
  if (raw.includes('aiplatform.googleapis.com') && (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('disabled'))) {
    const projectMatch = raw.match(/project=(\d+)/);
    const projectHint = projectMatch ? ` (Project #${projectMatch[1]})` : '';
    return `Dự án Google Cloud${projectHint} chưa bật Vertex AI API (aiplatform.googleapis.com). Hãy bật Vertex AI API trên Google Cloud Console hoặc dùng API Key từ Google AI Studio (aistudio.google.com/apikey, bắt đầu bằng "AIza...").`;
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('401')) {
    return 'API Key Gemini không hợp lệ hoặc đã bị thu hồi. Vui lòng kiểm tra lại GEMINI_API_KEY trong tệp .env.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota')) {
    return 'API Key Gemini đã chạm giới hạn hạn mức (quota/rate limit). Vui lòng đợi ít phút rồi thử lại.';
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return `Không tìm thấy model "${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}". Hãy kiểm tra lại GEMINI_MODEL trong tệp .env.`;
  }
  // Cắt gọn nếu là JSON dài từ SDK
  return raw.length > 260 ? raw.slice(0, 260) + '...' : raw;
}

export async function getAiStatus(req, res) {
  return res.json({
    success: true,
    configured: isAiConfigured(),
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  });
}

export async function aiPolishTasks(req, res) {
  try {
    const { tasks } = req.body;
    if (!Array.isArray(tasks) || tasks.length === 0) {
      return res.status(400).json({ success: false, error: 'Danh sách nhiệm vụ trống' });
    }
    if (!isAiConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'Tính năng AI chưa được kích hoạt. Quản trị viên cần cấu hình GEMINI_API_KEY trong tệp .env trên máy chủ.'
      });
    }

    const polished = await polishTasksWithAi(tasks.slice(0, 30));
    await logAudit({ req, action: 'AI_POLISH_TASKS', entityType: 'tasks', details: { count: tasks.length } });
    return res.json({ success: true, items: polished });
  } catch (error) {
    console.error('Lỗi aiPolishTasks:', error);
    return res.status(500).json({ success: false, error: formatAiError(error) });
  }
}

export async function aiSummarizeReport(req, res) {
  try {
    if (!isAiConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'Tính năng AI chưa được kích hoạt. Quản trị viên cần cấu hình GEMINI_API_KEY trong tệp .env trên máy chủ.'
      });
    }
    const { mode, metadata, table1, table2 } = req.body;
    const summary = await summarizeReportWithAi({ mode, metadata, table1, table2 });
    await logAudit({ req, action: 'AI_SUMMARIZE_REPORT', entityType: 'report', details: { mode: mode || 'weekly' } });
    return res.json({ success: true, summary });
  } catch (error) {
    console.error('Lỗi aiSummarizeReport:', error);
    return res.status(500).json({ success: false, error: formatAiError(error) });
  }
}

export async function aiExtractTasks(req, res) {
  try {
    const { text } = req.body;
    if (!text || String(text).trim().length < 10) {
      return res.status(400).json({ success: false, error: 'Vui lòng dán nội dung văn bản (ít nhất 10 ký tự) để AI bóc tách' });
    }
    if (!isAiConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'Tính năng AI chưa được kích hoạt. Quản trị viên cần cấu hình GEMINI_API_KEY trong tệp .env trên máy chủ.'
      });
    }

    const tasks = await extractTasksFromTextWithAi(text);
    await logAudit({ req, action: 'AI_EXTRACT_TASKS', entityType: 'tasks', details: { extracted: Array.isArray(tasks) ? tasks.length : 0 } });
    return res.json({ success: true, tasks: Array.isArray(tasks) ? tasks : [] });
  } catch (error) {
    console.error('Lỗi aiExtractTasks:', error);
    return res.status(500).json({ success: false, error: formatAiError(error) });
  }
}

export async function aiCheckDuplicates(req, res) {
  try {
    const { tasks } = req.body;
    if (!Array.isArray(tasks) || tasks.length < 2) {
      return res.status(400).json({ success: false, error: 'Cần ít nhất 2 nhiệm vụ để kiểm tra trùng lặp' });
    }
    if (!isAiConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'Tính năng AI chưa được kích hoạt. Quản trị viên cần cấu hình GEMINI_API_KEY trong tệp .env trên máy chủ.'
      });
    }

    const analysis = await checkDuplicatesWithAi(tasks.slice(0, 50));
    return res.json({ success: true, analysis });
  } catch (error) {
    console.error('Lỗi aiCheckDuplicates:', error);
    return res.status(500).json({ success: false, error: formatAiError(error) });
  }
}
