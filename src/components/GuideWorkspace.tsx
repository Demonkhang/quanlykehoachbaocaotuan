import React, { useState } from 'react';
import {
  BookOpen, ShieldCheck, Layers, FileSpreadsheet, CheckCircle2,
  AlertTriangle, Clock, GitFork, Sparkles, KeyRound, Download,
  ChevronRight, Users, HelpCircle, ArrowRight
} from 'lucide-react';
import { AppRouteKey } from '../hooks/useAppRoute';

interface GuideWorkspaceProps {
  onNavigate: (route: AppRouteKey) => void;
}

const SECTIONS = [
  { id: 'start', title: '1. Bắt đầu & Đăng nhập', icon: <KeyRound className="w-4 h-4" /> },
  { id: 'roles', title: '2. Phân quyền 3 cấp & 4 Bộ phận', icon: <Users className="w-4 h-4" /> },
  { id: 'workflow', title: '3. Điều hành & Giao việc 4 Bộ phận', icon: <Layers className="w-4 h-4" /> },
  { id: 'alerts', title: '4. Cảnh báo Tô đỏ & Luồng duyệt', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'reports', title: '5. Báo cáo Tuần / Tháng & Xuất file', icon: <FileSpreadsheet className="w-4 h-4" /> },
  { id: 'tips', title: '6. Mẹo thao tác nhanh', icon: <Sparkles className="w-4 h-4" /> }
];

export const GuideWorkspace: React.FC<GuideWorkspaceProps> = ({ onNavigate }) => {
  const [activeSection, setActiveSection] = useState('start');

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#003d75] to-[#005dac] text-white p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold bg-white/15 px-3 py-1 rounded-full">
            <BookOpen className="w-3.5 h-3.5" /> Tài liệu hướng dẫn cho người mới
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold">
            Hướng dẫn sử dụng Hệ thống Điều hành Nhiệm vụ & Báo cáo Tuần
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 max-w-2xl">
            Quy trình chuẩn hóa từ khâu tiếp nhận văn bản chỉ đạo, phân rã nhiệm vụ cây 3 tầng, cập nhật tiến độ thời gian thực đến phê duyệt sản phẩm và tự động tổng hợp báo cáo giao ban.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('workflow')}
          className="px-4 py-2.5 rounded-xl bg-white text-[#003d75] font-bold text-xs flex items-center gap-2 hover:bg-blue-50 transition cursor-pointer shadow-sm"
        >
          Mở Điều hành 4 Bộ phận <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left TOC */}
        <div className="lg:col-span-3 space-y-1.5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sticky top-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2.5 py-1">
              Mục lục hướng dẫn
            </div>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSection(s.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeSection === s.id
                    ? 'bg-blue-50 text-[#005dac] dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  {s.icon}
                  {s.title}
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            ))}
          </div>
        </div>

        {/* Right Content */}
        <div className="lg:col-span-9 space-y-5">
          {activeSection === 'start' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-blue-600" /> 1. Bắt đầu & Đăng nhập lần đầu
              </h2>
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <p>
                  Mỗi cán bộ, chuyên viên sử dụng <b>Tên đăng nhập</b> là phần tên trước dấu chấm email công vụ (ví dụ: <code>hvduong</code>, <code>ndthang</code>, <code>dakhang</code>, <code>ntmthao</code>...). Mật khẩu mặc định ban đầu là <code>123456</code>.
                </p>
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1.5">
                  <div className="font-bold text-amber-800 dark:text-amber-300">Khuyến nghị sau khi đăng nhập lần đầu:</div>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Vào mục <b>Cài đặt & Chữ ký</b> trên thanh bên trái để đổi mật khẩu cá nhân.</li>
                    <li>Tải lên ảnh chữ ký nháy/chữ ký chính và thiết lập <b>Mã PIN 6 số</b> để sử dụng tính năng ký số phê duyệt báo cáo tuần.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'roles' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600" /> 2. Phân quyền 3 cấp & 4 Mảng lĩnh vực
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Toàn bộ dữ liệu của 4 bộ phận được lưu trong 1 cơ sở dữ liệu thống nhất và tự động hiển thị theo vai trò:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-900 bg-purple-50/50 dark:bg-purple-950/20 space-y-1.5">
                  <div className="font-bold text-purple-800 dark:text-purple-300">Cấp 1: Lãnh đạo phòng</div>
                  <p>Xem toàn cảnh 100% đầu việc của 4 bộ phận; giao việc mới, điều chuyển người thực hiện, gắn cờ Cấp bách, phê duyệt hoàn thành & chấm điểm.</p>
                </div>
                <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 space-y-1.5">
                  <div className="font-bold text-blue-800 dark:text-blue-300">Cấp 2: Phụ trách bộ phận</div>
                  <p>Xem toàn bộ đầu việc thuộc bộ phận mình; chia nhỏ việc cha thành việc con (cây 3 tầng); đôn đốc và sơ duyệt sản phẩm trước khi trình Lãnh đạo.</p>
                </div>
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-1.5">
                  <div className="font-bold text-emerald-800 dark:text-emerald-300">Cấp 3: Chuyên viên</div>
                  <p>Khi đăng nhập chỉ thấy ngay danh sách <b>"Việc của tôi cần làm"</b> được xếp tự động theo độ ưu tiên từ trên xuống; cập nhật % tiến độ và nộp sản phẩm.</p>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <b>4 Bộ phận chuẩn hóa:</b> Hành chính - Tổ chức · Quản trị Hậu cần · Chuyển đổi số · Văn thư Lưu trữ.
              </div>
            </div>
          )}

          {activeSection === 'workflow' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600" /> 3. Khởi tạo, Chuẩn hóa & Phân rã Cây 3 tầng
              </h2>
              <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                  <span><b>3 Nguồn phát sinh:</b> Chọn <i>Kế hoạch Quý/Năm</i>, <i>Văn bản chỉ đạo đến</i> (nhập Số đến, Số ký hiệu, Trích yếu, Bút phê chỉ đạo), hoặc <i>Đột xuất từ cuộc họp giao ban</i>.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                  <span><b>Nguyên tắc 1 đầu mối:</b> Bắt buộc chọn đúng <b>1 cá nhân Chủ trì</b> chịu trách nhiệm chính (có thể chọn thêm nhiều người Phối hợp).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                  <span><b>3 Loại thời hạn:</b> Hạn cố định (ngày cụ thể), Hạn lặp lại định kỳ (tự sinh đầu việc mỗi ngày/tuần/tháng), hoặc Hạn thực tế có mốc chặn trên.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                  <span><b>Phân cấp cây 3 tầng:</b> Dùng nút <code>+ Chia việc con</code> ở chế độ Danh sách hoặc Cây 3 tầng. Khi chuyên viên kéo thanh trượt <code>%</code> ở việc con, tiến độ việc cha tự động cộng dồn.</span>
                </li>
              </ul>
            </div>
          )}

          {activeSection === 'alerts' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" /> 4. Cảnh báo Tô đỏ & Luồng duyệt Sản phẩm
              </h2>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl border-l-4 border-l-emerald-500 bg-slate-50 dark:bg-slate-800/50">
                  <b>Còn &gt; 3 ngày làm việc:</b> Hiển thị bình thường (Nhãn Xanh lá).
                </div>
                <div className="p-3 rounded-xl border-l-4 border-l-amber-500 bg-amber-50/70 dark:bg-amber-950/20">
                  <b>Còn 2–3 ngày làm việc:</b> Viền vàng cam (Sắp đến hạn) + nhắc tự động lúc 8h00 sáng.
                </div>
                <div className="p-3 rounded-xl border-l-4 border-l-red-500 bg-red-50 dark:bg-red-950/30">
                  <b>Còn ≤ 1 ngày làm việc (24h):</b> Tô nền đỏ nhạt + ghim lên <b>Thanh cảnh báo đỏ trên cùng</b> + nhắc 8h30 & 14h00.
                </div>
                <div className="p-3 rounded-xl border-l-4 border-l-red-600 bg-red-100/90 dark:bg-red-950/60">
                  <b>Đã quá hạn:</b> Tô đỏ đậm + đếm số ngày trễ + đẩy cảnh báo vượt cấp lên Lãnh đạo + <b>bắt buộc nhập giải trình & cam kết ngày mới</b> khi cập nhật.
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                <b>Trình duyệt sản phẩm:</b> Khi chuyển sang trạng thái <i>Chờ duyệt sản phẩm</i>, bắt buộc nhập Số văn bản + Ngày ban hành hoặc đính kèm file dự thảo. Lãnh đạo bấm <i>Xác nhận hoàn thành</i> (kèm chấm điểm) hoặc <i>Trả lại bổ sung</i> kèm bút phê.
              </p>
            </div>
          )}

          {activeSection === 'reports' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" /> 5. Báo cáo Tuần / Tháng & Giao ban Thứ Sáu
              </h2>
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <p>
                  <b>Dashboard Giao ban:</b> Lãnh đạo sử dụng 4 thẻ chỉ số tức thời, bản đồ tải công việc (Workload) và 3 bộ lọc Giao ban (<i>Đã hoàn thành trong tuần</i>, <i>Trễ hạn & Vướng mắc</i>, <i>Trọng tâm tuần tới</i>). Hệ thống tự động chốt kỳ vào <b>16h30 Thứ Sáu</b> hàng tuần và cho phép bấm <b>Xuất Excel Giao ban</b> ngay lập tức.
                </p>
                <p>
                  <b>Báo cáo hành chính chuẩn Nghị định 30:</b> Tại mục <i>Báo cáo Tuần</i> và <i>Báo cáo Tháng</i>, cán bộ có thể nhập/kéo thả nhiệm vụ, kiểm tra lỗi thể thức và xuất trực tiếp file Word (<code>.docx</code>) hoặc Excel đúng mẫu cơ quan.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onNavigate('editor')} className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer hover:bg-blue-700">
                  Đi tới Báo cáo Tuần
                </button>
                <button type="button" onClick={() => onNavigate('monthly')} className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  Đi tới Báo cáo Tháng
                </button>
              </div>
            </div>
          )}

          {activeSection === 'tips' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" /> 6. Mẹo thao tác nhanh
              </h2>
              <ul className="list-disc pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li>Nhấn tổ hợp phím <code>Ctrl + K</code> (hoặc <code>Cmd + K</code>) ở bất kỳ đâu để mở thanh tìm kiếm & chuyển nhanh màn hình.</li>
                <li>Nhóm công việc <b>4. Định kỳ / Vận hành</b> được thu gọn mặc định để không làm rối danh sách việc trọng tâm; bấm vào tiêu đề nhóm để mở rộng khi cần.</li>
                <li>Dùng nút <b>Trợ lý AI</b> ở thanh bên trái để tóm tắt báo cáo, rà soát trùng lặp nhiệm vụ hoặc trích xuất công việc từ văn bản thô.</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
