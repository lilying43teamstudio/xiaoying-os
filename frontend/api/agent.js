import { sendJson, timingSafeEqualStr, forwardToGas, readRawBody } from './_lib/session.js';

// v2.4 Agent 允許清單（寫入一律帶 mutation_id，重送不重寫）
export const ALLOWED_AGENT_ACTIONS = new Set([
  // 既有
  'aiLogLearningSession', 'aiCreateTicket',
  // 寫入
  'aiUpsertTasks', 'aiScheduleTasks', 'aiLogLife', 'aiLogAction',
  'aiLogDailyMistakes', 'aiWriteVariantDrills', 'aiRecordDrillResult',
  // 讀取
  'aiListPendingMistakes', 'aiListReadyDrills', 'aiListBriefs',
  // 模式
  'aiSetDayMode',
  // v2.4.5 每日小卡（八字鵝提醒＋負責生活鵝氣象週報）；update_daily_widgets 是同一個動作的別名
  'aiUpdateDailyWidgets', 'update_daily_widgets',
  // v2.4.6 每日感恩：add_gratitude／list_gratitude 為別名
  'aiAddGratitude', 'add_gratitude', 'aiListGratitude', 'list_gratitude',
  // v2.4.7 每日任務表：教練／大腦企鵝派發（list_daily_tasks、add_daily_task、toggle_daily_task、carry_over_task 為別名）
  'aiListDailyTasks', 'list_daily_tasks', 'aiAddDailyTask', 'add_daily_task',
  'aiToggleDailyTask', 'toggle_daily_task', 'aiCarryOverTask', 'carry_over_task'
]);
const ACTION_ALIASES = { update_daily_widgets: 'aiUpdateDailyWidgets', add_gratitude: 'aiAddGratitude', list_gratitude: 'aiListGratitude', list_daily_tasks: 'aiListDailyTasks', add_daily_task: 'aiAddDailyTask', toggle_daily_task: 'aiToggleDailyTask', carry_over_task: 'aiCarryOverTask' };
const READ_AGENT_ACTIONS = new Set(['aiListPendingMistakes', 'aiListBriefs', 'aiListGratitude', 'aiListDailyTasks']);
// aiListReadyDrills：mark_sent 省略或 false 是讀取；mark_sent: true 會把題目標成 sent，屬於寫入
const isReadCall = (action, payload) => READ_AGENT_ACTIONS.has(ACTION_ALIASES[action] || action) || (action === 'aiListReadyDrills' && payload.mark_sent !== true);

/**
 * 供 Grok Bot / iPhone 捷徑呼叫之專屬 Agent 端點：
 * - Authorization: Bearer <AGENT_TOKEN_GROK>（常數時間比對，actor 由 token 決定）
 *   選填 AGENT_TOKEN_GEMINI：設了之後 Gemini 用自己的 Token，actor 記為 gemini_agent
 * - 僅放行 ALLOWED_AGENT_ACTIONS（v2.4 共 14 個動作；aiListBriefs 為唯讀；update_daily_widgets 為 aiUpdateDailyWidgets 的別名）
 * - 寫入動作的 mutation_id：body.mutation_id → body.request_id；沒帶就回 422，避免 AI 重送造成重複寫入
 *   （aiListReadyDrills 只有 mark_sent: true 時算寫入；同一個 mutation_id 重送會重播同一批題目）
 * - 支援純文字輸入：自動擷取第一個 '{' 到最後一個 '}' 解析為 JSON
 */
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, data: null, error: { code: 'METHOD_NOT_ALLOWED', message: '僅允許 POST', retryable: false } });
    }

    const authHeader = String(req.headers.authorization || '');
    const expectedToken = process.env.AGENT_TOKEN_GROK || '';
    const geminiToken = process.env.AGENT_TOKEN_GEMINI || '';
    if (!expectedToken) {
      return sendJson(res, 503, { ok: false, data: null, error: { code: 'SERVER_MISCONFIGURED', message: '尚未設定 AGENT_TOKEN_GROK', retryable: false } });
    }

    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const incomingToken = match ? match[1].trim() : '';
    let verifiedActor = '';
    if (incomingToken && timingSafeEqualStr(incomingToken, expectedToken)) verifiedActor = 'grok_agent';
    else if (incomingToken && geminiToken && timingSafeEqualStr(incomingToken, geminiToken)) verifiedActor = 'gemini_agent';
    if (!verifiedActor) {
      return sendJson(res, 401, { ok: false, data: null, error: { code: 'UNAUTHORIZED', message: 'Agent Bearer Token 無效', retryable: false } });
    }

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
      return sendJson(res, 403, { ok: false, data: null, error: { code: 'ACTION_NOT_ALLOWED', message: `Agent 端點不允許的動作：${action}`, retryable: false } });
    }

    const mutationId = String(parsed.mutation_id || parsed.request_id || payload.mutation_id || payload.request_id || '').slice(0, 120);
    // 讀取動作不需要 mutation_id；aiLogLearningSession 與 aiLogDailyMistakes 另有內容雜湊／source_session_id 冪等
    action = ACTION_ALIASES[action] || action;
    // 每日小卡是「整份覆寫」，重送結果相同，所以 mutation_id 可省略（帶了也照樣冪等）
    const selfDeduped = action === 'aiLogLearningSession' || action === 'aiLogDailyMistakes' || action === 'aiUpdateDailyWidgets';
    const readCall = isReadCall(action, payload);
    if (!readCall && !selfDeduped && !mutationId) {
      return sendJson(res, 422, { ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: '寫入動作必須帶 mutation_id（同一筆重送要用同一個值）', retryable: false } });
    }

    const result = await forwardToGas({
      action,
      payload,
      mutationId: readCall ? '' : mutationId,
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
