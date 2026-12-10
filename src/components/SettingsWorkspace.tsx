import React, { useState, useEffect } from 'react';
import {
  User,
  FileSignature,
  Building2,
  Shield,
  Save,
  RefreshCw,
  BellRing,
  CheckCircle2,
  Send
} from 'lucide-react';
import { UserProfile } from './LoginModal';
import {
  fetchSystemSettingsApi,
  updateSystemSettingsApi,
  fetchAuditLogsApi,
  triggerReminderJobApi,
  sendExternalNotificationApi
} from '../services/api';
import { useToast } from '../context/ToastContext';

interface SettingsWorkspaceProps {
  currentUser: UserProfile | null;
  onOpenProfileModal: () => void;
  onOpenSignatureSetup: () => void;
}

export const SettingsWorkspace: React.FC<SettingsWorkspaceProps> = ({
  currentUser,
  onOpenProfileModal,
  onOpenSignatureSetup
}) => {
  const { showToast } = useToast();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [activeTab, setActiveTab] = useState<'account' | 'system' | 'audit'>('account');

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [runningCron, setRunningCron] = useState(false);

  useEffect(() => {
    if (activeTab === 'system' && isAdmin) {
      fetchSystemSettingsApi().then((res) => {
        if (res.success && res.settings) setSettings(res.settings);
      });
    } else if (activeTab === 'audit' && isAdmin) {
      loadAuditLogs();
    }
  }, [activeTab, isAdmin]);

  const loadAuditLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await fetchAuditLogsApi(120);
      if (res.success && Array.isArray(res.logs)) setAuditLogs(res.logs);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await updateSystemSettingsApi(settings);
      if (res.success) showToast(res.message || 'Đã lưu cấu hình hệ thống!', 'success');
      else showToast(res.error || 'Không thể lưu cấu hình', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunReminders = async () => {
    setRunningCron(true);
    try {
      const res = await triggerReminderJobApi();
      if (res.success) showToast(res.message || 'Đã chạy quét nhắc hạn!', 'success');
      else showToast(res.error || 'Lỗi chạy quét nhắc hạn', 'error');
    } finally {
      setRunningCron(false);
    }
  };

  const handleTestWebhook = async () => {
    const res = await sendExternalNotificationApi({
      title: 'Kiểm tra kết nối thông báo',
      message: `Thử nghiệm gửi từ tài khoản ${currentUser?.full_name || 'Admin'}.`
    });
    if (res.success) showToast(res.message, res.delivered ? 'success' : 'info');
    else showToast(res.error || 'Không thể gửi thử nghiệm', 'error');
  };

  if (!currentUser) return null;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 pb-16">
      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'account'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Hồ sơ &amp; Chữ ký số</span>
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('system')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                activeTab === 'system'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Cấu hình Cơ quan &amp; Nhắc hạn</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                activeTab === 'audit'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Nhật ký kiểm toán (Audit Logs)</span>
            </button>
          </>
        )}
      </div>

      {/* Tab 1: Personal Account & Signature */}
      {activeTab === 'account' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-black text-lg">
                {(currentUser.full_name || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{currentUser.full_name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{currentUser.username} · {currentUser.department_name}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Cập nhật họ tên hiển thị trên báo cáo hành chính và thay đổi mật khẩu đăng nhập an toàn (mã hóa scrypt).
            </p>
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <User className="w-4 h-4" />
              <span>Cập nhật Hồ sơ &amp; Đổi mật khẩu</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FileSignature className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Chữ ký số &amp; Mã PIN 6 số</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dùng để ký phê duyệt Báo cáo tuần điện tử
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Tải ảnh chữ ký tách nền (PNG) hoặc vẽ trực tiếp trên bảng ký và thiết lập mã PIN 6 chữ số được bảo mật băm một chiều.
            </p>
            <button
              type="button"
              onClick={onOpenSignatureSetup}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <FileSignature className="w-4 h-4" />
              <span>Thiết lập Chữ ký &amp; Mã PIN</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: System Settings (Admin) */}
      {activeTab === 'system' && isAdmin && (
        <form onSubmit={handleSaveSettings} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Thông tin Cơ quan &amp; Mẫu văn bản NĐ30</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tùy chỉnh tiêu đề cơ quan, đơn vị, người ký mặc định và kênh nhắc hạn tự động
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRunReminders}
                disabled={runningCron}
                className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BellRing className={`w-4 h-4 ${runningCron ? 'animate-spin' : ''}`} />
                <span>Quét nhắc hạn ngay</span>
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? 'Đang lưu...' : 'Lưu Cấu hình'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Cơ quan chủ quản (Quốc hiệu trái)</label>
              <input
                type="text"
                value={settings.co_quan_cap_tren || ''}
                onChange={(e) => setSettings((s) => ({ ...s, co_quan_cap_tren: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tên đơn vị / Phòng ban</label>
              <input
                type="text"
                value={settings.don_vi || ''}
                onChange={(e) => setSettings((s) => ({ ...s, don_vi: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tổ trưởng mặc định</label>
              <input
                type="text"
                value={settings.to_truong_mac_dinh || ''}
                onChange={(e) => setSettings((s) => ({ ...s, to_truong_mac_dinh: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Phó Chánh Văn phòng mặc định</label>
              <input
                type="text"
                value={settings.pho_chanh_vp_mac_dinh || ''}
                onChange={(e) => setSettings((s) => ({ ...s, pho_chanh_vp_mac_dinh: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Chánh Văn phòng mặc định</label>
              <input
                type="text"
                value={settings.chanh_vp_mac_dinh || ''}
                onChange={(e) => setSettings((s) => ({ ...s, chanh_vp_mac_dinh: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Giờ hạn nộp Thứ 4 hàng tuần</label>
              <input
                type="text"
                value={settings.han_nop_gio || '11:00'}
                onChange={(e) => setSettings((s) => ({ ...s, han_nop_gio: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Webhook Zalo OA / Microsoft Teams / Slack (tùy chọn)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={settings.webhook_zalo_url || ''}
                  onChange={(e) => setSettings((s) => ({ ...s, webhook_zalo_url: e.target.value }))}
                  placeholder="https://hooks.example.com/..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleTestWebhook}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi thử</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Tab 3: Audit Logs (Admin) */}
      {activeTab === 'audit' && isAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Nhật ký Kiểm toán Hệ thống</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ghi nhận đăng nhập, ký số, phê duyệt, từ chối và thay đổi quản trị
              </p>
            </div>
            <button
              type="button"
              onClick={loadAuditLogs}
              disabled={loadingLogs}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingLogs ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-4 py-2.5">Tài khoản</th>
                  <th className="px-4 py-2.5">Hành động</th>
                  <th className="px-4 py-2.5">Đối tượng</th>
                  <th className="px-4 py-2.5">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      <CheckCircle2 className="w-6 h-6 mx-auto mb-1 opacity-40" />
                      Chưa có bản ghi nhật ký nào.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        {log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : ''}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-slate-200">
                        {log.actor_username || log.actor_account_id || 'system'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        {log.entity_type} {log.entity_id ? `#${String(log.entity_id).slice(0, 18)}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {log.details}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
