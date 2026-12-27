import crypto from 'node:crypto';

export const COOKIE_NAME = '__Host-xy_sess';
export const SESSION_MAX_AGE_SEC = 2592000; // 30 天
export const SLIDING_RENEW_SEC = 86400; // 24 小時滑動續期

export function sendJson(res, status, body, extraHeaders = {}) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  Object.entries(extraHeaders).forEach(([k, v]) => res.setHeader(k, v));
  res.status(status).send(JSON.stringify(body));
}

export function verifyOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin) return false;
  try {
    const u = new URL(origin);
    if (u.host === host) return true;
    const extra = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return extra.includes(origin);
  } catch {
    return false;
  }
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 驗證 scrypt:<saltHex>:<hashHex> 格式之 6 位數 PIN
 */
export function verifyPinScrypt(pin, storedHash) {
  if (!/^\d{6}$/.test(String(pin || ''))) return false;
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;
  const derived = crypto.scryptSync(String(pin), saltHex, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    const err = new Error('SESSION_SECRET missing or shorter than 32 chars');
    err.code = 'SERVER_MISCONFIGURED';
    throw err;
  }
  return secret;
}

export function signSessionToken(epoch, existingSid = '') {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    v: 1,
    sid: existingSid || crypto.randomBytes(16).toString('hex'),
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SEC,
    ep: Number(epoch || 1)
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function parseAndVerifySession(req) {
  const cookieHeader = req.headers.cookie || '';
  const pairs = cookieHeader.split(';').map((s) => s.trim());
  let rawVal = '';
  for (const p of pairs) {
    if (p.startsWith(COOKIE_NAME + '=')) {
      rawVal = p.slice(COOKIE_NAME.length + 1);
      break;
    }
  }
  if (!rawVal) return null;
  const dotIdx = rawVal.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = rawVal.slice(0, dotIdx);
  const sig = rawVal.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.v !== 1 || !payload.exp || payload.exp <= nowSec) return null;
    return payload;
  } catch {
    return null;
  }
}

export function buildSetSessionCookie(token) {
  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SEC}`;
}

export function buildClearSessionCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function shouldSlideRenew(session) {
  const nowSec = Math.floor(Date.now() / 1000);
  return nowSec - Number(session.iat || 0) >= SLIDING_RENEW_SEC;
}

export function mapGasErrorToHttpStatus(code) {
  switch (String(code || '')) {
    case 'UNAUTHORIZED':
    case 'SESSION_EXPIRED':
      return 401;
    case 'LOCKED_OUT':
      return 429;
    case 'FORBIDDEN':
    case 'ACTION_NOT_ALLOWED':
      return 403;
    case 'CONFLICT':
    case 'NOT_ELIGIBLE':
    case 'GRATITUDE_DAILY_LIMIT':
      return 409;
    case 'PAYLOAD_TOO_LARGE':
      return 413;
    case 'NOT_FOUND':
      return 404;
    case 'HABIT_NOT_CARRIED':
      return 422;
    case 'CALENDAR_NOT_CONFIGURED':
      return 422;
    case 'VALIDATION_ERROR':
    case 'PII_DETECTED':
      return 422;
    case 'LOCK_TIMEOUT':
    case 'SERVICE_UNAVAILABLE':
    case 'PREVIEW_DISABLED':
      return 503;
    case 'SERVER_MISCONFIGURED':
      return 502;
    default:
      return 502;
  }
}

/**
 * 逐欄組裝轉發至 GAS（絕不展開前端物件）：
 * - 非 production 環境一律拒絕（回 503 PREVIEW_DISABLED），除非明確設定 ALLOW_NON_PROD=1
 * - redirect: follow、25s timeout、JSON Content-Type 檢查
 */
export async function forwardToGas({ action, payload, mutationId, sessionEpoch, actor }) {
  if (
    process.env.VERCEL_ENV &&
    process.env.VERCEL_ENV !== 'production' &&
    process.env.ALLOW_NON_PROD !== '1'
  ) {
    return {
      httpStatus: 503,
      body: {
        ok: false,
        data: null,
        error: {
          code: 'PREVIEW_DISABLED',
          message: '非正式環境（Preview/Dev）已停用正式試算表連線',
          retryable: false
        }
      }
    };
  }

  const gasUrl = process.env.GAS_WEB_APP_URL;
  const gasToken = process.env.GAS_API_TOKEN;
  if (!gasUrl || !gasToken) {
    return {
      httpStatus: 503,
      body: {
        ok: false,
        data: null,
        error: { code: 'SERVER_MISCONFIGURED', message: '伺服器尚未設定 GAS 環境變數', retryable: false }
      }
    };
  }

  const outboundBody = {
    token: gasToken,
    action: String(action),
    payload: payload && typeof payload === 'object' ? payload : {},
    mutation_id: mutationId ? String(mutationId) : '',
    actor: actor ? String(actor) : 'user_web'
  };
  if (sessionEpoch !== undefined && sessionEpoch !== null) {
    outboundBody.session_epoch = Number(sessionEpoch);
  }

  try {
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(outboundBody),
      redirect: 'follow',
      signal: AbortSignal.timeout(25000)
    });

    const contentType = upstream.headers.get('content-type') || '';
    if (!upstream.ok || !contentType.toLowerCase().includes('application/json')) {
      return {
        httpStatus: 502,
        body: {
          ok: false,
          data: null,
          error: {
            code: 'BAD_GATEWAY',
            message: `上游回應異常（HTTP ${upstream.status} / 非 JSON）`,
            retryable: true
          }
        }
      };
    }

    const json = await upstream.json();
    if (!json.ok) {
      const errCode = json.error && json.error.code ? json.error.code : 'INTERNAL_ERROR';
      return {
        httpStatus: mapGasErrorToHttpStatus(errCode),
        body: json
      };
    }

    return { httpStatus: 200, body: json };
  } catch (err) {
    const isTimeout = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      httpStatus: isTimeout ? 504 : 502,
      body: {
        ok: false,
        data: null,
        error: {
          code: isTimeout ? 'GATEWAY_TIMEOUT' : 'BAD_GATEWAY',
          message: isTimeout ? 'GAS 後端回應逾時，請稍後重試' : '無法連線至 GAS 後端',
          retryable: true
        }
      }
    };
  }
}

export async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
