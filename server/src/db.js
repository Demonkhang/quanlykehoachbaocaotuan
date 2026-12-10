import { neon } from '@neondatabase/serverless';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { runSqliteMigrations, runNeonMigrations } from './migrations/schema.js';

dotenv.config();

const currentDir = typeof __dirname !== 'undefined'
  ? __dirname
  : (import.meta && import.meta.url ? path.dirname(fileURLToPath(import.meta.url)) : process.cwd());

/**
 * Helper converting '?' placeholders to '$1, $2, ...' for PostgreSQL (Neon)
 * Properly handles SQL-escaped single quotes ('') inside string literals.
 */
export function convertSql(sqlStr) {
  let paramIndex = 1;
  let inString = false;
  let res = '';
  for (let i = 0; i < sqlStr.length; i++) {
    const char = sqlStr[i];
    if (char === "'") {
      if (inString && sqlStr[i + 1] === "'") {
        res += "''";
        i++;
      } else {
        inString = !inString;
        res += char;
      }
    } else if (char === '?' && !inString) {
      res += `$${paramIndex++}`;
    } else {
      res += char;
    }
  }
  return res;
}

/**
 * XÁC ĐỊNH MÔI TRƯỜNG & LOẠI CƠ SỞ DỮ LIỆU:
 * 1. Vercel (Serverless): Luôn dùng Neon PostgreSQL qua DATABASE_URL.
 * 2. Cấu hình rõ ràng DB_TYPE='neon' hoặc có DEV_DATABASE_URL: Dùng Neon PostgreSQL.
 * 3. Mặc định (Local Dev & Docker): Dùng SQLite độc lập.
 *    - Docker: Dùng file mount './server/data/weekly_report.db' (port 3000).
 *    - Local Dev (npm run dev): Dùng file riêng 'weekly_report_dev.db' (port 3001) - KHÔNG đụng Docker.
 */
const isVercel = !!process.env.VERCEL;
const isProd = process.env.NODE_ENV === 'production';
const dbType = process.env.DB_TYPE ? process.env.DB_TYPE.toLowerCase().trim() : '';

let activeMode = 'sqlite';
let activeNeonUrl = '';

if (isVercel) {
  activeMode = 'neon';
  activeNeonUrl = process.env.DATABASE_URL || '';
} else if (dbType === 'neon') {
  activeMode = 'neon';
  activeNeonUrl = process.env.DEV_DATABASE_URL || process.env.DATABASE_URL || '';
} else if (dbType === 'sqlite') {
  activeMode = 'sqlite';
} else if (!isProd && process.env.DEV_DATABASE_URL) {
  activeMode = 'neon';
  activeNeonUrl = process.env.DEV_DATABASE_URL;
} else if (isProd && process.env.DATABASE_URL && !process.env.DATABASE_PATH) {
  activeMode = 'neon';
  activeNeonUrl = process.env.DATABASE_URL;
} else {
  activeMode = 'sqlite';
}

let neonClient = null;
let sqliteDb = null;

if (activeMode === 'neon') {
  if (!activeNeonUrl) {
    throw new Error('DATABASE_URL hoặc DEV_DATABASE_URL chưa được cấu hình cho Neon PostgreSQL');
  }
  neonClient = neon(activeNeonUrl);
  console.log(`📡 [DB] Kết nối Neon PostgreSQL (${isVercel ? 'Vercel Serverless' : 'Cloud'}). Dữ liệu độc lập.`);
} else {
  let targetDbPath = '';
  if (process.env.DATABASE_PATH) {
    targetDbPath = path.isAbsolute(process.env.DATABASE_PATH)
      ? process.env.DATABASE_PATH
      : path.resolve(process.cwd(), process.env.DATABASE_PATH);
  } else if (!isProd) {
    targetDbPath = path.resolve(currentDir, '../data/weekly_report_dev.db');

    const masterDbPath = path.resolve(currentDir, '../data/weekly_report.db');
    if (!fs.existsSync(targetDbPath) && fs.existsSync(masterDbPath)) {
      try {
        fs.copyFileSync(masterDbPath, targetDbPath);
        console.log(`📋 [DB Dev] Đã khởi tạo 'weekly_report_dev.db' từ file gốc để cách ly hoàn toàn với Docker.`);
      } catch (err) {
        console.warn('Không thể tự động sao chép DB gốc sang dev:', err);
      }
    }
  } else {
    targetDbPath = path.resolve(currentDir, '../data/weekly_report.db');
  }

  const parentDir = path.dirname(targetDbPath);
  if (!fs.existsSync(parentDir)) {
    try { fs.mkdirSync(parentDir, { recursive: true }); } catch (e) {}
  }

  sqliteDb = new DatabaseSync(targetDbPath);
  try {
    runSqliteMigrations(sqliteDb);
  } catch (err) {
    console.warn('⚠️ [DB SQLite] Schema migration warning:', err.message);
  }
  console.log(`🗄️ [DB] Sử dụng SQLite cục bộ: ${path.basename(targetDbPath)} (WAL + busy_timeout=5000 + Full Indexes)`);
}

let neonMigrationPromise = Promise.resolve();
if (activeMode === 'neon' && neonClient) {
  neonMigrationPromise = runNeonMigrations(neonClient)
    .then(() => console.log('✅ [DB Neon] Toàn bộ schema, cột mới & indexes đã sẵn sàng'))
    .catch((err) => console.warn('⚠️ [DB Neon] Schema auto migration:', err.message));
}

// Lightweight mutex serializing explicit SQLite transactions so concurrent async requests never collide
let sqliteTxChain = Promise.resolve();

export const db = {
  mode: activeMode,

  prepare(query) {
    if (activeMode === 'neon') {
      const converted = convertSql(query);
      return {
        async all(...params) {
          await neonMigrationPromise;
          const flattened = params.flat();
          return await neonClient.query(converted, flattened);
        },
        async get(...params) {
          await neonMigrationPromise;
          const flattened = params.flat();
          const rows = await neonClient.query(converted, flattened);
          return rows && rows.length > 0 ? rows[0] : null;
        },
        async run(...params) {
          await neonMigrationPromise;
          const flattened = params.flat();
          const res = await neonClient.query(converted, flattened);
          return { changes: Array.isArray(res) ? res.length : 1 };
        }
      };
    } else {
      const stmt = sqliteDb.prepare(query);
      return {
        async all(...params) {
          const flattened = params.flat();
          return stmt.all(...flattened);
        },
        async get(...params) {
          const flattened = params.flat();
          const res = stmt.get(...flattened);
          return res !== undefined ? res : null;
        },
        async run(...params) {
          const flattened = params.flat();
          const info = stmt.run(...flattened);
          return {
            changes:
              info && typeof info.changes === 'number'
                ? info.changes
                : info && typeof info.changes === 'bigint'
                  ? Number(info.changes)
                  : 1,
            lastInsertRowid: info?.lastInsertRowid
          };
        }
      };
    }
  },

  async exec(query) {
    if (activeMode === 'neon') {
      const trimmed = String(query || '').trim().toUpperCase();
      if (
        trimmed.startsWith('BEGIN') ||
        trimmed.startsWith('COMMIT') ||
        trimmed.startsWith('ROLLBACK') ||
        trimmed.startsWith('PRAGMA')
      ) {
        return;
      }
      await neonMigrationPromise;
      return await neonClient.query(query);
    } else {
      return sqliteDb.exec(query);
    }
  },

  /**
   * Thực thi nhiều câu lệnh ghi NGUYÊN TỬ (Atomic Batch):
   * - Trên Neon: dùng neonClient.transaction([...]) trong 1 HTTP roundtrip nguyên tử (tự rollback nếu 1 lệnh lỗi).
   * - Trên SQLite: chạy tuần tự trong BEGIN IMMEDIATE ... COMMIT / ROLLBACK với khóa mutex chống xung đột.
   * @param {Array<{ sql: string, params?: any[] }>} statements
   */
  async batch(statements) {
    if (!Array.isArray(statements) || statements.length === 0) return [];
    if (activeMode === 'neon') {
      await neonMigrationPromise;
      const queries = statements.map((s) =>
        neonClient.query(convertSql(s.sql), (s.params || []).flat())
      );
      return await neonClient.transaction(queries);
    } else {
      const runBatch = async () => {
        sqliteDb.exec('BEGIN IMMEDIATE;');
        try {
          const results = [];
          for (const s of statements) {
            const stmt = sqliteDb.prepare(s.sql);
            const info = stmt.run(...(s.params || []).flat());
            results.push(info);
          }
          sqliteDb.exec('COMMIT;');
          return results;
        } catch (err) {
          try { sqliteDb.exec('ROLLBACK;'); } catch {}
          throw err;
        }
      };
      const next = sqliteTxChain.then(runBatch, runBatch);
      sqliteTxChain = next.catch(() => {});
      return next;
    }
  },

  /**
   * Chạy callback trong Transaction an toàn (SQLite dùng mutex BEGIN/COMMIT; Neon dùng async flow + khuyến nghị dùng db.batch cho write atomic).
   */
  async transaction(fn) {
    if (activeMode === 'neon') {
      await neonMigrationPromise;
      return await fn(db);
    } else {
      const runTx = async () => {
        sqliteDb.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(db);
          sqliteDb.exec('COMMIT;');
          return result;
        } catch (err) {
          try { sqliteDb.exec('ROLLBACK;'); } catch {}
          throw err;
        }
      };
      const next = sqliteTxChain.then(runTx, runTx);
      sqliteTxChain = next.catch(() => {});
      return next;
    }
  }
};
