/**
 * Tiện ích xử lý Tuần ISO-8601 chuẩn hóa (hỗ trợ chuyển năm Tuần 52/53 -> Tuần 1 năm kế tiếp)
 */

/**
 * Trả về tổng số tuần ISO (52 hoặc 53) trong một năm
 */
export function getIsoWeeksInYear(year: number): number {
  const dec28 = new Date(Date.UTC(year, 11, 28));
  const dayNum = dec28.getUTCDay() || 7;
  dec28.setUTCDate(dec28.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dec28.getUTCFullYear(), 0, 1));
  return Math.ceil((((dec28.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

/**
 * Tính tuần/năm hiện tại theo chuẩn ISO-8601
 */
export function getCurrentIsoWeekAndYear(date = new Date()): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return { week, year: d.getUTCFullYear() };
}

/**
 * Chuyển sang tuần kế tiếp (xử lý đúng chuyển năm 52/53 -> 1)
 */
export function getNextIsoWeek(week: number, year: number): { week: number; year: number } {
  const maxWeeks = getIsoWeeksInYear(year);
  if (week >= maxWeeks) {
    return { week: 1, year: year + 1 };
  }
  return { week: week + 1, year };
}

/**
 * Lùi về tuần trước đó (xử lý đúng chuyển năm 1 -> 52/53 năm trước)
 */
export function getPrevIsoWeek(week: number, year: number): { week: number; year: number } {
  if (week <= 1) {
    const prevYear = year - 1;
    return { week: getIsoWeeksInYear(prevYear), year: prevYear };
  }
  return { week: week - 1, year };
}

/**
 * Tính khoảng ngày (Thứ 2 -> Chủ nhật) của Tuần ISO (dd/MM/yyyy)
 */
export function getIsoWeekDateRange(week: number, year: number): { tu_ngay: string; den_ngay: string; startDate: Date; endDate: Date } {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(jan4);
  mondayWeek1.setUTCDate(jan4.getUTCDate() - (dayOfWeek - 1));

  const startDate = new Date(mondayWeek1);
  startDate.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7);

  const endDate = new Date(startDate);
  endDate.setUTCDate(startDate.getUTCDate() + 6);

  const fmt = (dt: Date) =>
    `${String(dt.getUTCDate()).padStart(2, '0')}/${String(dt.getUTCMonth() + 1).padStart(2, '0')}/${dt.getUTCFullYear()}`;

  return {
    tu_ngay: fmt(startDate),
    den_ngay: fmt(endDate),
    startDate,
    endDate
  };
}
