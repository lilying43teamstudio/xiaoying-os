import React, { useEffect, useMemo, useState } from 'react';
import { Settings, Cloud, CloudOff, Bell, RefreshCw } from 'lucide-react';
import {
  loadSettings, saveSettings, isCloudConfigured,
  loadCachedState, saveCachedState, clearCachedState,
  callGasApi, enqueueOfflineMutation, flushOfflineQueue
} from './lib/api.js';
import { createDemoState } from './lib/demoData.js';
import {
  getLogicalDate, getCurrentSlot, addDays, safeJson,
  computeNanShanMetrics, computeBossMetrics,
  NS_SALES_STEPS, NS_RECRUIT_STEPS
} from './lib/scoring.js';
import { ulid } from './lib/ulid.js';

import BottomNav from './components/BottomNav.jsx';
import UniversalInbox from './components/UniversalInbox.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import SupervisorReportModal from './components/SupervisorReportModal.jsx';
import ClientDrawer from './components/ClientDrawer.jsx';

import TodayPage from './pages/TodayPage.jsx';
import BusinessPage from './pages/BusinessPage.jsx';
import GrowthPage from './pages/GrowthPage.jsx';
import StatsPage from './pages/StatsPage.jsx';
import IntelPage from './pages/IntelPage.jsx';

export default function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [state, setState] = useState(() => loadCachedState() || createDemoState());
  const [activeTab, setActiveTab] = useState('today');
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [supervisorOpen, setSupervisorOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState(null);

  const cloudOn = isCloudConfigured(settings);
  const todayStr = getLogicalDate(new Date(), 4);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
  };

  // SWR 持久化快取（秒開體驗）
  useEffect(() => {
    saveCachedState(state);
  }, [state]);

  // 雲端同步函式（啟動時自動 bootstrap 或 delta 同步）
  const syncFromCloud = async (activeSettings = settings) => {
    if (!isCloudConfigured(activeSettings)) return;
    setSyncing(true);
    try {
      await flushOfflineQueue(activeSettings);
      const resp = await callGasApi(activeSettings, 'bootstrap', { calendar_days: 7 });
      if (resp.data) {
        setState({
          rev: resp.data.rev || resp.rev || 1,
          logical_date: resp.data.logical_date || todayStr,
          tables: resp.data.tables || {},
          calendar_events: resp.data.calendar_events || []
        });
        showToast('已與 GAS 雲端同步');
      }
    } catch (err) {
      showToast(`同步失敗（保留本機快取）：${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (cloudOn) {
      syncFromCloud(settings);
    }
  }, [settings.gasUrl, settings.apiToken]);

  const configMap = useMemo(() => {
    const map = {};
    (state.tables.system_config || []).forEach((r) => {
      if (!r.is_deleted) map[r.config_key] = r.config_value;
    });
    return map;
  }, [state.tables.system_config]);

  const nsMetrics = useMemo(() => computeNanShanMetrics(state.tables, todayStr), [state.tables, todayStr]);
  const bossMetrics = useMemo(() => computeBossMetrics(state.tables, todayStr), [state.tables, todayStr]);

  const todayLog = useMemo(
    () => (state.tables.daily_log || []).find((d) => d.date === todayStr && !d.is_deleted) || null,
    [state.tables.daily_log, todayStr]
  );

  const hpTodayActions = useMemo(
    () =>
      (state.tables.hp_activities || [])
        .filter((a) => !a.is_deleted && a.date === todayStr)
        .reduce((s, a) => s + Number(a.count || 1), 0),
    [state.tables.hp_activities, todayStr]
  );

  const unreadAiCount = useMemo(
    () => (state.tables.ai_tickets || []).filter((t) => !t.is_deleted && t.status === 'answered').length,
    [state.tables.ai_tickets]
  );

  const selectedClient = useMemo(
    () => (state.tables.ns_clients || []).find((c) => c.id === selectedClientId) || null,
    [state.tables.ns_clients, selectedClientId]
  );

  // 樂觀更新 + 背景推送 GAS（失敗則進離線佇列）
  const dispatchMutation = (action, payload, optimisticUpdater, successMsg) => {
    setState((prev) => optimisticUpdater(prev));
    if (successMsg) showToast(successMsg);

    if (!cloudOn) return;
    const mutationId = ulid();
    callGasApi(settings, action, payload, mutationId).catch(() => {
      enqueueOfflineMutation({ action, payload, mutation_id: mutationId });
      showToast('離線中，已存入待同步佇列');
    });
  };

  const handleSaveDailyLog = (patch) => {
    const cur = todayLog || {
      id: `DAY-${todayStr}`,
      date: todayStr,
      sleep_time: '',
      wake_time: '',
      sleep_minutes: 0,
      morning_energy: 0,
      routine_json: JSON.stringify([
        { id: 'r1', label: '喝水 500ml ＋ 伸展 5 分鐘', done: false },
        { id: 'r2', label: '盤點今日 9 通約訪名單', done: false },
        { id: 'r3', label: '三語 / 產險 25 分鐘專注練習', done: false }
      ]),
      key_tasks_json: '[]',
      mode: configMap.mode || '衝刺',
      day_score: 0,
      unlocked: false,
      excused: false
    };

    const merged = { ...cur, ...patch };
    const keyTasks = safeJson(merged.key_tasks_json, []);
    const routine = safeJson(merged.routine_json, []);
    const hasCheckin = Boolean(merged.wake_time && Number(merged.morning_energy) >= 1);
    const allTasksDone = keyTasks.length > 0 && keyTasks.every((t) => t.done);
    merged.unlocked = hasCheckin && allTasksDone;
    const rRatio = routine.length ? routine.filter((r) => r.done).length / routine.length : 0;
    const tRatio = keyTasks.length ? keyTasks.filter((t) => t.done).length / keyTasks.length : 0;
    merged.day_score = merged.excused ? 0 : Math.round((hasCheckin ? 25 : 0) + tRatio * 50 + rRatio * 25);

    dispatchMutation(
      'saveDailyLog',
      merged,
      (prev) => {
        const list = (prev.tables.daily_log || []).filter((d) => d.date !== todayStr);
        return { ...prev, tables: { ...prev.tables, daily_log: [merged, ...list] } };
      },
      merged.unlocked && !cur.unlocked ? '🎉 今日關鍵任務全達成！無罪娛樂已解鎖' : '已更新今日作息與任務'
    );
  };

  const handleQuickPlusOne = (kind) => {
    if (kind === 'ns_appt' || kind === 'ns_new_prospect') {
      const stepCode = kind === 'ns_appt' ? 'appt' : 'new_prospect';
      const newAct = {
        id: `NS-ACT-${ulid()}`,
        date: todayStr,
        client_id: '',
        case_id: '',
        card: 'sales',
        step_code: stepCode,
        points: 1,
        is_backfill: false,
        note: '首頁快打 +1'
      };
      dispatchMutation(
        'recordNsActivity',
        { ...newAct, auto_backfill: false },
        (prev) => ({
          ...prev,
          tables: { ...prev.tables, ns_activities: [newAct, ...(prev.tables.ns_activities || [])] }
        }),
        kind === 'ns_appt' ? '約訪 +1（+1 分）' : '新準 +1（+1 分）'
      );
    } else if (kind === 'hp_outreach') {
      const newAct = {
        id: `HP-ACT-${ulid()}`,
        date: todayStr,
        type: '觸及',
        channel: '線上',
        area: '北投',
        count: 1,
        project_code: ''
      };
      dispatchMutation(
        'upsertRow',
        { table: 'hp_activities', row: newAct },
        (prev) => ({
          ...prev,
          tables: { ...prev.tables, hp_activities: [newAct, ...(prev.tables.hp_activities || [])] }
        }),
        'HY.Pingu 對外曝光 +1'
      );
    }
  };

  const handleRecordNsActivity = (payload) => {
    const steps = payload.card === 'recruit' ? NS_RECRUIT_STEPS : NS_SALES_STEPS;
    const stepObj = steps.find((s) => s.code === payload.step_code);
    if (!stepObj) return;

    // 防假規則：同一 case_id 不可重複要保受理或核保發單
    if (payload.case_id && (payload.step_code === 'application' || payload.step_code === 'issued')) {
      const exists = (state.tables.ns_activities || []).some(
        (a) => !a.is_deleted && a.case_id === payload.case_id && a.step_code === payload.step_code
      );
      if (exists) {
        showToast(`此案件已記錄過「${stepObj.label}」，不可重複計分`);
        return;
      }
    }

    const mainAct = {
      id: `NS-ACT-${ulid()}`,
      date: todayStr,
      client_id: payload.client_id || '',
      case_id: payload.case_id || '',
      card: payload.card || 'sales',
      step_code: payload.step_code,
      points: stepObj.points,
      is_backfill: false,
      accompany_type: payload.accompany_type || '',
      note: payload.note || ''
    };

    dispatchMutation(
      'recordNsActivity',
      mainAct,
      (prev) => {
        const nextClients = (prev.tables.ns_clients || []).map((c) =>
          c.id === payload.client_id
            ? { ...c, last_contact_date: todayStr, next_contact_date: addDays(todayStr, Number(c.cadence_days) || 14) }
            : c
        );
        return {
          ...prev,
          tables: {
            ...prev.tables,
            ns_activities: [mainAct, ...(prev.tables.ns_activities || [])],
            ns_clients: nextClients
          }
        };
      },
      `已記錄 ${stepObj.label}（+${stepObj.points} 分）`
    );
  };

  const handleAddNsClient = (row) => {
    const newRow = {
      id: `NS-${ulid()}`,
      ...row,
      next_contact_date: addDays(todayStr, Number(row.cadence_days) || 14),
      dnc_flag: false
    };
    dispatchMutation(
      'upsertRow',
      { table: 'ns_clients', row: newRow },
      (prev) => ({ ...prev, tables: { ...prev.tables, ns_clients: [newRow, ...(prev.tables.ns_clients || [])] } }),
      `已建立南山客戶：${newRow.display_name}`
    );
  };

  const handleAddFamilyMember = (row) => {
    const newRow = { id: `NS-FAM-${ulid()}`, ...row };
    dispatchMutation(
      'upsertRow',
      { table: 'ns_family_members', row: newRow },
      (prev) => ({
        ...prev,
        tables: { ...prev.tables, ns_family_members: [newRow, ...(prev.tables.ns_family_members || [])] }
      }),
      '已新增家族成員'
    );
  };

  const handleAddNsCase = (row) => {
    const newRow = { id: `NS-CASE-${ulid()}`, proposal_date: todayStr, ...row };
    dispatchMutation(
      'upsertRow',
      { table: 'ns_cases', row: newRow },
      (prev) => ({ ...prev, tables: { ...prev.tables, ns_cases: [newRow, ...(prev.tables.ns_cases || [])] } }),
      '已新增保單案件'
    );
  };

  const handleAddHpClientAndProject = (form) => {
    const cliId = `HP-${ulid()}`;
    const prjId = `HP-PRJ-${ulid()}`;
    const cliRow = {
      id: cliId,
      business_name: form.business_name,
      contact_name: form.contact_name,
      channel: form.channel,
      area: form.area,
      consent_date: todayStr,
      dnc_flag: false
    };
    const prjRow = {
      id: prjId,
      client_id: cliId,
      packages: form.packages,
      quote_amount: form.quote_amount,
      inquiry_date: form.inquiry_date,
      updates_used: 0
    };
    dispatchMutation(
      'batchMutate',
      {
        operations: [
          { action: 'upsertRow', payload: { table: 'hp_clients', row: cliRow } },
          { action: 'upsertRow', payload: { table: 'hp_projects', row: prjRow } }
        ]
      },
      (prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          hp_clients: [cliRow, ...(prev.tables.hp_clients || [])],
          hp_projects: [prjRow, ...(prev.tables.hp_projects || [])]
        }
      }),
      `已建立 HY.Pingu 商案：${form.business_name}`
    );
  };

  const handleAdvanceHpStage = (prj, nextDateField) => {
    const updated = { ...prj, [nextDateField]: todayStr };
    dispatchMutation(
      'upsertRow',
      { table: 'hp_projects', row: updated },
      (prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          hp_projects: (prev.tables.hp_projects || []).map((p) => (p.id === prj.id ? updated : p))
        }
      }),
      '商案漏斗階段已推進'
    );
  };

  const handleAddLearningStat = (row) => {
    const newRow = { id: `LRN-${ulid()}`, session_id: ulid().slice(0, 8), ...row };
    dispatchMutation(
      'upsertRow',
      { table: 'learning_stats', row: newRow },
      (prev) => ({ ...prev, tables: { ...prev.tables, learning_stats: [newRow, ...(prev.tables.learning_stats || [])] } }),
      `已記錄 ${row.subject} 學習進度`
    );
  };

  const handleAddMistake = (row) => {
    const newRow = { id: `MST-${ulid()}`, ...row };
    dispatchMutation(
      'upsertRow',
      { table: 'learning_mistakes', row: newRow },
      (prev) => ({
        ...prev,
        tables: { ...prev.tables, learning_mistakes: [newRow, ...(prev.tables.learning_mistakes || [])] }
      }),
      '已加入錯題複習本'
    );
  };

  const handleRecordMoneyLog = (row) => {
    const newRow = { id: `MON-${ulid()}`, ...row };
    dispatchMutation(
      'recordMoneyLog',
      newRow,
      (prev) => ({ ...prev, tables: { ...prev.tables, money_logs: [newRow, ...(prev.tables.money_logs || [])] } }),
      row.kind === 'repayment' ? '已扣減 BOSS 血量！' : '已記錄真實入帳攻擊力！'
    );
  };

  const handleToggleMiniBossCondition = (boss, condId) => {
    const conds = safeJson(boss.conditions_json, []).map((c) => (c.id === condId ? { ...c, done: !c.done } : c));
    const allDone = conds.length > 0 && conds.every((c) => c.done);
    const updated = { ...boss, conditions_json: JSON.stringify(conds), status: allDone ? 'defeated' : 'active' };
    dispatchMutation(
      'upsertRow',
      { table: 'seasons_boss', row: updated },
      (prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          seasons_boss: (prev.tables.seasons_boss || []).map((b) => (b.id === boss.id ? updated : b))
        }
      }),
      allDone ? '🎉 恭喜擊殺階段小 BOSS！' : '已更新小 BOSS 條件進度'
    );
  };

  const handleInboxSubmit = ({ text, dispatchToAi }) => {
    const slot = getCurrentSlot();
    const inboxId = `INB-${ulid()}`;
    const ticketId = dispatchToAi ? `TKT-${ulid()}` : '';
    const newInbox = { id: inboxId, logical_date: todayStr, slot, text, status: dispatchToAi ? 'dispatched' : 'open', ticket_id: ticketId };
    const newTicket = dispatchToAi
      ? { id: ticketId, slot, direction: 'user_to_ai', target_ai: 'grok', category: 'inbox_dispatch', payload: text, status: 'pending', answer: '' }
      : null;

    dispatchMutation(
      'addInboxItem',
      { id: inboxId, text, slot, dispatch_to_ai: dispatchToAi },
      (prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          inbox_raw: [...(prev.tables.inbox_raw || []), newInbox],
          ai_tickets: newTicket ? [...(prev.tables.ai_tickets || []), newTicket] : (prev.tables.ai_tickets || [])
        }
      }),
      dispatchToAi ? '已脫敏派單至情報室 AI 白板' : '已收入萬用交辦箱'
    );
  };

  const handleAckTicket = (ticketId) => {
    dispatchMutation(
      'updateAiTicket',
      { id: ticketId, status: 'acked' },
      (prev) => ({
        ...prev,
        tables: {
          ...prev.tables,
          ai_tickets: (prev.tables.ai_tickets || []).map((t) => (t.id === ticketId ? { ...t, status: 'acked' } : t))
        }
      }),
      '已標記為已讀'
    );
  };

  const handleAddCalendarEvent = (ev) => {
    const newEv = { ...ev, event_id: `CAL-${ulid()}` };
    dispatchMutation(
      'upsertCalendarEvent',
      ev,
      (prev) => ({ ...prev, calendar_events: [...(prev.calendar_events || []), newEv] }),
      '已寫入 Google 日曆'
    );
  };

  const handleUpdateConfig = (key, value) => {
    dispatchMutation(
      'updateConfig',
      { config_key: key, config_value: value },
      (prev) => {
        const list = prev.tables.system_config || [];
        const exists = list.some((r) => r.config_key === key);
        const nextList = exists
          ? list.map((r) => (r.config_key === key ? { ...r, config_value: value } : r))
          : [...list, { id: `CFG-${ulid()}`, config_key: key, config_value: value }];
        return { ...prev, tables: { ...prev.tables, system_config: nextList } };
      },
      `已更新設定：${key} = ${value}`
    );
  };

  const handleSaveSettings = (next) => {
    saveSettings(next);
    setSettings(next);
    if (isCloudConfigured(next)) {
      syncFromCloud(next);
    } else {
      showToast('已切換回本機試用模式');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-36">
      {/* 頂部精簡狀態列 */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-black text-slate-900 text-sm tracking-tight">小穎 OS v2.2</h1>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                cloudOn ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              }`}>
                {cloudOn ? <Cloud className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
                {cloudOn ? '雲端' : '試用'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 font-mono">{todayStr}｜Season {configMap.current_season || '1'}</div>
          </div>

          <div className="flex items-center gap-1.5">
            {unreadAiCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('intel')}
                className="px-2.5 py-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
              >
                <Bell className="w-3 h-3" /> AI 回覆 {unreadAiCount} 則
              </button>
            )}
            {cloudOn && (
              <button
                type="button"
                onClick={() => syncFromCloud()}
                disabled={syncing}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                title="立即同步"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              title="系統設定"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast 提示 */}
      {toast && (
        <div className="fixed top-16 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* 主內容區 */}
      <main className="max-w-xl mx-auto px-4 pt-4">
        {activeTab === 'today' && (
          <TodayPage
            todayStr={todayStr}
            todayLog={todayLog}
            nsMetrics={nsMetrics}
            hpTodayActions={hpTodayActions}
            calendarEvents={state.calendar_events}
            mode={configMap.mode || '衝刺'}
            onSaveDailyLog={handleSaveDailyLog}
            onQuickPlusOne={handleQuickPlusOne}
            onAddCalendarEvent={handleAddCalendarEvent}
          />
        )}

        {activeTab === 'business' && (
          <BusinessPage
            todayStr={todayStr}
            nsMetrics={nsMetrics}
            nsClients={state.tables.ns_clients}
            hpClients={state.tables.hp_clients}
            hpProjects={state.tables.hp_projects}
            onSelectNsClient={(c) => setSelectedClientId(c.id)}
            onOpenSupervisorReport={() => setSupervisorOpen(true)}
            onAddNsClient={handleAddNsClient}
            onAddHpClientAndProject={handleAddHpClientAndProject}
            onAdvanceHpStage={handleAdvanceHpStage}
          />
        )}

        {activeTab === 'growth' && (
          <GrowthPage
            todayStr={todayStr}
            learningStats={state.tables.learning_stats}
            learningMistakes={state.tables.learning_mistakes}
            dailyLogs={state.tables.daily_log}
            onAddLearningStat={handleAddLearningStat}
            onAddMistake={handleAddMistake}
          />
        )}

        {activeTab === 'stats' && (
          <StatsPage
            todayStr={todayStr}
            bossMetrics={bossMetrics}
            dailyLogs={state.tables.daily_log}
            onRecordMoneyLog={handleRecordMoneyLog}
            onToggleMiniBossCondition={handleToggleMiniBossCondition}
            onOpenSupervisorReport={() => setSupervisorOpen(true)}
          />
        )}

        {activeTab === 'intel' && (
          <IntelPage
            aiTickets={state.tables.ai_tickets}
            briefs={state.tables.briefs}
            inboxRaw={state.tables.inbox_raw}
            onAckTicket={handleAckTicket}
          />
        )}
      </main>

      {/* 常駐拇指區萬用交辦箱 */}
      <UniversalInbox
        nsClients={state.tables.ns_clients}
        hpClients={state.tables.hp_clients}
        onSubmit={handleInboxSubmit}
      />

      {/* 底部五分頁導覽 */}
      <BottomNav activeTab={activeTab} onSelect={setActiveTab} unreadAiCount={unreadAiCount} />

      {/* 彈窗與抽屜 */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        configMap={configMap}
        onUpdateConfig={handleUpdateConfig}
        onSyncNow={() => syncFromCloud()}
        onResetDemo={() => {
          clearCachedState();
          setState(createDemoState());
          showToast('已重設本機試用資料');
        }}
        syncing={syncing}
      />

      <SupervisorReportModal
        open={supervisorOpen}
        onClose={() => setSupervisorOpen(false)}
        nsMetrics={nsMetrics}
        supervisorName={configMap.supervisor_name || '張育銓'}
      />

      <ClientDrawer
        client={selectedClient}
        cases={state.tables.ns_cases}
        familyMembers={state.tables.ns_family_members}
        activities={state.tables.ns_activities}
        onClose={() => setSelectedClientId(null)}
        onRecordActivity={handleRecordNsActivity}
        onAddFamilyMember={handleAddFamilyMember}
        onAddCase={handleAddNsCase}
      />
    </div>
  );
}
