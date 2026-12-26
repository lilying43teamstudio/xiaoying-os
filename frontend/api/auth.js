import {
  sendJson,
  verifyOrigin,
  verifyPinScrypt,
  signSessionToken,
  parseAndVerifySession,
  buildSetSessionCookie,
  buildClearSessionCookie,
  shouldSlideRenew,
  forwardToGas
} from './_lib/session.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const session = parseAndVerifySession(req);
      if (!session) {
        return sendJson(res, 200, { ok: true, data: { authenticated: false } });
      }
      const check = await forwardToGas({ action: 'getSessionEpoch', payload: {}, actor: 'auth_check' });
      if (check.httpStatus !== 200 || !check.body.ok) {
        return sendJson(res, check.httpStatus, check.body);
      }
      const currentEpoch = Number(check.body.data?.session_epoch || 1);
      if (Number(session.ep) !== currentEpoch) {
        return sendJson(
          res,
          200,
          { ok: true, data: { authenticated: false, reason: 'SESSION_EXPIRED' } },
          { 'Set-Cookie': buildClearSessionCookie() }
        );
      }
      const headers = {};
      if (shouldSlideRenew(session)) {
        headers['Set-Cookie'] = buildSetSessionCookie(signSessionToken(currentEpoch, session.sid));
      }
      return sendJson(res, 200, { ok: true, data: { authenticated: true, ep: currentEpoch } }, headers);
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, data: null, error: { code: 'METHOD_NOT_ALLOWED', message: '僅允許 GET/POST', retryable: false } });
    }

    if (!verifyOrigin(req)) {
      return sendJson(res, 403, { ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Origin 驗證失敗', retryable: false } });
    }

    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    } catch {
      return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: '無效的 JSON 請求', retryable: false } });
    }
    const action = String(body.action || '');

    if (action === 'logout') {
      return sendJson(res, 200, { ok: true, data: { logged_out: true } }, { 'Set-Cookie': buildClearSessionCookie() });
    }

    if (action === 'logoutAll') {
      const session = parseAndVerifySession(req);
      if (!session) {
        return sendJson(res, 401, { ok: false, data: null, error: { code: 'UNAUTHORIZED', message: '尚未登入', retryable: false } });
      }
      const bump = await forwardToGas({
        action: 'bumpSessionEpoch',
        payload: {},
        sessionEpoch: session.ep,
        actor: 'user_web'
      });
      return sendJson(res, bump.httpStatus, bump.body, { 'Set-Cookie': buildClearSessionCookie() });
    }

    if (action === 'login') {
      const pin = String(body.pin || '').trim();
      if (!/^\d{6}$/.test(pin)) {
        return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: '請輸入 6 位數字 PIN 碼', retryable: false } });
      }
      const storedHash = process.env.APP_PIN_HASH || '';
      if (!storedHash) {
        return sendJson(res, 503, { ok: false, data: null, error: { code: 'SERVER_MISCONFIGURED', message: '尚未設定 APP_PIN_HASH 環境變數', retryable: false } });
      }

      const pinValid = verifyPinScrypt(pin, storedHash);
      const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      const userAgent = String(req.headers['user-agent'] || 'unknown').slice(0, 120);

      const attempt = await forwardToGas({
        action: 'authAttempt',
        payload: { pin_valid: pinValid, client_ip: clientIp, user_agent: userAgent },
        actor: 'auth_login'
      });

      if (attempt.httpStatus !== 200 || !attempt.body.ok) {
        const extraHeaders = {};
        if (attempt.httpStatus === 429 && attempt.body?.error?.retry_after_sec) {
          extraHeaders['Retry-After'] = String(attempt.body.error.retry_after_sec);
        }
        return sendJson(res, attempt.httpStatus, attempt.body, extraHeaders);
      }

      const epoch = Number(attempt.body.data?.session_epoch || 1);
      const cookieVal = buildSetSessionCookie(signSessionToken(epoch));
      return sendJson(res, 200, { ok: true, data: { authenticated: true, ep: epoch } }, { 'Set-Cookie': cookieVal });
    }

    return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: '不支援的驗證動作', retryable: false } });
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      data: null,
      error: {
        code: 'SERVER_MISCONFIGURED',
        message: '伺服器驗證設定異常，請檢查環境變數',
        retryable: false
      }
    });
  }
}
