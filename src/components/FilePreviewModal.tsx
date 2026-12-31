import React, { useState, useEffect } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { authFetch } from '../services/api';

export interface PreviewFileItem {
  name: string;
  url: string;
  size?: number;
}

interface FilePreviewModalProps {
  files: PreviewFileItem[];
  initialIndex?: number;
  taskTitle?: string;
  onClose: () => void;
}

function getFileExt(name: string, url: string): string {
  const cleanUrl = url.split('?')[0];
  const candidate = name.includes('.') ? name : cleanUrl;
  const idx = candidate.lastIndexOf('.');
  return idx >= 0 ? candidate.slice(idx).toLowerCase() : '';
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  files,
  initialIndex = 0,
  taskTitle,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, files.length - 1))
  );
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const [loadingContent, setLoadingContent] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Excel state
  const [excelSheets, setExcelSheets] = useState<{ name: string; html: string }[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  // Docx state
  const [docxParagraphs, setDocxParagraphs] = useState<string[]>([]);

  const current = files[activeIndex];
  const ext = current ? getFileExt(current.name, current.url) : '';

  const isPdf = ext === '.pdf';
  const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext);
  const isExcel = ['.xlsx', '.xls', '.csv'].includes(ext);
  const isDocx = ext === '.docx';

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setPreviewError(null);
    setExcelSheets([]);
    setActiveSheetIdx(0);
    setDocxParagraphs([]);

    if (!current) return;

    if (isExcel) {
      let cancelled = false;
      setLoadingContent(true);
      fetch(current.url)
        .then((r) => {
          if (!r.ok) throw new Error('Không thể tải tệp bảng tính để xem trước');
          return r.arrayBuffer();
        })
        .then((buf) => {
          if (cancelled) return;
          const wb = XLSX.read(buf, { type: 'array' });
          const sheets = wb.SheetNames.map((name) => ({
            name,
            html: XLSX.utils.sheet_to_html(wb.Sheets[name]),
          }));
          setExcelSheets(sheets);
        })
        .catch((err) => {
          if (!cancelled) setPreviewError(err.message || 'Lỗi đọc tệp Excel');
        })
        .finally(() => {
          if (!cancelled) setLoadingContent(false);
        });
      return () => {
        cancelled = true;
      };
    }

    if (isDocx) {
      let cancelled = false;
      setLoadingContent(true);
      authFetch(`/api/workflow/preview-docx?url=${encodeURIComponent(current.url)}`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          if (data.success) {
            setDocxParagraphs(data.paragraphs || []);
          } else {
            setPreviewError(data.error || 'Không thể xem trước tệp Word');
          }
        })
        .catch(() => {
          if (!cancelled) setPreviewError('Lỗi kết nối khi đọc tệp Word');
        })
        .finally(() => {
          if (!cancelled) setLoadingContent(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [activeIndex, current?.url]);

  if (!current) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-5xl h-[90vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            {taskTitle && (
              <div className="text-[11px] text-slate-500 truncate">{taskTitle}</div>
            )}
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {current.name}
              </span>
              {current.size ? (
                <span className="text-[11px] text-slate-400 shrink-0">
                  ({(current.size / 1024).toFixed(1)} KB)
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {isImage && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Thu nhỏ"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold px-1.5">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Phóng to"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Xoay 90°"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </>
            )}

            <a
              href={current.url}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Mở tab mới
            </a>
            <a
              href={current.url}
              download={current.name}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Tải về
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer ml-1"
              title="Đóng xem trước"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-file switcher */}
        {files.length > 1 && (
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/40 flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="p-1 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {files.map((f, idx) => (
                <button
                  key={`${f.url}-${idx}`}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`px-2.5 py-1 rounded-lg text-xs whitespace-nowrap cursor-pointer ${
                    idx === activeIndex
                      ? 'bg-blue-600 text-white font-bold'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}. {f.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={activeIndex === files.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(files.length - 1, i + 1))}
              className="p-1 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer shrink-0 ml-auto"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Preview Content Area */}
        <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-3 sm:p-4 flex flex-col">
          {loadingContent ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <span className="text-xs font-medium">Đang chuẩn bị bản xem trước...</span>
            </div>
          ) : previewError ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-3">
              <AlertCircle className="w-10 h-10 text-amber-500" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">{previewError}</div>
              <a
                href={current.url}
                download={current.name}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Tải tệp gốc về máy
              </a>
            </div>
          ) : isPdf ? (
            <iframe
              src={current.url}
              title={current.name}
              className="w-full flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : isImage ? (
            <div className="flex-1 overflow-auto flex items-center justify-center">
              <img
                src={current.url}
                alt={current.name}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transition: 'transform 0.15s ease',
                }}
                className="max-w-full max-h-full object-contain rounded-lg shadow-md"
              />
            </div>
          ) : isExcel && excelSheets.length > 0 ? (
            <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {excelSheets.length > 1 && (
                <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto bg-slate-50 dark:bg-slate-800/50">
                  {excelSheets.map((sh, idx) => (
                    <button
                      key={sh.name}
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer ${
                        idx === activeSheetIdx
                          ? 'bg-emerald-600 text-white font-bold'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sh.name}
                    </button>
                  ))}
                </div>
              )}
              <div
                className="flex-1 overflow-auto p-3 text-xs [&_table]:border-collapse [&_table]:w-full [&_td]:border [&_td]:border-slate-300 [&_td]:dark:border-slate-700 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_th]:py-1 [&_th]:bg-slate-100"
                dangerouslySetInnerHTML={{ __html: excelSheets[activeSheetIdx]?.html || '' }}
              />
            </div>
          ) : isDocx ? (
            <div className="flex-1 overflow-auto flex justify-center">
              <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-2.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {docxParagraphs.length === 0 ? (
                  <p className="text-slate-400 italic text-center py-8">Tệp Word không có nội dung văn bản.</p>
                ) : (
                  docxParagraphs.map((p, idx) => (
                    <p key={idx} className="whitespace-pre-wrap">{p}</p>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-3">
              <FileText className="w-12 h-12 text-slate-400" />
              <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Định dạng tệp ({ext || 'không xác định'}) chưa hỗ trợ xem trước trực tiếp.
              </div>
              <a
                href={current.url}
                download={current.name}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Tải tệp về để xem
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
