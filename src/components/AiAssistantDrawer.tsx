import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Wand2,
  FileText,
  ListPlus,
  CopyCheck,
  RefreshCw,
  Check,
  AlertTriangle
} from 'lucide-react';
import {
  fetchAiStatusApi,
  aiPolishTasksApi,
  aiSummarizeReportApi,
  aiExtractTasksApi,
  aiCheckDuplicatesApi
} from '../services/api';
import { TaskTable1, TaskTable2, ReportMetadata } from '../utils/reportUtils';
import { useToast } from '../context/ToastContext';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  table1: TaskTable1[];
  table2: TaskTable2[];
  metadata: ReportMetadata;
  onApplyPolishedTasks: (polishedMap: Map<string, { noi_dung: string; trien_khai: string; san_pham: string }>) => void;
  onApplySummaryKhoKhan: (khoKhanText: string) => void;
  onAppendExtractedTasks: (tasks: any[], targetTable: 1 | 2) => void;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  table1,
  table2,
  metadata,
  onApplyPolishedTasks,
  onApplySummaryKhoKhan,
  onAppendExtractedTasks
}) => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'polish' | 'summary' | 'extract' | 'dedup'>('polish');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);

  const [polishedItems, setPolishedItems] = useState<any[]>([]);
  const [selectedPolishIds, setSelectedPolishIds] = useState<Set<string>>(new Set());

  const [summaryResult, setSummaryResult] = useState<any>(null);
  const [rawDirectiveText, setRawDirectiveText] = useState('');
  const [extractedTasks, setExtractedTasks] = useState<any[]>([]);
  const [dedupResult, setDedupResult] = useState<any>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetchAiStatusApi().then((res) => {
      if (res && res.success) {
        setAiConfigured(Boolean(res.configured));
      } else {
        setAiConfigured(null);
      }
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRunPolish = async () => {
    if (table1.length === 0) {
      showToast('Bảng I hiện chưa có nhiệm vụ nào để chuẩn hóa', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await aiPolishTasksApi(table1);
      if (res.success && Array.isArray(res.items)) {
        setPolishedItems(res.items);
        setSelectedPolishIds(new Set(res.items.map((x: any) => String(x.id))));
      } else {
        showToast(res.error || 'Không thể gọi Trợ lý AI', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleApplyPolish = () => {
    const map = new Map<string, { noi_dung: string; trien_khai: string; san_pham: string }>();
    for (const item of polishedItems) {
      if (selectedPolishIds.has(String(item.id))) {
        map.set(String(item.id), {
          noi_dung: item.noi_dung,
          trien_khai: item.trien_khai,
          san_pham: item.san_pham
        });
      }
    }
    onApplyPolishedTasks(map);
    showToast(`Đã áp dụng chuẩn hóa NĐ30 cho ${map.size} nhiệm vụ!`, 'success');
    onClose();
  };

  const handleRunSummary = async () => {
    setLoading(true);
    try {
      const res = await aiSummarizeReportApi({ mode: 'weekly', metadata, table1, table2 });
      if (res.success && res.summary) {
        setSummaryResult(res.summary);
      } else {
        showToast(res.error || 'Không thể tổng hợp báo cáo', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRunExtract = async () => {
    if (!rawDirectiveText.trim()) return;
    setLoading(true);
    try {
      const res = await aiExtractTasksApi(rawDirectiveText);
      if (res.success && Array.isArray(res.tasks)) {
        setExtractedTasks(res.tasks);
      } else {
        showToast(res.error || 'Không thể bóc tách nhiệm vụ', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRunDedup = async () => {
    if (table1.length < 2) {
      showToast('Cần ít nhất 2 nhiệm vụ ở Bảng I để kiểm tra trùng lặp', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await aiCheckDuplicatesApi(table1);
      if (res.success && res.analysis) {
        setDedupResult(res.analysis);
      } else {
        showToast(res.error || 'Không thể phân tích trùng lặp', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[130] flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col animate-fadeIn">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-violet-600 to-indigo-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold">Trợ lý AI Hành chính (Gemini)</h3>
              <p className="text-[11px] text-indigo-100">Chuẩn hóa NĐ30 · Tổng hợp · Bóc tách công văn</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Warning if GEMINI_API_KEY not configured */}
        {aiConfigured === false && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <div>
              <strong>Chưa phát hiện <code>GEMINI_API_KEY</code> trên máy chủ.</strong> Hãy bổ sung khóa Gemini API vào tệp <code>.env</code> và khởi động lại server để kích hoạt tính năng AI.
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] font-bold">
          {[
            { id: 'polish', label: 'Văn phong', icon: <Wand2 className="w-3.5 h-3.5" /> },
            { id: 'summary', label: 'Tổng hợp', icon: <FileText className="w-3.5 h-3.5" /> },
            { id: 'extract', label: 'Bóc tách', icon: <ListPlus className="w-3.5 h-3.5" /> },
            { id: 'dedup', label: 'Rà trùng', icon: <CopyCheck className="w-3.5 h-3.5" /> }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {activeTab === 'polish' && (
            <>
              <p className="text-slate-600 dark:text-slate-400">
                Biên tập toàn bộ <strong>{table1.length} nhiệm vụ Bảng I</strong> sang văn phong báo cáo hành chính chuẩn Nghị định 30/2020/NĐ-CP. Bạn sẽ xem bản đối chiếu Trước/Sau trước khi áp dụng.
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleRunPolish}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                <span>{loading ? 'AI đang biên tập...' : 'Chạy Chuẩn hóa Văn phong NĐ30'}</span>
              </button>

              {polishedItems.length > 0 && (
                <div className="space-y-3">
                  {polishedItems.map((it) => {
                    const orig = table1.find((t) => String(t.id) === String(it.id));
                    const checked = selectedPolishIds.has(String(it.id));
                    return (
                      <label
                        key={it.id}
                        className="block p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSelectedPolishIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(String(it.id))) next.delete(String(it.id));
                                else next.add(String(it.id));
                                return next;
                              });
                            }}
                          />
                          <span className="text-[11px] text-indigo-600 dark:text-indigo-400">Đề xuất biên tập</span>
                        </div>
                        {orig && (
                          <div className="text-[11px] text-slate-400 line-through">{orig.noi_dung}</div>
                        )}
                        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{it.noi_dung}</div>
                        {it.trien_khai && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">Triển khai: {it.trien_khai}</div>
                        )}
                      </label>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleApplyPolish}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Áp dụng {selectedPolishIds.size} mục đã chọn vào Bảng I</span>
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === 'summary' && (
            <>
              <p className="text-slate-600 dark:text-slate-400">
                Tổng hợp nhận xét chung, khó khăn vướng mắc (Mục III) và trọng tâm tuần tiếp theo từ dữ liệu công việc thực tế.
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleRunSummary}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                <span>{loading ? 'AI đang tổng hợp...' : 'Tạo bản nháp Tổng hợp Tuần'}</span>
              </button>

              {summaryResult && (
                <div className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                  <div>
                    <div className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">Đánh giá chung:</div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{summaryResult.danh_gia_chung}</p>
                  </div>
                  <div>
                    <div className="font-bold text-amber-700 dark:text-amber-300 mb-1">Khó khăn, vướng mắc (Mục III):</div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{summaryResult.kho_khan}</p>
                  </div>
                  {Array.isArray(summaryResult.phuong_huong_trong_tam) && (
                    <div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-300 mb-1">Trọng tâm kỳ tới:</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-200">
                        {summaryResult.phuong_huong_trong_tam.map((x: string, i: number) => <li key={i}>{x}</li>)}
                      </ul>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onApplySummaryKhoKhan(summaryResult.kho_khan || '');
                      showToast('Đã áp dụng nội dung Khó khăn, vướng mắc vào Mục III!', 'success');
                    }}
                    className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Áp dụng vào Mục III (Khó khăn, vướng mắc)
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === 'extract' && (
            <>
              <p className="text-slate-600 dark:text-slate-400">
                Dán nội dung biên bản họp, thông báo kết luận hoặc tin nhắn chỉ đạo để AI tự động tách thành các dòng nhiệm vụ chuẩn.
              </p>
              <textarea
                rows={6}
                value={rawDirectiveText}
                onChange={(e) => setRawDirectiveText(e.target.value)}
                placeholder="Dán nội dung văn bản chỉ đạo hoặc biên bản họp tại đây..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                disabled={loading || rawDirectiveText.trim().length < 10}
                onClick={handleRunExtract}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ListPlus className="w-4 h-4" />}
                <span>{loading ? 'AI đang bóc tách...' : 'Bóc tách Danh sách Nhiệm vụ'}</span>
              </button>

              {extractedTasks.length > 0 && (
                <div className="space-y-2.5">
                  {extractedTasks.map((t, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                      <div className="font-bold text-slate-900 dark:text-white">{t.noi_dung}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {t.nhom} · Hạn: {t.thoi_gian} · SP: {t.san_pham || '—'}
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onAppendExtractedTasks(extractedTasks, 1);
                        showToast(`Đã thêm ${extractedTasks.length} nhiệm vụ vào Bảng I`, 'success');
                        onClose();
                      }}
                      className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      + Thêm vào Bảng I
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAppendExtractedTasks(extractedTasks, 2);
                        showToast(`Đã thêm ${extractedTasks.length} kế hoạch vào Bảng II`, 'success');
                        onClose();
                      }}
                      className="py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
                    >
                      + Thêm vào Bảng II
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'dedup' && (
            <>
              <p className="text-slate-600 dark:text-slate-400">
                Kiểm tra các nhiệm vụ có nguy cơ trùng lặp ý giữa các bộ phận hoặc viết quá chung chung thiếu sản phẩm cụ thể.
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleRunDedup}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CopyCheck className="w-4 h-4" />}
                <span>{loading ? 'AI đang rà soát...' : 'Rà soát Trùng lặp & Chất lượng'}</span>
              </button>

              {dedupResult && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30">
                    <div className="font-bold text-amber-800 dark:text-amber-300 mb-1.5">
                      Nhiệm vụ có dấu hiệu trùng lặp ({dedupResult.duplicates?.length || 0})
                    </div>
                    {(dedupResult.duplicates || []).length === 0 ? (
                      <p className="text-slate-600 dark:text-slate-300">Không phát hiện trùng lặp đáng kể.</p>
                    ) : (
                      <ul className="space-y-2">
                        {dedupResult.duplicates.map((d: any, i: number) => (
                          <li key={i} className="text-slate-700 dark:text-slate-200">
                            <strong>• {d.reason}</strong>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                              Gợi ý gộp: {d.merged_suggestion}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30">
                    <div className="font-bold text-indigo-800 dark:text-indigo-300 mb-1.5">
                      Góp ý làm rõ nội dung ({dedupResult.quality_warnings?.length || 0})
                    </div>
                    {(dedupResult.quality_warnings || []).length === 0 ? (
                      <p className="text-slate-600 dark:text-slate-300">Tất cả nhiệm vụ đều rõ ràng, cụ thể.</p>
                    ) : (
                      <ul className="space-y-1.5 list-disc pl-4 text-slate-700 dark:text-slate-200">
                        {dedupResult.quality_warnings.map((w: any, i: number) => (
                          <li key={i}>{w.suggestion}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
