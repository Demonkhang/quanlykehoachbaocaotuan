import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { TableEditor } from './components/TableEditor';
import { ValidationPanel } from './components/ValidationPanel';
import { Footer } from './components/Footer';
import { PreviewModal } from './components/PreviewModal';
import { ConfigModal } from './components/ConfigModal';
import { LoginModal, UserProfile } from './components/LoginModal';
import { ReportHistoryDrawer } from './components/ReportHistoryDrawer';
import { CarryOverModal } from './components/CarryOverModal';
import { KanbanTaskItem } from './components/KanbanPlannerModal';
import { DepartmentItem } from './components/AdminPanelModal';
import { ShareReportModal } from './components/ShareReportModal';
import { CompletionProofModal } from './components/CompletionProofModal';
import { TaskDetailModal } from './components/TaskDetailModal';
import { ReportChoiceModal } from './components/ReportChoiceModal';
import { UserProfileModal } from './components/UserProfileModal';
import { HomeDashboard } from './components/HomeDashboard';
import { DocInspectionModal, DocInspectionStatItem, ConsolidatedReportMetaItem } from './components/DocInspectionModal';
import { ConfirmModal, ConfirmModalProps } from './components/ConfirmModal';
import { SignatureSetupModal } from './components/SignatureSetupModal';
import { ApprovalChainModal } from './components/ApprovalChainModal';
import { DigitalSignatureModal } from './components/DigitalSignatureModal';
import { CommandPalette } from './components/CommandPalette';
import { RecurringLibraryDrawer } from './components/RecurringLibraryDrawer';

const KanbanPlannerModal = lazy(() => import('./components/KanbanPlannerModal').then(m => ({ default: m.KanbanPlannerModal })));
const AdminPanelModal = lazy(() => import('./components/AdminPanelModal').then(m => ({ default: m.AdminPanelModal })));
const StandaloneTaskKanbanModal = lazy(() => import('./components/StandaloneTaskKanbanModal').then(m => ({ default: m.StandaloneTaskKanbanModal })));
const WorkflowWorkspace = lazy(() => import('./components/WorkflowWorkspace').then(m => ({ default: m.WorkflowWorkspace })));
const TeamOverviewWorkspace = lazy(() => import('./components/TeamOverviewWorkspace').then(m => ({ default: m.TeamOverviewWorkspace })));
const PendingApprovalsWorkspace = lazy(() => import('./components/PendingApprovalsWorkspace').then(m => ({ default: m.PendingApprovalsWorkspace })));
const KanbanWorkspace = lazy(() => import('./components/KanbanWorkspace').then(m => ({ default: m.KanbanWorkspace })));
const GuideWorkspace = lazy(() => import('./components/GuideWorkspace').then(m => ({ default: m.GuideWorkspace })));
const MonthlyReportModal = lazy(() => import('./components/MonthlyReportModal').then(m => ({ default: m.MonthlyReportModal })));
const ApprovalsWorkspace = lazy(() => import('./components/ApprovalsWorkspace').then(m => ({ default: m.ApprovalsWorkspace })));
const SettingsWorkspace = lazy(() => import('./components/SettingsWorkspace').then(m => ({ default: m.SettingsWorkspace })));
import { useToast } from './context/ToastContext';
import { useAppRoute, AppRouteKey } from './hooks/useAppRoute';
import { getNextIsoWeek } from './utils/weekUtils';
import { getUserTier } from './utils/permissions';
import {
  fetchReportSignaturesApi,
  fetchDepartmentsApi,
  fetchCurrentSessionApi,
  logoutAccountApi,
  fetchPendingReportsApi,
  fetchWorkflowTasksApi,
  reopenReportApi,
  sendExternalNotificationApi,
  exportWordReport,
  fetchReportDetail,
  saveReportData,
  triggerCarryOver,
  fetchReportHistory,
  fetchSyncedDirectiveTasks,
  fetchConsolidatedReportDetail,
  saveConsolidatedReportData,
  exportConsolidatedWordReport
} from './services/api';
import { FileSpreadsheet, Upload, Download, Sparkles, PlusCircle, Layout } from 'lucide-react';
import {
  TaskTable1,
  TaskTable2,
  ReportMetadata,
  validateReport,
  toInputDate,
  getWeekDates
} from './utils/reportUtils';
import { parseExcelFile, downloadExcelTemplate } from './utils/excelParser';
import { exportReportToExcel } from './utils/excelExporter';

const initialDataSample = {
  metadata: {
    tuan: 42,
    tuan_tiep: 43,
    nam: 2026,
    nguoi_lap: "",
    don_vi: "VĂN PHÒNG BAN QUẢN LÝ",
    co_quan_cap_tren: "BAN QUẢN LÝ CÁC KHU LIÊN HỢP XỬ LÝ CHẤT THẢI THÀNH PHỐ",
    ngay_lap: "20/10/2026"
  },
  table1: [
    {
      id: "t1_1",
      noi_dung: "Rà soát hồ sơ công chức quý IV",
      thoi_gian: "15/10/2026",
      trien_khai: "Đã hoàn thành rà soát 45 bộ hồ sơ",
      tien_do: "Hoàn thành",
      nhom: "Thường xuyên",
      isEdited: false
    },
    {
      id: "t1_2",
      noi_dung: "Báo cáo tổng kết tháng",
      thoi_gian: "Chưa nhập",
      trien_khai: "Đang soạn thảo văn bản trình Lãnh đạo",
      tien_do: "Đang thực hiện",
      nhom: "Thường xuyên",
      isEdited: true
    },
    {
      id: "t1_3",
      noi_dung: "Kiểm tra công tác lưu trữ hồ sơ",
      thoi_gian: "18/10/2026",
      trien_khai: "Đã thực hiện tại 3 đơn vị trực thuộc",
      tien_do: "Hoàn thành",
      nhom: "Thường xuyên",
      isEdited: false
    },
    {
      id: "t1_4",
      noi_dung: "Phối hợp tổ chức Hội nghị Chuyển đổi số",
      thoi_gian: "20/10/2026",
      trien_khai: "Đã gửi giấy mời, chốt danh sách đại biểu",
      tien_do: "Đang thực hiện",
      nhom: "Đột xuất",
      isEdited: false
    }
  ] as TaskTable1[],
  table2: [
    {
      id: "t2_1",
      noi_dung: "Ban hành kế hoạch Rà soát, triển khai các nội dung trọng tâm",
      thoi_gian_du_kien: "23/10/2026",
      san_pham_du_kien: "Dự thảo Kế hoạch trình duyệt",
      nhom: "Thường xuyên",
      isEdited: false
    }
  ] as TaskTable2[]
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('currentUser');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Lỗi khi nạp currentUser từ localStorage:', e);
    }
    return null;
  });

  const [metadata, setMetadata] = useState<ReportMetadata>(() => {
    const savedUser = (() => {
      try {
        const saved = localStorage.getItem('currentUser');
        if (saved) return JSON.parse(saved);
      } catch (e) { }
      return null;
    })();

    return {
      tuan: 42,
      tuan_tiep: 43,
      nam: 2026,
      nguoi_lap: savedUser?.full_name || "Chưa đăng nhập",
      don_vi: savedUser?.department_name || "Chưa chọn phòng ban",
      co_quan_cap_tren: "BAN QUẢN LÝ CÁC KHU LIÊN HỢP XỬ LÝ CHẤT THẢI THÀNH PHỐ",
      ngay_lap: toInputDate()
    };
  });

  const [hasLoadedData, setHasLoadedData] = useState<boolean>(false);
  const [table1, setTable1] = useState<TaskTable1[]>([]);
  const [table2, setTable2] = useState<TaskTable2[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);

  // Snapshot lưu trạng thái ban đầu để Khôi phục (BR13)
  const [initialSnapshot, setInitialSnapshot] = useState<{
    table1: TaskTable1[];
    table2: TaskTable2[];
  }>({
    table1: [],
    table2: []
  });

  const [syncedAt, setSyncedAt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { showToast } = useToast();
  const { route: activeRoute, navigate: navigateRoute } = useAppRoute();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('sidebar_collapsed') === '1'; } catch { return false; }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isRecurringLibraryOpen, setIsRecurringLibraryOpen] = useState<boolean>(false);
  const [pendingApprovalCount, setPendingApprovalCount] = useState<number>(0);
  const [pendingWorkflowCount, setPendingWorkflowCount] = useState<number>(0);
  const [workflowOpenTaskId, setWorkflowOpenTaskId] = useState<string | null>(null);
  const [reportVersion, setReportVersion] = useState<number>(1);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isAutoSaving, setIsAutoSaving] = useState<boolean>(false);
  const [undoStack, setUndoStack] = useState<Array<{ table1: TaskTable1[]; table2: TaskTable2[] }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ table1: TaskTable1[]; table2: TaskTable2[] }>>([]);
  const lastTrackedSigRef = useRef<string>('');
  const [highlightedRowId, setHighlightedRowId] = useState<string | null>(null);
  const [recentlyCreatedWeek, setRecentlyCreatedWeek] = useState<number | null>(null);

  // States for main table proof validation & task detail modals
  const [pendingMainProofTask, setPendingMainProofTask] = useState<TaskTable1 | null>(null);
  const [activeMainDetailTask, setActiveMainDetailTask] = useState<KanbanTaskItem | null>(null);
  const [activeMainDetailMode, setActiveMainDetailMode] = useState<'view' | 'edit'>('view');
  const [isInitialLoadDone, setIsInitialLoadDone] = useState<boolean>(false);

  // Concurrency & Shared Report Choice states
  const [lastSaveUpdatedAt, setLastSaveUpdatedAt] = useState<string | null>(null);
  const [isChoiceModalOpen, setIsChoiceModalOpen] = useState<boolean>(false);
  const [sharedChoiceData, setSharedChoiceData] = useState<{ ownerName: string; week: number; year: number; reportId: string } | null>(null);
  const [hasPromptedChoiceSet, setHasPromptedChoiceSet] = useState<Set<string>>(new Set());

  // Modals & User Permissions
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isLoginOpen, setIsLoginOpen] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isCarryOverOpen, setIsCarryOverOpen] = useState<boolean>(false);
  const [isKanbanPlannerOpen, setIsKanbanPlannerOpen] = useState<boolean>(false);
  const [isStandaloneTaskKanbanOpen, setIsStandaloneTaskKanbanOpen] = useState<boolean>(false);
  const [standaloneTaskInitialTab, setStandaloneTaskInitialTab] = useState<'personal' | 'management' | 'tree'>('management');
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [isUserProfileOpen, setIsUserProfileOpen] = useState<boolean>(false);
  const [isSignatureSetupOpen, setIsSignatureSetupOpen] = useState<boolean>(false);
  const [isApprovalChainOpen, setIsApprovalChainOpen] = useState<boolean>(false);
  const [isDigitalSignatureOpen, setIsDigitalSignatureOpen] = useState<boolean>(false);
  const [reportSignatures, setReportSignatures] = useState<any[]>([]);
  const [userPermission, setUserPermission] = useState<'OWNER' | 'ADMIN' | 'EDIT' | 'VIEW' | 'NO_ACCESS'>('OWNER');
  const [confirmModalConfig, setConfirmModalConfig] = useState<ConfirmModalProps | null>(null);

  // Consolidated Office Report States (Nghị định 30)
  const [reportType, setReportType] = useState<'SINGLE' | 'CONSOLIDATED_OFFICE'>('SINGLE');
  const [activeTeamCode, setActiveTeamCode] = useState<'VAN_THU' | 'CDS' | 'OFFICE_MASTER'>('OFFICE_MASTER');
  const [docInspectionStats, setDocInspectionStats] = useState<DocInspectionStatItem[]>([]);
  const [consolidatedMeta, setConsolidatedMeta] = useState<ConsolidatedReportMetaItem>(() => {
    const savedUser = (() => {
      try {
        const saved = localStorage.getItem('currentUser');
        if (saved) return JSON.parse(saved);
      } catch (e) { }
      return null;
    })();

    return {
      to_truong_name: 'Trần Thuận Hòa',
      nguoi_lap_name: savedUser?.full_name || '',
      pho_chanh_van_phong_name: 'Nguyễn Đức Thắng',
      chanh_van_phong_name: 'Hoàng Văn Dương',
      ending_note: 'Trên đây là báo cáo tình hình thực hiện nhiệm vụ Tuần và kế hoạch thực hiện nhiệm vụ trọng tâm công tác Tuần tiếp theo. Kính trình Lãnh đạo phòng xem xét./.',
      show_pho_chanh_vp: true
    };
  });
  const [isDocInspectionModalOpen, setIsDocInspectionModalOpen] = useState<boolean>(false);
  const [isMonthlyReportOpen, setIsMonthlyReportOpen] = useState<boolean>(false);

  // Đồng bộ activeMainTab tương thích ngược với URL Router
  const activeMainTab: 'dashboard' | 'editor' = activeRoute === 'editor' ? 'editor' : 'dashboard';
  const setActiveMainTab = useCallback((tab: 'dashboard' | 'editor') => {
    navigateRoute(tab);
  }, [navigateRoute]);

  const handleSidebarNavigate = useCallback((nextRoute: AppRouteKey) => {
    if (nextRoute === 'monthly') {
      setIsMonthlyReportOpen(true);
      return;
    }
    if (nextRoute === 'tasks') {
      setStandaloneTaskInitialTab('management');
      setIsStandaloneTaskKanbanOpen(true);
      return;
    }
    if (nextRoute === 'admin') {
      setIsAdminOpen(true);
      return;
    }
    if (nextRoute === 'editor' && !hasLoadedData) {
      handleStartBlankReport();
    }
    navigateRoute(nextRoute);
  }, [navigateRoute, hasLoadedData]);

  // Lấy lỗi validation (BR14)
  const validationErrors = validateReport(table1, table2);

  // Load danh sách Phòng ban (đã có auth header)
  const loadDepartmentsList = async () => {
    try {
      const data = await fetchDepartmentsApi();
      if (data && data.success && data.departments) {
        setDepartments(data.departments);
      }
    } catch (e) {
      console.warn('Không thể tải danh sách phòng ban:', e);
    }
  };

  // Xác thực phiên JWT khi khởi động + lắng nghe sự kiện 401 hết phiên
  useEffect(() => {
    const onUnauthorized = () => {
      setCurrentUser(null);
      try { localStorage.removeItem('currentUser'); } catch {}
      setIsLoginOpen(true);
    };
    window.addEventListener('app:unauthorized', onUnauthorized);

    if (currentUser) {
      fetchCurrentSessionApi().then((res) => {
        if (res && res.success && res.user) {
          setCurrentUser(res.user);
          try { localStorage.setItem('currentUser', JSON.stringify(res.user)); } catch {}
          loadDepartmentsList();
          fetchPendingReportsApi(res.user.id).then((pRes) => {
            if (pRes && pRes.success && Array.isArray(pRes.reports)) {
              setPendingApprovalCount(pRes.reports.length);
            }
          });
          fetchWorkflowTasksApi().then((wRes) => {
            if (wRes && wRes.success && Array.isArray(wRes.tasks)) {
              const tier = getUserTier(res.user);
              const isAdminOrLeader = tier === 'LANH_DAO' || String(res.user.role || '').toUpperCase() === 'ADMIN';
              const cnt = wRes.tasks.filter((t: any) => {
                if (t.status !== 'CHO_DUYET') return false;
                if (isAdminOrLeader) return true;
                if (t.report_approver_id && t.report_approver_id === res.user.id) return true;
                if (tier === 'PHU_TRACH' && t.department_id === res.user.department_id) return true;
                return false;
              }).length;
              setPendingWorkflowCount(cnt);
            }
          });
        } else {
          // Phiên cũ chưa có JWT -> yêu cầu đăng nhập để cấp token bảo mật
          setIsLoginOpen(true);
        }
      });
    } else {
      setIsLoginOpen(true);
    }

    return () => window.removeEventListener('app:unauthorized', onUnauthorized);
  }, []);

  // Phím tắt toàn cục Ctrl+K mở Command Palette
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Theo dõi thay đổi (Dirty state + Undo stack) & cảnh báo trước khi rời trang
  useEffect(() => {
    if (!hasLoadedData) return;
    const sig = JSON.stringify({ t1: table1, t2: table2, kk: metadata.kho_khan });
    if (!lastTrackedSigRef.current) {
      lastTrackedSigRef.current = sig;
      return;
    }
    if (sig !== lastTrackedSigRef.current) {
      try {
        const prevParsed = JSON.parse(lastTrackedSigRef.current);
        setUndoStack((s) => [...s.slice(-24), { table1: prevParsed.t1, table2: prevParsed.t2 }]);
        setRedoStack([]);
      } catch {}
      lastTrackedSigRef.current = sig;
      setIsDirty(true);
    }
  }, [table1, table2, metadata.kho_khan, hasLoadedData]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r.slice(-24), { table1, table2 }]);
    setUndoStack((u) => u.slice(0, -1));
    lastTrackedSigRef.current = JSON.stringify({ t1: prev.table1, t2: prev.table2, kk: metadata.kho_khan });
    setTable1(prev.table1);
    setTable2(prev.table2);
    setIsDirty(true);
  }, [undoStack, table1, table2, metadata.kho_khan]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u.slice(-24), { table1, table2 }]);
    setRedoStack((r) => r.slice(0, -1));
    lastTrackedSigRef.current = JSON.stringify({ t1: next.table1, t2: next.table2, kk: metadata.kho_khan });
    setTable1(next.table1);
    setTable2(next.table2);
    setIsDirty(true);
  }, [redoStack, table1, table2, metadata.kho_khan]);

  // Tự động tìm báo cáo mới nhất (tuần vừa tiến hành chỉnh sửa gần nhất) từ CSDL & localStorage khi ứng dụng khởi động hoặc reload (F5)
  useEffect(() => {
    if (!currentUser) return;

    const autoLoadLatestReportOnStart = async () => {
      setIsLoading(true);
      try {
        const userKey = currentUser.id;
        const lastEditedType = localStorage.getItem(`lastEditedReportType_${userKey}`) || localStorage.getItem(`lastReportType_${userKey}`);
        const lastEditedWeekStr = localStorage.getItem(`lastEditedWeek_${userKey}`);
        const lastEditedYearStr = localStorage.getItem(`lastEditedYear_${userKey}`);

        let targetWeek = lastEditedWeekStr ? parseInt(lastEditedWeekStr, 10) : metadata.tuan;
        let targetYear = lastEditedYearStr ? parseInt(lastEditedYearStr, 10) : metadata.nam;
        let targetType = lastEditedType || 'SINGLE';

        // Truy vấn lịch sử báo cáo từ CSDL (đã sắp xếp theo updated_at DESC - tuần vừa chỉnh sửa gần nhất đứng đầu)
        try {
          const histRes = await fetchReportHistory(currentUser.department_id, currentUser.id);
          if (histRes && histRes.success && Array.isArray(histRes.reports) && histRes.reports.length > 0) {
            // Ưu tiên báo cáo thực sự có nhiệm vụ hoặc đã được lưu (có ngay_lap), loại bỏ dòng rỗng tự sinh trước đây
            const validReports = histRes.reports.filter((r: any) =>
              ((r.total_t1 || 0) + (r.total_t2 || 0) > 0) || Boolean(r.ngay_lap)
            );
            const mostRecentReport = validReports.length > 0 ? validReports[0] : histRes.reports[0];

            if (mostRecentReport && mostRecentReport.week_number && mostRecentReport.year) {
              targetWeek = Number(mostRecentReport.week_number);
              targetYear = Number(mostRecentReport.year);
              targetType = String(mostRecentReport.id || '').includes('consolidated') ? 'CONSOLIDATED_OFFICE' : 'SINGLE';

              localStorage.setItem(`lastEditedWeek_${userKey}`, String(targetWeek));
              localStorage.setItem(`lastEditedYear_${userKey}`, String(targetYear));
              localStorage.setItem(`lastEditedReportType_${userKey}`, targetType);
            }
          }
        } catch (dbErr) {
          console.warn('Không thể lấy lịch sử báo cáo mới nhất từ CSDL, dùng localStorage:', dbErr);
        }

        setMetadata(prev => ({
          ...prev,
          tuan: targetWeek,
          tuan_tiep: targetWeek + 1,
          nam: targetYear
        }));
        // Thể hiện tuần mới nhất luôn là tuần vừa tiến hành chỉnh sửa gần nhất
        setRecentlyCreatedWeek(targetWeek);

        if (targetType === 'CONSOLIDATED_OFFICE') {
          await loadConsolidatedReport(targetWeek, targetYear);
        } else {
          const personalReportId = `rpt_${userKey}_w${targetWeek}_${targetYear}`;
          await loadReportFromDB(currentUser.department_id, targetWeek, targetYear, personalReportId);
        }
      } catch (err) {
        console.warn('Lỗi autoLoadLatestReportOnStart:', err);
        const personalReportId = `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;
        await loadReportFromDB(currentUser.department_id, metadata.tuan, metadata.nam, personalReportId);
      } finally {
        setIsLoading(false);
        setIsInitialLoadDone(true);
      }
    };

    if (currentUser?.full_name) {
      setMetadata(prev => ({
        ...prev,
        nguoi_lap: currentUser.full_name,
        don_vi: currentUser.department_name || prev.don_vi
      }));
      setConsolidatedMeta(prev => ({
        ...prev,
        nguoi_lap_name: currentUser.full_name
      }));
    }

    autoLoadLatestReportOnStart();
  }, [currentUser?.id, currentUser?.department_id]);

  // Tải báo cáo khi người dùng chủ động chọn đổi Tuần / Năm trên dropdown sau khi đã khởi động xong
  useEffect(() => {
    if (currentUser && isInitialLoadDone) {
      localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(metadata.tuan));
      localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(metadata.nam));
      if (reportType === 'CONSOLIDATED_OFFICE') {
        loadConsolidatedReport(metadata.tuan, metadata.nam);
      } else {
        const targetId = `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;
        loadReportFromDB(currentUser.department_id, metadata.tuan, metadata.nam, targetId);
      }
    }
  }, [metadata.tuan, metadata.nam]);

  const loadReportFromDB = async (deptId: string, week: number, year: number, reportId?: string) => {
    setIsLoading(true);
    setReportType('SINGLE');
    if (currentUser?.id) {
      localStorage.setItem(`lastReportType_${currentUser.id}`, 'SINGLE');
      localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(week));
      localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(year));
    }
    const targetReportId = reportId || (currentUser?.id ? `rpt_${currentUser.id}_w${week}_${year}` : undefined);
    const res = await fetchReportDetail(deptId, week, year, targetReportId, currentUser?.id);

    let fetchedTable1: TaskTable1[] = [];
    let fetchedTable2: TaskTable2[] = [];

    if (res && res.success && res.data) {
      fetchedTable1 = res.data.table1 || [];
      fetchedTable2 = res.data.table2 || [];
    }

    // Tự động nạp Nhiệm vụ Phân Cấp được giao từ Kho Chung nếu có
    if (currentUser?.id) {
      try {
        const dirRes = await fetchSyncedDirectiveTasks(currentUser.id, week, year);
        if (dirRes && dirRes.success && Array.isArray(dirRes.directive_tasks)) {
          const dirItems: TaskTable1[] = dirRes.directive_tasks.map((dt: any) => ({
            id: `dir_${dt.id}`,
            noi_dung: dt.title,
            thoi_gian: dt.due_date || 'Chưa định',
            trien_khai: dt.completion_proof || dt.description || 'Đang triển khai chỉ đạo cấp trên',
            tien_do: dt.status === 'HOAN_THANH' ? 'Hoàn thành' : dt.status === 'DE_XUAT_GIA_HAN' ? 'Hoàn thành trễ' : 'Đang thực hiện',
            nhom: 'Thường xuyên',
            is_directive_task: true,
            assigner_name: dt.assigner_name || 'Lãnh đạo',
            task_code: dt.task_code,
            isEdited: false
          }));

          const existingIds = new Set(fetchedTable1.map(t => t.id));
          for (const item of dirItems) {
            if (!existingIds.has(item.id)) {
              fetchedTable1.unshift(item);
            }
          }
        }
      } catch (e) {
        console.warn('Không thể nạp nhiệm vụ chỉ đạo:', e);
      }
    }

    setIsLoading(false);

    if (res && res.success && res.data) {
      const valid1 = fetchedTable1.filter((t: any) => (t.noi_dung || '').trim().length > 0);
      const valid2 = fetchedTable2.filter((t: any) => (t.noi_dung || '').trim().length > 0);
      const hasAnyTask = valid1.length > 0 || valid2.length > 0;

      const meta = res.data.metadata;
      setUserPermission(meta.user_permission || 'OWNER');
      setLastSaveUpdatedAt(meta.updated_at || null);

      const loadedNguoiLap = meta.nguoi_lap;
      const isOldDefault = !loadedNguoiLap || loadedNguoiLap.includes('Nguyễn Thị Mai') || loadedNguoiLap === 'Chưa đăng nhập';
      const finalNguoiLap = isOldDefault ? (currentUser?.full_name || meta.nguoi_lap) : meta.nguoi_lap;
      const weekDates = getWeekDates(week, year);

      setMetadata(prev => ({
        ...prev,
        ...meta,
        tuan: week,
        tuan_tiep: week + 1,
        nam: year,
        tu_ngay: meta.tu_ngay || weekDates.tu_ngay,
        den_ngay: meta.den_ngay || weekDates.den_ngay,
        ngay_lap: toInputDate(meta.ngay_lap),
        don_vi: meta.don_vi || currentUser?.department_name,
        nguoi_lap: finalNguoiLap
      }));
      setTable1(fetchedTable1);
      setTable2(fetchedTable2);
      setInitialSnapshot({
        table1: JSON.parse(JSON.stringify(fetchedTable1)),
        table2: JSON.parse(JSON.stringify(fetchedTable2))
      });
      setHasLoadedData(hasAnyTask);
      setSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));

      // If this report is owned by someone else (e.g. Leader) and user is STAFF with EDIT permissions
      const key = `${week}_${year}_${meta.report_id}`;
      if (
        meta.user_permission === 'EDIT' &&
        meta.account_id !== currentUser?.id &&
        !hasPromptedChoiceSet.has(key)
      ) {
        setSharedChoiceData({
          ownerName: meta.nguoi_lap || 'Tổ trưởng',
          week,
          year,
          reportId: meta.report_id
        });
        setIsChoiceModalOpen(true);
        setHasPromptedChoiceSet(prev => new Set(prev).add(key));
      }
    } else {
      const weekDates = getWeekDates(week, year);
      setUserPermission('OWNER');
      setMetadata(prev => ({
        ...prev,
        report_id: `rpt_${currentUser?.id || 'user'}_w${week}_${year}`,
        tuan: week,
        tuan_tiep: week + 1,
        nam: year,
        tu_ngay: weekDates.tu_ngay,
        den_ngay: weekDates.den_ngay,
        ngay_lap: toInputDate(),
        don_vi: currentUser?.department_name || prev.don_vi,
        nguoi_lap: currentUser?.full_name || prev.nguoi_lap
      }));
      setTable1(fetchedTable1);
      setTable2([]);
      setInitialSnapshot({ table1: JSON.parse(JSON.stringify(fetchedTable1)), table2: [] });
      setHasLoadedData(fetchedTable1.length > 0);
      setSyncedAt("Tuần mới (Chưa lưu)");
    }
  };

  // Tạo báo cáo trắng sạch sẽ từ đầu cho tuần được chọn
  const handleStartBlankReport = () => {
    setRecentlyCreatedWeek(metadata.tuan);
    setTable1([
      {
        id: `t1_init_${Date.now()}`,
        noi_dung: '',
        thoi_gian: 'Trong tuần',
        trien_khai: '',
        tien_do: 'Đang thực hiện',
        nhom: 'Thường xuyên',
        isEdited: true
      }
    ]);
    setTable2([
      {
        id: `t2_init_${Date.now()}`,
        noi_dung: '',
        thoi_gian_du_kien: 'Trong tuần',
        san_pham_du_kien: '',
        nhom: 'Thường xuyên',
        isEdited: true
      }
    ]);
    setInitialSnapshot({ table1: [], table2: [] });
    setHasLoadedData(true);
    showToast(`Đã khởi tạo Báo cáo trắng Tuần ${metadata.tuan}/${metadata.nam} cho ${currentUser?.department_name}`);
  };

  // Nạp dữ liệu mẫu thử nghiệm khi người dùng chủ động bấm
  const handleLoadSampleData = () => {
    setTable1(initialDataSample.table1);
    setTable2(initialDataSample.table2);
    setInitialSnapshot({
      table1: JSON.parse(JSON.stringify(initialDataSample.table1)),
      table2: JSON.parse(JSON.stringify(initialDataSample.table2))
    });
    setHasLoadedData(true);
    setSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
    showToast('Đã nạp dữ liệu thử nghiệm!');
  };

  // Login Handler
  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('currentUser', JSON.stringify(user));
    } catch (e) {
      console.error('Lỗi khi lưu currentUser vào localStorage:', e);
    }

    // Xóa sạch dữ liệu nhiệm vụ của tài khoản cũ khỏi state React ngay lập tức
    setTable1([]);
    setTable2([]);
    setInitialSnapshot({ table1: [], table2: [] });
    setHasLoadedData(false);
    setReportType('SINGLE');

    setMetadata(prev => ({
      ...prev,
      report_id: `rpt_${user.id}_w${prev.tuan}_${prev.nam}`,
      don_vi: user.department_name,
      nguoi_lap: user.full_name
    }));
    setConsolidatedMeta(prev => ({
      ...prev,
      nguoi_lap_name: user.full_name
    }));
    showToast(`Đã chuyển sang tài khoản "${user.full_name}" (${user.department_code})`);
  };

  // Logout Handler
  const handleLogout = async () => {
    await logoutAccountApi();
    try {
      localStorage.removeItem('currentUser');
      localStorage.removeItem('lastReportType');
    } catch (e) { }
    setCurrentUser(null);
    setReportType('SINGLE');
    navigateRoute('dashboard');
    setMetadata(prev => ({
      ...prev,
      don_vi: "Chưa chọn phòng ban",
      nguoi_lap: "Chưa đăng nhập"
    }));
    setConsolidatedMeta(prev => ({
      ...prev,
      nguoi_lap_name: "Chưa đăng nhập"
    }));
    setTable1([]);
    setTable2([]);
    setInitialSnapshot({ table1: [], table2: [] });
    setHasLoadedData(false);
    setIsDirty(false);
    setIsLoginOpen(true);
    showToast('Đã đăng xuất tài khoản.', 'info');
  };

  // Nạp Báo cáo tuần tổng hợp Văn phòng (Nghị định 30)
  const loadConsolidatedReport = async (week: number, year: number, teamCode: 'VAN_THU' | 'CDS' | 'OFFICE_MASTER' = 'OFFICE_MASTER') => {
    setIsLoading(true);
    setReportType('CONSOLIDATED_OFFICE');
    setActiveTeamCode(teamCode);
    if (currentUser?.id) {
      localStorage.setItem(`lastReportType_${currentUser.id}`, 'CONSOLIDATED_OFFICE');
      localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(week));
      localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(year));
    }

    const res = await fetchConsolidatedReportDetail(week, year, currentUser?.department_id, currentUser?.id);
    setIsLoading(false);

    if (res && res.success && res.data) {
      const data = res.data;
      const rawNguoiLap = data.consolidated_meta?.nguoi_lap_name || data.metadata?.nguoi_lap;
      const finalNguoiLap = currentUser?.full_name || rawNguoiLap || metadata.nguoi_lap || '';
      const weekDates = getWeekDates(week, year);

      setMetadata(prev => ({
        ...prev,
        ...data.metadata,
        tuan: week,
        tuan_tiep: week + 1,
        nam: year,
        tu_ngay: data.metadata?.tu_ngay || weekDates.tu_ngay,
        den_ngay: data.metadata?.den_ngay || weekDates.den_ngay,
        ngay_lap: toInputDate(data.metadata?.ngay_lap),
        don_vi: 'VĂN PHÒNG',
        nguoi_lap: finalNguoiLap
      }));

      const loadedT1: TaskTable1[] = data.table1 || [];
      const loadedT2: TaskTable2[] = data.table2 || [];

      setTable1(loadedT1);
      setTable2(loadedT2);
      setInitialSnapshot({
        table1: JSON.parse(JSON.stringify(loadedT1)),
        table2: JSON.parse(JSON.stringify(loadedT2))
      });

      if (data.doc_inspection_stats) setDocInspectionStats(data.doc_inspection_stats);

      const metaObj = data.consolidated_meta || {};
      setConsolidatedMeta({
        to_truong_name: metaObj.to_truong_name || 'Trần Thuận Hòa',
        nguoi_lap_name: finalNguoiLap,
        pho_chanh_van_phong_name: metaObj.pho_chanh_van_phong_name || 'Nguyễn Đức Thắng',
        chanh_van_phong_name: metaObj.chanh_van_phong_name || 'Hoàng Văn Dương',
        ending_note: metaObj.ending_note || 'Trên đây là báo cáo tình hình thực hiện nhiệm vụ Tuần và kế hoạch thực hiện nhiệm vụ trọng tâm công tác Tuần tiếp theo. Kính trình Lãnh đạo phòng xem xét./.',
        show_pho_chanh_vp: metaObj.show_pho_chanh_vp !== false && metaObj.show_pho_chanh_vp !== 0
      });
      const rId = data.metadata?.report_id || (currentUser?.id ? `rpt_consolidated_office_${currentUser.id}_w${week}_${year}` : `rpt_consolidated_office_w${week}_${year}`);
      fetchReportSignaturesApi(rId).then(sigRes => {
        if (sigRes && sigRes.success) setReportSignatures(sigRes.signatures || []);
      });

      setHasLoadedData(true);
      showToast(`Đã nạp Form Báo cáo tuần tổng hợp Văn phòng (Nghị định 30) Tuần ${week}/${year}`);
    } else {
      showToast(`Tạo mới Báo cáo tuần tổng hợp Văn phòng Tuần ${week}/${year}`);
    }
  };

  // Select Report from History Drawer
  const handleSelectReportFromHistory = async (reportId: string, week: number, year: number) => {
    setMetadata(prev => ({ ...prev, tuan: week, tuan_tiep: week + 1, nam: year, report_id: reportId }));
    if (reportId.includes('consolidated')) {
      await loadConsolidatedReport(week, year);
    } else {
      setReportType('SINGLE');
      await loadReportFromDB(currentUser?.department_id || 'dept_vp', week, year, reportId);
    }

    try {
      const sigRes = await fetchReportSignaturesApi(reportId);
      if (sigRes && sigRes.success) {
        setReportSignatures(sigRes.signatures || []);
      }
    } catch (e) {
      console.warn('Lỗi nạp chữ ký:', e);
    }

    showToast(`Đã nạp báo cáo Tuần ${week}/${year}`);
  };

  // CORE ACTION: Kế thừa nhiệm vụ Thường xuyên & Chưa hoàn thành sang Tuần mới
  const handleConfirmCarryOver = async (selectedTaskIds?: string[]) => {
    if (!currentUser) return;
    setIsLoading(true);

    const res = await triggerCarryOver(
      currentUser.department_id,
      metadata.tuan,
      metadata.nam,
      currentUser.id,
      selectedTaskIds
    );

    setIsLoading(false);

    if (res && res.success) {
      const nextW = res.target_week;
      const nextY = res.target_year;
      setRecentlyCreatedWeek(nextW);
      localStorage.setItem(`lastEditedWeek_${currentUser.id}`, String(nextW));
      localStorage.setItem(`lastEditedYear_${currentUser.id}`, String(nextY));
      localStorage.setItem(`lastEditedReportType_${currentUser.id}`, reportType);
      setMetadata(prev => ({
        ...prev,
        tuan: nextW,
        tuan_tiep: nextW + 1,
        nam: nextY
      }));

      // QUAN TRỌNG: Bảo toàn đúng vị trí Form & Không gian làm việc khi kết chuyển sang tuần mới
      if (reportType === 'CONSOLIDATED_OFFICE') {
        await loadConsolidatedReport(nextW, nextY, activeTeamCode);
      } else {
        await loadReportFromDB(currentUser.department_id, nextW, nextY, res.new_report_id);
      }

      const formNameStr = reportType === 'CONSOLIDATED_OFFICE'
        ? (activeTeamCode === 'VAN_THU' ? 'Tổ Văn thư – Lưu trữ' : activeTeamCode === 'CDS' ? 'Tổ Chuyển đổi số' : 'Master Tổng Hợp NĐ30')
        : 'Form Báo cáo Đơn';

      showToast(`🎉 ${res.message}! Đã chuyển đến đúng vị trí ${formNameStr} ở Tuần ${nextW}.`);
    } else {
      alert("Lỗi khi kết chuyển: " + (res.error || "Không thể khởi tạo tuần mới"));
    }
  };

  // Import từ File Sheet (.xlsx / .csv)
  const handleImportFile = async (file: File) => {
    setIsLoading(true);
    try {
      const parsed = await parseExcelFile(file);
      setRecentlyCreatedWeek(metadata.tuan);
      if (currentUser?.id) {
        localStorage.setItem(`lastEditedWeek_${currentUser.id}`, String(metadata.tuan));
        localStorage.setItem(`lastEditedYear_${currentUser.id}`, String(metadata.nam));
        localStorage.setItem(`lastEditedReportType_${currentUser.id}`, reportType);
      }
      setTable1(parsed.table1);
      setTable2(parsed.table2);

      setInitialSnapshot({
        table1: JSON.parse(JSON.stringify(parsed.table1)),
        table2: JSON.parse(JSON.stringify(parsed.table2))
      });

      setHasLoadedData(true);
      const currentTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      setSyncedAt(currentTime);

      // Lưu tự động vào CSDL
      saveReportData({
        metadata: { ...metadata, department_id: currentUser?.department_id, account_id: currentUser?.id },
        table1: parsed.table1,
        table2: parsed.table2
      });

      showToast(`Đã import thành công tệp "${file.name}" (${parsed.table1.length + parsed.table2.length} nhiệm vụ)!`);
    } catch (err: any) {
      alert("Lỗi khi đọc file: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Export ra File Sheet (.xlsx)
  const handleExportExcel = () => {
    try {
      exportReportToExcel(metadata, table1, table2);
      showToast('Đã xuất file Excel báo cáo thành công!');
    } catch (err: any) {
      console.error('Error exporting Excel:', err);
      alert('Lỗi khi xuất file Excel: ' + (err?.message || err));
    }
  };

  // Đồng bộ lại từ CSDL
  const handleSync = async () => {
    if (currentUser) {
      await loadReportFromDB(currentUser.department_id, metadata.tuan, metadata.nam);
      showToast("Đã đồng bộ dữ liệu mới nhất từ CSDL!");
    }
  };

  // Toast thông báo đã chuyển sang ToastContext nổi không làm giật layout

  const handleReset = () => {
    handleSync();
  };

  // BR13: Khôi phục
  const handleRestore = () => {
    if (initialSnapshot.table1.length === 0 && initialSnapshot.table2.length === 0) {
      alert("Chưa có snapshot dữ liệu để khôi phục.");
      return;
    }
    setTable1(JSON.parse(JSON.stringify(initialSnapshot.table1)));
    setTable2(JSON.parse(JSON.stringify(initialSnapshot.table2)));
    showToast("Đã khôi phục dữ liệu về trạng thái ban đầu!");
  };

  // Xóa nhanh toàn bộ nhiệm vụ & kế hoạch tuần
  const handleClearAllTasks = () => {
    if (table1.length === 0 && table2.length === 0) {
      showToast("Báo cáo tuần hiện tại đã trống!");
      return;
    }
    setConfirmModalConfig({
      isOpen: true,
      title: 'Xóa toàn bộ báo cáo tuần',
      message: "⚠️ BẠN CÓ CHẮC CHẮN MUỐN XÓA TOÀN BỘ NHIỆM VỤ VÀ KẾ HOẠCH TRONG TUẦN NÀY KHÔNG?\n\nHành động này sẽ xóa tất cả công việc ở cả Bảng I và Bảng II.",
      type: 'danger',
      confirmText: 'Xóa toàn bộ',
      cancelText: 'Hủy bỏ',
      onConfirm: () => {
        setConfirmModalConfig(null);
        setTable1([]);
        setTable2([]);
        showToast("Đã xóa sạch toàn bộ nội dung công việc & kế hoạch tuần này!");
      },
      onCancel: () => setConfirmModalConfig(null)
    });
  };

  const handleClearTable1 = () => {
    if (table1.length === 0) return;
    setConfirmModalConfig({
      isOpen: true,
      title: 'Xóa sạch Bảng I',
      message: "⚠️ Bạn có chắc chắn muốn xóa tất cả nhiệm vụ trong BẢNG I (Kết quả thực hiện công tác) không?",
      type: 'danger',
      confirmText: 'Xóa Bảng I',
      cancelText: 'Hủy bỏ',
      onConfirm: () => {
        setConfirmModalConfig(null);
        setTable1([]);
        showToast("Đã xóa toàn bộ nhiệm vụ Bảng I!");
      },
      onCancel: () => setConfirmModalConfig(null)
    });
  };

  const handleClearTable2 = () => {
    if (table2.length === 0) return;
    setConfirmModalConfig({
      isOpen: true,
      title: 'Xóa sạch Bảng II',
      message: "⚠️ Bạn có chắc chắn muốn xóa tất cả kế hoạch trong BẢNG II (Kế hoạch tuần tiếp theo) không?",
      type: 'danger',
      confirmText: 'Xóa Bảng II',
      cancelText: 'Hủy bỏ',
      onConfirm: () => {
        setConfirmModalConfig(null);
        setTable2([]);
        showToast("Đã xóa toàn bộ kế hoạch Bảng II!");
      },
      onCancel: () => setConfirmModalConfig(null)
    });
  };

  const handleScrollToRow = (rowId: string) => {
    setHighlightedRowId(rowId);
    const element = document.getElementById(`row_${rowId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => {
      setHighlightedRowId(null);
    }, 2000);
  };

  // Kế thừa bằng Kanban Planner
  // Kế thừa bằng Kanban Planner
  const handleConfirmKanbanPlan = async (
    plannedTasks: KanbanTaskItem[],
    completedTasks: KanbanTaskItem[],
    cancelledTasks: KanbanTaskItem[]
  ) => {
    if (!currentUser) return;
    setIsLoading(true);

    const targetWeek = metadata.tuan + 1;
    const targetYear = metadata.nam;
    const isConsolidated = reportType === 'CONSOLIDATED_OFFICE';
    const targetReportId = isConsolidated
      ? (currentUser?.id ? `rpt_consolidated_office_${currentUser.id}_w${targetWeek}_${targetYear}` : `rpt_consolidated_office_w${targetWeek}_${targetYear}`)
      : `rpt_${currentUser.id}_w${targetWeek}_${targetYear}`;

    // Hàm xác định Bảng I hay Bảng II cho nhiệm vụ kế hoạch
    const isTable2Task = (t: KanbanTaskItem) => {
      if (t.targetTable === 2) return true;
      if (t.targetTable === 1) return false;
      // Mặc định: Nếu nhiệm vụ có nguồn từ BẢNG II (Kế hoạch tuần trước) thì giữ nguyên ở BẢNG II
      return t.originalTable === 2 || t.source === 'planned_table2';
    };

    // Tách các nhiệm vụ được gán vào Bảng I (thực hiện) vs Bảng II (kế hoạch tiếp theo)
    const table1Candidates = plannedTasks.filter(t => !isTable2Task(t));
    const table2Candidates = plannedTasks.filter(t => isTable2Task(t));

    // Table 1 (Nhiệm vụ thực hiện tuần mới - BẢNG I)
    const newTable1: TaskTable1[] = table1Candidates.map((t, idx) => ({
      id: `t1_kb_${t.id}_${idx}`,
      noi_dung: t.noi_dung,
      nhom: (t.nhom === 'Đột xuất' ? 'Đột xuất' : 'Thường xuyên') as 'Thường xuyên' | 'Đột xuất',
      thoi_gian: t.thoi_gian || 'Trong tuần',
      trien_khai: t.trien_khai || 'Triển khai theo kế hoạch Kanban',
      tien_do: t.tien_do || 'Đang thực hiện',
      san_pham: t.san_pham || '',
      is_starred: Boolean(t.is_starred),
      is_recurring: Boolean(t.is_recurring),
      team_code: t.team_code || 'VAN_THU',
      parent_task_id: t.parent_task_id || null
    }));

    // Table 2 (Kế hoạch tuần tiếp - BẢNG II) - Chỉ đưa các nhiệm vụ thuộc Bảng II
    const newTable2: TaskTable2[] = table2Candidates.map((t, idx) => ({
      id: `t2_kb_${t.id}_${idx}`,
      noi_dung: t.noi_dung,
      nhom: (t.nhom === 'Đột xuất' ? 'Đột xuất' : 'Thường xuyên') as 'Thường xuyên' | 'Đột xuất',
      thoi_gian_du_kien: t.thoi_gian || 'Trong tuần',
      san_pham_du_kien: t.san_pham_du_kien || 'Kế hoạch công tác',
      is_starred: Boolean(t.is_starred),
      is_recurring: Boolean(t.is_recurring),
      team_code: t.team_code || 'VAN_THU',
      parent_task_id: t.parent_task_id || null
    }));

    // Cập nhật trạng thái Hoàn thành / Hủy cho nhiệm vụ tuần hiện tại
    let updatedTable1 = [...table1];
    completedTasks.forEach(t => {
      const idx = updatedTable1.findIndex(item => item.id === t.parent_task_id || item.noi_dung === t.noi_dung);
      if (idx !== -1) {
        updatedTable1[idx] = { ...updatedTable1[idx], tien_do: 'Hoàn thành' };
      }
    });

    cancelledTasks.forEach(t => {
      const idx = updatedTable1.findIndex(item => item.id === t.parent_task_id || item.noi_dung === t.noi_dung);
      if (idx !== -1) {
        updatedTable1[idx] = { ...updatedTable1[idx], tien_do: 'Hủy / Kết thúc' };
      }
    });

    // 1. Save current week report with updated completed/cancelled tasks
    if (isConsolidated) {
      const currentReportId = metadata.report_id || (currentUser?.id ? `rpt_consolidated_office_${currentUser.id}_w${metadata.tuan}_${metadata.nam}` : `rpt_consolidated_office_w${metadata.tuan}_${metadata.nam}`);
      await saveConsolidatedReportData({
        metadata: {
          ...metadata,
          report_id: currentReportId,
          department_id: currentUser.department_id,
          account_id: currentUser.id
        },
        table1: updatedTable1,
        table2,
        doc_inspection_stats: docInspectionStats,
        consolidated_meta: consolidatedMeta
      });
    } else {
      const currentReportId = metadata.report_id || `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;
      await saveReportData({
        metadata: {
          ...metadata,
          report_id: currentReportId,
          department_id: currentUser.department_id,
          account_id: currentUser.id
        },
        table1: updatedTable1,
        table2
      });
    }

    // 2. Save target week report & update UI state
    const targetMetadata: ReportMetadata = {
      ...metadata,
      report_id: targetReportId,
      tuan: targetWeek,
      tuan_tiep: targetWeek + 1,
      nam: targetYear
    };

    setMetadata(targetMetadata);
    setRecentlyCreatedWeek(targetWeek);
    setTable1(newTable1);
    setTable2(newTable2);
    setInitialSnapshot({
      table1: JSON.parse(JSON.stringify(newTable1)),
      table2: JSON.parse(JSON.stringify(newTable2))
    });
    setHasLoadedData(true);

    if (isConsolidated) {
      await saveConsolidatedReportData({
        metadata: {
          ...targetMetadata,
          department_id: currentUser.department_id,
          account_id: currentUser.id
        },
        table1: newTable1,
        table2: newTable2,
        doc_inspection_stats: docInspectionStats,
        consolidated_meta: consolidatedMeta
      });
      localStorage.setItem(`lastReportType_${currentUser.id}`, 'CONSOLIDATED_OFFICE');
      localStorage.setItem(`lastEditedReportType_${currentUser.id}`, 'CONSOLIDATED_OFFICE');
      localStorage.setItem(`lastEditedWeek_${currentUser.id}`, String(targetWeek));
      localStorage.setItem(`lastEditedYear_${currentUser.id}`, String(targetYear));
      localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(targetWeek));
      localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(targetYear));
    } else {
      await saveReportData({
        metadata: {
          ...targetMetadata,
          department_id: currentUser.department_id,
          account_id: currentUser.id
        },
        table1: newTable1,
        table2: newTable2
      });
      localStorage.setItem(`lastReportType_${currentUser.id}`, 'SINGLE');
      localStorage.setItem(`lastEditedReportType_${currentUser.id}`, 'SINGLE');
      localStorage.setItem(`lastEditedWeek_${currentUser.id}`, String(targetWeek));
      localStorage.setItem(`lastEditedYear_${currentUser.id}`, String(targetYear));
      localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(targetWeek));
      localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(targetYear));
    }

    setIsLoading(false);
    showToast(`🎯 Khởi tạo Báo cáo Tuần ${targetWeek}/${targetYear} thành công bằng Kanban! (${plannedTasks.length} kế hoạch, ${completedTasks.length} hoàn thành, ${cancelledTasks.length} hủy)`);
  };

  // Lưu Báo Cáo vào CSDL (Tự động nhận diện loại Form Single / Consolidated NĐ30)
  const handleSaveReport = async () => {
    if (!currentUser) return;
    setIsLoading(true);

    if (reportType === 'CONSOLIDATED_OFFICE') {
      const masterReportId = `rpt_consolidated_office_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;
      const res = await saveConsolidatedReportData({
        metadata: {
          ...metadata,
          report_id: masterReportId,
          ngay_lap: toInputDate(metadata.ngay_lap),
          department_id: currentUser.department_id,
          account_id: currentUser.id
        },
        table1,
        table2,
        doc_inspection_stats: docInspectionStats,
        consolidated_meta: consolidatedMeta
      });
      setIsLoading(false);
      if (res && res.success) {
        const finalReportId = res.report_id || masterReportId;
        const savedNgayLap = toInputDate(res.ngay_lap || metadata.ngay_lap);
        const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        setSyncedAt(nowStr);
        // Thể hiện tuần mới nhất luôn là tuần vừa tiến hành chỉnh sửa gần nhất
        setRecentlyCreatedWeek(metadata.tuan);
        setMetadata(prev => ({
          ...prev,
          report_id: finalReportId,
          ngay_lap: savedNgayLap
        }));
        if (res.table1) setTable1(res.table1);
        if (res.table2) setTable2(res.table2);
        setInitialSnapshot({
          table1: JSON.parse(JSON.stringify(res.table1 || table1)),
          table2: JSON.parse(JSON.stringify(res.table2 || table2))
        });
        setLastSaveUpdatedAt(new Date().toISOString());
        setHasLoadedData(true);
        localStorage.setItem(`lastReportType_${currentUser.id}`, 'CONSOLIDATED_OFFICE');
        localStorage.setItem(`lastEditedReportType_${currentUser.id}`, 'CONSOLIDATED_OFFICE');
        localStorage.setItem(`lastEditedWeek_${currentUser.id}`, String(metadata.tuan));
        localStorage.setItem(`lastEditedYear_${currentUser.id}`, String(metadata.nam));
        localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(metadata.tuan));
        localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(metadata.nam));
        showToast('🎉 Đã lưu thành công Báo cáo tuần tổng hợp Văn phòng (Nghị định 30)!');
      } else {
        alert('Lỗi khi lưu Báo cáo tổng hợp: ' + (res?.error || 'Không thể lưu'));
      }
      return;
    }

    const targetReportId = `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;

    const payload = {
      metadata: {
        ...metadata,
        report_id: targetReportId,
        ngay_lap: toInputDate(metadata.ngay_lap),
        department_id: currentUser.department_id,
        account_id: currentUser.id,
        tuan: metadata.tuan,
        nam: metadata.nam
      },
      table1,
      table2,
      client_last_updated_at: lastSaveUpdatedAt,
      client_version: reportVersion
    };

    let res = await saveReportData(payload);

    // Concurrency conflict check
    if (res && res.conflict) {
      setIsLoading(false);
      const userConfirm = window.confirm(`${res.message}\n\nBạn có muốn GHI ĐÈ thay đổi của bạn lên CSDL không?`);
      if (userConfirm) {
        setIsLoading(true);
        res = await saveReportData({ ...payload, force_save: true });
      } else {
        showToast('Đã hủy lưu để giữ dữ liệu CSDL.', 'info');
        return;
      }
    }

    setIsLoading(false);

    if (res && res.success) {
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const savedNgayLap = toInputDate(res.ngay_lap || metadata.ngay_lap);
      setSyncedAt(nowStr);
      setIsDirty(false);
      if (res.version) setReportVersion(Number(res.version));
      setRecentlyCreatedWeek(metadata.tuan);
      setMetadata(prev => ({
        ...prev,
        report_id: targetReportId,
        ngay_lap: savedNgayLap
      }));
      setLastSaveUpdatedAt(res.updated_at || new Date().toISOString());
      setInitialSnapshot({
        table1: JSON.parse(JSON.stringify(table1)),
        table2: JSON.parse(JSON.stringify(table2))
      });
      setHasLoadedData(true);
      localStorage.setItem(`lastReportType_${currentUser.id}`, 'SINGLE');
      localStorage.setItem(`lastEditedReportType_${currentUser.id}`, 'SINGLE');
      localStorage.setItem(`lastEditedWeek_${currentUser.id}`, String(metadata.tuan));
      localStorage.setItem(`lastEditedYear_${currentUser.id}`, String(metadata.nam));
      localStorage.setItem(`lastActiveWeek_${currentUser.id}`, String(metadata.tuan));
      localStorage.setItem(`lastActiveYear_${currentUser.id}`, String(metadata.nam));
      showToast(`Đã lưu Báo cáo Tuần ${metadata.tuan}/${metadata.nam} (${table1.length + table2.length} nhiệm vụ)!`, 'success');
    } else {
      showToast('Lỗi khi lưu báo cáo: ' + (res.error || 'Không thể kết nối máy chủ CSDL'), 'error');
    }
  };

  // Gửi tóm tắt báo cáo qua Zalo / Webhook (hoặc copy sẵn vào clipboard)
  const handleSendZaloSummary = async () => {
    const doneCount = table1.filter((t) => (t.tien_do || '').toLowerCase().includes('hoàn thành')).length;
    const summaryText = `BÁO CÁO TUẦN ${metadata.tuan}/${metadata.nam} - ${metadata.don_vi || 'Văn phòng'}\nNgười lập: ${metadata.nguoi_lap}\n• Bảng I: ${doneCount}/${table1.length} nhiệm vụ hoàn thành\n• Bảng II: ${table2.length} kế hoạch tuần tới\n• Khó khăn: ${metadata.kho_khan || 'Không'}`;
    const res = await sendExternalNotificationApi({
      channel: 'zalo',
      title: `Báo cáo Tuần ${metadata.tuan}/${metadata.nam}`,
      message: `Cập nhật từ ${currentUser?.full_name || metadata.nguoi_lap}`,
      report_summary: summaryText
    });
    if (res.success) {
      if (!res.delivered && res.fallback_text && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(res.fallback_text);
          showToast('Đã sao chép tóm tắt báo cáo vào Clipboard (chưa cấu hình Webhook Zalo).', 'info');
          return;
        } catch {}
      }
      showToast(res.message || 'Đã gửi thông báo Zalo/Webhook thành công!', 'success');
    } else {
      showToast(res.error || 'Không thể gửi thông báo ngoài', 'error');
    }
  };

  // Tự động lưu nháp (Autosave sau 5 giây dừng thao tác khi đang mở Editor & không khóa)
  useEffect(() => {
    const isLocked =
      userPermission === 'VIEW' ||
      ((metadata as any).approval_status === 'APPROVED' && currentUser?.role !== 'ADMIN');
    if (!isDirty || activeRoute !== 'editor' || !hasLoadedData || !currentUser || isLocked || isLoading) {
      return;
    }
    const timer = window.setTimeout(async () => {
      setIsAutoSaving(true);
      try {
        await handleSaveReport();
      } finally {
        setIsAutoSaving(false);
      }
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [isDirty, activeRoute, hasLoadedData, currentUser, userPermission, metadata, table1, table2]);

  // Phím tắt Ctrl+S (chỉ chạy trong Editor khi không mở modal) & Ctrl+Z / Ctrl+Y
  useEffect(() => {
    const anyModalOpen =
      isPreviewOpen || isLoginOpen || isAdminOpen || isMonthlyReportOpen ||
      isKanbanPlannerOpen || isStandaloneTaskKanbanOpen || isDigitalSignatureOpen ||
      isApprovalChainOpen || isCommandPaletteOpen;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeRoute !== 'editor' || anyModalOpen) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveReport();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeRoute, currentUser, metadata, table1, table2, reportType, docInspectionStats, consolidatedMeta,
    isPreviewOpen, isLoginOpen, isAdminOpen, isMonthlyReportOpen, isKanbanPlannerOpen,
    isStandaloneTaskKanbanOpen, isDigitalSignatureOpen, isApprovalChainOpen, isCommandPaletteOpen,
    handleUndo, handleRedo
  ]);

  // Xuất file Word .docx
  const handleGenerateWord = async () => {
    if (!hasLoadedData || (table1.length === 0 && table2.length === 0)) {
      alert("Vui lòng Import File Sheet hoặc Đồng bộ dữ liệu trước khi xuất báo cáo!");
      return;
    }
    if (reportType === 'CONSOLIDATED_OFFICE') {
      await exportConsolidatedWordReport({
        metadata: {
          ...metadata,
          don_vi: 'VĂN PHÒNG',
          nguoi_lap: currentUser?.full_name || metadata.nguoi_lap
        },
        table1,
        table2,
        doc_inspection_stats: docInspectionStats,
        consolidated_meta: consolidatedMeta
      });
    } else {
      exportWordReport({
        metadata: {
          ...metadata,
          don_vi: currentUser?.department_name || metadata.don_vi,
          nguoi_lap: currentUser?.full_name || metadata.nguoi_lap
        },
        table1,
        table2
      });
    }
  };

  const isEditorReadOnly =
    userPermission === 'VIEW' ||
    ((metadata as any).approval_status === 'APPROVED' && currentUser?.role !== 'ADMIN');

  const handleReopenCurrentReport = async () => {
    if (!metadata.report_id) return;
    const res = await reopenReportApi(metadata.report_id, 'Admin mở khóa chỉnh sửa');
    if (res.success) {
      setMetadata((prev) => ({ ...prev, approval_status: 'DRAFT', status: 'DRAFT' } as any));
      showToast('Đã mở khóa báo cáo về trạng thái Nháp để chỉnh sửa.', 'success');
    } else {
      showToast(res.error || 'Không thể mở khóa báo cáo', 'error');
    }
  };

  return (
    <div className="flex h-screen overflow-hidden text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
      {/* SIDEBAR ĐIỀU HƯỚNG HIỆN ĐẠI */}
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={handleSidebarNavigate}
        currentUser={currentUser}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => {
          setSidebarCollapsed((prev) => {
            const next = !prev;
            try { localStorage.setItem('sidebar_collapsed', next ? '1' : '0'); } catch {}
            return next;
          });
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingApprovalCount={pendingApprovalCount}
        pendingWorkflowCount={pendingWorkflowCount}
      />

      {/* CỘT NỘI DUNG CHÍNH */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* HEADER MẢNH THÍCH ỨNG SÁNG/TỐI */}
        <Header
          currentUser={currentUser}
          activeRoute={activeRoute}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenLogin={() => setIsLoginOpen(true)}
          onOpenProfile={() => setIsUserProfileOpen(true)}
          onOpenSignatureSetup={() => setIsSignatureSetupOpen(true)}
          onNavigate={handleSidebarNavigate}
          onLogout={handleLogout}
          weekContextLabel={`Tuần ${metadata.tuan}/${metadata.nam}`}
          onSelectNotificationReport={(reportId) => {
            fetchReportDetail('', 0, 0, reportId, currentUser?.id).then((res) => {
              if (res && res.success && res.data) {
                const isCons = String(reportId).includes('consolidated');
                setReportType(isCons ? 'CONSOLIDATED_OFFICE' : 'SINGLE');
                setMetadata({
                  ...res.data.metadata,
                  don_vi: res.data.metadata.don_vi,
                  nguoi_lap: res.data.metadata.nguoi_lap
                });
                if (res.data.metadata.version) setReportVersion(Number(res.data.metadata.version));
                setUserPermission(res.data.metadata.user_permission || 'VIEW');
                setTable1(res.data.table1 || []);
                setTable2(res.data.table2 || []);
                setHasLoadedData(true);
                setIsDirty(false);
                navigateRoute('editor');
                showToast(`Đã mở Báo cáo Tuần ${res.data.metadata.tuan}/${res.data.metadata.nam}`, 'info');
              }
            });
          }}
        />

        {/* MÀN HÌNH CHÍNH THEO ROUTE */}
        {activeRoute === 'approvals' ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải...</div>}>
              <ApprovalsWorkspace
                currentUser={currentUser}
                onPendingCountChange={setPendingApprovalCount}
                onOpenReportForReview={(report) => {
                  handleSelectReportFromHistory(report.id, report.week_number, report.year);
                  navigateRoute('editor');
                }}
                onOpenDigitalSign={(report) => {
                  setMetadata((prev) => ({ ...prev, report_id: report.id, tuan: report.week_number, nam: report.year }));
                  setIsDigitalSignatureOpen(true);
                }}
              />
            </Suspense>
          </div>
        ) : activeRoute === 'workflow' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải...</div>}>
              <WorkflowWorkspace
                currentUser={currentUser}
                departments={departments}
                initialTaskId={workflowOpenTaskId}
                onClearInitialTaskId={() => setWorkflowOpenTaskId(null)}
                onFillWeeklyReport={(payload) => {
                  setMetadata((prev) => ({
                    ...prev,
                    tuan: payload.week,
                    nam: payload.year,
                    don_vi: payload.departmentName || prev.don_vi
                  }));
                  if (payload.table1Tasks.length > 0) {
                    setTable1((prev) => {
                      const existingTitles = new Set(prev.map((x) => x.noi_dung));
                      const additions = payload.table1Tasks.filter((t) => !existingTitles.has(t.noi_dung));
                      return [...prev, ...additions];
                    });
                  }
                  if (payload.table2Tasks.length > 0) {
                    setTable2((prev) => {
                      const existingTitles = new Set(prev.map((x) => x.noi_dung));
                      const additions = payload.table2Tasks.filter((t) => !existingTitles.has(t.noi_dung));
                      return [...prev, ...additions];
                    });
                  }
                  setHasLoadedData(true);
                  setIsDirty(true);
                  navigateRoute('editor');
                  showToast(
                    `Đã chốt kỳ Tuần ${payload.week}/${payload.year} (${payload.departmentName}) và điền ${payload.table1Tasks.length} việc vào Bảng I, ${payload.table2Tasks.length} việc vào Bảng II!`,
                    'success'
                  );
                }}
              />
            </Suspense>
          </div>
        ) : activeRoute === 'team-overview' && (getUserTier(currentUser) !== 'CHUYEN_VIEN' || String(currentUser?.role || '').toUpperCase() === 'ADMIN') ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải...</div>}>
              <TeamOverviewWorkspace
                currentUser={currentUser}
                departments={departments}
                onOpenTask={(taskId) => {
                  setWorkflowOpenTaskId(taskId);
                  navigateRoute('workflow');
                }}
              />
            </Suspense>
          </div>
        ) : activeRoute === 'pending-approvals' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải...</div>}>
              <PendingApprovalsWorkspace
                currentUser={currentUser}
                departments={departments}
                onPendingCountChange={setPendingWorkflowCount}
                onOpenTask={(taskId) => {
                  setWorkflowOpenTaskId(taskId);
                  navigateRoute('workflow');
                }}
              />
            </Suspense>
          </div>
        ) : activeRoute === 'planner' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải bảng Kanban...</div>}>
              <KanbanWorkspace
                currentUser={currentUser}
                departments={departments}
                onOpenTask={(taskId) => {
                  setWorkflowOpenTaskId(taskId);
                  navigateRoute('workflow');
                }}
                onFillWeeklyReport={(payload) => {
                  setMetadata((prev) => ({
                    ...prev,
                    tuan: payload.week,
                    nam: payload.year,
                    don_vi: payload.departmentName || prev.don_vi
                  }));
                  if (payload.table1Tasks.length > 0) {
                    setTable1((prev) => {
                      const existingTitles = new Set(prev.map((x) => x.noi_dung));
                      const additions = payload.table1Tasks.filter((t) => !existingTitles.has(t.noi_dung));
                      return [...prev, ...additions];
                    });
                  }
                  if (payload.table2Tasks.length > 0) {
                    setTable2((prev) => {
                      const existingTitles = new Set(prev.map((x) => x.noi_dung));
                      const additions = payload.table2Tasks.filter((t) => !existingTitles.has(t.noi_dung));
                      return [...prev, ...additions];
                    });
                  }
                  setHasLoadedData(true);
                  setIsDirty(true);
                  navigateRoute('editor');
                  showToast(
                    `Đã đồng bộ từ Kanban sang Báo cáo Tuần ${payload.week}/${payload.year} (${payload.table1Tasks.length} việc Bảng I, ${payload.table2Tasks.length} việc Bảng II)!`,
                    'success'
                  );
                }}
              />
            </Suspense>
          </div>
        ) : activeRoute === 'guide' ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải hướng dẫn...</div>}>
              <GuideWorkspace onNavigate={navigateRoute} />
            </Suspense>
          </div>
        ) : activeRoute === 'settings' ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Đang tải...</div>}>
              <SettingsWorkspace
                currentUser={currentUser}
                onOpenProfileModal={() => setIsUserProfileOpen(true)}
                onOpenSignatureSetup={() => setIsSignatureSetupOpen(true)}
              />
            </Suspense>
          </div>
        ) : activeRoute === 'dashboard' ? (
          <div className="flex-1 overflow-y-auto">
            <HomeDashboard
              currentUser={currentUser}
              departments={departments}
              table1={table1}
              table2={table2}
              currentWeek={metadata.tuan}
              onNavigateToEditor={() => {
                if (!hasLoadedData) {
                  handleStartBlankReport();
                }
                navigateRoute('editor');
              }}
              onOpenTaskDetail={(task) => {
                setActiveMainDetailTask({
                  id: task.id || 'dt_' + Date.now(),
                  noi_dung: task.title || task.noi_dung || '',
                  nhom: task.group || task.nhom || 'Thường xuyên',
                  thoi_gian: task.dueDate || task.thoi_gian || 'Trong tuần',
                  trien_khai: task.content || task.trien_khai || '',
                  tien_do: task.statusLabel || task.tien_do || 'Đang thực hiện',
                  san_pham: task.san_pham || '',
                  file_minh_chung: task.proofUrl || task.file_minh_chung || '',
                  file_original_name: task.file_original_name || '',
                  source: 'unfinished_table1'
                });
                setActiveMainDetailMode('view');
              }}
              onEditTask={(task) => {
                setActiveMainDetailTask({
                  id: task.id || 'dt_' + Date.now(),
                  noi_dung: task.title || task.noi_dung || '',
                  nhom: task.group || task.nhom || 'Thường xuyên',
                  thoi_gian: task.dueDate || task.thoi_gian || 'Trong tuần',
                  trien_khai: task.content || task.trien_khai || '',
                  tien_do: task.statusLabel || task.tien_do || 'Đang thực hiện',
                  san_pham: task.san_pham || '',
                  file_minh_chung: task.proofUrl || task.file_minh_chung || '',
                  file_original_name: task.file_original_name || '',
                  source: 'unfinished_table1'
                });
                setActiveMainDetailMode('edit');
              }}
              onDeleteTask={(taskId) => {
                const cleanId = taskId.replace(/^t1_/, '').replace(/^t2_/, '').replace(/^sa_/, '');
                setTable1(prev => prev.filter(item => item.id !== cleanId && item.id !== taskId));
                setTable2(prev => prev.filter(item => item.id !== cleanId && item.id !== taskId));
                showToast('Đã xóa nhiệm vụ khỏi danh sách báo cáo tuần!', 'info');
              }}
              onOpenStandaloneKanban={() => setIsStandaloneTaskKanbanOpen(true)}
            />
          </div>
        ) : (
          <>
            {/* THANH CÔNG CỤ EDITOR GỌN 1 TẦNG 56px */}
            <Toolbar
              metadata={metadata}
              setMetadata={setMetadata}
              recentlyCreatedWeek={recentlyCreatedWeek}
              onSync={handleSync}
              onReset={handleReset}
              onRestore={handleRestore}
              syncedAt={syncedAt}
              totalTasks={table1.length + table2.length}
              onGenerateWord={handleGenerateWord}
              onOpenPreview={() => setIsPreviewOpen(true)}
              onOpenGuide={() => setIsGuideOpen(true)}
              isLoading={isLoading}
              onImportFile={handleImportFile}
              onExportExcel={handleExportExcel}
              onClearAll={handleClearAllTasks}
              onOpenSendZalo={handleSendZaloSummary}
              currentUser={currentUser}
              userPermission={userPermission}
              onOpenLogin={() => setIsLoginOpen(true)}
              onOpenHistory={() => setIsHistoryOpen(true)}
              onOpenCarryOver={() => setIsCarryOverOpen(true)}
              onOpenKanbanPlanner={() => setIsKanbanPlannerOpen(true)}
              onOpenStandaloneTaskKanban={() => {
                setStandaloneTaskInitialTab('management');
                setIsStandaloneTaskKanbanOpen(true);
              }}
              onOpenAdmin={() => setIsAdminOpen(true)}
              onOpenShare={() => setIsShareOpen(true)}
              onSave={handleSaveReport}
              onSwitchToPersonalReport={() => {
                if (!currentUser) return;
                setReportType('SINGLE');
                const personalReportId = `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;
                loadReportFromDB(currentUser.department_id, metadata.tuan, metadata.nam, personalReportId);
                showToast(`Đã chuyển sang Báo cáo Cá nhân của bạn cho Tuần ${metadata.tuan}!`, 'info');
              }}
              reportType={reportType}
              activeTeamCode={activeTeamCode}
              onOpenReportChoice={() => setIsChoiceModalOpen(true)}
              onSelectTeamCode={(team) => {
                setActiveTeamCode(team);
                showToast(`Đã chuyển sang góc nhìn: ${team === 'VAN_THU' ? 'Tổ Văn thư - Lưu trữ' : team === 'CDS' ? 'Tổ Chuyển đổi số' : 'Master Tổng Hợp NĐ30'}`, 'info');
              }}
              onOpenDocInspectionModal={() => setIsDocInspectionModalOpen(true)}
              onOpenSignatureSetup={() => setIsSignatureSetupOpen(true)}
              onOpenApprovalChain={() => setIsApprovalChainOpen(true)}
              onOpenDigitalSignature={() => setIsDigitalSignatureOpen(true)}
              onOpenMonthlyReport={() => setIsMonthlyReportOpen(true)}
              isDirty={isDirty}
              isAutoSaving={isAutoSaving}
              approvalStatus={(metadata as any).approval_status || 'DRAFT'}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
            />

            {/* NỘI DUNG CHÍNH (Layout Grid Editor) */}
            <main className="flex-1 overflow-y-auto lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-12 gap-0 relative min-h-0">
              {!hasLoadedData ? (
                /* Màn hình khởi tạo chưa có dữ liệu */
                <div className="col-span-12 flex flex-col items-center justify-center p-4 sm:p-8 bg-slate-50/80 dark:bg-slate-950/90 overflow-y-auto transition-colors duration-300">
                  <div className="max-w-4xl w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-4 sm:p-8 space-y-6 text-center transition-colors duration-300">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-50 dark:bg-slate-800 text-[#005dac] dark:text-blue-400 border border-blue-100 dark:border-slate-700 shadow-2xs mb-2">
                      <FileSpreadsheet className="w-8 h-8" />
                    </div>

                    <div>
                      <h2 className="text-xl font-extrabold text-[#001e30] dark:text-white tracking-tight">
                        BÁO CÁO TUẦN {metadata.tuan}/{metadata.nam} - {currentUser?.department_name || 'ĐƠN VỊ'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl mx-auto leading-relaxed">
                        Chưa có dữ liệu báo cáo cho tuần này. Bạn có thể tạo báo cáo mới, lập kế hoạch dạng Kanban kéo thả, kế thừa nhiệm vụ dở dang từ tuần trước hoặc import từ tệp Excel.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 max-w-3xl mx-auto pt-2">
                      <button
                        onClick={handleStartBlankReport}
                        className="flex flex-col items-center justify-center p-4 bg-gradient-to-br from-blue-600 to-[#005dac] hover:from-blue-700 hover:to-[#004786] text-white rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02] group"
                      >
                        <PlusCircle className="w-6 h-6 text-blue-100 mb-1.5 group-hover:scale-110 transition-transform" />
                        <span className="font-bold text-xs">Tạo Báo Cáo Mới</span>
                        <span className="text-[10px] text-blue-100 mt-0.5">Soạn thảo trắng sạch</span>
                      </button>

                      <button
                        onClick={() => setIsKanbanPlannerOpen(true)}
                        className="flex flex-col items-center justify-center p-4 bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-700 hover:from-indigo-700 hover:to-purple-800 text-white rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02] group"
                      >
                        <Layout className="w-6 h-6 text-purple-200 mb-1.5 group-hover:scale-110 transition-transform" />
                        <span className="font-bold text-xs">Kế Hoạch Kanban</span>
                        <span className="text-[10px] text-purple-200 mt-0.5">Phân loại kéo thả mượt mà</span>
                      </button>

                      <button
                        onClick={() => setIsCarryOverOpen(true)}
                        className="flex flex-col items-center justify-center p-4 bg-gradient-to-br from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02] group"
                      >
                        <Sparkles className="w-6 h-6 text-amber-100 mb-1.5 group-hover:scale-110 transition-transform" />
                        <span className="font-bold text-xs">Kế thừa Nhiệm vụ</span>
                        <span className="text-[10px] text-amber-100 mt-0.5">Lấy việc dở dang tuần trước</span>
                      </button>

                      <label className="flex flex-col items-center justify-center p-4 bg-slate-800 hover:bg-slate-900 text-white rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02] group">
                        <input
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              handleImportFile(e.target.files[0]);
                              e.target.value = '';
                            }
                          }}
                          className="hidden"
                        />
                        <Upload className="w-6 h-6 text-amber-300 mb-1.5" />
                        <span className="font-bold text-xs">Import File Excel</span>
                        <span className="text-[10px] text-slate-300 mt-0.5">Đọc &amp; điền Form Word</span>
                      </label>
                    </div>

                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-4 text-xs">
                      <button
                        onClick={downloadExcelTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg border border-slate-300 dark:border-slate-700 transition-all font-medium cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Tải Mẫu File Excel chuẩn (.xlsx)
                      </button>

                      <button
                        onClick={handleLoadSampleData}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 rounded-lg border border-amber-200 dark:border-amber-800 transition-all font-medium cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        Nạp Dữ Liệu Thử Nghiệm (Demo)
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <TableEditor
                    table1={table1}
                    setTable1={setTable1}
                    table2={table2}
                    setTable2={setTable2}
                    currentUser={currentUser}
                    highlightedRowId={highlightedRowId}
                    tuan={metadata.tuan}
                    tuanTiep={metadata.tuan_tiep}
                    nam={metadata.nam}
                    isReadOnly={isEditorReadOnly}
                    approvalStatus={(metadata as any).approval_status}
                    rejectionReason={(metadata as any).rejection_reason}
                    onReopenReport={handleReopenCurrentReport}
                    onOpenRecurringLibrary={() => setIsRecurringLibraryOpen(true)}
                    onOpenProofModal={(row) => setPendingMainProofTask(row)}
                    onOpenDetailModal={(row, mode) => {
                      setActiveMainDetailTask({
                        id: row.id,
                        noi_dung: row.noi_dung,
                        nhom: row.nhom,
                        thoi_gian: row.thoi_gian,
                        trien_khai: row.trien_khai,
                        tien_do: row.tien_do,
                        san_pham: row.san_pham,
                        file_minh_chung: row.file_minh_chung,
                        file_original_name: row.file_original_name,
                        source: 'unfinished_table1'
                      });
                      setActiveMainDetailMode(mode);
                    }}
                    onClearTable1={handleClearTable1}
                    onClearTable2={handleClearTable2}
                    reportType={reportType}
                    activeTeamCode={activeTeamCode}
                    docInspectionStats={docInspectionStats}
                    setDocInspectionStats={setDocInspectionStats}
                    consolidatedMeta={consolidatedMeta}
                    setConsolidatedMeta={setConsolidatedMeta}
                    metadata={metadata}
                    setMetadata={setMetadata}
                    onSaveReport={handleSaveReport}
                  />

                  <ValidationPanel
                    errors={validationErrors}
                    onScrollToRow={handleScrollToRow}
                    table1={table1}
                  />
                </>
              )}
            </main>

            <Footer table1={table1} table2={table2} />
          </>
        )}
      </div>

      {/* COMMAND PALETTE (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        isAdmin={currentUser?.role === 'ADMIN'}
        onNavigate={handleSidebarNavigate}
        onSaveReport={activeRoute === 'editor' ? handleSaveReport : undefined}
        onExportWord={activeRoute === 'editor' ? handleGenerateWord : undefined}
        onOpenRecurringLibrary={() => setIsRecurringLibraryOpen(true)}
      />

      <Suspense fallback={null}>

      {/* DRAWER THƯ VIỆN NHIỆM VỤ LẶP LẠI (DB-BACKED) */}
      <RecurringLibraryDrawer
        isOpen={isRecurringLibraryOpen}
        onClose={() => setIsRecurringLibraryOpen(false)}
        isLeaderOrAdmin={currentUser?.role === 'ADMIN' || currentUser?.role === 'LEADER'}
        onInsertToTable1={(tpl) => {
          setTable1((prev) => [
            ...prev,
            {
              id: `t1_rec_${Date.now()}`,
              noi_dung: tpl.noi_dung,
              nhom: tpl.category === 'Đột xuất' ? 'Đột xuất' : 'Thường xuyên',
              thoi_gian: tpl.thoi_gian || 'Thường xuyên',
              trien_khai: tpl.trien_khai || '',
              tien_do: 'Đang thực hiện',
              san_pham: tpl.san_pham || '',
              is_recurring: true,
              is_starred: true,
              team_code: reportType === 'CONSOLIDATED_OFFICE' ? (activeTeamCode === 'CDS' ? 'CDS' : 'VAN_THU') : undefined,
              isEdited: true
            }
          ]);
          setHasLoadedData(true);
        }}
        onInsertToTable2={(tpl) => {
          setTable2((prev) => [
            ...prev,
            {
              id: `t2_rec_${Date.now()}`,
              noi_dung: tpl.noi_dung,
              nhom: tpl.category === 'Đột xuất' ? 'Đột xuất' : 'Thường xuyên',
              thoi_gian_du_kien: tpl.thoi_gian || 'Thường xuyên',
              san_pham_du_kien: tpl.san_pham || '',
              is_recurring: true,
              is_starred: true,
              team_code: reportType === 'CONSOLIDATED_OFFICE' ? (activeTeamCode === 'CDS' ? 'CDS' : 'VAN_THU') : undefined,
              isEdited: true
            }
          ]);
          setHasLoadedData(true);
        }}
      />

      {/* MODAL XEM TRƯỚC / IN / TẢI BÁO CÁO */}
      <PreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        table1={table1}
        table2={table2}
        metadata={{
          ...metadata,
          don_vi: reportType === 'CONSOLIDATED_OFFICE' ? 'VĂN PHÒNG' : (currentUser?.department_name || metadata.don_vi),
          nguoi_lap: currentUser?.full_name || metadata.nguoi_lap
        }}
        setMetadata={setMetadata}
        onDownloadWord={handleGenerateWord}
        reportType={reportType}
        docInspectionStats={docInspectionStats}
        consolidatedMeta={consolidatedMeta}
        reportSignatures={reportSignatures}
        onOpenDigitalSignature={() => setIsDigitalSignatureOpen(true)}
        currentAccountId={currentUser?.id}
        onFinalizeReportSuccess={() => {
          showToast('🎉 Báo cáo tuần đã được CHỐT THÀNH CÔNG!', 'success');
          setMetadata(prev => ({ ...prev, approval_status: 'APPROVED', status: 'APPROVED' } as any));
        }}
      />

      {/* MODAL MÃ GOOGLE APPS SCRIPT */}
      <ConfigModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      {/* MODAL ĐĂNG NHẬP XÁC THỰC PHÒNG BAN */}
      <LoginModal
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* DRAWER LỊCH SỬ BÁO CÁO TUẦN & MỤC CHỜ DUYỆT */}
      <ReportHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        currentUser={currentUser}
        onSelectReport={handleSelectReportFromHistory}
        onOpenDigitalSignature={() => setIsDigitalSignatureOpen(true)}
        onRequestCarryOver={(reportId, week, year) => {
          const nextIso = getNextIsoWeek(week, year);
          setMetadata(prev => ({ ...prev, tuan: week, tuan_tiep: nextIso.week, nam: year }));
          setIsHistoryOpen(false);
          setIsCarryOverOpen(true);
        }}
      />

      {/* MODAL KẾ THỪA NHIỆM VỤ SANG TUẦN MỚI */}
      <CarryOverModal
        isOpen={isCarryOverOpen}
        onClose={() => setIsCarryOverOpen(false)}
        sourceWeek={metadata.tuan}
        sourceYear={metadata.nam}
        table1={table1}
        table2={table2}
        currentUser={currentUser}
        reportType={reportType}
        activeTeamCode={activeTeamCode}
        onConfirmCarryOver={handleConfirmCarryOver}
      />

      {/* MODAL LẬP KẾ HOẠCH DẠNG KANBAN */}
      <KanbanPlannerModal
        isOpen={isKanbanPlannerOpen}
        onClose={() => setIsKanbanPlannerOpen(false)}
        sourceWeek={metadata.tuan}
        sourceYear={metadata.nam}
        table1={table1}
        table2={table2}
        currentUser={currentUser}
        onConfirmKanbanPlan={handleConfirmKanbanPlan}
      />

      {/* MODAL TRANG QUẢN TRỊ ADMIN */}
      <AdminPanelModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        departments={departments}
        onRefreshData={loadDepartmentsList}
      />

      {/* MODAL CHIA SẺ BÁO CÁO */}
      {currentUser && (
        <ShareReportModal
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          reportId={metadata.report_id || `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`}
          reportTitle={`Báo cáo Tuần ${metadata.tuan}/${metadata.nam} - ${currentUser.full_name}`}
          currentUser={currentUser}
        />
      )}

      {/* MODAL XÁC NHẬN MINH CHỨNG HOÀN THÀNH MAIN PAGE */}
      <CompletionProofModal
        isOpen={!!pendingMainProofTask}
        taskTitle={pendingMainProofTask?.noi_dung || ''}
        onClose={() => setPendingMainProofTask(null)}
        onConfirm={(proofData) => {
          if (!pendingMainProofTask) return;
          setTable1(prev =>
            prev.map(t =>
              t.id === pendingMainProofTask.id
                ? {
                  ...t,
                  tien_do: 'Hoàn thành',
                  san_pham: proofData.san_pham,
                  file_minh_chung: proofData.file_minh_chung,
                  file_original_name: proofData.file_original_name,
                  isEdited: true
                }
                : t
            )
          );
          setPendingMainProofTask(null);
        }}
      />

      {/* MODAL XEM CHI TIẾT & CHỈNH SỬA MAIN PAGE */}
      <TaskDetailModal
        isOpen={!!activeMainDetailTask}
        mode={activeMainDetailMode}
        task={activeMainDetailTask}
        onClose={() => setActiveMainDetailTask(null)}
        onSave={(updatedTask) => {
          const cleanUpdatedId = String(updatedTask.id || '').replace(/^t1_/, '').replace(/^t2_/, '');
          setTable1(prev =>
            prev.map(t =>
              t.id === updatedTask.id || t.id === cleanUpdatedId
                ? {
                  ...t,
                  noi_dung: updatedTask.noi_dung,
                  nhom: (updatedTask.nhom === 'Đột xuất' ? 'Đột xuất' : 'Thường xuyên') as any,
                  thoi_gian: updatedTask.thoi_gian || 'Trong tuần',
                  trien_khai: updatedTask.trien_khai || '',
                  tien_do: updatedTask.tien_do || 'Đang thực hiện',
                  san_pham: updatedTask.san_pham || '',
                  file_minh_chung: updatedTask.file_minh_chung || '',
                  file_original_name: updatedTask.file_original_name || '',
                  isEdited: true
                }
                : t
            )
          );
          showToast('Đã cập nhật thông tin nhiệm vụ!', 'success');
        }}
      />

      {/* MODAL LỰA CHỌN BÁO CÁO DÙNG CHUNG VS CÁ NHÂN VS NGHỊ ĐỊNH 30 */}
      <ReportChoiceModal
        isOpen={isChoiceModalOpen}
        weekNumber={sharedChoiceData?.week || metadata.tuan}
        year={sharedChoiceData?.year || metadata.nam}
        sharedOwnerName={sharedChoiceData?.ownerName || ''}
        onClose={() => setIsChoiceModalOpen(false)}
        onOpenMonthlyReport={() => setIsMonthlyReportOpen(true)}
        onSelectConsolidatedReport={(teamCode) => {
          setIsChoiceModalOpen(false);
          loadConsolidatedReport(metadata.tuan, metadata.nam, teamCode);
        }}
        onSelectSharedReport={() => {
          setIsChoiceModalOpen(false);
          showToast(`Đã mở Báo cáo Dùng chung của ${sharedChoiceData?.ownerName || 'Tổ trưởng'}`);
        }}
        onSelectPersonalReport={() => {
          setIsChoiceModalOpen(false);
          setReportType('SINGLE');
          if (!currentUser) return;
          const personalReportId = `rpt_${currentUser.id}_w${metadata.tuan}_${metadata.nam}`;
          loadReportFromDB(currentUser.department_id, metadata.tuan, metadata.nam, personalReportId);
          showToast(`Đã chuyển sang Báo cáo Cá nhân của bạn cho Tuần ${metadata.tuan}!`);
        }}
      />

      {/* MODAL MỤC III THỂ THỨC CÔNG VĂN & 4 CHỮ KÝ NGHỊ ĐỊNH 30 */}
      <DocInspectionModal
        isOpen={isDocInspectionModalOpen}
        onClose={() => setIsDocInspectionModalOpen(false)}
        stats={docInspectionStats}
        meta={consolidatedMeta}
        onSave={(updatedStats, updatedMeta) => {
          setDocInspectionStats(updatedStats);
          setConsolidatedMeta(updatedMeta);
          showToast('Đã cập nhật thông tin Mục III và Ma trận 4 Chữ ký!');
        }}
      />

      {/* MODAL KHO NHIỆM VỤ CHUNG ĐỘC LẬP & GIAO VIỆC PHÂN CẤP */}
      <StandaloneTaskKanbanModal
        isOpen={isStandaloneTaskKanbanOpen}
        initialTab={standaloneTaskInitialTab}
        onClose={() => {
          setIsStandaloneTaskKanbanOpen(false);
          if (currentUser) {
            if (reportType === 'CONSOLIDATED_OFFICE') {
              loadConsolidatedReport(metadata.tuan, metadata.nam, activeTeamCode);
            } else {
              loadReportFromDB(currentUser.department_id, metadata.tuan, metadata.nam);
            }
          }
        }}
        currentAccount={currentUser}
      />

      {/* MODAL CẬP NHẬT THÔNG TIN CÁ NHÂN */}
      <UserProfileModal
        isOpen={isUserProfileOpen}
        onClose={() => setIsUserProfileOpen(false)}
        currentUser={currentUser}
        onOpenSignatureSetup={() => setIsSignatureSetupOpen(true)}
        onUpdateSuccess={(updatedUser) => {
          setCurrentUser(updatedUser);
          localStorage.setItem('currentUser', JSON.stringify(updatedUser));
          setMetadata(prev => ({
            ...prev,
            nguoi_lap: updatedUser.full_name,
            don_vi: updatedUser.department_name || prev.don_vi
          }));
          setConsolidatedMeta(prev => ({
            ...prev,
            nguoi_lap_name: updatedUser.full_name
          }));
        }}
      />

      {/* MODAL CÀI ĐẶT CHỮ KÝ TAY & MÃ PIN 6 SỐ */}
      {isSignatureSetupOpen && (
        <SignatureSetupModal
          currentUser={currentUser}
          onClose={() => setIsSignatureSetupOpen(false)}
          onSuccess={(sigUrl) => {
            showToast('🎉 Đã lưu Chữ ký cá nhân & Mã PIN 6 số thành công!');
            if (currentUser) {
              const updatedUser = { ...currentUser, signature_url: sigUrl };
              setCurrentUser(updatedUser);
              localStorage.setItem('currentUser', JSON.stringify(updatedUser));
            }
          }}
        />
      )}

      {/* MODAL TRÌNH DUYỆT BÁO CÁO TUẦN */}
      {isApprovalChainOpen && (
        <ApprovalChainModal
          reportId={metadata.report_id || `rpt_${currentUser?.id || 'sys'}_w${metadata.tuan}_${metadata.nam}`}
          currentAccountId={currentUser?.id || ''}
          onClose={() => setIsApprovalChainOpen(false)}
          onSuccess={() => {
            showToast('🎉 Đã gửi trình nộp Báo cáo tuần cho Lãnh đạo duyệt thành công!');
          }}
        />
      )}

      {/* MODAL XÁC NHẬN KÝ SỐ BẰNG MÃ PIN */}
      {isDigitalSignatureOpen && (
        <DigitalSignatureModal
          reportId={metadata.report_id || `rpt_${currentUser?.id || 'sys'}_w${metadata.tuan}_${metadata.nam}`}
          currentUser={currentUser}
          onClose={() => setIsDigitalSignatureOpen(false)}
          onSuccess={(signature) => {
            setReportSignatures(prev => [...prev, signature]);
            showToast('🎉 Ký số và Phê duyệt Báo cáo tuần thành công!', 'success');
          }}
          onRejectSuccess={(reason) => {
            setMetadata(prev => ({ ...prev, approval_status: 'RETURNED', status: 'DRAFT', rejection_reason: reason } as any));
            showToast('Đã trả lại báo cáo cho người lập kèm lý do chỉnh sửa.', 'warning');
          }}
          onOpenSignatureSetup={() => setIsSignatureSetupOpen(true)}
        />
      )}

      {confirmModalConfig && (
        <ConfirmModal
          {...confirmModalConfig}
        />
      )}

      {/* MODAL CHỨC NĂNG TẠO BÁO CÁO THÁNG (ĐỘC LẬP 100%) */}
      <MonthlyReportModal
        isOpen={isMonthlyReportOpen}
        onClose={() => setIsMonthlyReportOpen(false)}
        currentUser={currentUser}
        defaultYear={metadata.nam}
      />
      </Suspense>
    </div>
  );
}
