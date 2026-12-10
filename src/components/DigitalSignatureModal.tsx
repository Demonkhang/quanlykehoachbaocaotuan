import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, FileSignature, KeyRound, AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { UserProfile } from './LoginModal';
import { signReportWithPinApi, rejectReportApi } from '../services/api';

interface DigitalSignatureModalProps {
  reportId: string;
  currentUser: UserProfile | null;
  onClose: () => void;
  onSuccess: (signatureData: any) => void;
  onRejectSuccess?: (reason: string) => void;
  onOpenSignatureSetup?: () => void;
}

export const DigitalSignatureModal: React.FC<DigitalSignatureModalProps> = ({
  reportId,
  currentUser,
  onClose,
  onSuccess,
  onRejectSuccess,
  onOpenSignatureSetup
}) => {
  const [mode, setMode] = useState<'SIGN' | 'REJECT'>('SIGN');
  const [pinCode, setPinCode] = useState<string>('');
  const [note, setNote] = useState<string>('Đồng ý ký số & phê duyệt báo cáo tuần.');
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const hasSignature = !!((currentUser as any)?.signature_url || (currentUser as any)?.has_signature);

  const handleSign = async () => {
    setErrorMsg(null);
    if (!currentUser) {
      setErrorMsg('Bạn chưa đăng nhập');
      return;
    }
    if (!pinCode || !/^\d{6}$/.test(pinCode)) {
      setErrorMsg('Vui lòng nhập chính xác Mã PIN bảo mật gồm 6 chữ số (0-9)!');
      return;
    }

    setIsLoading(true);
    try {
      const res = await signReportWithPinApi(reportId, currentUser.id, pinCode, note);
      if (res && res.success) {
        onSuccess(res.signature);
        onClose();
      } else {
        setErrorMsg(res.error || 'Lỗi ký số xác thực');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReject = async () => {
    setErrorMsg(null);
    if (!rejectReason.trim()) {
      setErrorMsg('Vui lòng nhập lý do trả lại báo cáo để người lập biết cần chỉnh sửa nội dung gì.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await rejectReportApi(reportId, rejectReason.trim());
      if (res && res.success) {
        if (onRejectSuccess) onRejectSuccess(rejectReason.trim());
        onClose();
      } else {
        setErrorMsg(res.error || 'Không thể trả lại báo cáo');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsLoading(false);
    }
  };

  const posLabel =
    currentUser?.position_level === 'GIAM_DOC' ? 'Giám đốc'
      : currentUser?.position_level === 'PHO_GIAM_DOC' ? 'Phó Giám đốc'
      : currentUser?.position_level === 'TRUONG_PHONG' ? 'Trưởng phòng'
      : currentUser?.position_level === 'PHO_PHONG' ? 'Phó phòng'
      : currentUser?.position_level === 'TO_TRUONG' ? 'Tổ trưởng'
      : currentUser?.position_level === 'VAN_THU' ? 'Văn thư'
      : 'Chuyên viên';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-[120] flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative animate-fadeIn">
        <button
          onClick={onClose}
          aria-label="Đóng"
          className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
            mode === 'SIGN'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900'
              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900'
          }`}>
            {mode === 'SIGN' ? <ShieldCheck className="w-5 h-5" /> : <RotateCcw className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {mode === 'SIGN' ? 'Xác Nhận Ký Số & Phê Duyệt' : 'Trả Lại Báo Cáo Chỉnh Sửa'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {mode === 'SIGN'
                ? 'Nhập Mã PIN 6 số để xác thực đóng dấu chữ ký điện tử'
                : 'Mở khóa báo cáo và gửi ghi chú yêu cầu chỉnh sửa cho người lập'}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => { setMode('SIGN'); setErrorMsg(null); }}
            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'SIGN'
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileSignature className="w-3.5 h-3.5" />
            <span>Ký Số Phê Duyệt</span>
          </button>
          <button
            type="button"
            onClick={() => { setMode('REJECT'); setErrorMsg(null); }}
            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'REJECT'
                ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Trả Lại Chỉnh Sửa</span>
          </button>
        </div>

        {mode === 'SIGN' ? (
          <>
            {!hasSignature && (
              <div className="mb-4 p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 rounded-2xl text-amber-800 dark:text-amber-200 text-xs">
                <div className="flex items-center gap-1.5 font-extrabold mb-1 text-amber-900 dark:text-amber-100">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Chưa có dữ liệu Chữ ký cá nhân</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Vui lòng thiết lập ảnh chữ ký tay (PNG tách nền) &amp; Mã PIN 6 số trước khi ký duyệt.
                </p>
                {onOpenSignatureSetup && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSignatureSetup();
                    }}
                    className="mt-2.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-[11px] cursor-pointer inline-flex items-center gap-1"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>Cài Đặt Chữ Ký &amp; PIN Ngay</span>
                  </button>
                )}
              </div>
            )}

            {(currentUser as any)?.signature_url && (
              <div className="mb-4 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-1">
                  Thông tin vết ký số cá nhân:
                </span>
                <div className="bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:12px_12px] bg-white dark:bg-slate-950 rounded-xl p-3 flex flex-col items-center justify-center border border-slate-200 dark:border-slate-800">
                  <img
                    src={(currentUser as any).signature_url}
                    alt="Chữ ký cá nhân"
                    className="h-16 object-contain drop-shadow-sm"
                  />
                  <span className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">
                    {currentUser?.full_name || 'Người ký'}
                  </span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                    {posLabel} - {currentUser?.department_name}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-3 mb-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nhập Mã PIN 6 số xác thực <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="password"
                    maxLength={6}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="• • • • • •"
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-extrabold tracking-widest text-center text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                  <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ý kiến / Ghi chú phê duyệt (tùy chọn):
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nhập ghi chú ý kiến chỉ đạo..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-3 mb-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Lý do trả lại / Yêu cầu chỉnh sửa <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={4}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Ví dụ: Cần bổ sung số liệu văn bản đi/đến Mục III và làm rõ tiến độ nhiệm vụ số 4..."
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500 focus:outline-none resize-none"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hệ thống sẽ chuyển báo cáo về trạng thái <strong>Trả lại chỉnh sửa</strong>, mở khóa soạn thảo và gửi thông báo tức thời cho người lập.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-bold">
            ⚠️ {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Hủy bỏ
          </button>

          {mode === 'SIGN' ? (
            <button
              onClick={handleSign}
              disabled={isLoading || pinCode.length !== 6}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileSignature className="w-4 h-4" />}
              <span>Xác Nhận Ký Số</span>
            </button>
          ) : (
            <button
              onClick={handleReject}
              disabled={isLoading || !rejectReason.trim()}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
              <span>Xác Nhận Trả Lại</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
