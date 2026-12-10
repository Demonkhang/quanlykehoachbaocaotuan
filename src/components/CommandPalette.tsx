import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  LayoutDashboard,
  FileSpreadsheet,
  CalendarRange,
  GitFork,
  KanbanSquare,
  FileSignature,
  ShieldCheck,
  Settings,
  Sparkles,
  Download,
  Save,
  Bookmark,
  X
} from 'lucide-react';
import { AppRouteKey } from '../hooks/useAppRoute';

export interface CommandAction {
  id: string;
  label: string;
  category: string;
  keywords?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin?: boolean;
  onNavigate: (route: AppRouteKey) => void;
  onSaveReport?: () => void;
  onExportWord?: () => void;
  onOpenAiAssistant?: () => void;
  onOpenRecurringLibrary?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  isAdmin = false,
  onNavigate,
  onSaveReport,
  onExportWord,
  onOpenAiAssistant,
  onOpenRecurringLibrary
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions = useMemo<CommandAction[]>(() => {
    const list: CommandAction[] = [
      { id: 'nav-dashboard', label: 'Đi tới Tổng quan (Dashboard)', category: 'Điều hướng', keywords: 'home kpi', icon: <LayoutDashboard className="w-4 h-4" />, run: () => onNavigate('dashboard') },
      { id: 'nav-editor', label: 'Mở Soạn thảo Báo cáo Tuần', category: 'Điều hướng', keywords: 'bao cao tuan editor', icon: <FileSpreadsheet className="w-4 h-4" />, run: () => onNavigate('editor') },
      { id: 'nav-approvals', label: 'Mở Chờ duyệt & Duyệt gia hạn', category: 'Điều hướng', keywords: 'ky so phe duyet gia han', icon: <FileSignature className="w-4 h-4" />, run: () => onNavigate('approvals') },
      { id: 'nav-monthly', label: 'Mở Báo cáo Tháng (Mẫu 1365/VP)', category: 'Điều hướng', keywords: 'monthly report thang', icon: <CalendarRange className="w-4 h-4" />, run: () => onNavigate('monthly') },
      { id: 'nav-tasks', label: 'Mở Kho & Cây Nhiệm vụ Phân cấp', category: 'Điều hướng', keywords: 'giao viec cay nhiem vu', icon: <GitFork className="w-4 h-4" />, run: () => onNavigate('tasks') },
      { id: 'nav-planner', label: 'Mở Kanban Lập kế hoạch Tuần', category: 'Điều hướng', keywords: 'kanban planner', icon: <KanbanSquare className="w-4 h-4" />, run: () => onNavigate('planner') },
      { id: 'nav-settings', label: 'Mở Cài đặt, Chữ ký số & PIN 6 số', category: 'Hệ thống', keywords: 'pin signature profile', icon: <Settings className="w-4 h-4" />, run: () => onNavigate('settings') }
    ];

    if (isAdmin) {
      list.push({
        id: 'nav-admin',
        label: 'Mở Quản trị Hệ thống (Tài khoản & Phòng ban)',
        category: 'Hệ thống',
        keywords: 'admin accounts users roles',
        icon: <ShieldCheck className="w-4 h-4" />,
        run: () => onNavigate('admin')
      });
    }

    if (onOpenAiAssistant) {
      list.push({
        id: 'act-ai',
        label: 'Mở Trợ lý AI Hành chính (Chuẩn hóa NĐ30 / Tóm tắt)',
        category: 'Thao tác nhanh',
        keywords: 'gemini ai tom tat',
        icon: <Sparkles className="w-4 h-4 text-violet-500" />,
        run: onOpenAiAssistant
      });
    }
    if (onOpenRecurringLibrary) {
      list.push({
        id: 'act-rec',
        label: 'Mở Thư viện Nhiệm vụ lặp lại',
        category: 'Thao tác nhanh',
        keywords: 'mau lap lai thuong xuyen',
        icon: <Bookmark className="w-4 h-4 text-amber-500" />,
        run: onOpenRecurringLibrary
      });
    }
    if (onSaveReport) {
      list.push({
        id: 'act-save',
        label: 'Lưu Báo cáo Tuần hiện tại',
        category: 'Thao tác nhanh',
        keywords: 'save luu',
        icon: <Save className="w-4 h-4 text-indigo-500" />,
        run: onSaveReport
      });
    }
    if (onExportWord) {
      list.push({
        id: 'act-word',
        label: 'Xuất file Word (.docx) Báo cáo hiện tại',
        category: 'Thao tác nhanh',
        keywords: 'export word docx',
        icon: <Download className="w-4 h-4 text-emerald-500" />,
        run: onExportWord
      });
    }
    return list;
  }, [isAdmin, onNavigate, onSaveReport, onExportWord, onOpenAiAssistant, onOpenRecurringLibrary]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.keywords || '').toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[150] bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập tên trang hoặc thao tác nhanh (vd: báo cáo tháng, AI, duyệt)..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Không tìm thấy lệnh phù hợp.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  onClose();
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs font-medium transition-colors cursor-pointer ${
                  idx === selectedIndex
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-slate-500 dark:text-slate-400">{item.icon}</span>
                  <span className="truncate font-semibold">{item.label}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>↑↓ để chọn · Enter để mở · Esc để đóng</span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
};
