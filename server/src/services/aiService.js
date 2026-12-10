import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

function getResolvedApiKey() {
  if (!process.env.GEMINI_API_KEY) {
    try {
      const envPath = path.resolve(process.cwd(), '.env');
      if (fs.existsSync(envPath)) {
        const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
        if (parsed.GEMINI_API_KEY) process.env.GEMINI_API_KEY = parsed.GEMINI_API_KEY;
        if (parsed.GEMINI_MODEL && !process.env.GEMINI_MODEL) process.env.GEMINI_MODEL = parsed.GEMINI_MODEL;
      }
    } catch {}
  }
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getModelName() {
  getResolvedApiKey();
  return (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
}

export function isAiConfigured() {
  const key = getResolvedApiKey();
  return Boolean(key && !key.includes('your_gemini_api_key'));
}

function getAiClient() {
  const key = getResolvedApiKey();
  if (!key || key.includes('your_gemini_api_key')) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trong tệp .env trên máy chủ.');
  }
  // Tự động hỗ trợ cả Vertex AI Express Mode key (tiền tố "AQ.") và Google AI Studio key (tiền tố "AIza")
  const useVertexExpress =
    key.startsWith('AQ.') || String(process.env.GOOGLE_GENAI_USE_VERTEXAI || '').toLowerCase() === 'true';

  return new GoogleGenAI(useVertexExpress ? { vertexai: true, apiKey: key } : { apiKey: key });
}

function extractJsonBlock(text) {
  const str = String(text || '').trim();
  const fenced = str.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : str;
  return JSON.parse(candidate);
}

/**
 * 1. Chuẩn hóa văn phong hành chính Nghị định 30/2020/NĐ-CP cho danh sách nhiệm vụ
 */
export async function polishTasksWithAi(tasks = []) {
  const ai = getAiClient();
  const simplified = tasks.map((t, idx) => ({
    index: idx,
    id: t.id || String(idx),
    noi_dung: t.noi_dung || '',
    trien_khai: t.trien_khai || '',
    san_pham: t.san_pham || ''
  }));

  const prompt = `Bạn là chuyên viên văn phòng cơ quan hành chính nhà nước Việt Nam, thông thạo Nghị định 30/2020/NĐ-CP.
Hãy biên tập lại nội dung các nhiệm vụ báo cáo tuần sau theo văn phong hành chính chuẩn mực: ngắn gọn, khách quan, động từ chủ động ở đầu câu, giữ nguyên số liệu và ý nghĩa gốc, không bịa thêm dữ kiện.

Trả về DUY NHẤT một JSON array theo định dạng:
[{"id": "...", "noi_dung": "...", "trien_khai": "...", "san_pham": "..."}]

Dữ liệu đầu vào:
${JSON.stringify(simplified, null, 2)}`;

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: prompt
  });

  return extractJsonBlock(response.text);
}

/**
 * 2. Tự động tổng hợp nhận xét, khó khăn vướng mắc & phương hướng (Tuần / Tháng)
 */
export async function summarizeReportWithAi({ mode = 'weekly', metadata = {}, table1 = [], table2 = [] }) {
  const ai = getAiClient();
  const prompt = `Bạn là thư ký tổng hợp báo cáo tại cơ quan nhà nước Việt Nam (văn phong chuẩn Nghị định 30/2020/NĐ-CP).
Dựa vào danh sách kết quả thực hiện (Bảng I) và kế hoạch kỳ tới (Bảng II) bên dưới, hãy viết tổng hợp ngắn gọn, súc tích, thực tế.

Trả về DUY NHẤT JSON object theo cấu trúc:
{
  "danh_gia_chung": "1 đoạn nhận xét tổng quan về kết quả đạt được (2-4 câu)",
  "kho_khan": "Khó khăn, vướng mắc nổi bật (hoặc 'Không có khó khăn, vướng mắc phát sinh.' nếu mọi việc đều hoàn thành tốt)",
  "phuong_huong_trong_tam": ["Trọng tâm 1", "Trọng tâm 2", "Trọng tâm 3"]
}

Thông tin kỳ báo cáo: ${JSON.stringify(metadata)}
Bảng I (Kết quả thực hiện): ${JSON.stringify(table1.slice(0, 40))}
Bảng II (Kế hoạch tiếp theo): ${JSON.stringify(table2.slice(0, 30))}`;

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: prompt
  });

  return extractJsonBlock(response.text);
}

/**
 * 3. Bóc tách nhiệm vụ từ văn bản chỉ đạo / biên bản họp / công văn
 */
export async function extractTasksFromTextWithAi(rawText) {
  const ai = getAiClient();
  const prompt = `Bạn là trợ lý điều hành công việc hành chính. Hãy đọc đoạn văn bản / biên bản họp / công văn chỉ đạo sau và bóc tách thành các đầu việc cụ thể có thể đưa vào Báo cáo tuần.

Trả về DUY NHẤT JSON array theo cấu trúc:
[
  {
    "noi_dung": "Tên nhiệm vụ ngắn gọn, rõ hành động",
    "nhom": "Thường xuyên" hoặc "Đột xuất",
    "thoi_gian": "Hạn hoàn thành (ví dụ dd/MM/yyyy hoặc 'Trong tuần')",
    "trien_khai": "Tóm tắt yêu cầu triển khai nếu có",
    "san_pham": "Sản phẩm/văn bản dự kiến đầu ra",
    "tien_do": "Đang thực hiện"
  }
]

Văn bản đầu vào:
${String(rawText || '').slice(0, 12000)}`;

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: prompt
  });

  return extractJsonBlock(response.text);
}

/**
 * 4. Phát hiện trùng lặp ngữ nghĩa & góp ý chất lượng câu chữ
 */
export async function checkDuplicatesWithAi(tasks = []) {
  const ai = getAiClient();
  const simplified = tasks.map((t, i) => ({
    index: i + 1,
    id: t.id || String(i),
    team_code: t.team_code || '',
    noi_dung: t.noi_dung || '',
    tien_do: t.tien_do || ''
  }));

  const prompt = `Kiểm tra danh sách nhiệm vụ báo cáo tuần sau để phát hiện:
1) Các cặp/nhóm nhiệm vụ bị trùng lặp hoặc gần giống nhau về ý nghĩa.
2) Các nhiệm vụ viết quá chung chung, thiếu kết quả/sản phẩm cụ thể.

Trả về DUY NHẤT JSON object:
{
  "duplicates": [{"task_ids": ["id1", "id2"], "reason": "Lý do trùng", "merged_suggestion": "Đề xuất gộp thành 1 câu"}],
  "quality_warnings": [{"task_id": "id", "suggestion": "Gợi ý làm rõ hơn"}]
}

Danh sách:
${JSON.stringify(simplified, null, 2)}`;

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: prompt
  });

  return extractJsonBlock(response.text);
}
