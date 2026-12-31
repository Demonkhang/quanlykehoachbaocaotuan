export type UserTier = 'LANH_DAO' | 'PHU_TRACH' | 'CHUYEN_VIEN';

export interface RoleAwareUser {
  username?: string;
  role?: string;
  position_level?: string;
  user_tier?: UserTier;
  department_name?: string;
}

const POSITION_TITLE_MAP: Record<string, string> = {
  GIAM_DOC: 'Giám đốc',
  PHO_GIAM_DOC: 'Phó Giám đốc',
  CHANH_VAN_PHONG: 'Chánh Văn phòng',
  PHO_CHANH_VAN_PHONG: 'Phó Chánh Văn phòng',
  TRUONG_PHONG: 'Trưởng phòng',
  PHO_PHONG: 'Phó phòng',
  TO_TRUONG: 'Tổ trưởng',
  PHU_TRACH_BO_PHAN: 'Phụ trách bộ phận',
  CHUYEN_VIEN: 'Chuyên viên',
  VAN_THU: 'Văn thư'
};

export function getUserTier(user?: RoleAwareUser | null): UserTier {
  if (!user) return 'CHUYEN_VIEN';
  if (user.user_tier === 'LANH_DAO' || user.user_tier === 'PHU_TRACH' || user.user_tier === 'CHUYEN_VIEN') {
    return user.user_tier;
  }
  const pos = String(user.position_level || '').toUpperCase();
  const role = String(user.role || '').toUpperCase();
  const username = String(user.username || '').toLowerCase();

  if (['CHANH_VAN_PHONG', 'PHO_CHANH_VAN_PHONG', 'GIAM_DOC', 'PHO_GIAM_DOC', 'TRUONG_PHONG', 'PHO_PHONG'].includes(pos)) {
    return 'LANH_DAO';
  }
  if (pos === 'TO_TRUONG' || pos === 'PHU_TRACH_BO_PHAN') {
    return 'PHU_TRACH';
  }
  if (pos === 'CHUYEN_VIEN' || pos === 'VAN_THU') {
    return 'CHUYEN_VIEN';
  }
  if (role === 'ADMIN' || username === 'admin') return 'LANH_DAO';
  if (role === 'LEADER') return 'PHU_TRACH';
  return 'CHUYEN_VIEN';
}

export function getPositionLabel(user?: RoleAwareUser | null): string {
  if (!user) return 'Chuyên viên';
  const pos = String(user.position_level || '').toUpperCase();
  if (pos && POSITION_TITLE_MAP[pos]) {
    if (String(user.username || '').toLowerCase() === 'admin') {
      return 'Quản trị viên Hệ thống';
    }
    return POSITION_TITLE_MAP[pos];
  }
  if (user.role === 'ADMIN') return 'Quản trị viên';
  if (user.role === 'LEADER') return 'Lãnh đạo';
  if (user.role === 'VAN_THU') return 'Văn thư';
  return user.department_name || 'Chuyên viên';
}

export function getTierBadgeLabel(tier: UserTier): string {
  if (tier === 'LANH_DAO') return 'Cấp 1: Lãnh đạo phòng';
  if (tier === 'PHU_TRACH') return 'Cấp 2: Phụ trách bộ phận';
  return 'Cấp 3: Chuyên viên';
}

export interface PermissionMatrixRow {
  feature: string;
  cap1: string;
  cap2: string;
  cap3: string;
}

export const PERMISSION_MATRIX_ROWS: PermissionMatrixRow[] = [
  {
    feature: 'Bảng điều khiển Tổng quan',
    cap1: 'Toàn bộ 4 bộ phận + Lọc phòng ban & nhân sự',
    cap2: 'Phạm vi bộ phận + Theo dõi nhóm phụ trách',
    cap3: 'Việc của tôi cần làm & tiến độ cá nhân'
  },
  {
    feature: 'Điều hành 4 Bộ phận',
    cap1: 'Xem 100% việc, Giao việc mới, Điều chuyển, Chấm điểm',
    cap2: 'Xem việc bộ phận, Chia việc con 3 tầng, Sơ duyệt',
    cap3: 'Cập nhật %, giải trình trễ hạn & Nộp sản phẩm'
  },
  {
    feature: 'Báo cáo Tuần / Tháng',
    cap1: 'Xem, tổng hợp, phê duyệt & ký số toàn Văn phòng',
    cap2: 'Tổng hợp báo cáo tổ/bộ phận & trình Lãnh đạo',
    cap3: 'Lập báo cáo cá nhân & xem báo cáo được chia sẻ'
  },
  {
    feature: 'Quản trị Hệ thống',
    cap1: 'Tài khoản ADMIN (Chánh VP / Admin): Toàn quyền',
    cap2: 'Không truy cập (ẩn trên thanh điều hướng)',
    cap3: 'Không truy cập (ẩn trên thanh điều hướng)'
  }
];
