import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Filter,
  X,
  ChevronDown,
  Bookmark,
  Plus,
  Trash2,
  RotateCcw,
  Calendar,
  SlidersHorizontal,
} from 'lucide-react';

export interface WorkflowFilterState {
  searchQuery: string;
  deptIds: string[];
  assigneeIds: string[];
  statuses: string[];
  deadlineHealth: 'ALL' | 'OVERDUE' | 'CRITICAL_24H' | 'ON_TRACK' | 'PERIODIC_OR_NONE';
  periodFilter: 'ALL' | 'TODAY' | 'THIS_WEEK' | 'NEXT_WEEK' | 'THIS_MONTH' | 'THIS_QUARTER' | 'LAST_QUARTER' | 'CUSTOM_RANGE';
  dateFrom: string;
  dateTo: string;
  groupFilter: string;
  priorityFilter: string;
  sourceFilter: string;
  collaboratorId: string;
  approverId: string;
  treeLevelFilter: 'ALL' | '1' | '2' | '3';
  onlyWithBlocker: boolean;
  onlyNoDueDate: boolean;
  onlyNoProof: boolean;
}

export const INITIAL_WORKFLOW_FILTERS: WorkflowFilterState = {
  searchQuery: '',
  deptIds: [],
  assigneeIds: [],
  statuses: [],
  deadlineHealth: 'ALL',
  periodFilter: 'ALL',
  dateFrom: '',
  dateTo: '',
  groupFilter: 'ALL',
  priorityFilter: 'ALL',
  sourceFilter: 'ALL',
  collaboratorId: 'ALL',
  approverId: 'ALL',
  treeLevelFilter: 'ALL',
  onlyWithBlocker: false,
  onlyNoDueDate: false,
  onlyNoProof: false,
};

interface SavedFilterPreset {
  id: string;
  name: string;
  filters: WorkflowFilterState;
}

interface OptionItem {
  value: string;
  label: string;
  subLabel?: string;
}

interface MultiSelectDropdownProps {
  label: string;
  selected: string[];
  options: OptionItem[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
}

const MultiSelectDropdown: React.FC<MultiSelectDropdownProps> = ({
  label,
  selected,
  options,
  onChange,
  searchable = false,
  searchPlaceholder = 'Tìm nhanh...',
}) => {
  const [open, setOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const filteredOpts = localSearch.trim()
    ? options.filter((o) => norm(o.label).includes(norm(localSearch)))
    : options;

  const toggle = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`px-2.5 py-1.5 text-xs rounded-xl border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
          selected.length > 0
            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-semibold'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`}
      >
        <span>{label}</span>
        {selected.length > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-bold">
            {selected.length}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
      </button>

      {open && (
        <div className="absolute left-0 mt-1.5 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-40 p-2 space-y-1.5">
          {searchable && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          )}
          <div className="flex items-center justify-between text-[11px] px-1 text-slate-500">
            <span>Đã chọn: {selected.length}</span>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-rose-600 hover:underline cursor-pointer"
              >
                Bỏ chọn
              </button>
            )}
          </div>
          <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
            {filteredOpts.length === 0 ? (
              <div className="text-xs text-slate-400 py-2 text-center">Không tìm thấy</div>
            ) : (
              filteredOpts.map((opt) => {
                const checked = selected.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer ${
                      checked
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-200 font-medium'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(opt.value)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span className="truncate flex-1">{opt.label}</span>
                    {opt.subLabel && (
                      <span className="text-[10px] text-slate-400 shrink-0">{opt.subLabel}</span>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface WorkflowFilterBarProps {
  filters: WorkflowFilterState;
  onChange: (next: WorkflowFilterState) => void;
  onResetAll: () => void;
  departments: any[];
  accounts: any[];
  currentUserId?: string;
  currentWeek: number;
  nextWeek: number;
  kpiFilter: 'ALL' | 'ACTIVE' | 'URGENT' | 'OVERDUE' | 'PENDING_APPROVAL';
  onClearKpiFilter: () => void;
  briefingMode: 'NONE' | 'COMPLETED_WEEK' | 'OVERDUE_BLOCKED' | 'NEXT_WEEK_FOCUS';
  onClearBriefingMode: () => void;
  filteredCount: number;
  totalCount: number;
}

const KPI_LABELS: Record<string, string> = {
  ACTIVE: 'Đang thực hiện',
  URGENT: 'Cấp bách & Sát hạn',
  OVERDUE: 'Quá hạn chưa xong',
  PENDING_APPROVAL: 'Chờ lãnh đạo duyệt',
};

const BRIEFING_LABELS: Record<string, string> = {
  COMPLETED_WEEK: 'Giao ban: Đã hoàn thành trong tuần',
  OVERDUE_BLOCKED: 'Giao ban: Trễ hạn & Vướng mắc cần chỉ đạo',
  NEXT_WEEK_FOCUS: 'Giao ban: Trọng tâm tuần tới',
};

const STATUS_OPTIONS: OptionItem[] = [
  { value: 'MOI_GIAO', label: 'Mới giao / Chưa làm' },
  { value: 'DANG_THUC_HIEN', label: 'Đang thực hiện' },
  { value: 'CHO_DUYET', label: 'Chờ duyệt sản phẩm' },
  { value: 'HOAN_THANH', label: 'Đã hoàn thành' },
  { value: 'TAM_DUNG', label: 'Tạm dừng' },
];

export const WorkflowFilterBar: React.FC<WorkflowFilterBarProps> = ({
  filters,
  onChange,
  onResetAll,
  departments,
  accounts,
  currentUserId,
  currentWeek,
  nextWeek,
  kpiFilter,
  onClearKpiFilter,
  briefingMode,
  onClearBriefingMode,
  filteredCount,
  totalCount,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');
  const storageKey = `workflow_saved_presets_${currentUserId || 'anon'}`;

  const [savedPresets, setSavedPresets] = useState<SavedFilterPreset[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setSavedPresets(raw ? JSON.parse(raw) : []);
    } catch {
      setSavedPresets([]);
    }
  }, [storageKey]);

  const persistPresets = (next: SavedFilterPreset[]) => {
    setSavedPresets(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const next: SavedFilterPreset[] = [
      ...savedPresets,
      { id: `preset_${Date.now()}`, name, filters: { ...filters } },
    ];
    persistPresets(next);
    setPresetName('');
    setSavingPreset(false);
  };

  const handleDeletePreset = (id: string) => {
    persistPresets(savedPresets.filter((p) => p.id !== id));
  };

  const patch = (partial: Partial<WorkflowFilterState>) => {
    onChange({ ...filters, ...partial });
  };

  const deptOptions: OptionItem[] = departments.map((d) => ({
    value: d.id,
    label: d.name,
  }));

  const availableAccounts =
    filters.deptIds.length > 0
      ? accounts.filter((a) => filters.deptIds.includes(a.department_id))
      : accounts;

  const assigneeOptions: OptionItem[] = (availableAccounts.length > 0 ? availableAccounts : accounts).map((a) => ({
    value: a.id,
    label: a.full_name,
    subLabel: a.role,
  }));

  const advancedActiveCount =
    (filters.groupFilter !== 'ALL' ? 1 : 0) +
    (filters.priorityFilter !== 'ALL' ? 1 : 0) +
    (filters.sourceFilter !== 'ALL' ? 1 : 0) +
    (filters.collaboratorId !== 'ALL' ? 1 : 0) +
    (filters.approverId !== 'ALL' ? 1 : 0) +
    (filters.treeLevelFilter !== 'ALL' ? 1 : 0) +
    (filters.onlyWithBlocker ? 1 : 0) +
    (filters.onlyNoDueDate ? 1 : 0) +
    (filters.onlyNoProof ? 1 : 0) +
    (filters.dateFrom || filters.dateTo ? 1 : 0);

  // Build Active Filter Chips
  const chips: { key: string; label: string; onRemove: () => void }[] = [];

  if (kpiFilter !== 'ALL') {
    chips.push({
      key: 'kpi',
      label: `Thẻ nhanh: ${KPI_LABELS[kpiFilter] || kpiFilter}`,
      onRemove: onClearKpiFilter,
    });
  }
  if (briefingMode !== 'NONE') {
    chips.push({
      key: 'briefing',
      label: BRIEFING_LABELS[briefingMode] || briefingMode,
      onRemove: onClearBriefingMode,
    });
  }
  if (filters.searchQuery.trim()) {
    chips.push({
      key: 'search',
      label: `Từ khóa: "${filters.searchQuery.trim()}"`,
      onRemove: () => patch({ searchQuery: '' }),
    });
  }
  if (filters.deptIds.length > 0) {
    const names = filters.deptIds
      .map((id) => departments.find((d) => d.id === id)?.name || id)
      .join(', ');
    chips.push({
      key: 'depts',
      label: `Bộ phận: ${names}`,
      onRemove: () => patch({ deptIds: [] }),
    });
  }
  if (filters.assigneeIds.length > 0) {
    const names = filters.assigneeIds
      .map((id) => accounts.find((a) => a.id === id)?.full_name || id)
      .join(', ');
    chips.push({
      key: 'assignees',
      label: `Chủ trì: ${names}`,
      onRemove: () => patch({ assigneeIds: [] }),
    });
  }
  if (filters.statuses.length > 0) {
    const names = filters.statuses
      .map((st) => STATUS_OPTIONS.find((o) => o.value === st)?.label || st)
      .join(', ');
    chips.push({
      key: 'statuses',
      label: `Trạng thái: ${names}`,
      onRemove: () => patch({ statuses: [] }),
    });
  }
  if (filters.deadlineHealth !== 'ALL') {
    const map: Record<string, string> = {
      OVERDUE: 'Quá hạn',
      CRITICAL_24H: 'Sát hạn (≤ 24h)',
      ON_TRACK: 'Trong hạn',
      PERIODIC_OR_NONE: 'Định kỳ / Không hạn cố định',
    };
    chips.push({
      key: 'health',
      label: `Tình trạng hạn: ${map[filters.deadlineHealth]}`,
      onRemove: () => patch({ deadlineHealth: 'ALL' }),
    });
  }
  if (filters.periodFilter !== 'ALL') {
    const map: Record<string, string> = {
      TODAY: 'Hôm nay',
      THIS_WEEK: `Tuần này (W${currentWeek})`,
      NEXT_WEEK: `Tuần tới (W${nextWeek})`,
      THIS_MONTH: 'Tháng này',
      THIS_QUARTER: 'Quý này',
      LAST_QUARTER: 'Quý trước',
      CUSTOM_RANGE: 'Khoảng ngày tùy chọn',
    };
    chips.push({
      key: 'period',
      label: `Kỳ: ${map[filters.periodFilter]}`,
      onRemove: () => patch({ periodFilter: 'ALL', dateFrom: '', dateTo: '' }),
    });
  }
  if (filters.dateFrom || filters.dateTo) {
    chips.push({
      key: 'dateRange',
      label: `Từ ${filters.dateFrom || '...'} đến ${filters.dateTo || '...'}`,
      onRemove: () => patch({ dateFrom: '', dateTo: '', periodFilter: filters.periodFilter === 'CUSTOM_RANGE' ? 'ALL' : filters.periodFilter }),
    });
  }
  if (filters.groupFilter !== 'ALL') {
    chips.push({
      key: 'group',
      label: `Mục: ${filters.groupFilter === 'TRONG_TAM' ? 'Trọng tâm' : filters.groupFilter === 'THUONG_XUYEN' ? 'Thường xuyên' : 'Bút phê chỉ đạo'}`,
      onRemove: () => patch({ groupFilter: 'ALL' }),
    });
  }
  if (filters.priorityFilter !== 'ALL') {
    chips.push({
      key: 'priority',
      label: `Ưu tiên: ${filters.priorityFilter}`,
      onRemove: () => patch({ priorityFilter: 'ALL' }),
    });
  }
  if (filters.sourceFilter !== 'ALL') {
    chips.push({
      key: 'source',
      label: `Nguồn: ${filters.sourceFilter === 'KE_HOACH' ? 'Kế hoạch' : filters.sourceFilter === 'VAN_BAN' ? 'Văn bản chỉ đạo' : 'Đột xuất'}`,
      onRemove: () => patch({ sourceFilter: 'ALL' }),
    });
  }
  if (filters.collaboratorId !== 'ALL') {
    const name = accounts.find((a) => a.id === filters.collaboratorId)?.full_name || filters.collaboratorId;
    chips.push({
      key: 'collab',
      label: `Phối hợp: ${name}`,
      onRemove: () => patch({ collaboratorId: 'ALL' }),
    });
  }
  if (filters.approverId !== 'ALL') {
    const name = accounts.find((a) => a.id === filters.approverId)?.full_name || filters.approverId;
    chips.push({
      key: 'approver',
      label: `Người duyệt: ${name}`,
      onRemove: () => patch({ approverId: 'ALL' }),
    });
  }
  if (filters.treeLevelFilter !== 'ALL') {
    chips.push({
      key: 'tree',
      label: `Cấp cây: Cấp ${filters.treeLevelFilter}`,
      onRemove: () => patch({ treeLevelFilter: 'ALL' }),
    });
  }
  if (filters.onlyWithBlocker) {
    chips.push({
      key: 'blocker',
      label: 'Có báo cáo vướng mắc',
      onRemove: () => patch({ onlyWithBlocker: false }),
    });
  }
  if (filters.onlyNoDueDate) {
    chips.push({
      key: 'noDue',
      label: 'Chưa có ngày đến hạn',
      onRemove: () => patch({ onlyNoDueDate: false }),
    });
  }
  if (filters.onlyNoProof) {
    chips.push({
      key: 'noProof',
      label: 'Chưa có minh chứng',
      onRemove: () => patch({ onlyNoProof: false }),
    });
  }

  return (
    <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
      {/* Hàng 0: Saved Views / Presets nhanh */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1 mr-1">
            <Bookmark className="w-3.5 h-3.5 text-indigo-500" /> Góc nhìn lọc nhanh:
          </span>
          <button
            type="button"
            onClick={onResetAll}
            className={`px-2.5 py-1 text-[11px] rounded-lg border cursor-pointer ${
              chips.length === 0
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white font-semibold'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Tất cả ({totalCount})
          </button>
          {currentUserId && (
            <button
              type="button"
              onClick={() => onChange({ ...INITIAL_WORKFLOW_FILTERS, assigneeIds: [currentUserId] })}
              className="px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Việc tôi chủ trì
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...INITIAL_WORKFLOW_FILTERS,
                deadlineHealth: 'OVERDUE',
                statuses: ['MOI_GIAO', 'DANG_THUC_HIEN'],
              })
            }
            className="px-2.5 py-1 text-[11px] rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
          >
            Quá hạn cần xử lý
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...INITIAL_WORKFLOW_FILTERS,
                statuses: ['CHO_DUYET'],
              })
            }
            className="px-2.5 py-1 text-[11px] rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
          >
            Chờ duyệt sản phẩm
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...INITIAL_WORKFLOW_FILTERS,
                periodFilter: 'THIS_WEEK',
              })
            }
            className="px-2.5 py-1 text-[11px] rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
          >
            Tuần này (W{currentWeek})
          </button>

          {savedPresets.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onChange({ ...INITIAL_WORKFLOW_FILTERS, ...p.filters })}
                className="px-2 py-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 font-medium cursor-pointer"
              >
                {p.name}
              </button>
              <button
                type="button"
                onClick={() => handleDeletePreset(p.id)}
                title="Xóa góc nhìn đã lưu"
                className="px-1.5 py-1 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {savingPreset ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSavePreset()}
                placeholder="Tên bộ lọc..."
                className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 w-36"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                className="px-2 py-1 text-[11px] rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
              >
                Lưu
              </button>
              <button
                type="button"
                onClick={() => { setSavingPreset(false); setPresetName(''); }}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSavingPreset(true)}
              className="px-2.5 py-1 text-[11px] rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Lưu bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Hàng 1: Thanh lọc chính */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => patch({ searchQuery: e.target.value })}
            placeholder="Tìm mã việc, tên nhiệm vụ, số VB, kết quả, chủ trì..."
            className="w-full pl-9 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => patch({ searchQuery: '' })}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <MultiSelectDropdown
          label="Bộ phận"
          selected={filters.deptIds}
          options={deptOptions}
          onChange={(deptIds) => patch({ deptIds })}
        />

        <MultiSelectDropdown
          label="Chủ trì"
          selected={filters.assigneeIds}
          options={assigneeOptions}
          onChange={(assigneeIds) => patch({ assigneeIds })}
          searchable
          searchPlaceholder="Tìm tên cán bộ..."
        />

        <MultiSelectDropdown
          label="Trạng thái"
          selected={filters.statuses}
          options={STATUS_OPTIONS}
          onChange={(statuses) => patch({ statuses })}
        />

        <select
          value={filters.deadlineHealth}
          onChange={(e) => patch({ deadlineHealth: e.target.value as any })}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">Tất cả tình trạng hạn</option>
          <option value="OVERDUE">Quá hạn</option>
          <option value="CRITICAL_24H">Sát hạn (≤ 24h)</option>
          <option value="ON_TRACK">Trong hạn</option>
          <option value="PERIODIC_OR_NONE">Định kỳ / Không hạn</option>
        </select>

        <select
          value={filters.periodFilter}
          onChange={(e) => patch({ periodFilter: e.target.value as any })}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-indigo-700 dark:text-indigo-300"
        >
          <option value="ALL">Tất cả kỳ</option>
          <option value="TODAY">Hôm nay</option>
          <option value="THIS_WEEK">Tuần này (W{currentWeek})</option>
          <option value="NEXT_WEEK">Tuần tới (W{nextWeek})</option>
          <option value="THIS_MONTH">Tháng này</option>
          <option value="THIS_QUARTER">Quý này</option>
          <option value="LAST_QUARTER">Quý trước</option>
          <option value="CUSTOM_RANGE">Khoảng ngày...</option>
        </select>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className={`px-2.5 py-1.5 text-xs rounded-xl border inline-flex items-center gap-1.5 cursor-pointer ${
            showAdvanced || advancedActiveCount > 0
              ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-semibold'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Nâng cao
          {advancedActiveCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
              {advancedActiveCount}
            </span>
          )}
        </button>
      </div>

      {/* Hàng 2: Ngăn Bộ lọc Nâng cao */}
      {(showAdvanced || filters.periodFilter === 'CUSTOM_RANGE') && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Từ ngày đến hạn</label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => patch({ dateFrom: e.target.value, periodFilter: 'CUSTOM_RANGE' })}
                className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Đến ngày đến hạn</label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={filters.dateTo}
                onChange={(e) => patch({ dateTo: e.target.value, periodFilter: 'CUSTOM_RANGE' })}
                className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mục nhiệm vụ</label>
            <select
              value={filters.groupFilter}
              onChange={(e) => patch({ groupFilter: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tất cả mục nhiệm vụ</option>
              <option value="TRONG_TAM">1. Nhiệm vụ trọng tâm</option>
              <option value="THUONG_XUYEN">2. Nhiệm vụ thường xuyên</option>
              <option value="BUT_PHE_CHI_DAO">3. Bút phê chỉ đạo trên luồng</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mức độ ưu tiên</label>
            <select
              value={filters.priorityFilter}
              onChange={(e) => patch({ priorityFilter: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tất cả mức ưu tiên</option>
              <option value="HOA_TOC">1. Hỏa tốc / Cấp bách</option>
              <option value="TRONG_TAM">2. Trọng tâm</option>
              <option value="THUONG_XUYEN">3. Thường xuyên</option>
              <option value="DINH_KY">4. Định kỳ / Vận hành</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Nguồn phát sinh</label>
            <select
              value={filters.sourceFilter}
              onChange={(e) => patch({ sourceFilter: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tất cả nguồn</option>
              <option value="KE_HOACH">1. Kế hoạch Quý/Năm</option>
              <option value="VAN_BAN">2. Văn bản chỉ đạo đến</option>
              <option value="DOT_XUAT">3. Đột xuất (Họp giao ban)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Người phối hợp</label>
            <select
              value={filters.collaboratorId}
              onChange={(e) => patch({ collaboratorId: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tất cả</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.full_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Người duyệt báo cáo</label>
            <select
              value={filters.approverId}
              onChange={(e) => patch({ approverId: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tất cả</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.full_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cấp độ cây nhiệm vụ</label>
            <select
              value={filters.treeLevelFilter}
              onChange={(e) => patch({ treeLevelFilter: e.target.value as any })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tất cả các cấp</option>
              <option value="1">Cấp 1 (Đầu mục lớn)</option>
              <option value="2">Cấp 2 (Việc triển khai)</option>
              <option value="3">Cấp 3 (Việc chi tiết)</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.onlyWithBlocker}
                onChange={(e) => patch({ onlyWithBlocker: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Chỉ hiện việc có vướng mắc / giải trình</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.onlyNoDueDate}
                onChange={(e) => patch({ onlyNoDueDate: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Chưa có ngày đến hạn cố định</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.onlyNoProof}
                onChange={(e) => patch({ onlyNoProof: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Chưa nộp minh chứng / sản phẩm</span>
            </label>
          </div>
        </div>
      )}

      {/* Hàng 3: Active Filter Chips & Bộ đếm kết quả */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <span
              key={c.key}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-200 text-[11px] font-medium"
            >
              <span>{c.label}</span>
              <button
                type="button"
                onClick={c.onRemove}
                className="hover:text-rose-600 cursor-pointer"
                title="Gỡ điều kiện lọc này"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {chips.length > 0 && (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Xóa tất cả
            </button>
          )}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium ml-auto flex items-center gap-1.5">
          <Filter className="w-3 h-3" />
          Đang hiển thị <b className="text-slate-800 dark:text-white">{filteredCount}</b> / {totalCount} nhiệm vụ
        </div>
      </div>
    </div>
  );
};
