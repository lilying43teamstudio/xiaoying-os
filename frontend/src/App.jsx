import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Settings, RefreshCw, Cloud, FlaskConical, WifiOff, ArrowLeft, Undo2 } from 'lucide-react';
import BottomNav from './components/BottomNav.jsx';
import UniversalInbox from './components/UniversalInbox.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import ClientDrawer from './components/ClientDrawer.jsx';
import SupervisorReportModal from './components/SupervisorReportModal.jsx';
import PinLockScreen from './components/PinLockScreen.jsx';
import CalendarPage from './pages/CalendarPage.jsx';
import ActionPage from './pages/ActionPage.jsx';
import BossPage from './pages/BossPage.jsx';
import GrowthPage from './pages/GrowthPage.jsx';
import IntelPage from './pages/IntelPage.jsx';
import GratitudePage from './pages/GratitudePage.jsx';
import TodayPage from './pages/TodayPage.jsx';
import { createDailyTasksApi, createDemoDailyTasksApi } from './lib/dailyTasksApi.js';
import { createGratitudeApi, createDemoGratitudeApi } from './lib/gratitudeApi.js';
import XYRules from './lib/rules.js';
import { parseWidgetJson } from './components/DailyWidgets.jsx';
import { createDemoState } from './lib/demoData.js';
import { ulid } from './lib/ulid.js';
import { ACTIONS } from './lib/contract.js';
import { TABLES } from './lib/tables.js';
import {
  isDemoRoute,
  loadCachedState,
  saveCachedState,
  clearCachedState,
  markAuthOk,
  markAuthLocked,
  canEnterOffline,
  getOfflineQueue,
  getFailedQueue,
  clearFailedQueue,
  enqueueOfflineMutation,
  flushOfflineQueue,
  checkAuthSession,
  logoutCurrentDevice,
  logoutAllDevices,
  callGasProxy,
  dropQueuedMutations,
  ApiAuthError
} from './lib/api.js';
import {
  getLogicalDate,
  getCurrentSlot,
  addDays,
  computeNanShanMetrics,
  computeBossMetrics,
  computeCompositeTier,
  safeJson
} from './lib/scoring.js';

const HP_STAGE_TO_CODE = { inquiry: 'hp_inquiry', diagnosis: 'hp_diagnosis', proposal: 'hp_proposal', quote: 'hp_proposal', won: 'hp_won', delivered: 'hp_delivered' };
const HP_STAGE_ORDER = ['inquiry', 'diagnosis', 'proposal', 'quote', 'won', 'in_progress', 'delivered'];
const UNDO_WINDOW_MS = 5000;

const EMPTY_STATE = {
  rev: 0,
  tables: {
    [TABLES.SYSTEM_CONFIG]: [],
    [TABLES.DAILY_LOG]: [],
    [TABLES.MONEY_LOGS]: [],
    [TABLES.SEASONS_BOSS]: [],
    [TABLES.LEARNING_STATS]: [],
    [TABLES.LEARNING_MISTAKES]: [],
    [TABLES.INBOX_RAW]: [],
    [TABLES.NS_CLIENTS]: [],
    [TABLES.NS_FAMILY_MEMBERS]: [],
    [TABLES.NS_CASES]: [],
    [TABLES.NS_ACTIVITIES]: [],
    [TABLES.NS_MONTHLY_PLAN]: [],
    [TABLES.HP_CLIENTS]: [],
    [TABLES.HP_PROJECTS]: [],
    [TABLES.HP_ACTIVITIES]: [],
    [TABLES.AI_TICKETS]: [],
    [TABLES.BRIEFS]: [],
    [TABLES.AI_TASKS]: [],
    [TABLES.REWARDS_LEDGER]: [],
    [TABLES.LANG_DAILY_MISTAKES]: [],
    [TABLES.LANG_VARIANT_DRILLS]: []
  },
  calendarEvents: []
};

/**
 * MF-3：正確合併 syncDelta 回傳的 data.changes（含 is_deleted: true 覆蓋）
 */
export function mergeDeltaIntoState(prev, deltaData) {
  const source = deltaData?.changes || deltaData?.tables;
  if (!source || typeof source !== 'object') {
    return {
      ...prev,
      rev: deltaData?.rev ?? prev.rev
    };
  }
  const nextTables = { ...prev.tables };
  Object.entries(source).forEach(([name, changedRows]) => {
    if (!Array.isArray(changedRows) || changedRows.length === 0) return;
    const existing = Array.isArray(nextTables[name]) ? [...nextTables[name]] : [];
    const byId = new Map(existing.map((r, i) => [r.id || `${name}_${i}`, i]));
    changedRows.forEach((row) => {
      const key = row.id;
      if (key && byId.has(key)) {
        existing[byId.get(key)] = row;
      } else {
        existing.push(row);
      }
    });
    nextTables[name] = existing;
  });
  return {
    ...prev,
    rev: deltaData.rev ?? prev.rev,
    tables: nextTables
  };
}

export default function App() {
  const isDemo = useMemo(() => isDemoRoute(), []);

  const [authChecked, setAuthChecked] = useState(isDemo);
  const [authenticated, setAuthenticated] = useState(isDemo);
  const [offlineMode, setOfflineMode] = useState(false);
  const [authReason, setAuthReason] = useState('');
  const [pendingCount, setPendingCount] = useState(() => getOfflineQueue().length);
  const [failedQueue, setFailedQueue] = useState(() => getFailedQueue());

  const [state, setState] = useState(() => {
    if (isDemo) return createDemoState();
    return loadCachedState() || EMPTY_STATE;
  });

  const [activeTab, setActiveTab] = useState('today');
  const [undoInfo, setUndoInfo] = useState(null);
  const [undoLeft, setUndoLeft] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState('');

  const lastDeltaSyncRef = useRef(0);
  const revRef = useRef(state.rev || 0);
  revRef.current = state.rev || 0;

  const todayStr = getLogicalDate();

  // v2.4.6 每日感恩：獨立 API（不進同步表、不進離線佇列、不碰分數）
  const gratitudeApi = useMemo(
    () => (isDemo ? createDemoGratitudeApi(todayStr) : createGratitudeApi({ call: callGasProxy, newId: ulid })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDemo]
  );

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  }, []);

  const refreshQueueState = useCallback(() => {
    setPendingCount(getOfflineQueue().length);
    setFailedQueue(getFailedQueue());
  }, []);

  const persistState = useCallback(
    (updater) => {
      setState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (!isDemo) saveCachedState(next);
        return next;
      });
    },
    [isDemo]
  );

  const lockDevice = useCallback(() => {
    markAuthLocked();
    clearCachedState();
    setState(EMPTY_STATE);
  }, []);

  const handleAuthFailure = useCallback((err) => {
    lockDevice();
    setAuthenticated(false);
    setOfflineMode(false);
    setAuthReason(err?.message || '會話已過期，請重新輸入 6 位數 PIN');
    refreshQueueState();
  }, [lockDevice, refreshQueueState]);

  const loadBootstrap = useCallback(async () => {
    if (isDemo) return;
    setSyncing(true);
    try {
      const flushRes = await flushOfflineQueue();
      refreshQueueState();
      if (flushRes.flushed > 0) showToast(`已自動補送 ${flushRes.flushed} 筆本機待同步資料`);
      if (flushRes.failed > 0) showToast(`有 ${flushRes.failed} 筆資料格式異常，已移至設定頁待處理`);

      // MF-1：直接使用 bootstrap 回傳的 calendar_events，不再另外發起重複的行事曆查詢
      const bootRes = await callGasProxy(ACTIONS.BOOTSTRAP, { calendar_days: 42 });
      if (bootRes?.data) {
        markAuthOk();
        setOfflineMode(false);
        setAuthenticated(true);
        persistState({
          rev: bootRes.data.rev ?? bootRes.rev ?? 0,
          tables: { ...EMPTY_STATE.tables, ...(bootRes.data.tables || {}) },
          calendarEvents: bootRes.data.calendar_events || [],
          dailyWidgets: bootRes.data.daily_widgets || null
        });
      }
      lastDeltaSyncRef.current = Date.now();
    } catch (err) {
      if (err instanceof ApiAuthError) {
        handleAuthFailure(err);
      } else {
        setOfflineMode(true);
        showToast('後端暫時無法連線，已切換本機快取模式');
      }
    } finally {
      setSyncing(false);
    }
  }, [isDemo, persistState, handleAuthFailure, refreshQueueState, showToast]);

  const runSyncDelta = useCallback(async (force = false) => {
    if (isDemo || (!authenticated && !offlineMode)) return;
    const now = Date.now();
    if (!force && now - lastDeltaSyncRef.current < 8000) return;
    lastDeltaSyncRef.current = now;
    setSyncing(true);
    try {
      const flushRes = await flushOfflineQueue();
      refreshQueueState();
      if (flushRes.flushed > 0) showToast(`已自動補送 ${flushRes.flushed} 筆暫存紀錄`);

      const res = await callGasProxy(ACTIONS.SYNC_DELTA, { since_rev: revRef.current || 0 });
      if (res?.data) {
        setOfflineMode(false);
        setAuthenticated(true);
        persistState((prev) => mergeDeltaIntoState(prev, { ...res.data, rev: res.data.rev ?? res.rev }));
      }
    } catch (err) {
      if (err instanceof ApiAuthError) {
        handleAuthFailure(err);
      } else {
        setOfflineMode(true);
      }
    } finally {
      setSyncing(false);
    }
  }, [isDemo, authenticated, offlineMode, persistState, handleAuthFailure, refreshQueueState, showToast]);

  // MF-5：啟動時檢查 Cookie Session（5xx／斷網時有快取直接進離線模式，不卡 PIN 頁）
  useEffect(() => {
    if (isDemo) return;
    let active = true;
    checkAuthSession().then((info) => {
      if (!active) return;
      if (info && info.authenticated === true) {
        setAuthenticated(true);
        setOfflineMode(false);
        setAuthChecked(true);
        loadBootstrap();
      } else if (info && info.offline === true) {
        const cached = loadCachedState();
        if (cached && canEnterOffline()) {
          setOfflineMode(true);
          setAuthenticated(true);
          setAuthChecked(true);
        } else {
          setOfflineMode(true);
          setAuthenticated(false);
          setAuthReason('後端暫時無法連線，請稍後再試');
          setAuthChecked(true);
        }
      } else {
        setAuthenticated(false);
        setOfflineMode(false);
        setAuthChecked(true);
      }
    });
    return () => {
      active = false;
    };
  }, [isDemo, loadBootstrap]);

  // 切回分頁、視窗聚焦自動 syncDelta；離線模式每 30 秒自動重連（MF-3 & MF-5）
  useEffect(() => {
    if (isDemo || !authenticated) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        runSyncDelta(false);
      }
    };
    const onFocus = () => runSyncDelta(false);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);

    let retryTimer = null;
    if (offlineMode) {
      retryTimer = setInterval(() => {
        runSyncDelta(true);
      }, 30000);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      if (retryTimer) clearInterval(retryTimer);
    };
  }, [isDemo, authenticated, offlineMode, runSyncDelta]);

  const handleUnlocked = useCallback(async () => {
    setAuthenticated(true);
    setOfflineMode(false);
    setAuthReason('');
    await loadBootstrap();
  }, [loadBootstrap]);

  /**
   * 統一安全寫入（MF-3 & MF-4）：
   * - 寫入成功絕不覆蓋 local rev；改為歸零 lastDeltaSyncRef 並背景呼叫 runSyncDelta
   * - 401 時絕不清佇列：先入隊再跳 PIN 頁，回傳 { queued: true, authRequired: true }
   * - NETWORK_ERROR / 5xx / LOCK_TIMEOUT 一律入佇列，切換離線狀態並回傳 { queued: true, offline: true }
   */
  const mutateRemote = useCallback(
    async (action, payload, { queueOnFailure = true } = {}) => {
      if (isDemo) return { ok: true, demo: true, data: {} };
      const mid = ulid();
      try {
        const res = await callGasProxy(action, payload, mid);
        setOfflineMode(false);
        // MF-3：不以單次寫入的 rev 覆蓋 local rev，改觸發增量同步拉取其他裝置的更動
        lastDeltaSyncRef.current = 0;
        setTimeout(() => {
          runSyncDelta(true);
        }, 50);
        return res;
      } catch (err) {
        if (err instanceof ApiAuthError) {
          if (queueOnFailure) {
            enqueueOfflineMutation({ action, payload, mutation_id: mid });
            refreshQueueState();
          }
          handleAuthFailure(err);
          return { queued: true, authRequired: true, data: null };
        }
        const shouldQueue =
          queueOnFailure &&
          (err.retryable ||
            err.code === 'NETWORK_ERROR' ||
            err.code === 'LOCK_TIMEOUT' ||
            err.code === 'BAD_GATEWAY' ||
            err.code === 'GATEWAY_TIMEOUT' ||
            (err.httpStatus && err.httpStatus >= 500));
        if (shouldQueue) {
          enqueueOfflineMutation({ action, payload, mutation_id: mid });
          refreshQueueState();
          setOfflineMode(true);
          showToast('後端暫時無法連線，已安全暫存於本機佇列');
          return { queued: true, offline: true, data: null };
        }
        throw err;
      }
    },
    [isDemo, handleAuthFailure, refreshQueueState, runSyncDelta, showToast]
  );

  // v2.4.7 每日任務表：讀取直接打 /api/gas；寫入走 mutateRemote（離線自動入佇列）；/demo 用本機資料
  const mutateRemoteRef = useRef(mutateRemote);
  mutateRemoteRef.current = mutateRemote;
  const dailyTasksApi = useMemo(
    () => (isDemo ? createDemoDailyTasksApi(todayStr) : createDailyTasksApi({ call: callGasProxy, mutate: (a, p) => mutateRemoteRef.current(a, p), newId: ulid })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDemo]
  );

  // MF-2：讀取 system_config 的 config_key / config_value
  const configMap = useMemo(() => {
    const map = {};
    (state.tables[TABLES.SYSTEM_CONFIG] || []).forEach((r) => {
      if (r.config_key) map[r.config_key] = r.config_value;
    });
    return map;
  }, [state.tables]);

  const nsMetrics = useMemo(() => computeNanShanMetrics(state.tables, todayStr), [state.tables, todayStr]);
  const bossMetrics = useMemo(() => computeBossMetrics(state.tables, todayStr), [state.tables, todayStr]);

  // MF-2：統一檢查 status === 'answered'
  const unreadIntelCount = useMemo(
    () => (state.tables[TABLES.AI_TICKETS] || []).filter((t) => !t.is_deleted && t.status === 'answered').length,
    [state.tables]
  );

  const selectedClient = useMemo(
    () => (state.tables[TABLES.NS_CLIENTS] || []).find((c) => c.id === selectedClientId) || null,
    [state.tables, selectedClientId]
  );

  // --- v2.4.5 每日小卡：system_config 會隨 syncDelta 更新，所以直接從表解析；表裡沒有才用 bootstrap 給的 daily_widgets ---
  const dailyWidgets = useMemo(() => ({
    fortune: parseWidgetJson(configMap.daily_fortune_note) || state.dailyWidgets?.fortune || null,
    weather: parseWidgetJson(configMap.weekly_weather_forecast) || state.dailyWidgets?.weather || null
  }), [configMap, state.dailyWidgets]);

  // --- v2.4 計分總表與獎勵（前後端共用 rules.js） ---
  const scoreboard = useMemo(() => XYRules.computeScoreboard(state.tables, configMap, todayStr), [state.tables, configMap, todayStr]);
  const rewards = useMemo(() => XYRules.computeRewards(state.tables, configMap, todayStr), [state.tables, configMap, todayStr]);

  const setTable = (prev, name, rows) => ({ ...prev, tables: { ...prev.tables, [name]: rows } });
  const upsertLocal = (prev, name, rowsIn) => {
    const list = [...(prev.tables[name] || [])];
    const byId = new Map(list.map((r, i) => [r.id, i]));
    rowsIn.forEach((r) => {
      if (!r || !r.id) return;
      if (byId.has(r.id)) list[byId.get(r.id)] = r;
      else list.push(r);
    });
    return setTable(prev, name, list);
  };

  /**
   * v2.4 全面樂觀更新：先改畫面（同步 setState，< 50ms），背景送出；
   * 4xx → 回滾並提示；離線或 5xx → mutateRemote 入佇列補送（畫面保留）。
   */
  const optimisticMutate = async (apply, rollback, action, payload, { okMsg, queuedMsg, onData } = {}) => {
    persistState(apply);
    try {
      const res = await mutateRemote(action, payload);
      if (res?.queued) {
        if (queuedMsg) showToast(queuedMsg);
        return res;
      }
      if (onData && res?.data) persistState((prev) => onData(prev, res.data));
      if (okMsg) showToast(typeof okMsg === 'function' ? okMsg(res?.data) : okMsg);
      return res;
    } catch (err) {
      persistState(rollback);
      showToast(`${err?.message || '寫入失敗'}（已還原）`);
      return { error: err };
    }
  };

  // Undo 倒數
  useEffect(() => {
    if (!undoInfo) return undefined;
    const tick = () => {
      const left = Math.max(0, undoInfo.expires - Date.now());
      setUndoLeft(Math.ceil(left / 1000));
      if (left <= 0) setUndoInfo(null);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [undoInfo]);

  /** 三條線計分：本機先算好主紀錄與補記列（同一個 id 送後端），回應後以後端資料校正 */
  const handleRecordActivity = async ({ line, step_code, units = 1, client_id = '', project_id = '', note = '', accompany_type = '' }) => {
    const step = XYRules.findStep(line, step_code);
    if (!step) return;
    const isHp = line === 'hp';
    const table = isHp ? TABLES.HP_ACTIVITIES : TABLES.NS_ACTIVITIES;
    const u = step.standalone ? 1 : Math.max(1, Number(units) || 1);
    const mainId = `${isHp ? 'HP' : 'NS'}-ACT-${ulid()}`;
    const project = isHp && project_id ? (state.tables[TABLES.HP_PROJECTS] || []).find((p) => p.id === project_id) : null;
    const cid = isHp ? (client_id || project?.client_id || '') : client_id;
    const existingProjectCodes = new Set(
      project ? (state.tables[TABLES.HP_ACTIVITIES] || []).filter((a) => !a.is_deleted && a.project_code === project_id).map((a) => a.type) : []
    );
    const mk = (s, id, isBackfill) => (isHp
      ? { id, date: todayStr, type: s.code, count: u, units: u, points: s.points * u, is_backfill: isBackfill, parent_act_id: isBackfill ? mainId : '', client_id: cid, project_code: project_id, _local: true }
      : { id, date: todayStr, card: line === 'recruit' ? 'recruit' : 'sales', step_code: s.code, units: u, points: s.points * u, is_backfill: isBackfill, parent_act_id: isBackfill ? mainId : '', client_id: cid, note, accompany_type, _local: true });
    const localRows = [mk(step, mainId, false)];
    XYRules.backfillStepsFor(line, step_code).forEach((b) => {
      if (project && existingProjectCodes.has(b.code)) return;
      localRows.push(mk(b, `${mainId}-bf-${b.code}`, true));
    });
    const totalPts = localRows.reduce((sum, r) => sum + r.points, 0);
    const projectPatch = project && step.stage && !project[`${step.stage}_date`] ? { ...project, [`${step.stage}_date`]: todayStr } : null;
    const ownIds = new Set(localRows.map((r) => r.id));

    const apply = (prev) => {
      let next = upsertLocal(prev, table, localRows);
      if (projectPatch) next = upsertLocal(next, TABLES.HP_PROJECTS, [projectPatch]);
      if (!isHp && cid) {
        next = setTable(next, TABLES.NS_CLIENTS, (next.tables[TABLES.NS_CLIENTS] || []).map((c) => (c.id === cid ? { ...c, last_contact_date: todayStr, next_contact_date: addDays(todayStr, Number(c.cadence_days) || 14) } : c)));
      }
      return next;
    };
    const rollback = (prev) => {
      let next = setTable(prev, table, (prev.tables[table] || []).filter((r) => !ownIds.has(r.id)));
      if (projectPatch && project) next = upsertLocal(next, TABLES.HP_PROJECTS, [project]);
      return next;
    };
    const payload = isHp
      ? { id: mainId, step_code, units: u, project_id, client_id: cid, date: todayStr }
      : { id: mainId, card: line === 'recruit' ? 'recruit' : 'sales', step_code, units: u, client_id: cid, date: todayStr, note, accompany_type };
    setUndoInfo({ table, parent_act_id: mainId, label: `${step.label} +${totalPts}`, expires: Date.now() + UNDO_WINDOW_MS, rowIds: [...ownIds], projectBefore: projectPatch ? project : null });
    const res = await optimisticMutate(apply, rollback, isHp ? ACTIONS.RECORD_HP_ACTIVITY : ACTIONS.RECORD_NS_ACTIVITY, payload, {
      queuedMsg: `已暫存 ${step.label}（待同步）`,
      onData: (prev, data) => {
        if (!Array.isArray(data.recorded)) return prev;
        let next = setTable(prev, table, (prev.tables[table] || []).filter((r) => !(r._local && ownIds.has(r.id) && r.id !== mainId)));
        next = upsertLocal(next, table, data.recorded);
        if (data.project) next = upsertLocal(next, TABLES.HP_PROJECTS, [data.project]);
        return next;
      }
    });
    if (res?.error) setUndoInfo((cur) => (cur && cur.parent_act_id === mainId ? null : cur));
    return res;
  };

  /** 5 秒內 Undo（或名單上的「回退」）：主紀錄＋補記一起撤；還在離線佇列就直接從佇列抽掉 */
  const undoRecorded = async ({ table, parent_act_id, projectBefore = null }) => {
    const snapshot = (state.tables[table] || []).filter((r) => r.id === parent_act_id || r.parent_act_id === parent_act_id);
    const main = snapshot.find((r) => r.id === parent_act_id);
    let projectRestore = projectBefore;
    if (!projectRestore && main && table === TABLES.HP_ACTIVITIES && main.project_code) {
      const st = XYRules.findStep('hp', main.type);
      const prj = (state.tables[TABLES.HP_PROJECTS] || []).find((p) => p.id === main.project_code);
      if (prj && st?.stage && prj[`${st.stage}_date`] === main.date) projectRestore = { ...prj, [`${st.stage}_date`]: '' };
    }
    const projectNow = projectRestore ? (state.tables[TABLES.HP_PROJECTS] || []).find((p) => p.id === projectRestore.id) : null;
    const apply = (prev) => {
      let next = setTable(prev, table, (prev.tables[table] || []).filter((r) => r.id !== parent_act_id && r.parent_act_id !== parent_act_id));
      if (projectRestore) next = upsertLocal(next, TABLES.HP_PROJECTS, [projectRestore]);
      return next;
    };
    const rollback = (prev) => {
      let next = upsertLocal(prev, table, snapshot);
      if (projectNow) next = upsertLocal(next, TABLES.HP_PROJECTS, [projectNow]);
      return next;
    };
    setUndoInfo(null);
    const dropped = dropQueuedMutations((op) => op.payload && op.payload.id === parent_act_id);
    if (dropped > 0) {
      persistState(apply);
      refreshQueueState();
      showToast('已復原（尚未送出的紀錄已從佇列移除）');
      return;
    }
    await optimisticMutate(apply, rollback, ACTIONS.UNDO_ACTIVITY, { table, parent_act_id }, { okMsg: '已復原，分數與件數歸原', queuedMsg: '已復原（待同步）' });
  };

  const handleRevertNsStage = (act) => undoRecorded({ table: TABLES.NS_ACTIVITIES, parent_act_id: act.id });

  const handleUpdateNextContact = async (client, nextDate) => {
    const before = (state.tables[TABLES.NS_CLIENTS] || []).find((c) => c.id === client.id);
    if (!before) return;
    await optimisticMutate(
      (prev) => upsertLocal(prev, TABLES.NS_CLIENTS, [{ ...before, next_contact_date: nextDate }]),
      (prev) => upsertLocal(prev, TABLES.NS_CLIENTS, [before]),
      ACTIONS.UPDATE_NS_NEXT_CONTACT,
      { client_id: client.id, next_contact_date: nextDate },
      {
        queuedMsg: '定聯日期已暫存（待同步）',
        onData: (prev, data) => (data.client ? upsertLocal(prev, TABLES.NS_CLIENTS, [data.client]) : prev),
        okMsg: (data) => (nextDate ? `下次定聯 ${nextDate}${data?.calendar?.synced ? '・已同步 Aiteam 日曆' : '・日曆未同步（請在設定填 Aiteam 日曆 ID）'}` : '已清除下次定聯')
      }
    );
  };

  const handleUpsertClient = async (cli) => {
    const row = {
      ...cli,
      id: cli.id || `NS-${ulid()}`,
      tier: computeCompositeTier(cli),
      updated_at: new Date().toISOString()
    };
    const before = (state.tables[TABLES.NS_CLIENTS] || []).find((c) => c.id === row.id);
    await optimisticMutate(
      (prev) => setTable(prev, TABLES.NS_CLIENTS, [row, ...(prev.tables[TABLES.NS_CLIENTS] || []).filter((c) => c.id !== row.id)]),
      (prev) => setTable(prev, TABLES.NS_CLIENTS, before ? (prev.tables[TABLES.NS_CLIENTS] || []).map((c) => (c.id === row.id ? before : c)) : (prev.tables[TABLES.NS_CLIENTS] || []).filter((c) => c.id !== row.id)),
      ACTIONS.UPSERT_ROW,
      { table: TABLES.NS_CLIENTS, row },
      { okMsg: `已儲存名單：${row.display_name}（${row.tier}）`, queuedMsg: `已暫存名單：${row.display_name}` }
    );
  };

  const handleAddFamilyMember = async (fam) => {
    const row = { id: `NS-FAM-${ulid()}`, ...fam };
    await optimisticMutate(
      (prev) => upsertLocal(prev, TABLES.NS_FAMILY_MEMBERS, [row]),
      (prev) => setTable(prev, TABLES.NS_FAMILY_MEMBERS, (prev.tables[TABLES.NS_FAMILY_MEMBERS] || []).filter((r) => r.id !== row.id)),
      ACTIONS.UPSERT_ROW, { table: TABLES.NS_FAMILY_MEMBERS, row }, { okMsg: '已新增家族成員', queuedMsg: '已暫存家族成員' }
    );
  };

  const handleAddCase = async (cs) => {
    const row = { id: `NS-CASE-${ulid()}`, application_date: '', proposal_date: todayStr, ...cs };
    await optimisticMutate(
      (prev) => upsertLocal(prev, TABLES.NS_CASES, [row]),
      (prev) => setTable(prev, TABLES.NS_CASES, (prev.tables[TABLES.NS_CASES] || []).filter((r) => r.id !== row.id)),
      ACTIONS.UPSERT_ROW, { table: TABLES.NS_CASES, row }, { okMsg: '已新增保單案件', queuedMsg: '已暫存保單案件' }
    );
  };

  // HY.Pingu 新案先寫 hp_clients 再寫 hp_projects；報價選填（空字串＝尚未報價）
  const handleCreateHpDeal = async ({ business_name, area, packages, quote_amount, inquiry_date, source }) => {
    const clientRow = { id: `HP-CLI-${ulid()}`, business_name, area, source: source || '' };
    const projectRow = {
      id: `HP-PRJ-${ulid()}`,
      client_id: clientRow.id,
      packages,
      quote_amount: quote_amount === '' || quote_amount === null || quote_amount === undefined ? '' : Number(quote_amount),
      inquiry_date: inquiry_date || todayStr,
      status: 'active'
    };
    const rollback = (prev) => {
      let next = setTable(prev, TABLES.HP_CLIENTS, (prev.tables[TABLES.HP_CLIENTS] || []).filter((r) => r.id !== clientRow.id));
      return setTable(next, TABLES.HP_PROJECTS, (next.tables[TABLES.HP_PROJECTS] || []).filter((r) => r.id !== projectRow.id));
    };
    const r1 = await optimisticMutate(
      (prev) => {
        const next = setTable(prev, TABLES.HP_CLIENTS, [clientRow, ...(prev.tables[TABLES.HP_CLIENTS] || [])]);
        return setTable(next, TABLES.HP_PROJECTS, [projectRow, ...(next.tables[TABLES.HP_PROJECTS] || [])]);
      },
      rollback, ACTIONS.UPSERT_ROW, { table: TABLES.HP_CLIENTS, row: clientRow }
    );
    if (r1?.error) return;
    await optimisticMutate((prev) => prev, rollback, ACTIONS.UPSERT_ROW, { table: TABLES.HP_PROJECTS, row: projectRow }, {
      okMsg: `已建立 HY.Pingu 案件：${business_name}`, queuedMsg: `已暫存 HY.Pingu 案件：${business_name}`
    });
  };

  /** 案件階段推進：有分數的階段走 recordHpActivity（同時寫案件日期）；製作中不計分，直接改日期 */
  const handleAdvanceHpStage = async (proj, stage) => {
    const code = HP_STAGE_TO_CODE[stage.key];
    if (code) {
      if (stage.key === 'quote' && proj.proposal_date) {
        await handleUpdateHpProject(proj, 'edit', { quote_date: todayStr });
        return;
      }
      await handleRecordActivity({ line: 'hp', step_code: code, project_id: proj.id, units: 1 });
      return;
    }
    await handleUpdateHpProject(proj, 'edit', { [stage.dateField]: todayStr });
  };

  const handleUpdateHpProject = async (proj, op, fields = {}) => {
    const before = (state.tables[TABLES.HP_PROJECTS] || []).find((p) => p.id === proj.id);
    if (!before) return;
    let after = { ...before };
    if (op === 'edit') {
      Object.entries(fields).forEach(([k, v]) => { after[k] = k === 'quote_amount' ? (String(v).trim() === '' ? '' : Number(v)) : v; });
    } else if (op === 'cancel' || op === 'reactivate') {
      after.status = op === 'cancel' ? 'cancelled' : 'active';
    } else if (op === 'revert') {
      let last = '';
      HP_STAGE_ORDER.forEach((st) => { if (before[`${st}_date`]) last = st; });
      if (!last || last === 'inquiry') { showToast('已在第一階段，無法再回退'); return; }
      after[`${last}_date`] = '';
      if (last === 'proposal') after.quote_date = '';
    }
    const actsBefore = state.tables[TABLES.HP_ACTIVITIES] || [];
    const apply = (prev) => {
      if (op === 'delete') {
        const next = setTable(prev, TABLES.HP_PROJECTS, (prev.tables[TABLES.HP_PROJECTS] || []).filter((p) => p.id !== proj.id));
        return setTable(next, TABLES.HP_ACTIVITIES, (next.tables[TABLES.HP_ACTIVITIES] || []).filter((a) => a.project_code !== proj.id));
      }
      return upsertLocal(prev, TABLES.HP_PROJECTS, [after]);
    };
    const rollback = (prev) => {
      const next = upsertLocal(prev, TABLES.HP_PROJECTS, [before]);
      return op === 'delete' ? setTable(next, TABLES.HP_ACTIVITIES, actsBefore) : next;
    };
    const labels = { edit: '案件已更新', cancel: '案件已取消', reactivate: '案件已恢復', revert: '已回退一個階段', delete: '案件已刪除' };
    await optimisticMutate(apply, rollback, ACTIONS.UPDATE_HP_PROJECT, { id: proj.id, op, fields }, {
      okMsg: labels[op], queuedMsg: `${labels[op]}（待同步）`,
      onData: (prev, data) => {
        let next = data.project ? upsertLocal(prev, TABLES.HP_PROJECTS, [data.project]) : prev;
        if (Array.isArray(data.activities_removed) && data.activities_removed.length) {
          const gone = new Set(data.activities_removed);
          next = setTable(next, TABLES.HP_ACTIVITIES, (next.tables[TABLES.HP_ACTIVITIES] || []).filter((a) => !gone.has(a.id)));
        }
        return next;
      }
    });
  };

  // --- AI 任務卡 ---
  const handleToggleTask = async (task) => {
    const done = task.status !== 'done';
    const after = { ...task, status: done ? 'done' : 'open', done_at: done ? new Date().toISOString() : '', done_count: done && Number(task.target_count) > 0 ? Number(task.target_count) : task.done_count };
    await optimisticMutate(
      (prev) => upsertLocal(prev, TABLES.AI_TASKS, [after]),
      (prev) => upsertLocal(prev, TABLES.AI_TASKS, [task]),
      ACTIONS.TOGGLE_AI_TASK, { id: task.id, done },
      { onData: (prev, data) => (data.id ? upsertLocal(prev, TABLES.AI_TASKS, [data]) : prev) }
    );
  };

  const handleUpsertTask = async (input) => {
    const row = { id: input.id || `TSK-${ulid()}`, source: 'user_web', ...input };
    await optimisticMutate(
      (prev) => upsertLocal(prev, TABLES.AI_TASKS, [row]),
      (prev) => setTable(prev, TABLES.AI_TASKS, (prev.tables[TABLES.AI_TASKS] || []).filter((t) => t.id !== row.id)),
      ACTIONS.UPSERT_AI_TASK, row,
      { okMsg: '已加入任務', queuedMsg: '任務已暫存（待同步）', onData: (prev, data) => (data.id ? upsertLocal(prev, TABLES.AI_TASKS, [data]) : prev) }
    );
  };

  /** 假期／模式：本機先套用（與後端 setDayMode 同規則），回應後以後端資料校正 */
  const handleSetDayMode = async (input) => {
    const start = input.start || input.date;
    const end = input.end || input.date || start;
    const mode = input.day_mode;
    const prevCfg = (state.tables[TABLES.SYSTEM_CONFIG] || []).find((c) => c.config_key === 'holiday_ranges_json');
    const prevLogs = state.tables[TABLES.DAILY_LOG] || [];
    let ranges = safeJson(configMap.holiday_ranges_json, []);
    if (!Array.isArray(ranges)) ranges = [];
    const touches = mode === 'holiday' || mode === 'clear';
    let nextRanges = ranges;
    if (touches) {
      nextRanges = [];
      ranges.forEach((r) => {
        const rEnd = r.end || r.start;
        if (rEnd < start || r.start > end) { nextRanges.push(r); return; }
        if (r.start < start) nextRanges.push({ ...r, end: addDays(start, -1) });
        if (rEnd > end) nextRanges.push({ ...r, start: addDays(end, 1) });
      });
      if (mode === 'holiday' && end > start) nextRanges.push({ start, end, label: input.label || '假期' });
    }
    const dates = XYRules.eachDate(start, end);
    const apply = (prev) => {
      let next = prev;
      if (touches) {
        const others = (next.tables[TABLES.SYSTEM_CONFIG] || []).filter((c) => c.config_key !== 'holiday_ranges_json');
        next = setTable(next, TABLES.SYSTEM_CONFIG, [...others, { ...(prevCfg || { id: 'CFG-holiday_ranges_json' }), config_key: 'holiday_ranges_json', config_value: JSON.stringify(nextRanges) }]);
      }
      const want = mode === 'holiday' && end === start ? 'holiday' : (mode === 'holiday' || mode === 'clear' ? '' : mode);
      const logs = [...(next.tables[TABLES.DAILY_LOG] || [])];
      dates.forEach((d) => {
        const idx = logs.findIndex((l) => l.date === d);
        if (idx >= 0) logs[idx] = { ...logs[idx], day_mode: want };
        else if (want) logs.push({ id: `DAY-${d}`, date: d, day_mode: want });
      });
      return setTable(next, TABLES.DAILY_LOG, logs);
    };
    const rollback = (prev) => {
      let next = setTable(prev, TABLES.DAILY_LOG, prevLogs);
      const others = (next.tables[TABLES.SYSTEM_CONFIG] || []).filter((c) => c.config_key !== 'holiday_ranges_json');
      return setTable(next, TABLES.SYSTEM_CONFIG, prevCfg ? [...others, prevCfg] : others);
    };
    await optimisticMutate(apply, rollback, ACTIONS.SET_DAY_MODE, { start, end, day_mode: mode, label: input.label || '' }, {
      okMsg: mode === 'holiday' ? '已標記假期（目標自動折算）' : mode === 'clear' ? '已清除模式' : `已設為${XYRules.MODE_LABELS[mode]}模式`,
      queuedMsg: '模式已暫存（待同步）',
      onData: (prev, data) => (Array.isArray(data.daily_logs) ? upsertLocal(prev, TABLES.DAILY_LOG, data.daily_logs) : prev)
    });
  };

  // --- 三層獎勵與願望清單 ---
  const handleClaimReward = async (input) => {
    const ledgerBefore = state.tables[TABLES.REWARDS_LEDGER] || [];
    let apply = (prev) => prev;
    if (input.op === 'claim') {
      const item = rewards.claimable.find((c) => c.trigger_rule === input.trigger_rule);
      if (!item) return;
      const rows = item.rewards
        .filter((r) => !(r.reward_type === 'shield_card' && !(Number(r.token_delta) > 0)))
        .map((r, i) => ({ id: `RWD-LOCAL-${ulid()}-${i}`, date: todayStr, tier: item.tier, trigger_rule: item.trigger_rule, reward_type: r.reward_type, amount_or_min: r.amount_or_min ?? '', token_delta: r.token_delta ?? 0, status: 'claimed', note: item.label, _local: true }));
      apply = (prev) => upsertLocal(prev, TABLES.REWARDS_LEDGER, rows);
    } else if (input.op === 'upsert_wish') {
      const existing = ledgerBefore.find((r) => r.id === input.id);
      const row = { ...(existing || { id: `WISH-LOCAL-${ulid()}`, tier: 'wishlist', reward_type: 'wishlist_unlock', status: 'open', token_delta: 0, date: todayStr }), wishlist_title: input.wishlist_title, wishlist_note: input.wishlist_note, amount_or_min: input.token_goal || 0, _local: !existing };
      apply = (prev) => upsertLocal(prev, TABLES.REWARDS_LEDGER, [row]);
    } else if (input.op === 'use') {
      apply = (prev) => setTable(prev, TABLES.REWARDS_LEDGER, (prev.tables[TABLES.REWARDS_LEDGER] || []).map((r) => (r.id === input.ledger_id ? { ...r, status: 'used' } : r)));
    }
    const rollback = (prev) => setTable(prev, TABLES.REWARDS_LEDGER, ledgerBefore);
    await optimisticMutate(apply, rollback, ACTIONS.CLAIM_REWARD, input, {
      okMsg: input.op === 'claim' ? '獎勵已入帳' : input.op === 'upsert_wish' ? '願望已儲存' : input.op === 'redeem_wish' ? '願望已兌換' : '已更新',
      queuedMsg: '已暫存（待同步）',
      onData: (prev, data) => {
        const fresh = [...(data.claimed || []), data.wish, data.ledger, data.spent].filter((r) => r && r.id);
        const cleaned = setTable(prev, TABLES.REWARDS_LEDGER, (prev.tables[TABLES.REWARDS_LEDGER] || []).filter((r) => !r._local));
        return fresh.length ? upsertLocal(cleaned, TABLES.REWARDS_LEDGER, fresh) : prev;
      }
    });
  };

  /** 月曆行程列「取消」：先從畫面移除，再請後端刪除當天那一筆（重複行程只刪這一天）；4xx 放回原位 */
  const handleCancelCalendarEvent = async (ev) => {
    const same = (x) => x.event_id === ev.event_id && x.start_iso === ev.start_iso;
    const before = state.calendarEvents || [];
    const idx = before.findIndex(same);
    if (idx < 0) return;
    const title = String(ev.title || '');
    await optimisticMutate(
      (prev) => ({ ...prev, calendarEvents: (prev.calendarEvents || []).filter((x) => !same(x)) }),
      (prev) => {
        const list = [...(prev.calendarEvents || [])];
        if (!list.some(same)) list.splice(Math.min(idx, list.length), 0, ev);
        return { ...prev, calendarEvents: list };
      },
      ACTIONS.CANCEL_CALENDAR_EVENT,
      { event_id: ev.event_id, date: ev.date, start_time: ev.start_time || ev.start_hhmm, title },
      {
        queuedMsg: `已暫存取消「${title}」（恢復連線後刪除）`,
        okMsg: (data) => (isDemo || !data || data.deleted !== false
          ? `已取消「${title}」${ev.recurring ? '（只取消這一天，之後的重複行程保留）' : ''}`
          : '這筆行程已不在日曆上（可能已被刪除或改過時間）')
      }
    );
  };

  const handleToggleMilestone = (id) => {
    const list = safeJson(configMap.boss_milestones_json, null);
    const base = Array.isArray(list) ? list : [
      { id: 'exam_ins', kind: 'exam', label: '產險證照', deadline: '2027-02-28', done: false },
      { id: 'exam_toeic', kind: 'exam', label: '英文 TOEIC 300–400', deadline: '2027-04-30', done: false },
      { id: 'exam_ja', kind: 'exam', label: '日文檢定', deadline: '2027-12-31', done: false },
      { id: 'exam_ko', kind: 'exam', label: '韓文檢定', deadline: '2027-12-31', done: false }
    ];
    const next = base.map((m) => (m.id === id ? { ...m, done: !m.done } : m));
    handleUpdateConfig('boss_milestones_json', JSON.stringify(next));
  };

  /**
   * MF-1 & MF-4：翻牌複習先樂觀更新本機（支援離線連刷 20 題），再送 { id, grade } 並以 res.data 校正
   */
  const handleReviewMistake = async (mistakeId, grade) => {
    persistState((prev) => {
      const list = (prev.tables[TABLES.LEARNING_MISTAKES] || []).map((m) => {
        if (m.id !== mistakeId) return m;
        const prevStreak = Number(m.streak || 0);
        const nextStreak = grade === 'again' ? 0 : grade === 'fuzzy' ? prevStreak : prevStreak + 1;
        const mastered = grade === 'good' && nextStreak >= 4;
        const days = grade === 'again' ? 1 : grade === 'fuzzy' ? 3 : nextStreak === 1 ? 3 : nextStreak === 2 ? 7 : 14;
        const nextDate = mastered ? '' : addDays(todayStr, days);
        return {
          ...m,
          streak: nextStreak,
          review_count: Number(m.review_count || 0) + 1,
          status: mastered ? 'mastered' : 'open',
          next_review_date: nextDate
        };
      });
      return { ...prev, tables: { ...prev.tables, [TABLES.LEARNING_MISTAKES]: list } };
    });

    if (isDemo) {
      showToast(grade === 'good' ? '已標記記住了' : grade === 'fuzzy' ? '3 天後再複習' : '明天重新練習');
      return;
    }

    const res = await mutateRemote('reviewMistake', { id: mistakeId, grade });
    if (res && !res.queued && res.data && res.data.id) {
      const updated = res.data;
      persistState((prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          [TABLES.LEARNING_MISTAKES]: (prev.tables[TABLES.LEARNING_MISTAKES] || []).map((m) =>
            m.id === updated.id ? updated : m
          )
        }
      }));
      showToast(updated.status === 'mastered' ? '恭喜！此題已標記掌握' : `下次複習日：${updated.next_review_date}`);
    } else if (res?.queued) {
      showToast('已記於本機，恢復連線自動同步');
    }
  };

  // MF-4：aiLogLearningSession 具 SHA-256 冪等去重，允許安全入佇列
  const handleLogLearningSession = async (sessionPayload) => {
    if (isDemo) {
      const statsRows = (sessionPayload.stats || []).map((s) => ({
        id: `LRN-${ulid()}`,
        date: sessionPayload.date || todayStr,
        session_type: sessionPayload.session_type || 'practice',
        subject: sessionPayload.subject,
        dimension: s.dimension || 'practice',
        tag: s.tag,
        attempts: s.attempts,
        correct: s.correct,
        duration_min: sessionPayload.duration_min || 0
      }));
      const mistakeRows = (sessionPayload.mistakes || []).map((m) => ({
        id: `MST-${ulid()}`,
        subject: sessionPayload.subject,
        tag: m.tag,
        dimension: m.dimension || '',
        prompt: m.prompt,
        my_answer: m.my_answer || '',
        answer: m.answer,
        explain: m.explain || '',
        summary: m.prompt,
        correction: m.answer,
        seen_count: m.count || 1,
        streak: 0,
        review_count: 0,
        status: 'open',
        next_review_date: todayStr
      }));
      persistState((prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          [TABLES.LEARNING_STATS]: [...(prev.tables[TABLES.LEARNING_STATS] || []), ...statsRows],
          [TABLES.LEARNING_MISTAKES]: [...(prev.tables[TABLES.LEARNING_MISTAKES] || []), ...mistakeRows]
        }
      }));
      return { stats_written: statsRows.length, mistakes_created: mistakeRows.length, mistakes_remissed: 0, deduped: false };
    }

    const res = await mutateRemote(ACTIONS.AI_LOG_LEARNING_SESSION, sessionPayload, { queueOnFailure: true });
    if (!res || res.queued) {
      return { queued: true };
    }
    return res.data;
  };

  const handleRecordMoneyLog = async (entry) => {
    const row = { id: `MON-${ulid()}`, date: todayStr, ...entry };
    persistState((prev) => ({
      ...prev,
      tables: { ...prev.tables, [TABLES.MONEY_LOGS]: [...(prev.tables[TABLES.MONEY_LOGS] || []), row] }
    }));
    const res = await mutateRemote(ACTIONS.RECORD_MONEY_LOG, row);
    showToast(res?.queued ? '金額變動已暫存於本機' : '已記錄金額變動');
  };

  // MF-1 & MF-2：已讀統一呼叫 updateAiTicket({ id, status: 'acked' })
  const handleAckTicket = async (ticketId) => {
    persistState((prev) => ({
      ...prev,
      tables: {
        ...prev.tables,
        [TABLES.AI_TICKETS]: (prev.tables[TABLES.AI_TICKETS] || []).map((t) =>
          t.id === ticketId ? { ...t, status: 'acked' } : t
        )
      }
    }));
    await mutateRemote(ACTIONS.UPDATE_AI_TICKET, { id: ticketId, status: 'acked' });
  };

  const handleInboxSubmit = async ({ text, dispatchToAi }) => {
    const row = { id: `INB-${ulid()}`, logical_date: todayStr, slot: getCurrentSlot(), text, status: dispatchToAi ? 'dispatched' : 'open' };
    persistState((prev) => ({
      ...prev,
      tables: { ...prev.tables, [TABLES.INBOX_RAW]: [...(prev.tables[TABLES.INBOX_RAW] || []), row] }
    }));
    const res = await mutateRemote(ACTIONS.ADD_INBOX_ITEM, {
      id: row.id,
      text,
      dispatch_to_ai: dispatchToAi,
      slot: row.slot
    });
    showToast(res?.queued ? '交辦事項已暫存於本機' : (dispatchToAi ? '已存入交辦箱並脫敏派單給 AI' : '已存入萬用交辦箱'));
  };

  // MF-1 & MF-2：updateConfig 送 config_key / config_value
  const handleUpdateConfig = async (key, value) => {
    persistState((prev) => {
      const others = (prev.tables[TABLES.SYSTEM_CONFIG] || []).filter((c) => c.config_key !== key);
      return {
        ...prev,
        tables: {
          ...prev.tables,
          [TABLES.SYSTEM_CONFIG]: [...others, { id: `CFG-${key}`, config_key: key, config_value: value }]
        }
      };
    });
    const res = await mutateRemote('updateConfig', { config_key: key, config_value: value });
    showToast(res?.queued ? '設定已暫存於本機' : '系統設定已更新');
  };

  const handleLogout = async () => {
    await logoutCurrentDevice();
    lockDevice();
    setSettingsOpen(false);
    setAuthenticated(false);
    setOfflineMode(false);
    setAuthReason('已登出目前裝置');
  };

  const handleLogoutAll = async () => {
    try {
      await logoutAllDevices();
      lockDevice();
      setSettingsOpen(false);
      setAuthenticated(false);
      setOfflineMode(false);
      setAuthReason('已強制登出所有裝置，請重新輸入 PIN');
    } catch (err) {
      showToast(err.message || '登出所有裝置失敗');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center text-sm">
        驗證連線狀態中…
      </div>
    );
  }

  if (!isDemo && !authenticated) {
    return (
      <PinLockScreen
        onUnlocked={handleUnlocked}
        pendingQueueCount={pendingCount}
        reasonMessage={authReason}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-40">
      {/* 頂部狀態列（合併 iPhone 動態島 safe-top 修正） */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 safe-top">
        <div className="max-w-xl mx-auto px-4 py-2.5 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-slate-900 text-sm tracking-tight">小穎 OS v2.4</span>
              {isDemo ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  <FlaskConical className="w-3 h-3" /> Demo 預覽
                </span>
              ) : offlineMode ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                  <WifiOff className="w-3 h-3" /> 離線暫存
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  <Cloud className="w-3 h-3" /> 雲端同步
                </span>
              )}
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                  待送 {pendingCount}
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400">
              {todayStr}｜Season 1{revRef.current ? `・rev ${revRef.current}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!isDemo && (
              <button
                type="button"
                onClick={loadBootstrap}
                disabled={syncing}
                aria-label="立即同步"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="系統設定"
              className="relative p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              <Settings className="w-4 h-4" />
              {unreadIntelCount > 0 && <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{unreadIntelCount}</span>}
            </button>
          </div>
        </div>

        {/* MF-5：離線／後端暫時無法連線橫幅 */}
        {!isDemo && offlineMode && (
          <div className="bg-amber-500 text-slate-950 text-[11px] font-bold text-center py-1 px-3">
            後端暫時無法連線，資料已暫存本機（系統每 30 秒與切回分頁時自動重試）
          </div>
        )}
      </header>

      {/* 主內容區 */}
      <main className="max-w-xl mx-auto px-3.5 pt-3.5">
        {activeTab === 'calendar' && (
          <CalendarPage
            todayStr={todayStr}
            tables={state.tables}
            calendarEvents={state.calendarEvents}
            onCancelEvent={handleCancelCalendarEvent}
            dailyWidgets={dailyWidgets}
            isDemo={isDemo}
            scoreboard={scoreboard}
            rewards={rewards}
            onToggleTask={handleToggleTask}
            onUpsertTask={handleUpsertTask}
            onSetDayMode={handleSetDayMode}
            onClaimReward={handleClaimReward}
          />
        )}

        {activeTab === 'action' && (
          <ActionPage
            tables={state.tables}
            todayStr={todayStr}
            scoreboard={scoreboard}
            onRecordActivity={handleRecordActivity}
            onSelectClient={(c) => setSelectedClientId(c.id)}
            onUpsertClient={handleUpsertClient}
            onUpdateNextContact={handleUpdateNextContact}
            onRevertNsStage={handleRevertNsStage}
            onCreateHpDeal={handleCreateHpDeal}
            onAdvanceHpStage={handleAdvanceHpStage}
            onUpdateHpProject={handleUpdateHpProject}
            onOpenSupervisorReport={() => setReportOpen(true)}
          />
        )}

        {activeTab === 'boss' && (
          <BossPage
            todayStr={todayStr}
            tables={state.tables}
            configMap={configMap}
            bossMetrics={bossMetrics}
            nsMetrics={nsMetrics}
            rewards={rewards}
            onRecordMoneyLog={handleRecordMoneyLog}
            onToggleMilestone={handleToggleMilestone}
            onClaimReward={handleClaimReward}
          />
        )}

        {activeTab === 'today' && (
          <TodayPage todayStr={todayStr} api={dailyTasksApi} isDemo={isDemo} showToast={showToast} />
        )}

        {activeTab === 'gratitude' && (
          <GratitudePage todayStr={todayStr} api={gratitudeApi} isDemo={isDemo} showToast={showToast} />
        )}

        {(activeTab === 'growth' || activeTab === 'intel') && (
          <button type="button" onClick={() => setActiveTab('calendar')} className="mb-3 text-xs font-bold text-slate-600 flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" />返回月曆
          </button>
        )}

        {activeTab === 'growth' && (
          <GrowthPage
            tables={state.tables}
            todayStr={todayStr}
            onReviewMistake={handleReviewMistake}
            onLogLearningSession={handleLogLearningSession}
          />
        )}

        {activeTab === 'intel' && (
          <IntelPage
            aiTickets={state.tables[TABLES.AI_TICKETS]}
            briefs={state.tables[TABLES.BRIEFS]}
            inboxRaw={state.tables[TABLES.INBOX_RAW]}
            onAckTicket={handleAckTicket}
          />
        )}
      </main>

      {/* Toast 提示 */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg">
          {toast}
        </div>
      )}

      {/* 計分後 5 秒內可 Undo */}
      {undoInfo && (
        <div className="fixed bottom-36 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white text-xs font-semibold pl-4 pr-1.5 py-1.5 rounded-full shadow-lg flex items-center gap-2" role="status">
          <span>已記錄 {undoInfo.label}</span>
          <button type="button" onClick={() => undoRecorded(undoInfo)} className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 font-bold flex items-center gap-1">
            <Undo2 className="w-3.5 h-3.5" />復原 {undoLeft}
          </button>
        </div>
      )}

      {/* 底部拇指區萬用交辦箱 + 導覽列（只留 3 頁） */}
      <UniversalInbox onSubmit={handleInboxSubmit} />
      <BottomNav activeTab={activeTab} onSelect={setActiveTab} />

      {/* 彈窗們 */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        isDemo={isDemo}
        offlineMode={offlineMode}
        configMap={configMap}
        failedQueue={failedQueue}
        onClearFailedQueue={() => {
          clearFailedQueue();
          refreshQueueState();
        }}
        onUpdateConfig={handleUpdateConfig}
        onSyncNow={loadBootstrap}
        onLogout={handleLogout}
        onLogoutAll={handleLogoutAll}
        syncing={syncing}
        unreadAiCount={unreadIntelCount}
        onOpenPanel={(panel) => {
          setSettingsOpen(false);
          if (panel === 'report') setReportOpen(true);
          else setActiveTab(panel);
        }}
      />

      <ClientDrawer
        client={selectedClient}
        cases={state.tables[TABLES.NS_CASES]}
        familyMembers={state.tables[TABLES.NS_FAMILY_MEMBERS]}
        activities={state.tables[TABLES.NS_ACTIVITIES]}
        onClose={() => setSelectedClientId('')}
        onRecordActivity={(act) => handleRecordActivity({ line: act.card === 'recruit' ? 'recruit' : 'ns', step_code: act.step_code, client_id: act.client_id, units: act.units || 1, note: act.note || '', accompany_type: act.accompany_type || '' })}
        onAddFamilyMember={handleAddFamilyMember}
        onAddCase={handleAddCase}
      />

      <SupervisorReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        nsMetrics={nsMetrics}
        supervisorName={configMap.supervisor_name || '張育銓'}
      />
    </div>
  );
}
