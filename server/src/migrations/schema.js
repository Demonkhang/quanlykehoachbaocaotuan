/**
 * Schema & Auto-Migration thống nhất cho cả SQLite cục bộ và Neon PostgreSQL (Vercel)
 * Idempotent 100%: an toàn khi chạy lặp lại ở mọi môi trường (kể cả DB trống hoàn toàn).
 */

export const BASE_TABLES_DDL = [
  `CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS custom_roles (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    level_rank INTEGER NOT NULL,
    description TEXT DEFAULT '',
    scope_delegation TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    department_id TEXT NOT NULL REFERENCES departments(id),
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT DEFAULT 'STAFF',
    is_active INTEGER DEFAULT 1,
    position_level TEXT DEFAULT 'CHUYEN_VIEN',
    parent_leader_id TEXT,
    signature_url TEXT DEFAULT '',
    pin_code_hash TEXT DEFAULT '',
    signature_updated_at TEXT DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    department_id TEXT NOT NULL REFERENCES departments(id),
    account_id TEXT NOT NULL REFERENCES accounts(id),
    week_number INTEGER NOT NULL,
    year INTEGER NOT NULL,
    status TEXT DEFAULT 'DRAFT',
    kho_khan TEXT DEFAULT 'Không',
    report_type TEXT DEFAULT 'SINGLE',
    team_code TEXT DEFAULT 'NONE',
    parent_consolidated_id TEXT,
    last_edited_by TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    approval_status TEXT DEFAULT 'DRAFT',
    approvers_chain TEXT DEFAULT '[]',
    current_approver_id TEXT DEFAULT '',
    ngay_lap TEXT,
    tu_ngay TEXT,
    den_ngay TEXT,
    kinh_gui TEXT,
    version INTEGER DEFAULT 1,
    rejection_reason TEXT DEFAULT '',
    UNIQUE(account_id, report_type, week_number, year)
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    table_type INTEGER NOT NULL,
    category TEXT NOT NULL,
    noi_dung TEXT NOT NULL,
    thoi_gian TEXT DEFAULT '',
    trien_khai TEXT DEFAULT '',
    tien_do TEXT DEFAULT 'Hoàn thành',
    san_pham TEXT DEFAULT '',
    parent_task_id TEXT,
    order_index INTEGER DEFAULT 0,
    file_minh_chung TEXT DEFAULT '',
    file_original_name TEXT DEFAULT '',
    team_code TEXT DEFAULT '',
    is_starred INTEGER DEFAULT 0,
    is_recurring INTEGER DEFAULT 0,
    is_pinned SMALLINT DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS consolidated_report_meta (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
    to_truong_name TEXT DEFAULT 'Trần Thuận Hòa',
    to_truong_opinion TEXT DEFAULT '',
    nguoi_lap_name TEXT DEFAULT 'Nguyễn Thị Mai Thảo',
    pho_chanh_van_phong_name TEXT DEFAULT 'Nguyễn Đức Thắng',
    pho_chanh_van_phong_opinion TEXT DEFAULT '',
    chanh_van_phong_name TEXT DEFAULT 'Hoàng Văn Dương',
    chanh_van_phong_opinion TEXT DEFAULT '',
    ending_note TEXT DEFAULT 'Trên đây là báo cáo tình hình thực hiện nhiệm vụ Tuần và kế hoạch thực hiện nhiệm vụ trọng tâm công tác Tuần tiếp theo. Kính trình Lãnh đạo phòng xem xét./.',
    show_pho_chanh_vp SMALLINT DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS doc_inspection_stats (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    department_name TEXT NOT NULL,
    total_checked INTEGER DEFAULT 0,
    error_count INTEGER DEFAULT 0,
    total_pages INTEGER DEFAULT 0,
    order_index INTEGER DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS report_shares (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    shared_with_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    permission TEXT DEFAULT 'VIEW',
    shared_by_account_id TEXT NOT NULL REFERENCES accounts(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(report_id, shared_with_account_id)
  )`,
  `CREATE TABLE IF NOT EXISTS report_signatures (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    signer_account_id TEXT NOT NULL REFERENCES accounts(id),
    signer_name TEXT NOT NULL,
    signer_position TEXT NOT NULL,
    signer_department TEXT NOT NULL,
    signature_url TEXT NOT NULL,
    step_order INTEGER DEFAULT 1,
    signed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    note TEXT DEFAULT '',
    status TEXT DEFAULT 'SIGNED',
    UNIQUE(report_id, signer_account_id)
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    sender_account_id TEXT NOT NULL,
    type TEXT DEFAULT 'REPORT_SHARED',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    report_id TEXT,
    is_read INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS standalone_tasks (
    id TEXT PRIMARY KEY,
    task_code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    created_by TEXT NOT NULL REFERENCES accounts(id),
    current_assignee_id TEXT,
    current_assigner_id TEXT,
    target_position_level TEXT,
    priority TEXT DEFAULT 'THUONG_XUYEN',
    status TEXT DEFAULT 'MOI_GIAO',
    due_date TEXT,
    assigned_week INTEGER,
    assigned_year INTEGER,
    completion_proof TEXT DEFAULT '',
    proof_file_url TEXT DEFAULT '',
    assigned_assignees TEXT DEFAULT '[]',
    is_dispatched INTEGER DEFAULT 0,
    is_pool_hidden INTEGER DEFAULT 0,
    completed_at TEXT,
    version INTEGER DEFAULT 1,
    department_id TEXT DEFAULT 'dept_hc_tc',
    task_group TEXT DEFAULT 'TRONG_TAM',
    urgency_sublevel TEXT DEFAULT 'UU_TIEN_CAP_BACH',
    parent_task_id TEXT,
    tree_level INTEGER DEFAULT 1,
    source_type TEXT DEFAULT 'KE_HOACH',
    incoming_number TEXT DEFAULT '',
    doc_symbol TEXT DEFAULT '',
    doc_summary TEXT DEFAULT '',
    directive_note TEXT DEFAULT '',
    meeting_source TEXT DEFAULT '',
    deadline_type TEXT DEFAULT 'CO_DINH',
    recurrence_rule TEXT DEFAULT '',
    deadline_note TEXT DEFAULT '',
    last_recurred_at TEXT DEFAULT '',
    progress_percent INTEGER DEFAULT 0,
    milestone_stage TEXT DEFAULT 'Mới giao',
    blocker_note TEXT DEFAULT '',
    overdue_explanation TEXT DEFAULT '',
    committed_due_date TEXT DEFAULT '',
    is_escalated INTEGER DEFAULT 0,
    output_doc_number TEXT DEFAULT '',
    output_doc_date TEXT DEFAULT '',
    pre_approved_by TEXT DEFAULT '',
    pre_approved_at TEXT DEFAULT '',
    approved_by TEXT DEFAULT '',
    report_approver_id TEXT DEFAULT '',
    score INTEGER,
    rating TEXT DEFAULT '',
    review_note TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS task_progress_logs (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES standalone_tasks(id) ON DELETE CASCADE,
    actor_id TEXT NOT NULL,
    actor_name TEXT DEFAULT '',
    old_status TEXT DEFAULT '',
    new_status TEXT DEFAULT '',
    progress_percent INTEGER DEFAULT 0,
    milestone_stage TEXT DEFAULT '',
    note TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS weekly_snapshots (
    id TEXT PRIMARY KEY,
    week_number INTEGER NOT NULL,
    year INTEGER NOT NULL,
    snapshot_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by TEXT DEFAULT '',
    summary_json TEXT NOT NULL,
    tasks_json TEXT NOT NULL,
    UNIQUE(week_number, year)
  )`,
  `CREATE TABLE IF NOT EXISTS task_assignment_history (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES standalone_tasks(id) ON DELETE CASCADE,
    assigner_id TEXT NOT NULL,
    assignee_id TEXT NOT NULL,
    from_position_level TEXT,
    to_position_level TEXT NOT NULL,
    instruction_note TEXT DEFAULT '',
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS task_extensions (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES standalone_tasks(id) ON DELETE CASCADE,
    requester_id TEXT NOT NULL,
    approver_id TEXT NOT NULL,
    old_due_date TEXT NOT NULL,
    requested_due_date TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT DEFAULT 'PENDING',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS monthly_reports (
    id TEXT PRIMARY KEY,
    department_id TEXT DEFAULT 'dept_vp',
    account_id TEXT NOT NULL,
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    report_number TEXT DEFAULT '',
    report_date TEXT DEFAULT '',
    status TEXT DEFAULT 'DRAFT',
    payload_json TEXT NOT NULL,
    pho_chanh_vp_name TEXT DEFAULT 'Nguyễn Đức Thắng',
    nguoi_trinh_name TEXT DEFAULT '',
    version INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(account_id, month, year)
  )`,
  // New enterprise tables (Phase 2, 4, 6)
  `CREATE TABLE IF NOT EXISTS recurring_task_templates (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    department_id TEXT DEFAULT 'dept_vp',
    scope TEXT DEFAULT 'PERSONAL',
    table_type INTEGER DEFAULT 1,
    category TEXT DEFAULT 'Thường xuyên',
    noi_dung TEXT NOT NULL,
    thoi_gian TEXT DEFAULT 'Thường xuyên',
    trien_khai TEXT DEFAULT '',
    san_pham TEXT DEFAULT '',
    team_code TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS report_comments (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    task_id TEXT DEFAULT '',
    author_account_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_account_id TEXT DEFAULT '',
    actor_username TEXT DEFAULT '',
    action TEXT NOT NULL,
    entity_type TEXT DEFAULT '',
    entity_id TEXT DEFAULT '',
    details TEXT DEFAULT '',
    ip_address TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_by TEXT DEFAULT '',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`
];

export const COLUMN_MIGRATIONS = [
  { table: 'tasks', column: 'is_pinned', def: 'SMALLINT DEFAULT 0' },
  { table: 'tasks', column: 'team_code', def: "TEXT DEFAULT ''" },
  { table: 'tasks', column: 'is_starred', def: 'INTEGER DEFAULT 0' },
  { table: 'tasks', column: 'is_recurring', def: 'INTEGER DEFAULT 0' },
  { table: 'reports', column: 'ngay_lap', def: 'TEXT' },
  { table: 'reports', column: 'tu_ngay', def: 'TEXT' },
  { table: 'reports', column: 'den_ngay', def: 'TEXT' },
  { table: 'reports', column: 'kinh_gui', def: 'TEXT' },
  { table: 'reports', column: 'version', def: 'INTEGER DEFAULT 1' },
  { table: 'reports', column: 'rejection_reason', def: "TEXT DEFAULT ''" },
  { table: 'consolidated_report_meta', column: 'show_pho_chanh_vp', def: 'SMALLINT DEFAULT 1' },
  { table: 'consolidated_report_meta', column: 'ending_note', def: "TEXT DEFAULT 'Trên đây là báo cáo tình hình thực hiện nhiệm vụ Tuần và kế hoạch thực hiện nhiệm vụ trọng tâm công tác Tuần tiếp theo. Kính trình Lãnh đạo phòng xem xét./.'" },
  { table: 'report_signatures', column: 'status', def: "TEXT DEFAULT 'SIGNED'" },
  { table: 'standalone_tasks', column: 'is_pool_hidden', def: 'SMALLINT DEFAULT 0' },
  { table: 'standalone_tasks', column: 'completed_at', def: 'TEXT' },
  { table: 'standalone_tasks', column: 'version', def: 'INTEGER DEFAULT 1' },
  { table: 'standalone_tasks', column: 'department_id', def: "TEXT DEFAULT 'dept_hc_tc'" },
  { table: 'standalone_tasks', column: 'task_group', def: "TEXT DEFAULT 'TRONG_TAM'" },
  { table: 'standalone_tasks', column: 'urgency_sublevel', def: "TEXT DEFAULT 'UU_TIEN_CAP_BACH'" },
  { table: 'standalone_tasks', column: 'parent_task_id', def: 'TEXT' },
  { table: 'standalone_tasks', column: 'tree_level', def: 'INTEGER DEFAULT 1' },
  { table: 'standalone_tasks', column: 'source_type', def: "TEXT DEFAULT 'KE_HOACH'" },
  { table: 'standalone_tasks', column: 'incoming_number', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'doc_symbol', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'doc_summary', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'directive_note', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'meeting_source', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'deadline_type', def: "TEXT DEFAULT 'CO_DINH'" },
  { table: 'standalone_tasks', column: 'recurrence_rule', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'deadline_note', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'last_recurred_at', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'progress_percent', def: 'INTEGER DEFAULT 0' },
  { table: 'standalone_tasks', column: 'milestone_stage', def: "TEXT DEFAULT 'Mới giao'" },
  { table: 'standalone_tasks', column: 'blocker_note', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'overdue_explanation', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'committed_due_date', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'is_escalated', def: 'INTEGER DEFAULT 0' },
  { table: 'standalone_tasks', column: 'output_doc_number', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'output_doc_date', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'pre_approved_by', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'pre_approved_at', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'approved_by', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'report_approver_id', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'score', def: 'INTEGER' },
  { table: 'standalone_tasks', column: 'rating', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'review_note', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'source_doc_url', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'source_doc_name', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'ai_analysis_json', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'ai_is_mbs_related', def: 'INTEGER' },
  { table: 'standalone_tasks', column: 'ai_suggested_dept', def: "TEXT DEFAULT ''" },
  { table: 'standalone_tasks', column: 'ai_analyzed_at', def: "TEXT DEFAULT ''" },
  { table: 'accounts', column: 'team_id', def: 'TEXT' },
  { table: 'departments', column: 'parent_id', def: 'TEXT' },
  { table: 'departments', column: 'org_level', def: "TEXT DEFAULT 'DEPARTMENT'" },
  { table: 'monthly_reports', column: 'version', def: 'INTEGER DEFAULT 1' }
];

export const SECONDARY_INDEXES_DDL = [
  `CREATE INDEX IF NOT EXISTS idx_tasks_report_id ON tasks(report_id)`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_parent_task_id ON tasks(parent_task_id)`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_account_id, is_read, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_reports_dept_week_year ON reports(department_id, week_number, year)`,
  `CREATE INDEX IF NOT EXISTS idx_reports_account_week ON reports(account_id, year, week_number)`,
  `CREATE INDEX IF NOT EXISTS idx_reports_parent_consolidated ON reports(parent_consolidated_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reports_approval_status ON reports(approval_status)`,
  `CREATE INDEX IF NOT EXISTS idx_standalone_tasks_assignee_status ON standalone_tasks(current_assignee_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_standalone_tasks_due_date ON standalone_tasks(due_date)`,
  `CREATE INDEX IF NOT EXISTS idx_standalone_tasks_dept ON standalone_tasks(department_id, task_group)`,
  `CREATE INDEX IF NOT EXISTS idx_standalone_tasks_parent ON standalone_tasks(parent_task_id)`,
  `CREATE INDEX IF NOT EXISTS idx_task_progress_logs_task ON task_progress_logs(task_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_task_history_task_id ON task_assignment_history(task_id)`,
  `CREATE INDEX IF NOT EXISTS idx_task_extensions_task_id ON task_extensions(task_id)`,
  `CREATE INDEX IF NOT EXISTS idx_task_extensions_approver ON task_extensions(approver_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_report_shares_shared_with ON report_shares(shared_with_account_id)`,
  `CREATE INDEX IF NOT EXISTS idx_doc_inspection_report_id ON doc_inspection_stats(report_id)`,
  `CREATE INDEX IF NOT EXISTS idx_report_signatures_report_id ON report_signatures(report_id)`,
  `CREATE INDEX IF NOT EXISTS idx_recurring_templates_account ON recurring_task_templates(account_id, department_id)`,
  `CREATE INDEX IF NOT EXISTS idx_report_comments_report_id ON report_comments(report_id)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at)`
];

export const DEFAULT_DEPARTMENTS = [
  { id: 'dept_hc_tc', name: 'Bộ phận Hành chính - Tổ chức', code: 'HC_TC' },
  { id: 'dept_qt_hc', name: 'Bộ phận Quản trị Hậu cần', code: 'QT_HC' },
  { id: 'dept_cds', name: 'Chuyển đổi số', code: 'CDS' },
  { id: 'dept_vt_lt', name: 'Văn thư Lưu trữ', code: 'VT_LT' }
];

export const DEFAULT_SYSTEM_SETTINGS = {
  co_quan_cap_tren: 'BAN QUẢN LÝ CÁC KHU LIÊN HỢP XỬ LÝ CHẤT THẢI THÀNH PHỐ',
  don_vi: 'VĂN PHÒNG',
  kinh_gui_mac_dinh: 'Lãnh đạo Văn Phòng.',
  to_truong_mac_dinh: 'Trần Thuận Hòa',
  pho_chanh_vp_mac_dinh: 'Nguyễn Đức Thắng',
  chanh_vp_mac_dinh: 'Hoàng Văn Dương',
  nguoi_lap_mac_dinh: 'Nguyễn Thị Mai Thảo',
  han_nop_thu: '3', // Thứ 4 (0=CN, 3=Thứ 4)
  han_nop_gio: '11:00',
  webhook_zalo_url: '',
  smtp_enabled: 'false',
  reminder_enabled: 'true'
};

export function runSqliteMigrations(sqliteDb) {
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA busy_timeout = 5000;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');

  for (const ddl of BASE_TABLES_DDL) {
    sqliteDb.exec(ddl + ';');
  }

  for (const m of COLUMN_MIGRATIONS) {
    try {
      const cols = sqliteDb.prepare(`PRAGMA table_info(${m.table});`).all();
      if (cols.length > 0 && !cols.some((c) => c.name === m.column)) {
        sqliteDb.exec(`ALTER TABLE ${m.table} ADD COLUMN ${m.column} ${m.def};`);
      }
    } catch (err) {
      console.warn(`⚠️ [DB SQLite] Migration ${m.table}.${m.column}:`, err.message);
    }
  }

  // Rebuild legacy tables if old CHECK(...) constraints block new values
  for (const target of [
    { name: 'standalone_tasks', pattern: /CHECK\s*\(\s*(priority|status)\s+IN/i },
    { name: 'accounts', pattern: /CHECK\s*\(\s*(position_level|role)\s+IN/i }
  ]) {
    try {
      const tableRow = sqliteDb
        .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`)
        .get(target.name);
      if (tableRow?.sql && target.pattern.test(tableRow.sql)) {
        const baseDdl = BASE_TABLES_DDL.find((d) =>
          d.includes(`CREATE TABLE IF NOT EXISTS ${target.name}`)
        );
        if (baseDdl) {
          const tempName = `${target.name}_new`;
          const tempDdl = baseDdl.replace(
            `CREATE TABLE IF NOT EXISTS ${target.name}`,
            `CREATE TABLE ${tempName}`
          );
          sqliteDb.exec('PRAGMA foreign_keys = OFF;');
          sqliteDb.exec('BEGIN IMMEDIATE;');
          try {
            sqliteDb.exec(tempDdl + ';');
            const oldCols = sqliteDb.prepare(`PRAGMA table_info(${target.name});`).all().map((c) => c.name);
            const newCols = sqliteDb.prepare(`PRAGMA table_info(${tempName});`).all().map((c) => c.name);
            const colList = newCols.filter((c) => oldCols.includes(c)).join(', ');
            sqliteDb.exec(`INSERT INTO ${tempName} (${colList}) SELECT ${colList} FROM ${target.name};`);
            sqliteDb.exec(`DROP TABLE ${target.name};`);
            sqliteDb.exec(`ALTER TABLE ${tempName} RENAME TO ${target.name};`);
            sqliteDb.exec('COMMIT;');
            console.log(`✅ [DB SQLite] Đã nâng cấp bảng ${target.name} (gỡ bỏ CHECK constraint cũ).`);
          } catch (rebuildErr) {
            try { sqliteDb.exec('ROLLBACK;'); } catch {}
            throw rebuildErr;
          } finally {
            sqliteDb.exec('PRAGMA foreign_keys = ON;');
          }
        }
      }
    } catch (err) {
      console.warn(`⚠️ [DB SQLite] Rebuild ${target.name} warning:`, err.message);
    }
  }

  for (const idx of SECONDARY_INDEXES_DDL) {
    try {
      sqliteDb.exec(idx + ';');
    } catch (err) {
      console.warn(`⚠️ [DB SQLite] Index warning:`, err.message);
    }
  }

  // Seed default system settings if absent
  const insertSetting = sqliteDb.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)`
  );
  for (const [k, v] of Object.entries(DEFAULT_SYSTEM_SETTINGS)) {
    try {
      insertSetting.run(k, String(v));
    } catch {}
  }

  // Seed 4 core departments if absent
  const insertDept = sqliteDb.prepare(
    `INSERT OR IGNORE INTO departments (id, name, code) VALUES (?, ?, ?)`
  );
  for (const d of DEFAULT_DEPARTMENTS) {
    try {
      insertDept.run(d.id, d.name, d.code);
    } catch {}
  }
}

export async function runNeonMigrations(neonClient) {
  const statements = [];
  for (const ddl of BASE_TABLES_DDL) {
    statements.push(neonClient.query(ddl));
  }
  await Promise.allSettled(statements);

  const alterStmts = COLUMN_MIGRATIONS.map((m) =>
    neonClient.query(`ALTER TABLE ${m.table} ADD COLUMN IF NOT EXISTS ${m.column} ${m.def}`)
  );
  await Promise.allSettled(alterStmts);

  const indexStmts = SECONDARY_INDEXES_DDL.map((idx) => neonClient.query(idx));
  await Promise.allSettled(indexStmts);

  const seedStmts = Object.entries(DEFAULT_SYSTEM_SETTINGS).map(([k, v]) =>
    neonClient.query(
      `INSERT INTO system_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
      [k, String(v)]
    )
  );
  const deptStmts = DEFAULT_DEPARTMENTS.map((d) =>
    neonClient.query(
      `INSERT INTO departments (id, name, code) VALUES ($1, $2, $3) ON CONFLICT (code) DO NOTHING`,
      [d.id, d.name, d.code]
    )
  );
  await Promise.allSettled([...seedStmts, ...deptStmts]);
}
