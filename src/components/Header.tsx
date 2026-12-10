import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  Search,
  Sun,
  Moon,
  Monitor,
  User,
  LogOut,
  FileSignature,
  RefreshCw,
  ChevronDown,
  ShieldCheck,
  Settings
} from 'lucide-react';
import { UserProfile } from './LoginModal';
import { NotificationBell } from './NotificationBell';
import { useTheme } from '../context/ThemeContext';
import { AppRouteKey } from '../hooks/useAppRoute';

interface HeaderProps {
  currentUser: UserProfile | null;
  activeRoute: AppRouteKey;
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
  onOpenSignatureSetup: () => void;
  onNavigate: (route: AppRouteKey) => void;
  onLogout: () => void;
  onSelectNotificationReport?: (reportId: string) => void;
  weekContextLabel?: string;
}

const ROUTE_TITLES: Record<AppRouteKey, { title: string; subtitle: string }> = {
  dashboard: { title: 'Tổng quan Công việc', subtitle: 'Bảng điều khiển chỉ số KPI & tiến độ tuần' },
  workflow: { title: 'Điều hành 4 Bộ phận', subtitle: 'Phân quyền 3 cấp, cây 3 tầng, cảnh báo đa tầng & giao ban' },
  editor: { title: 'Soạn thảo Báo cáo Tuần', subtitle: 'Biên tập Bảng I, Bảng II & chuẩn Nghị định 30' },
  approvals: { title: 'Chờ duyệt & Gia hạn', subtitle: 'Ký số báo cáo tuần & duyệt đề xuất gia hạn' },
  tasks: { title: 'Kho & Cây Nhiệm vụ', subtitle: 'Điều hành giao việc phân cấp theo đơn vị' },
  planner: { title: 'Kanban Lập kế hoạch Tuần', subtitle: 'Kéo thả luân chuyển nhiệm vụ sang tuần mới' },
  monthly: { title: 'Báo cáo Tháng (Mẫu 1365/VP)', subtitle: 'Tổng hợp số liệu văn bản & kết quả theo tháng' },
  admin: { title: 'Quản trị Hệ thống', subtitle: 'Quản lý tài khoản, phòng ban & phân cấp vai trò' },
  settings: { title: 'Cài đặt & Chữ ký số', subtitle: 'Hồ sơ cá nhân, chữ ký PIN 6 số & cấu hình đơn vị' },
  guide: { title: 'Hướng dẫn Sử dụng', subtitle: 'Tài liệu quy trình & thao tác nhanh cho người mới' }
};

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activeRoute,
  onOpenMobileMenu,
  onOpenCommandPalette,
  onOpenLogin,
  onOpenProfile,
  onOpenSignatureSetup,
  onNavigate,
  onLogout,
  onSelectNotificationReport,
  weekContextLabel
}) => {
  const { themeMode, cycleThemeMode } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const info = ROUTE_TITLES[activeRoute] || ROUTE_TITLES.dashboard;

  const themeIcon =
    themeMode === 'dark' ? (
      <Moon className="w-4 h-4 text-indigo-400" />
    ) : themeMode === 'system' ? (
      <Monitor className="w-4 h-4 text-sky-500" />
    ) : (
      <Sun className="w-4 h-4 text-amber-500" />
    );

  const themeTooltip =
    themeMode === 'dark'
      ? 'Giao diện Tối (bấm để chuyển Theo hệ thống)'
      : themeMode === 'system'
        ? 'Theo hệ thống (bấm để chuyển Sáng)'
        : 'Giao diện Sáng (bấm để chuyển Tối)';

  return (
    <header className="h-14 shrink-0 sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-3 transition-colors">
      {/* Left: Mobile drawer button + Page Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Mở menu điều hướng"
          className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {info.title}
            </h1>
            {activeRoute === 'editor' && weekContextLabel && (
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                {weekContextLabel}
              </span>
            )}
          </div>
          <p className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {info.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Quick Search + Theme + NotificationBell + User Menu */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Global Command Search Ctrl+K */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 text-xs border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
          title="Tìm kiếm & lệnh nhanh (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Tìm nhanh...</span>
          <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
            Ctrl K
          </kbd>
        </button>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={cycleThemeMode}
          title={themeTooltip}
          aria-label="Chuyển chế độ giao diện"
          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
        >
          {themeIcon}
        </button>

        {/* Notification Bell */}
        {currentUser && (
          <NotificationBell
            currentUser={currentUser}
            onSelectReport={onSelectNotificationReport}
          />
        )}

        {/* User Account Dropdown */}
        {currentUser ? (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
            >
              <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#005dac] to-indigo-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                {(currentUser.full_name || currentUser.username || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="hidden sm:flex flex-col items-start leading-tight max-w-[130px]">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate w-full">
                  {currentUser.full_name}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate w-full">
                  {currentUser.role === 'ADMIN' ? 'Quản trị viên' : currentUser.department_name || currentUser.role}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-40 overflow-hidden animate-fadeIn">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{currentUser.full_name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    @{currentUser.username} · {currentUser.department_name}
                  </div>
                </div>

                <div className="p-1.5 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenProfile(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <User className="w-4 h-4 text-slate-400" />
                    <span>Hồ sơ &amp; Đổi mật khẩu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenSignatureSetup(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileSignature className="w-4 h-4 text-indigo-500" />
                    <span>Chữ ký số &amp; Mã PIN 6 số</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onNavigate('settings'); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-slate-400" />
                    <span>Cài đặt hệ thống</span>
                  </button>
                  {currentUser.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onNavigate('admin'); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 font-semibold cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-indigo-500" />
                      <span>Trang Quản trị (Admin)</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenLogin(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 text-slate-400" />
                    <span>Đổi tài khoản</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onLogout(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenLogin}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            Đăng nhập
          </button>
        )}
      </div>
    </header>
  );
};
