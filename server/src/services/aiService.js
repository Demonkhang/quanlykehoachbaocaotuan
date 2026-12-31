import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import PizZip from 'pizzip';
import { MBS_DEPARTMENTS, formatMbsDepartmentsForPrompt } from '../constants/mbsDepartments.js';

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

function getMimeTypeFromExt(ext) {
  switch (ext) {
    case '.pdf': return 'application/pdf';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.gif': return 'image/gif';
    default: return '';
  }
}

function extractDocxPlainText(buf) {
  const zip = new PizZip(buf);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) return '';
  const xml = docEntry.asText();
  const paragraphs = xml.split(/<\/w:p>/);
  return paragraphs
    .map((p) => {
      const runs = [];
      for (const m of p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)) {
        runs.push(
          m[1]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
        );
      }
      return runs.join('').trim();
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 18000);
}

/**
 * 5. Phân tích Công văn đính kèm: Kiểm tra mức độ liên quan MBS & đề xuất Phòng chuyên môn thụ lý
 */
export async function analyzeIncomingDocWithAi(task, fileBuffer, fileName = '') {
  const ai = getAiClient();
  const ext = path.extname(String(fileName || '')).toLowerCase();
  const mimeType = getMimeTypeFromExt(ext);

  let extractedText = '';
  const contents = [];

  if (!mimeType) {
    if (ext === '.docx') {
      try {
        extractedText = extractDocxPlainText(fileBuffer);
      } catch (err) {
        extractedText = `(Không thể giải nén nội dung DOCX: ${err.message})`;
      }
    } else if (ext === '.txt' || ext === '.csv') {
      extractedText = fileBuffer.toString('utf8').slice(0, 18000);
    } else {
      extractedText = `(Tệp định dạng ${ext || 'không xác định'}, chỉ phân tích dựa trên thông tin trích yếu kèm theo.)`;
    }
  }

  const prompt = `Bạn là Trợ lý Văn thư - Tổng hợp chuyên nghiệp của Ban Quản lý các Khu liên hợp xử lý chất thải Thành phố Hồ Chí Minh (MBS).
Hãy đọc kỹ nội dung tệp công văn đính kèm (nếu là PDF/Ảnh hãy OCR và đọc toàn bộ nội dung) kết hợp với thông tin trích yếu bên dưới, sau đó đối chiếu với chức năng, nhiệm vụ của 06 phòng chuyên môn thuộc MBS để phân tích và đề xuất hướng xử lý.

=== CHỨC NĂNG, NHIỆM VỤ 06 PHÒNG CHUYÊN MÔN THUỘC MBS ===
${formatMbsDepartmentsForPrompt()}

=== THÔNG TIN NHIỆM VỤ / VĂN BẢN ĐẾN ===
- Mã nhiệm vụ: ${task.task_code || ''}
- Trích yếu / Tiêu đề: ${task.title || ''}
- Mô tả / Metadata Sổ VB đến: ${task.description || ''}
- Độ khẩn hiện tại: ${task.priority || 'THUONG'}
- Hạn xử lý hiện tại: ${task.due_date || 'Chưa đặt'}
- Tên tệp đính kèm: ${fileName || ''}
${extractedText ? `\n=== NỘI DUNG TRÍCH XUẤT TỪ TỆP WORD/VĂN BẢN ===\n${extractedText}` : ''}

YÊU CẦU PHÂN TÍCH:
1. Xác định văn bản này CÓ LIÊN QUAN đến chức năng, nhiệm vụ quản lý/vận hành/đầu tư/môi trường/hành chính của MBS hay KHÔNG (ví dụ: văn bản gửi chung toàn Thành phố để biết/tham khảo không thuộc thẩm quyền MBS thì đánh dấu không liên quan hoặc lưu tham khảo).
2. Nếu liên quan, chọn 01 phòng CHỦ TRÌ phù hợp nhất trong 6 mã: "VP", "KHTC", "QLDA", "KTMT", "GSKLH", "GSKL" (nếu không liên quan thì để "NONE"). Có thể liệt kê thêm phòng phối hợp (nếu cần).
3. Đánh giá độ tin cậy (0-100), tóm tắt ngắn gọn nội dung cốt lõi của công văn, nêu rõ căn cứ đối chiếu theo Quyết định chức năng nhiệm vụ của phòng nào, đề xuất hướng trình Giám đốc / phân công xử lý, và trích xuất hạn xử lý (nếu trong công văn có nêu ngày cụ thể, định dạng YYYY-MM-DD, không có thì để chuỗi rỗng "").

Trả về DUY NHẤT một JSON object hợp lệ (không thêm giải thích ngoài JSON):
{
  "is_related_to_mbs": true,
  "relevance_level": "TRUC_TIEP",
  "suggested_department_code": "VP",
  "suggested_department_name": "Văn phòng",
  "secondary_departments": [],
  "confidence_score": 90,
  "summary": "Tóm tắt ngắn gọn nội dung chính của công văn",
  "reasoning": "Lý do và căn cứ đối chiếu chức năng nhiệm vụ của phòng đề xuất",
  "suggested_action": "Đề xuất trình Giám đốc phê duyệt / giao phòng xử lý",
  "extracted_deadline": "",
  "suggested_priority": "THUONG"
}`;

  contents.push(prompt);
  if (mimeType && fileBuffer) {
    contents.push({
      inlineData: {
        data: fileBuffer.toString('base64'),
        mimeType
      }
    });
  }

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents
  });

  const parsed = extractJsonBlock(response.text);
  const validCodes = new Set(MBS_DEPARTMENTS.map((d) => d.code));
  const rawCode = String(parsed?.suggested_department_code || 'NONE').toUpperCase().trim();
  const isRelated = Boolean(parsed?.is_related_to_mbs) && rawCode !== 'NONE';
  const matchedDept = MBS_DEPARTMENTS.find((d) => d.code === rawCode);

  return {
    is_related_to_mbs: isRelated,
    relevance_level: ['TRUC_TIEP', 'PHOI_HOP', 'KHONG_LIEN_QUAN'].includes(parsed?.relevance_level)
      ? parsed.relevance_level
      : (isRelated ? 'TRUC_TIEP' : 'KHONG_LIEN_QUAN'),
    suggested_department_code: matchedDept ? matchedDept.code : 'NONE',
    suggested_department_name: matchedDept ? matchedDept.name : 'Không thuộc phạm vi MBS',
    secondary_departments: Array.isArray(parsed?.secondary_departments)
      ? parsed.secondary_departments.filter((c) => validCodes.has(String(c).toUpperCase()))
      : [],
    confidence_score: Math.min(100, Math.max(0, Number(parsed?.confidence_score || 0))),
    summary: String(parsed?.summary || '').trim(),
    reasoning: String(parsed?.reasoning || '').trim(),
    suggested_action: String(parsed?.suggested_action || '').trim(),
    extracted_deadline: String(parsed?.extracted_deadline || '').trim(),
    suggested_priority: ['THUONG', 'KHAN', 'KHAN_CAP'].includes(parsed?.suggested_priority)
      ? parsed.suggested_priority
      : 'THUONG'
  };
}
