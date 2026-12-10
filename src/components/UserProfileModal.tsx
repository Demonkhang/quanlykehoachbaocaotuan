import React, { useState, useEffect } from 'react';
import { User, ShieldCheck, CheckCircle2, AlertCircle, KeyRound, Building2, Award, Eye, EyeOff } from 'lucide-react';
import { updateUserProfileApi } from '../services/api';
import { POSITION_LABELS } from './AdminPanelModal';

export interface UserAccountInfo {
  id: string;
  username: string;
  full_name: string;
  role: 'ADMIN' | 'LEADER' | 'STAFF' | 'VAN_THU';
  position_level?: string;
  department_id: string;
  department_name?: string;
  department_code?: string;
}

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccountInfo | null;
  onUpdateSuccess: (updatedUser: UserAccountInfo) => void;
  onOpenSignatureSetup?: () => void;
}

export function UserProfileModal({ isOpen, onClose, currentUser, onUpdateSuccess, onOpenSignatureSetup }: UserProfileModalProps) {
  const [fullName, setFullName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen && currentUser) {
      setFullName(currentUser.full_name || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage(null);
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !currentUser) return null;

  const posBadge = POSITION_LABELS[currentUser.position_level || 'CHUYEN_VIEN'] || {
    label: currentUser.position_level || 'Chuyên viên',
    badge: 'bg-slate-100 text-slate-700 border-slate-300'
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName.trim()) {
      setMessage({ type: 'error', text: 'Vui lòng nhập Họ và tên cán bộ' });
      return;
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        setMessage({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự!' });
        return;
      }
      if (!currentPassword) {
        setMessage({ type: 'error', text: 'Vui lòng nhập mật khẩu hiện tại để xác nhận đổi mật khẩu!' });
        return;
      }
      if (newPassword !== confirmPassword) {
        setMessage({ type: 'error', text: 'Mật khẩu xác nhận không khớp!' });
        return;
      }
    }

    setIsLoading(true);
    setMessage(null);

    const payload: { full_name: string; password?: string; current_password?: string } = {
      full_name: fullName.trim()
    };

    if (newPassword.trim()) {
      payload.password = newPassword.trim();
      payload.current_password = currentPassword;
    }

    const res = await updateUserProfileApi(currentUser.id, payload);
    setIsLoading(false);

    if (res && res.success && res.user) {
      setMessage({ type: 'success', text: res.message || 'Cập nhật thông tin cá nhân thành công!' });
      onUpdateSuccess(res.user);
      setTimeout(() => {
        onClose();
      }, 1000);
    } else {
      setMessage({ type: 'error', text: res.error || 'Không thể cập nhật thông tin cá nhân' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden text-slate-800 dark:text-slate-100 animate-fadeIn">
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#003d75] to-[#005dac] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/15 rounded-xl">
              <User className="w-5 h-5 text-sky-200" />
            </div>
            <div>
              <h3 className="font-bold text-base">Thông Tin Cá Nhân</h3>
              <p className="text-xs text-blue-100">Cập nhật thông tin cán bộ &amp; Đổi mật khẩu bảo mật</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>

        {/* ALERT MESSAGE */}
        {message && (
          <div
            className={`px-6 py-2.5 text-xs font-medium flex items-center gap-2 ${
              message.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-b border-emerald-200 dark:border-emerald-900'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-b border-rose-200 dark:border-rose-900'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Account Info Badges */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Tên đăng nhập:</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">@{currentUser.username}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" /> Phòng/Ban:
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{currentUser.department_name || 'Văn phòng'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium inline-flex items-center gap-1">
                <Award className="w-3.5 h-3.5" /> Chức danh:
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${posBadge.badge}`}>
                {posBadge.label}
              </span>
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Họ và tên hiển thị *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              required
            />
          </div>

          {/* Password Change Section */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
                Đổi mật khẩu (bỏ trống nếu không đổi)
              </span>
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPwd ? 'Ẩn' : 'Hiện'}</span>
              </button>
            </div>

            <div>
              <input
                type={showPwd ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Mật khẩu hiện tại (bắt buộc khi đổi mật khẩu)"
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type={showPwd ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới (≥ 6 ký tự)"
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <input
                type={showPwd ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          {/* Signature shortcut */}
          {onOpenSignatureSetup && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSignatureSetup();
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Thiết Lập Ảnh Chữ Ký &amp; Mã PIN 6 Số</span>
              </button>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
