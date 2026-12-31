import React from 'react';
import {
  LayoutDashboard,
  FileSpreadsheet,
  CalendarRange,
  GitFork,
  KanbanSquare,
  FileSignature,
  ShieldCheck,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Sparkles,
  BookOpen,
  Users,
  ClipboardCheck
} from 'lucide-react';
import { AppRouteKey } from '../hooks/useAppRoute';
import { UserProfile } from './LoginModal';
import { getUserTier } from '../utils/permissions';

interface SidebarProps {
  activeRoute: AppRouteKey;
  onNavigate: (route: AppRouteKey) => void;
  currentUser: UserProfile | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingApprovalCount?: number;
  pendingWorkflowCount?: number;
  onOpenAiAssistant?: () => void;
}

interface NavItem {
  key: AppRouteKey;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  adminOnly?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  currentUser,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingApprovalCount = 0,
  pendingWorkflowCount = 0,
  onOpenAiAssistant
}) => {
  const isAdmin = String(currentUser?.role || '').toUpperCase() === 'ADMIN';
  const tier = getUserTier(currentUser);
  const isLeaderOrManager = tier === 'LANH_DAO' || tier === 'PHU_TRACH' || isAdmin;
  const canSeeWorkflowApprovals = isLeaderOrManager || pendingWorkflowCount > 0;

  const workflowMainLabel =
    tier === 'LANH_DAO' || isAdmin
      ? 'Điều hành 4 Bộ phận'
      : tier === 'PHU_TRACH'
      ? 'Điều hành Bộ phận'
      : 'Công việc của tôi';

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Bàn làm việc',
      items: [
        { key: 'dashboard', label: 'Tổng quan', icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
        ...(isLeaderOrManager
          ? [
              {
                key: 'approvals' as AppRouteKey,
                label: 'Chờ duyệt & Gia hạn',
                icon: <FileSignature className="w-[18px] h-[18px]" />,
                badge: pendingApprovalCount
              }
            ]
          : [])
      ]
    },
    {
      title: 'Báo cáo hành chính',
      items: [
        { key: 'editor', label: 'Báo cáo Tuần', icon: <FileSpreadsheet className="w-[18px] h-[18px]" /> },
        { key: 'monthly', label: 'Báo cáo Tháng', icon: <CalendarRange className="w-[18px] h-[18px]" /> }
      ]
    },
    {
      title: 'Điều hành nhiệm vụ',
      items: [
        { key: 'workflow', label: workflowMainLabel, icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
        ...(isLeaderOrManager
          ? [
              {
                key: 'team-overview' as AppRouteKey,
                label: 'Theo dõi theo Tổ',
                icon: <Users className="w-[18px] h-[18px]" />
              }
            ]
          : []),
        ...(canSeeWorkflowApprovals
          ? [
              {
                key: 'pending-approvals' as AppRouteKey,
                label: 'Đợi phê duyệt',
                icon: <ClipboardCheck className="w-[18px] h-[18px]" />,
                badge: pendingWorkflowCount
              }
            ]
          : []),
        { key: 'tasks', label: 'Kho & Cây Nhiệm vụ', icon: <GitFork className="w-[18px] h-[18px]" /> },
        { key: 'planner', label: 'Kanban Tuần', icon: <KanbanSquare className="w-[18px] h-[18px]" /> }
      ]
    },
    {
      title: 'Hệ thống',
      items: [
        { key: 'admin', label: 'Quản trị hệ thống', icon: <ShieldCheck className="w-[18px] h-[18px]" />, adminOnly: true },
        { key: 'settings', label: 'Cài đặt & Chữ ký', icon: <Settings className="w-[18px] h-[18px]" /> },
        { key: 'guide', label: 'Hướng dẫn sử dụng', icon: <BookOpen className="w-[18px] h-[18px]" /> }
      ]
    }
  ];

  const handleSelect = (key: AppRouteKey) => {
    onNavigate(key);
    onCloseMobile();
  };

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Brand Header */}
      <div className={`h-14 flex items-center border-b border-slate-200 dark:border-slate-800 px-3.5 ${isCompact ? 'justify-center' : 'justify-between'}`}>
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#004b8c] to-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
            BC
          </div>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                Báo Cáo Tuần
              </div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Chuẩn NĐ 30/2020/NĐ-CP
              </div>
            </div>
          )}
        </button>

        {!isCompact && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Thu gọn thanh điều hướng"
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {groups.map((group) => {
          const visibleItems = group.items.filter((it) => !it.adminOnly || isAdmin);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title} className="space-y-1">
              {!isCompact && (
                <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </div>
              )}
              {visibleItems.map((item) => {
                const isActive = activeRoute === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    title={isCompact ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer relative ${
                      isCompact ? 'justify-center' : 'justify-between'
                    } ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shadow-2xs ring-1 ring-indigo-200/70 dark:ring-indigo-800/70'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'}>
                        {item.icon}
                      </span>
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </div>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`${
                          isCompact
                            ? 'absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 text-[9px]'
                            : 'px-1.5 py-0.5 text-[10px]'
                        } font-bold rounded-full bg-rose-500 text-white flex items-center justify-center`}
                      >
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom AI Quick Trigger + Expand Toggle */}
      <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
        {onOpenAiAssistant && (
          <button
            type="button"
            onClick={() => {
              onOpenAiAssistant();
              onCloseMobile();
            }}
            title="Trợ lý AI Hành chính (Gemini)"
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-xs transition-all cursor-pointer ${
              isCompact ? 'justify-center px-0' : 'justify-center'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            {!isCompact && <span>Trợ lý AI NĐ30</span>}
          </button>
        )}

        {isCompact && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Mở rộng thanh điều hướng"
            className="hidden lg:flex w-full items-center justify-center py-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-full z-20 transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[110] lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative w-64 max-w-[82vw] h-full z-10 animate-fadeIn shadow-2xl">
            {renderNavContent(false)}
          </div>
        </div>
      )}
    </>
  );
};
