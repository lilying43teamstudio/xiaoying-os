import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Settings, RefreshCw, Cloud, FlaskConical, WifiOff } from 'lucide-react';
import BottomNav from './components/BottomNav.jsx';
import UniversalInbox from './components/UniversalInbox.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import ClientDrawer from './components/ClientDrawer.jsx';
import SupervisorReportModal from './components/SupervisorReportModal.jsx';
import PinLockScreen from './components/PinLockScreen.jsx';
import TodayPage from './pages/TodayPage.jsx';
import BusinessPage from './pages/BusinessPage.jsx';
import GrowthPage from './pages/GrowthPage.jsx';
import StatsPage from './pages/StatsPage.jsx';
import IntelPage from './pages/IntelPage.jsx';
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
  ApiAuthError
} from './lib/api.js';
import {
  getLogicalDate,
  getCurrentSlot,
  addDays,
  computeNanShanMetrics,
  computeBossMetrics,
  computeCompositeTier,
  NS_SALES_STEPS,
  NS_RECRUIT_STEPS,
  safeJson
} from './lib/scoring.js';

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
    [TABLES.BRIEFS]: []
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState('');

  const lastDeltaSyncRef = useRef(0);
  const revRef = useRef(state.rev || 0);
  revRef.current = state.rev || 0;

  const todayStr = getLogicalDate();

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
      const bootRes = await callGasProxy(ACTIONS.BOOTSTRAP, {});
      if (bootRes?.data) {
        markAuthOk();
        setOfflineMode(false);
        setAuthenticated(true);
        persistState({
          rev: bootRes.data.rev ?? bootRes.rev ?? 0,
          tables: { ...EMPTY_STATE.tables, ...(bootRes.data.tables || {}) },
          calendarEvents: bootRes.data.calendar_events || []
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

  // MF-2：讀取 system_config 的 config_key / config_value
  const configMap = useMemo(() => {
    const map = {};
    (state.tables[TABLES.SYSTEM_CONFIG] || []).forEach((r) => {
      if (r.config_key) map[r.config_key] = r.config_value;
    });
    return map;
  }, [state.tables]);

  // MF-2：使用後端真實表名 daily_log
  const todayLog = useMemo(
    () => (state.tables[TABLES.DAILY_LOG] || []).find((d) => d.date === todayStr && !d.is_deleted) || null,
    [state.tables, todayStr]
  );

  const nsMetrics = useMemo(() => computeNanShanMetrics(state.tables, todayStr), [state.tables, todayStr]);
  const bossMetrics = useMemo(() => computeBossMetrics(state.tables, todayStr), [state.tables, todayStr]);

  // MF-2：使用後端真實表名 hp_activities
  const hpTodayActions = useMemo(
    () =>
      (state.tables[TABLES.HP_ACTIVITIES] || [])
        .filter((a) => !a.is_deleted && a.date === todayStr)
        .reduce((s, a) => s + Number(a.count || 1), 0),
    [state.tables, todayStr]
  );

  // MF-2：統一檢查 status === 'answered'
  const unreadIntelCount = useMemo(
    () => (state.tables[TABLES.AI_TICKETS] || []).filter((t) => !t.is_deleted && t.status === 'answered').length,
    [state.tables]
  );

  const selectedClient = useMemo(
    () => (state.tables[TABLES.NS_CLIENTS] || []).find((c) => c.id === selectedClientId) || null,
    [state.tables, selectedClientId]
  );

  // --- Handlers (MF-1 & MF-2 全契約對齊) ---
  const handleSaveDailyLog = async (patch) => {
    const row = {
      ...(todayLog || { id: `DAY-${todayStr}`, date: todayStr, mode: configMap.mode || '衝刺' }),
      ...patch,
      date: todayStr
    };
    persistState((prev) => {
      const list = (prev.tables[TABLES.DAILY_LOG] || []).filter((d) => d.date !== todayStr);
      return { ...prev, tables: { ...prev.tables, [TABLES.DAILY_LOG]: [...list, row] } };
    });
    const res = await mutateRemote(ACTIONS.SAVE_DAILY_LOG, row);
    if (res && !res.queued && res.data && res.data.id) {
      persistState((prev) => {
        const list = (prev.tables[TABLES.DAILY_LOG] || []).filter((d) => d.date !== todayStr);
        return { ...prev, tables: { ...prev.tables, [TABLES.DAILY_LOG]: [...list, res.data] } };
      });
    }
  };

  const handleRecordNsActivity = async (actInput) => {
    const steps = actInput.card === 'recruit' ? NS_RECRUIT_STEPS : NS_SALES_STEPS;
    const step = steps.find((s) => s.code === actInput.step_code) || { points: 1, label: actInput.step_code };
    const row = {
      id: `NS-ACT-${ulid()}`,
      date: todayStr,
      ...actInput,
      points: step.points
    };
    persistState((prev) => ({
      ...prev,
      tables: { ...prev.tables, [TABLES.NS_ACTIVITIES]: [...(prev.tables[TABLES.NS_ACTIVITIES] || []), row] }
    }));
    try {
      const res = await mutateRemote(ACTIONS.RECORD_NS_ACTIVITY, row);
      // MF-6：合併後端回傳的 data.recorded（含連帶補記列）並同步更新客戶聯絡日
      if (res && !res.queued && Array.isArray(res.data?.recorded)) {
        persistState((prev) => {
          const existing = [...(prev.tables[TABLES.NS_ACTIVITIES] || [])];
          const byId = new Map(existing.map((r, i) => [r.id, i]));
          res.data.recorded.forEach((rec) => {
            if (byId.has(rec.id)) existing[byId.get(rec.id)] = rec;
            else existing.push(rec);
          });
          let nextClients = prev.tables[TABLES.NS_CLIENTS] || [];
          if (row.client_id) {
            nextClients = nextClients.map((c) => {
              if (c.id !== row.client_id) return c;
              const cadence = Number(c.cadence_days) || 14;
              return { ...c, last_contact_date: todayStr, next_contact_date: addDays(todayStr, cadence) };
            });
          }
          return {
            ...prev,
            tables: {
              ...prev.tables,
              [TABLES.NS_ACTIVITIES]: existing,
              [TABLES.NS_CLIENTS]: nextClients
            }
          };
        });
      }
      showToast(res?.queued ? `已暫存 ${step.label}（待同步）` : `已記錄 ${step.label} (+${step.points})`);
    } catch (err) {
      // MF-D：4xx 衝突或驗證錯誤時撤回樂觀寫入
      persistState((prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          [TABLES.NS_ACTIVITIES]: (prev.tables[TABLES.NS_ACTIVITIES] || []).filter((a) => a.id !== row.id)
        }
      }));
      showToast(err?.message || '記錄失敗');
    }
  };

  const handleQuickPlusOne = async (kind) => {
    if (kind === 'ns_appt' || kind === 'ns_new_prospect') {
      const stepCode = kind === 'ns_appt' ? 'appt' : 'new_prospect';
      await handleRecordNsActivity({ card: 'sales', step_code: stepCode });
    } else if (kind === 'hp_action') {
      const row = { id: `HP-ACT-${ulid()}`, date: todayStr, type: 'outreach', count: 1 };
      persistState((prev) => ({
        ...prev,
        tables: { ...prev.tables, [TABLES.HP_ACTIVITIES]: [...(prev.tables[TABLES.HP_ACTIVITIES] || []), row] }
      }));
      const res = await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.HP_ACTIVITIES, row });
      showToast(res?.queued ? '已暫存 HY.Pingu 對外行動 +1' : '已記錄 HY.Pingu 對外行動 +1');
    }
  };

  const handleAddCalendarEvent = async (ev) => {
    const localEv = { event_id: `CAL-${ulid()}`, ...ev };
    persistState((prev) => ({ ...prev, calendarEvents: [...(prev.calendarEvents || []), localEv] }));
    const res = await mutateRemote(ACTIONS.UPSERT_CALENDAR_EVENT, {
      title: ev.title,
      start_iso: ev.start_iso,
      end_iso: ev.end_iso,
      category: ev.category,
      description: ev.description || ''
    });
    showToast(res?.queued ? '行程已暫存於本機佇列' : '已加入行事曆');
  };

  const handleUpsertClient = async (cli) => {
    const row = {
      ...cli,
      id: cli.id || `NS-${ulid()}`,
      tier: computeCompositeTier(cli),
      updated_at: new Date().toISOString()
    };
    persistState((prev) => {
      const others = (prev.tables[TABLES.NS_CLIENTS] || []).filter((c) => c.id !== row.id);
      return { ...prev, tables: { ...prev.tables, [TABLES.NS_CLIENTS]: [row, ...others] } };
    });
    const res = await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.NS_CLIENTS, row });
    showToast(res?.queued ? `已暫存名單：${row.display_name}` : `已儲存名單：${row.display_name}（${row.tier}）`);
  };

  const handleAddFamilyMember = async (fam) => {
    const row = { id: `NS-FAM-${ulid()}`, ...fam };
    persistState((prev) => ({
      ...prev,
      tables: { ...prev.tables, [TABLES.NS_FAMILY_MEMBERS]: [...(prev.tables[TABLES.NS_FAMILY_MEMBERS] || []), row] }
    }));
    const res = await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.NS_FAMILY_MEMBERS, row });
    showToast(res?.queued ? '已暫存家族成員' : '已新增家族成員');
  };

  const handleAddCase = async (cs) => {
    const row = { id: `NS-CASE-${ulid()}`, application_date: '', proposal_date: todayStr, ...cs };
    persistState((prev) => ({
      ...prev,
      tables: { ...prev.tables, [TABLES.NS_CASES]: [...(prev.tables[TABLES.NS_CASES] || []), row] }
    }));
    const res = await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.NS_CASES, row });
    showToast(res?.queued ? '已暫存保單案件' : '已新增保單案件');
  };

  // MF-2：HY.Pingu 新案先寫 hp_clients 再寫 hp_projects
  const handleCreateHpDeal = async ({ business_name, area, packages, quote_amount, inquiry_date }) => {
    const clientRow = {
      id: `HP-CLI-${ulid()}`,
      business_name,
      area
    };
    const projectRow = {
      id: `HP-PRJ-${ulid()}`,
      client_id: clientRow.id,
      packages,
      quote_amount: Number(quote_amount || 0),
      inquiry_date: inquiry_date || todayStr
    };
    persistState((prev) => ({
      ...prev,
      tables: {
        ...prev.tables,
        [TABLES.HP_CLIENTS]: [clientRow, ...(prev.tables[TABLES.HP_CLIENTS] || [])],
        [TABLES.HP_PROJECTS]: [projectRow, ...(prev.tables[TABLES.HP_PROJECTS] || [])]
      }
    }));
    await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.HP_CLIENTS, row: clientRow });
    const res = await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.HP_PROJECTS, row: projectRow });
    showToast(res?.queued ? `已暫存 HY.Pingu 案件：${business_name}` : `已建立 HY.Pingu 案件：${business_name}`);
  };

  const handleUpsertHpProject = async (proj) => {
    const row = { id: proj.id || `HP-PRJ-${ulid()}`, ...proj };
    persistState((prev) => {
      const others = (prev.tables[TABLES.HP_PROJECTS] || []).filter((p) => p.id !== row.id);
      return { ...prev, tables: { ...prev.tables, [TABLES.HP_PROJECTS]: [row, ...others] } };
    });
    const res = await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.HP_PROJECTS, row });
    showToast(res?.queued ? '已暫存 HY.Pingu 進度' : 'HY.Pingu 階段已更新');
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

  const handleToggleMiniBossCondition = async (boss, condIdx) => {
    const conds = safeJson(boss.conditions_json, []);
    const nextConds = conds.map((c, i) => (i === condIdx ? { ...c, done: !c.done } : c));
    const allDone = nextConds.length > 0 && nextConds.every((c) => c.done);
    const updated = { ...boss, conditions_json: JSON.stringify(nextConds), status: allDone ? 'cleared' : 'active' };
    persistState((prev) => ({
      ...prev,
      tables: {
        ...prev.tables,
        [TABLES.SEASONS_BOSS]: (prev.tables[TABLES.SEASONS_BOSS] || []).map((b) => (b.id === boss.id ? updated : b))
      }
    }));
    await mutateRemote(ACTIONS.UPSERT_ROW, { table: TABLES.SEASONS_BOSS, row: updated });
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
              <span className="font-black text-slate-900 text-sm tracking-tight">小穎 OS v2.3.3</span>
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
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              <Settings className="w-4 h-4" />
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
        {activeTab === 'today' && (
          <TodayPage
            todayStr={todayStr}
            todayLog={todayLog}
            tables={state.tables}
            nsMetrics={nsMetrics}
            hpTodayActions={hpTodayActions}
            calendarEvents={state.calendarEvents}
            mode={configMap.mode || '衝刺'}
            onSaveDailyLog={handleSaveDailyLog}
            onQuickPlusOne={handleQuickPlusOne}
            onQuickClientActivity={handleRecordNsActivity}
            onSelectClient={(c) => setSelectedClientId(c.id)}
            onAddCalendarEvent={handleAddCalendarEvent}
          />
        )}

        {activeTab === 'business' && (
          <BusinessPage
            tables={state.tables}
            todayStr={todayStr}
            onSelectClient={(c) => setSelectedClientId(c.id)}
            onUpsertClient={handleUpsertClient}
            onCreateHpDeal={handleCreateHpDeal}
            onUpsertHpProject={handleUpsertHpProject}
            onOpenSupervisorReport={() => setReportOpen(true)}
          />
        )}

        {activeTab === 'growth' && (
          <GrowthPage
            tables={state.tables}
            todayStr={todayStr}
            onReviewMistake={handleReviewMistake}
            onLogLearningSession={handleLogLearningSession}
          />
        )}

        {activeTab === 'stats' && (
          <StatsPage
            todayStr={todayStr}
            bossMetrics={bossMetrics}
            dailyLogs={state.tables[TABLES.DAILY_LOG]}
            onRecordMoneyLog={handleRecordMoneyLog}
            onToggleMiniBossCondition={handleToggleMiniBossCondition}
            onOpenSupervisorReport={() => setReportOpen(true)}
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

      {/* 底部拇指區萬用交辦箱 + 導覽列 */}
      <UniversalInbox onSubmit={handleInboxSubmit} />
      <BottomNav activeTab={activeTab} onSelect={setActiveTab} unreadAiCount={unreadIntelCount} />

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
      />

      <ClientDrawer
        client={selectedClient}
        cases={state.tables[TABLES.NS_CASES]}
        familyMembers={state.tables[TABLES.NS_FAMILY_MEMBERS]}
        activities={state.tables[TABLES.NS_ACTIVITIES]}
        onClose={() => setSelectedClientId('')}
        onRecordActivity={handleRecordNsActivity}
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
