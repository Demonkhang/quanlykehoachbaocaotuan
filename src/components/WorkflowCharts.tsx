import React from 'react';

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export const WorkflowDonutChart: React.FC<{
  title: string;
  segments: DonutSegment[];
  centerLabel?: string;
  onSelectSegment?: (label: string) => void;
}> = ({ title, segments, centerLabel, onSelectSegment }) => {
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  const size = 148;
  const stroke = 22;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between">
      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-3">{title}</h4>
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg width={size} height={size} className="-rotate-90">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke="currentColor"
              strokeWidth={stroke}
              className="text-slate-100 dark:text-slate-800"
            />
            {total > 0 &&
              segments
                .filter((s) => s.value > 0)
                .map((s) => {
                  const len = (s.value / total) * circumference;
                  const dashOffset = -offsetAcc;
                  offsetAcc += len;
                  return (
                    <circle
                      key={s.label}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="transparent"
                      stroke={s.color}
                      strokeWidth={stroke}
                      strokeDasharray={`${len} ${circumference - len}`}
                      strokeDashoffset={dashOffset}
                      className={onSelectSegment ? 'cursor-pointer transition-opacity hover:opacity-80' : ''}
                      onClick={() => onSelectSegment?.(s.label)}
                    />
                  );
                })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-xl font-black text-slate-900 dark:text-white leading-none">{total}</span>
            <span className="text-[10px] text-slate-500 mt-1">{centerLabel || 'Nhiệm vụ'}</span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-1.5">
          {segments.map((s) => {
            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => onSelectSegment?.(s.label)}
                className={`w-full flex items-center justify-between text-xs px-2 py-1 rounded-lg ${
                  onSelectSegment ? 'hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer' : 'cursor-default'
                }`}
              >
                <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="truncate">{s.label}</span>
                </span>
                <span className="font-bold text-slate-900 dark:text-white shrink-0 ml-2">
                  {s.value} <span className="text-[10px] font-normal text-slate-400">({pct}%)</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface StackedBarItem {
  id: string;
  label: string;
  done: number;
  pendingApproval: number;
  inProgress: number;
  overdue: number;
}

export const WorkflowStackedBarChart: React.FC<{
  title: string;
  items: StackedBarItem[];
  onSelectItem?: (id: string) => void;
}> = ({ title, items, onSelectItem }) => {
  const maxTotal = Math.max(
    1,
    ...items.map((i) => i.done + i.pendingApproval + i.inProgress + i.overdue)
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">{title}</h4>
        <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" />Hoàn thành</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-500" />Chờ duyệt</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-blue-500" />Trong hạn</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" />Quá hạn</span>
        </div>
      </div>

      <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
        {items.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">Chưa có dữ liệu biểu đồ.</p>
        ) : (
          items.map((item) => {
            const total = item.done + item.pendingApproval + item.inProgress + item.overdue;
            const scale = total > 0 ? (total / maxTotal) * 100 : 0;
            const wDone = total > 0 ? (item.done / total) * 100 : 0;
            const wPend = total > 0 ? (item.pendingApproval / total) * 100 : 0;
            const wProg = total > 0 ? (item.inProgress / total) * 100 : 0;
            const wOver = total > 0 ? (item.overdue / total) * 100 : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectItem?.(item.id)}
                className={`w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-xl ${
                  onSelectItem ? 'hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{item.label}</span>
                  <span className="text-[11px] text-slate-500 shrink-0 ml-2">
                    Tổng: <b className="text-slate-900 dark:text-white">{total}</b>
                    {item.overdue > 0 && <span className="text-rose-600 font-semibold ml-1.5">· {item.overdue} trễ</span>}
                  </span>
                </div>
                <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full flex rounded-full overflow-hidden transition-all" style={{ width: `${Math.max(total > 0 ? 4 : 0, scale)}%` }}>
                    {wDone > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${wDone}%` }} title={`Hoàn thành: ${item.done}`} />}
                    {wPend > 0 && <div className="bg-amber-500 h-full" style={{ width: `${wPend}%` }} title={`Chờ duyệt: ${item.pendingApproval}`} />}
                    {wProg > 0 && <div className="bg-blue-500 h-full" style={{ width: `${wProg}%` }} title={`Đang làm (trong hạn): ${item.inProgress}`} />}
                    {wOver > 0 && <div className="bg-rose-500 h-full" style={{ width: `${wOver}%` }} title={`Quá hạn: ${item.overdue}`} />}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
