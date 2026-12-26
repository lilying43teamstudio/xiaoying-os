import { sendJson, timingSafeEqualStr, forwardToGas, readRawBody } from './_lib/session.js';

const ALLOWED_AGENT_ACTIONS = new Set(['aiLogLearningSession', 'aiCreateTicket']);

/**
 * 供 Grok Bot / iPhone 捷徑呼叫之專屬 Agent 端點：
 * - Authorization: Bearer <AGENT_TOKEN_GROK>（常數時間比對，actor 由 token 決定）
 * - 僅放行 aiLogLearningSession 與 aiCreateTicket
 * - 支援純文字輸入：自動擷取第一個 '{' 到最後一個 '}' 解析為 JSON
 */
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, data: null, error: { code: 'METHOD_NOT_ALLOWED', message: '僅允許 POST', retryable: false } });
    }

    const authHeader = String(req.headers.authorization || '');
    const expectedToken = process.env.AGENT_TOKEN_GROK || '';
    if (!expectedToken) {
      return sendJson(res, 503, { ok: false, data: null, error: { code: 'SERVER_MISCONFIGURED', message: '尚未設定 AGENT_TOKEN_GROK', retryable: false } });
    }

    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const incomingToken = match ? match[1].trim() : '';
    if (!incomingToken || !timingSafeEqualStr(incomingToken, expectedToken)) {
      return sendJson(res, 401, { ok: false, data: null, error: { code: 'UNAUTHORIZED', message: 'Agent Bearer Token 無效', retryable: false } });
    }

    const verifiedActor = 'grok_agent';

    let parsed;
    try {
      const raw = await readRawBody(req);
      const firstBrace = raw.indexOf('{');
      const lastBrace = raw.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
        return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: '找不到有效的 JSON 區塊', retryable: false } });
      }
      parsed = JSON.parse(raw.slice(firstBrace, lastBrace + 1));
    } catch {
      return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'JSON 解析失敗', retryable: false } });
    }

    let action = '';
    let payload = {};
    if (parsed.action) {
      action = String(parsed.action);
      payload = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {};
    } else if (Number(parsed.v) === 1 && parsed.subject) {
      action = 'aiLogLearningSession';
      payload = parsed;
    }

    if (!ALLOWED_AGENT_ACTIONS.has(action)) {
      return sendJson(res, 403, { ok: false, data: null, error: { code: 'ACTION_NOT_ALLOWED', message: 'Agent 端點僅允許 aiLogLearningSession 與 aiCreateTicket', retryable: false } });
    }

    const result = await forwardToGas({
      action,
      payload,
      mutationId: parsed.request_id ? String(parsed.request_id) : '',
      actor: verifiedActor
    });

    return sendJson(res, result.httpStatus, result.body);
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      data: null,
      error: {
        code: 'SERVER_MISCONFIGURED',
        message: '伺服器 Agent 代理設定異常，請檢查環境變數',
        retryable: false
      }
    });
  }
}
