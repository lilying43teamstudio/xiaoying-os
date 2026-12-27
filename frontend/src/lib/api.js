import { ulid } from './ulid.js';
import { ACTIONS } from './contract.js';

const CACHE_KEY = 'xy_os_state_cache_v23';
const QUEUE_KEY = 'xy_os_pending_queue_v23';
const FAILED_QUEUE_KEY = 'xy_os_failed_queue_v23';
const AUTH_STATE_KEY = 'xy_os_auth_state_v23';
const OFFLINE_MAX_AGE_MS = 30 * 24 * 3600 * 1000;

export function markAuthOk() {
  try {
    localStorage.setItem(AUTH_STATE_KEY, JSON.stringify({ ok: true, at: Date.now() }));
  } catch {
    // ignore quota errors
  }
}

export function markAuthLocked() {
  try {
    localStorage.setItem(AUTH_STATE_KEY, JSON.stringify({ ok: false, at: Date.now() }));
  } catch {
    // ignore quota errors
  }
}

export function canEnterOffline() {
  try {
    const raw = localStorage.getItem(AUTH_STATE_KEY);
    if (!raw) return false;
    const rec = JSON.parse(raw);
    return Boolean(rec && rec.ok === true && Number.isFinite(rec.at) && Date.now() - rec.at <= OFFLINE_MAX_AGE_MS);
  } catch {
    return false;
  }
}

export function isDemoRoute() {
  return typeof window !== 'undefined' && window.location.pathname.startsWith('/demo');
}

export function loadCachedState() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCachedState(state) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function clearCachedState() {
  localStorage.removeItem(CACHE_KEY);
}

export function getOfflineQueue() {
  try {
    const arr = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function getFailedQueue() {
  try {
    const arr = JSON.parse(localStorage.getItem(FAILED_QUEUE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function clearFailedQueue() {
  localStorage.removeItem(FAILED_QUEUE_KEY);
}

export function enqueueOfflineMutation(op) {
  try {
    const list = getOfflineQueue();
    const mid = op.mutation_id || ulid();
    // 避免同一筆 mutation_id 重複入隊
    if (!list.some((x) => x.mutation_id === mid)) {
      list.push({
        action: op.action,
        payload: op.payload || {},
        mutation_id: mid,
        queued_at: new Date().toISOString()
      });
      localStorage.setItem(QUEUE_KEY, JSON.stringify(list));
    }
    return mid;
  } catch {
    return op.mutation_id || '';
  }
}

/**
 * v2.4 Undo：還沒送出的寫入直接從離線佇列抽掉（回傳抽掉幾筆）
 */
export function dropQueuedMutations(predicate) {
  try {
    const list = getOfflineQueue();
    const keep = list.filter((op) => !predicate(op));
    const dropped = list.length - keep.length;
    if (dropped > 0) {
      if (keep.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(keep));
      else localStorage.removeItem(QUEUE_KEY);
    }
    return dropped;
  } catch {
    return 0;
  }
}

export class ApiAuthError extends Error {
  constructor(message, code = 'UNAUTHORIZED', extra = {}) {
    super(message);
    this.name = 'ApiAuthError';
    this.code = code;
    this.extra = extra;
    this.retryable = false;
  }
}

/**
 * 檢查目前是否已通過 HttpOnly Cookie 驗證（MF-5 三態回傳）：
 * - 200 且 authenticated: true → 正常進入雲端
 * - 200 且 authenticated: false → 顯示 PIN 頁
 * - 網路錯誤或 5xx → 回傳 { authenticated: null, offline: true }，有快取直接進離線模式不卡 PIN 頁
 */
export async function checkAuthSession() {
  if (isDemoRoute()) return { authenticated: true, demo: true };
  try {
    const resp = await fetch('/api/auth', { method: 'GET', credentials: 'same-origin' });
    if (resp.status >= 500) {
      return { authenticated: null, offline: true, status: resp.status };
    }
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !json || !json.ok) {
      if (resp.status >= 500 || !json) {
        return { authenticated: null, offline: true, status: resp.status };
      }
      markAuthLocked();
      return { authenticated: false };
    }
    const data = json.data || { authenticated: false };
    if (data.authenticated === true) {
      markAuthOk();
    } else {
      markAuthLocked();
    }
    return data;
  } catch {
    return { authenticated: null, offline: true };
  }
}

export async function loginWithPin(pin) {
  let resp;
  try {
    resp = await fetch('/api/auth', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', pin })
    });
  } catch {
    const e = new Error('網路無法連線，請確認網路狀態後再試');
    e.code = 'NETWORK_ERROR';
    e.retryable = true;
    throw e;
  }
  const json = await resp.json().catch(() => ({
    ok: false,
    error: { code: 'BAD_GATEWAY', message: `HTTP ${resp.status}`, retryable: true }
  }));
  if (!resp.ok || !json.ok) {
    const err = json.error || {};
    throw new ApiAuthError(err.message || '驗證失敗', err.code || 'UNAUTHORIZED', err);
  }
  markAuthOk();
  return json.data;
}

export async function logoutCurrentDevice() {
  try {
    await fetch('/api/auth', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' })
    });
  } catch {
    // ignore offline logout error
  }
}

export async function logoutAllDevices() {
  const resp = await fetch('/api/auth', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'logoutAll' })
  });
  const json = await resp.json().catch(() => ({ ok: false, error: { message: '登出所有裝置失敗' } }));
  if (!resp.ok || !json.ok) {
    throw new Error(json.error?.message || '登出所有裝置失敗');
  }
  return json.data;
}

const READ_ONLY_ACTIONS = new Set([
  ACTIONS.LIST_GRATITUDE,
  ACTIONS.GET_GRATITUDE_PHOTO,
  ACTIONS.BOOTSTRAP,
  ACTIONS.SYNC_DELTA,
  ACTIONS.GET_SUMMARY,
  ACTIONS.GET_SUPERVISOR_REPORT,
  ACTIONS.GET_CALENDAR_EVENTS,
  ACTIONS.GET_DUE_MISTAKES,
  ACTIONS.GET_DAILY_TASKS,
  ACTIONS.LIST_HABIT_TEMPLATES
]);

/**
 * 透過同源 Vercel Serverless Proxy `/api/gas` 呼叫後端（MF-4：網路錯誤明確標記 NETWORK_ERROR + retryable）
 */
export async function callGasProxy(action, payload = {}, mutationId = '') {
  if (isDemoRoute()) {
    throw new Error('DEMO_ROUTE_NO_API');
  }

  let resp;
  try {
    resp = await fetch('/api/gas', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        payload,
        mutation_id: mutationId || (READ_ONLY_ACTIONS.has(action) || action === ACTIONS.BATCH_MUTATE ? '' : ulid())
      })
    });
  } catch {
    const netErr = new Error('網路斷線或無法連線至伺服器');
    netErr.code = 'NETWORK_ERROR';
    netErr.retryable = true;
    throw netErr;
  }

  const json = await resp.json().catch(() => ({
    ok: false,
    error: { code: 'BAD_GATEWAY', message: `HTTP ${resp.status}`, retryable: true }
  }));

  if (resp.status === 401) {
    throw new ApiAuthError(
      json.error?.message || '會話已過期，請重新輸入 PIN',
      json.error?.code || 'UNAUTHORIZED',
      json.error || {}
    );
  }
  if (!resp.ok || !json.ok) {
    const e = new Error(json.error?.message || `HTTP ${resp.status}`);
    e.code = json.error?.code || (resp.status >= 500 ? 'BAD_GATEWAY' : 'API_ERROR');
    e.httpStatus = resp.status;
    e.retryable = Boolean(json.error?.retryable) || resp.status >= 500 || e.code === 'LOCK_TIMEOUT';
    throw e;
  }
  return json;
}

/**
 * 逐筆冪等補送離線佇列（MF-4）：
 * - 僅移除伺服器明確回報 ok:true 的 mutation_id，保留補送途中新進的項目
 * - 4xx 永久錯誤移至 FAILED_QUEUE_KEY（於設定頁顯示），不卡住後續補送與同步
 */
export async function flushOfflineQueue() {
  if (isDemoRoute()) return { flushed: 0, failed: 0, remaining: 0 };
  const snapshot = getOfflineQueue();
  if (!snapshot.length) return { flushed: 0, failed: 0, remaining: 0 };

  const res = await callGasProxy(ACTIONS.BATCH_MUTATE, { operations: snapshot }, '');
  const results = Array.isArray(res?.data?.results) ? res.data.results : [];

  const removeIds = new Set();
  const newlyFailed = [];
  let flushedCount = 0;

  results.forEach((r, idx) => {
    const mid = r.mutation_id || snapshot[idx]?.mutation_id || '';
    if (!mid) return;
    if (r.ok) {
      removeIds.add(mid);
      flushedCount += 1;
    } else if (r.error && !r.error.retryable) {
      // 4xx 永久錯誤：移入待處理清單，不阻擋後續佇列
      removeIds.add(mid);
      newlyFailed.push({
        ...(snapshot[idx] || { action: r.action, mutation_id: mid }),
        error: r.error,
        failed_at: new Date().toISOString()
      });
    }
  });

  // 重新讀取最新佇列，避免誤刪補送期間新增的紀錄
  const latestQueue = getOfflineQueue();
  const remaining = latestQueue.filter((item) => !removeIds.has(item.mutation_id));
  if (remaining.length > 0) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  } else {
    localStorage.removeItem(QUEUE_KEY);
  }

  if (newlyFailed.length > 0) {
    const existingFailed = getFailedQueue();
    localStorage.setItem(FAILED_QUEUE_KEY, JSON.stringify([...existingFailed, ...newlyFailed].slice(-30)));
  }

  return { flushed: flushedCount, failed: newlyFailed.length, remaining: remaining.length };
}
