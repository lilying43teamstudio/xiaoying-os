import { ulid } from './ulid.js';

const SETTINGS_KEY = 'xy_os_settings_v22';
const CACHE_KEY = 'xy_os_state_cache_v22';
const QUEUE_KEY = 'xy_os_pending_queue_v22';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : { gasUrl: '', apiToken: '' };
  } catch {
    return { gasUrl: '', apiToken: '' };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function isCloudConfigured(settings) {
  return Boolean(settings && settings.gasUrl && settings.gasUrl.startsWith('https://') && settings.apiToken);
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
    // 超過 localStorage 配額時忽略
  }
}

export function clearCachedState() {
  localStorage.removeItem(CACHE_KEY);
}

/**
 * 使用 Content-Type: text/plain 發送 POST，避免觸發 GAS CORS OPTIONS 預檢
 */
export async function callGasApi(settings, action, payload = {}, mutationId = '') {
  if (!isCloudConfigured(settings)) {
    throw new Error('DEMO_MODE');
  }
  const body = JSON.stringify({
    token: settings.apiToken.trim(),
    action,
    payload,
    mutation_id: mutationId || (action.startsWith('get') || action === 'bootstrap' || action === 'syncDelta' ? '' : ulid())
  });

  const resp = await fetch(settings.gasUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body
  });

  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const json = await resp.json();
  if (!json.ok) {
    throw new Error(json.message || json.error || 'GAS_API_ERROR');
  }
  return json;
}

export function enqueueOfflineMutation(op) {
  try {
    const list = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    list.push({ ...op, queued_at: new Date().toISOString() });
    localStorage.setItem(QUEUE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export async function flushOfflineQueue(settings) {
  if (!isCloudConfigured(settings)) return 0;
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return 0;
  }
  if (!list.length) return 0;

  try {
    await callGasApi(settings, 'batchMutate', { operations: list }, ulid());
    localStorage.removeItem(QUEUE_KEY);
    return list.length;
  } catch {
    return 0;
  }
}
