import React, { useState, useEffect } from 'react';
import { X, Bookmark, Plus, Trash2, ArrowRightCircle, Building2, User } from 'lucide-react';
import {
  fetchRecurringTemplatesApi,
  createRecurringTemplateApi,
  deleteRecurringTemplateApi
} from '../services/api';
import { useToast } from '../context/ToastContext';

interface RecurringLibraryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isLeaderOrAdmin?: boolean;
  onInsertToTable1: (template: any) => void;
  onInsertToTable2: (template: any) => void;
}

export const RecurringLibraryDrawer: React.FC<RecurringLibraryDrawerProps> = ({
  isOpen,
  onClose,
  isLeaderOrAdmin = false,
  onInsertToTable1,
  onInsertToTable2
}) => {
  const { showToast } = useToast();
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [noiDung, setNoiDung] = useState('');
  const [category, setCategory] = useState<'Thường xuyên' | 'Đột xuất'>('Thường xuyên');
  const [thoiGian, setThoiGian] = useState('Thường xuyên');
  const [sanPham, setSanPham] = useState('');
  const [scope, setScope] = useState<'PERSONAL' | 'DEPARTMENT'>('PERSONAL');

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    fetchRecurringTemplatesApi()
      .then((res) => {
        if (res.success && Array.isArray(res.templates)) setTemplates(res.templates);
      })
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noiDung.trim()) return;
    const res = await createRecurringTemplateApi({
      noi_dung: noiDung.trim(),
      category,
      thoi_gian: thoiGian.trim() || 'Thường xuyên',
      san_pham: sanPham.trim(),
      scope
    });
    if (res.success && res.template) {
      setTemplates((prev) => [res.template, ...prev]);
      setNoiDung('');
      setSanPham('');
      showToast('Đã lưu nhiệm vụ vào Thư viện mẫu trên máy chủ!', 'success');
    } else {
      showToast(res.error || 'Không thể lưu nhiệm vụ mẫu', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteRecurringTemplateApi(id);
    if (res.success) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      showToast('Đã xóa mẫu nhiệm vụ', 'info');
    }
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[130] flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col animate-fadeIn">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Bookmark className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Thư viện Nhiệm vụ Lặp lại</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Đồng bộ CSDL — Chèn nhanh vào tuần mới</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add form */}
        <form onSubmit={handleAdd} className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 text-xs">
          <input
            type="text"
            value={noiDung}
            onChange={(e) => setNoiDung(e.target.value)}
            placeholder="Nhập nội dung nhiệm vụ lặp lại hàng tuần..."
            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="Thường xuyên">Thường xuyên</option>
              <option value="Đột xuất">Đột xuất</option>
            </select>
            <input
              type="text"
              value={thoiGian}
              onChange={(e) => setThoiGian(e.target.value)}
              placeholder="Thời gian (vd: Thường xuyên)"
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={sanPham}
              onChange={(e) => setSanPham(e.target.value)}
              placeholder="Sản phẩm đầu ra mặc định..."
              className="flex-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
            />
            {isLeaderOrAdmin && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as any)}
                className="px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 outline-none"
              >
                <option value="PERSONAL">Cá nhân</option>
                <option value="DEPARTMENT">Chung phòng</option>
              </select>
            )}
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Lưu vào Thư viện</span>
          </button>
        </form>

        {/* Templates List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <div key={i} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />)}
            </div>
          ) : templates.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-10">
              Chưa có nhiệm vụ mẫu nào. Hãy thêm các đầu việc định kỳ hàng tuần ở phía trên!
            </p>
          ) : (
            templates.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">{t.noi_dung}</p>
                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                    title="Xóa mẫu"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold">
                    {t.category}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                    {t.scope === 'DEPARTMENT' ? <Building2 className="w-3 h-3" /> : <User className="w-3 h-3" />}
                    {t.scope === 'DEPARTMENT' ? 'Chung phòng' : 'Cá nhân'}
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onInsertToTable1(t);
                      showToast('Đã chèn nhiệm vụ mẫu vào Bảng I', 'success');
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" /> + Bảng I
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertToTable2(t);
                      showToast('Đã chèn nhiệm vụ mẫu vào Bảng II', 'success');
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" /> + Bảng II
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
