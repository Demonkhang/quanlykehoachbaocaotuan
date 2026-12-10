import React, { useState, useEffect } from 'react';
import { TrendingUp, AlertTriangle } from 'lucide-react';
import { fetchWeeklyAnalyticsApi } from '../services/api';

interface TrendPoint {
  label: string;
  week: number;
  year: number;
  reportCount: number;
  total: number;
  done: number;
  late: number;
  completionRate: number;
}

export const WeeklyTrendChart: React.FC = () => {
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWeeklyAnalyticsApi()
      .then((res) => {
        if (res && res.success) {
          setTrend(res.trend || []);
          setOverdueCount(Number(res.overdue_standalone_count || 0));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-xs border border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
              Xu Hướng Hoàn Thành 8 Tuần Gần Nhất
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tỷ lệ nhiệm vụ Bảng I hoàn thành theo từng tuần báo cáo
            </p>
          </div>
        </div>
        {overdueCount > 0 && (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            {overdueCount} nhiệm vụ giao quá hạn
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-36 flex items-end gap-3 px-2">
          {[45, 70, 60, 85, 75, 90].map((h, i) => (
            <div key={i} className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-t-lg animate-pulse" style={{ height: `${h}%` }} />
          ))}
        </div>
      ) : trend.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-xs text-slate-400">
          Chưa đủ dữ liệu lịch sử các tuần để vẽ biểu đồ xu hướng.
        </div>
      ) : (
        <div className="h-40 flex items-end justify-between gap-2 sm:gap-3 pt-5 px-1">
          {trend.map((pt) => (
            <div key={`${pt.year}-${pt.week}`} className="flex-1 flex flex-col items-center gap-1.5 group min-w-0">
              <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                {pt.completionRate}%
              </div>
              <div className="w-full max-w-[44px] h-24 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden flex items-end relative" title={`Tuần ${pt.week}/${pt.year}: ${pt.done}/${pt.total} hoàn thành (${pt.completionRate}%)`}>
                <div
                  className={`w-full rounded-t-xl transition-all duration-500 ${
                    pt.completionRate >= 80
                      ? 'bg-gradient-to-t from-emerald-600 to-emerald-400'
                      : pt.completionRate >= 50
                        ? 'bg-gradient-to-t from-indigo-600 to-sky-400'
                        : 'bg-gradient-to-t from-amber-600 to-amber-400'
                  }`}
                  style={{ height: `${Math.max(8, pt.completionRate)}%` }}
                />
              </div>
              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">
                {pt.label}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {pt.done}/{pt.total}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
