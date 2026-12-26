import {
  sendJson,
  verifyOrigin,
  parseAndVerifySession,
  signSessionToken,
  buildSetSessionCookie,
  buildClearSessionCookie,
  shouldSlideRenew,
  forwardToGas
} from './_lib/session.js';
import { ALLOWED_CLIENT_ACTIONS } from '../src/lib/contract.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, data: null, error: { code: 'METHOD_NOT_ALLOWED', message: '僅允許 POST', retryable: false } });
    }

    if (!verifyOrigin(req)) {
      return sendJson(res, 403, { ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Origin 驗證失敗', retryable: false } });
    }

    const session = parseAndVerifySession(req);
    if (!session) {
      return sendJson(res, 401, { ok: false, data: null, error: { code: 'UNAUTHORIZED', message: '請先輸入 PIN 碼解鎖', retryable: false } });
    }

    let parsedBody;
    try {
      parsedBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    } catch {
      return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: '無效的 JSON 請求', retryable: false } });
    }

    // 逐欄擷取，絕不展開前端物件
    const action = String(parsedBody.action || '');
    if (!ALLOWED_CLIENT_ACTIONS.has(action)) {
      return sendJson(res, 403, { ok: false, data: null, error: { code: 'ACTION_NOT_ALLOWED', message: `不允許的動作：${action}`, retryable: false } });
    }

    const payload = parsedBody.payload && typeof parsedBody.payload === 'object' ? parsedBody.payload : {};
    const mutationId = parsedBody.mutation_id ? String(parsedBody.mutation_id) : '';

    const result = await forwardToGas({
      action,
      payload,
      mutationId,
      sessionEpoch: session.ep,
      actor: 'user_web'
    });

    const headers = {};
    if (result.httpStatus === 401 && result.body?.error?.code === 'SESSION_EXPIRED') {
      headers['Set-Cookie'] = buildClearSessionCookie();
    } else if (result.httpStatus === 200 && shouldSlideRenew(session)) {
      headers['Set-Cookie'] = buildSetSessionCookie(signSessionToken(session.ep, session.sid));
    }

    return sendJson(res, result.httpStatus, result.body, headers);
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      data: null,
      error: {
        code: 'SERVER_MISCONFIGURED',
        message: '伺服器代理設定異常，請檢查環境變數',
        retryable: false
      }
    });
  }
}
