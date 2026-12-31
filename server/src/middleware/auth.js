import crypto from 'crypto';
import path from 'path';
import { db } from '../db.js';

const JWT_SECRET =
  process.env.JWT_SECRET ||
  crypto
    .createHash('sha256')
    .update(process.env.DATABASE_URL || 'weekly-report-local-dev-secret-v2')
    .digest('hex');

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.warn('⚠️ [Security] JWT_SECRET chưa được cấu hình trong biến môi trường. Nên đặt JWT_SECRET riêng biệt cho môi trường Production.');
}

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 ngày

/* ==========================================================================
   1. PASSWORD & PIN HASHING (Node built-in scrypt + timingSafeEqual)
   ========================================================================== */

export function hashSecret(plain) {
  const str = String(plain ?? '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(str, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function isHashedSecret(stored) {
  return typeof stored === 'string' && stored.startsWith('scrypt$') && stored.split('$').length === 3;
}

export function verifySecret(plain, stored) {
  if (typeof plain !== 'string' || typeof stored !== 'string' || !stored) {
    return { valid: false, needsUpgrade: false };
  }

  if (isHashedSecret(stored)) {
    const [, salt, hashHex] = stored.split('$');
    try {
      const derived = crypto.scryptSync(plain, salt, 64);
      const expected = Buffer.from(hashHex, 'hex');
      if (derived.length !== expected.length) {
        return { valid: false, needsUpgrade: false };
      }
      return { valid: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  // Backward compatibility for legacy plaintext credentials (auto-upgrade on success)
  const a = Buffer.from(plain, 'utf8');
  const b = Buffer.from(stored, 'utf8');
  if (a.length !== b.length) {
    return { valid: false, needsUpgrade: false };
  }
  const valid = crypto.timingSafeEqual(a, b);
  return { valid, needsUpgrade: valid };
}

/* ==========================================================================
   2. HS256 JWT SIGN & VERIFY (Zero external dependencies)
   ========================================================================== */

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signToken(payload, ttlSeconds = TOKEN_TTL_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, iat: now, exp: now + ttlSeconds };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedBody = base64UrlEncode(JSON.stringify(body));
  const signingInput = `${encodedHeader}.${encodedBody}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(signingInput).digest()
  );
  return `${signingInput}.${signature}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedBody, encodedSig] = parts;
  const signingInput = `${encodedHeader}.${encodedBody}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(signingInput).digest()
  );

  const sigBuf = Buffer.from(encodedSig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedBody));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractTokenFromRequest(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers?.cookie;
  if (typeof cookieHeader === 'string') {
    const match = cookieHeader.match(/(?:^|;\s*)auth_token=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
  }
  if (req.query && typeof req.query.token === 'string' && req.method === 'GET') {
    return req.query.token.trim();
  }
  return null;
}

/* ==========================================================================
   3. EXPRESS AUTH, RBAC, SECURITY HEADERS & RATE LIMITING MIDDLEWARE
   ========================================================================== */

export function securityHeaders(req, res, next) {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        error: 'Phiên đăng nhập chưa được xác thực. Vui lòng đăng nhập lại.'
      });
    }

    const decoded = verifyToken(token);
    if (!decoded || !decoded.id) {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'
      });
    }

    const account = await db.prepare(`
      SELECT a.id, a.username, a.full_name, a.role, a.position_level, a.department_id, a.team_id, a.is_active,
             d.name as department_name, d.code as department_code
      FROM accounts a
      LEFT JOIN departments d ON a.department_id = d.id
      WHERE a.id = ?
    `).get(decoded.id);

    if (!account || Number(account.is_active) !== 1) {
      return res.status(401).json({
        success: false,
        code: 'ACCOUNT_INACTIVE',
        error: 'Tài khoản không tồn tại hoặc đã bị khóa.'
      });
    }

    req.user = {
      id: account.id,
      username: account.username,
      full_name: account.full_name,
      role: account.role,
      position_level: account.position_level || 'CHUYEN_VIEN',
      department_id: account.department_id,
      team_id: account.team_id || null,
      department_name: account.department_name || '',
      department_code: account.department_code || ''
    };
    return next();
  } catch (err) {
    console.error('Lỗi requireAuth:', err);
    return res.status(500).json({ success: false, error: 'Lỗi xác thực hệ thống' });
  }
}

export function requireRole(...allowedRoles) {
  const normalized = allowedRoles.map((r) => String(r).toUpperCase());
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Chưa xác thực người dùng' });
    }
    const userRole = String(req.user.role || '').toUpperCase();
    if (!normalized.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: 'Bạn không có quyền thực hiện thao tác quản trị này.'
      });
    }
    return next();
  };
}

export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20, keyPrefix = 'rl', message } = {}) {
  const hits = new Map();
  let lastCleanup = Date.now();

  return (req, res, next) => {
    const now = Date.now();
    if (now - lastCleanup > windowMs) {
      for (const [k, entry] of hits.entries()) {
        if (entry.resetAt <= now) hits.delete(k);
      }
      lastCleanup = now;
    }

    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
    const subKey = req.user?.id || req.body?.username || '';
    const key = `${keyPrefix}:${ip}:${String(subKey).toLowerCase()}`;

    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retrySec = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({
        success: false,
        error: message || `Thao tác quá nhiều lần. Vui lòng thử lại sau ${Math.ceil(retrySec / 60)} phút.`
      });
    }
    return next();
  };
}

/* ==========================================================================
   4. UPLOAD VALIDATION ALLOWLIST (Chống Stored XSS / File độc hại)
   ========================================================================== */

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.txt', '.csv', '.zip', '.rar', '.7z'
]);

const BLOCKED_MIME_PATTERNS = [
  /html/i,
  /svg/i,
  /javascript/i,
  /ecmascript/i,
  /x-sh/i,
  /x-msdownload/i,
  /x-php/i
];

export function validateUploadFile(file) {
  if (!file) return { ok: false, error: 'Không có tệp tin nào được tải lên' };
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ext || !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Định dạng tệp "${ext || 'không xác định'}" không được phép tải lên. Chỉ hỗ trợ PDF, Word, Excel, PowerPoint, Ảnh (PNG/JPG/WEBP) và ZIP.`
    };
  }
  const mime = String(file.mimetype || '');
  if (BLOCKED_MIME_PATTERNS.some((re) => re.test(mime))) {
    return {
      ok: false,
      error: `Loại nội dung tệp (${mime}) không được phép vì lý do an toàn.`
    };
  }
  return { ok: true };
}

export function sanitizeFilenameHeader(name) {
  return String(name || 'document')
    .replace(/[\r\n"\\]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
}
