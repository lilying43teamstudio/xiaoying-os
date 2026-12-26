import React, { useEffect, useState, useMemo } from 'react';
import {
  CheckCircle2, Circle, Sparkles, PhoneCall, UserPlus, Megaphone,
  Calendar as CalendarIcon, Plus, Play, Pause, RotateCcw, Sun,
  Zap, BellRing, Target, Phone
} from 'lucide-react';
import {
  CALENDAR_CATEGORIES,
  computeSleepMinutes,
  computeCompositeTier,
  addDays,
  formatNtd,
  safeJson
} from '../lib/scoring.js';

/**
 * 首頁（今日）v2.3.1：
 * 1. 狀態切換主卡（晨間打卡 → 首發任務 → 無罪娛樂解鎖）
 * 2. 防冷掉雷達（實戰加分 #2：>7 天未聯 a/b 準客戶與重點保戶 + 3 天內到期 HY.Pingu）
 * 3. 差一步就得分（實戰加分 #5：已送建議書待促約 + 已報價待追 + 卡超 3 天任務）
 * 4. 三顆快打 +1（約訪 +1 / 新準 +1 / HY.Pingu +1，MF-1 統一送 hp_action）
 * 5. 3 秒外勤快記（實戰加分 #1：快選最近互動客戶直接寫入 recordNsActivity）
 * 6. 動態 Google 行事曆（08:00–22:00）
 */
export default function TodayPage({
  todayStr,
  todayLog,
  tables,
  nsMetrics,
  hpTodayActions,
  calendarEvents,
  mode,
  onSaveDailyLog,
  onQuickPlusOne,
  onQuickClientActivity,
  onSelectClient,
  onAddCalendarEvent
}) {
  const hasCheckin = Boolean(todayLog && todayLog.wake_time && Number(todayLog.morning_energy) >= 1);
  const keyTasks = safeJson(todayLog?.key_tasks_json, []);
  const routine = safeJson(todayLog?.routine_json, []);
  const isUnlocked = Boolean(todayLog?.unlocked);

  const [sleepTime, setSleepTime] = useState(todayLog?.sleep_time || '23:30');
  const [wakeTime, setWakeTime] = useState(todayLog?.wake_time || '07:00');
  const [energy, setEnergy] = useState(Number(todayLog?.morning_energy) || 4);
  const [newTaskText, setNewTaskText] = useState('');

  const [timerSec, setTimerSec] = useState(60 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const [showCalForm, setShowCalForm] = useState(false);
  const [calTitle, setCalTitle] = useState('');
  const [calStart, setCalStart] = useState('10:00');
  const [calEnd, setCalEnd] = useState('11:00');
  const [calCat, setCalCat] = useState('meeting_class');

  // 實戰加分 #1：3 秒外勤快記選擇之客戶 ID 與防連點鎖（MF-D）
  const [quickClientId, setQuickClientId] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const handleQuickRecord = async (payload) => {
    if (quickBusy || !onQuickClientActivity) return;
    setQuickBusy(true);
    try {
      await onQuickClientActivity(payload);
    } finally {
      setQuickBusy(false);
    }
  };

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setTimerSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const nsClients = useMemo(
    () => (tables?.ns_clients || []).filter((c) => !c.is_deleted),
    [tables?.ns_clients]
  );
  const nsClientMap = useMemo(
    () => Object.fromEntries(nsClients.map((c) => [c.id, c])),
    [nsClients]
  );
  const hpClientMap = useMemo(
    () => Object.fromEntries(((tables?.hp_clients || []).filter((c) => !c.is_deleted)).map((c) => [c.id, c])),
    [tables?.hp_clients]
  );

  // 最近互動過的前 5 位南山客戶（供「3 秒外勤快記」單鍵挑選）
  const recentClients = useMemo(() => {
    const acts = (tables?.ns_activities || []).filter((a) => !a.is_deleted && a.client_id);
    const seen = new Set();
    const ordered = [];
    for (let i = acts.length - 1; i >= 0; i -= 1) {
      const cid = acts[i].client_id;
      if (!seen.has(cid) && nsClientMap[cid]) {
        seen.add(cid);
        ordered.push(nsClientMap[cid]);
      }
      if (ordered.length >= 5) break;
    }
    if (ordered.length < 5) {
      nsClients.forEach((c) => {
        if (!seen.has(c.id) && ordered.length < 5) {
          seen.add(c.id);
          ordered.push(c);
        }
      });
    }
    return ordered;
  }, [tables?.ns_activities, nsClients, nsClientMap]);

  const activeQuickClientId = quickClientId || (recentClients[0]?.id || '');

  // 實戰加分 #2：防冷掉雷達（超過 7 天未聯絡之 a/b 準客戶與 A/B 重點保戶 + 3 天內到期 HY.Pingu）
  const radarItems = useMemo(() => {
    const sevenDaysAgo = addDays(todayStr, -7);
    const threeDaysLater = addDays(todayStr, 3);

    const coldClients = nsClients
      .filter((c) => {
        if (c.dnc_flag) return false;
        const isPriority = ['a', 'b'].includes(String(c.trust_code || '')) || ['A', 'B'].includes(String(c.customer_grade || ''));
        if (!isPriority) return false;
        return !c.last_contact_date || String(c.last_contact_date) <= sevenDaysAgo;
      })
      .slice(0, 5);

    const threeDaysAgo = addDays(todayStr, -3);
    const dueHp = (tables?.hp_projects || [])
      .filter((p) => {
        if (p.is_deleted || p.delivered_date || p.lost_date) return false;
        const dueSoon = Boolean(p.due_date && String(p.due_date) <= threeDaysLater);
        const lastTouch = String(p.last_contact_date || p.updated_at || p.quote_date || p.created_at || '').slice(0, 10);
        const stalled = Boolean(lastTouch && lastTouch <= threeDaysAgo);
        return dueSoon || stalled;
      })
      .map((p) => {
        const dueSoon = Boolean(p.due_date && String(p.due_date) <= threeDaysLater);
        const lastTouch = String(p.last_contact_date || p.updated_at || p.quote_date || p.created_at || '').slice(0, 10);
        return {
          ...p,
          _radarReason: dueSoon ? `交付截止日：${p.due_date}（3 天內到期）` : `已停滯超過 3 天（最後更新 ${lastTouch}）`
        };
      })
      .slice(0, 3);

    return { coldClients, dueHp };
  }, [nsClients, tables?.hp_projects, todayStr]);

  // 實戰加分 #5：差一步就得分（專治 70% 卡關）
  const almostThere = useMemo(() => {
    const nsPendingClose = (tables?.ns_cases || [])
      .filter((cs) => !cs.is_deleted && !cs.application_date && !cs.issue_date && !cs.cancel_date && (cs.proposal_date || cs.status === '建議書中'))
      .slice(0, 4);

    const hpPendingWon = (tables?.hp_projects || [])
      .filter((p) => !p.is_deleted && p.quote_date && !p.won_date && !p.lost_date && !p.delivered_date)
      .slice(0, 4);

    const threeDaysAgo = addDays(todayStr, -3);
    const stalledTasks = [];
    const seenLabels = new Set();
    (tables?.daily_log || [])
      .filter((d) => !d.is_deleted && d.date && d.date <= threeDaysAgo)
      .slice(-10)
      .forEach((d) => {
        safeJson(d.key_tasks_json, []).forEach((t) => {
          if (t && !t.done && t.label && !seenLabels.has(t.label)) {
            seenLabels.add(t.label);
            stalledTasks.push({ date: d.date, label: t.label });
          }
        });
      });

    return { nsPendingClose, hpPendingWon, stalledTasks: stalledTasks.slice(0, 3) };
  }, [tables?.ns_cases, tables?.hp_projects, tables?.daily_log, todayStr]);

  const nudgeHint = useMemo(() => {
    const dayTargetPts = mode === '衝刺' ? 20 : 12;
    const dayPts = Number(nsMetrics?.daySalesPts || 0);
    const salesRatio = Math.min(1, dayPts / dayTargetPts);
    const doneTasks = keyTasks.filter((t) => t.done).length;
    const totalTasks = keyTasks.length;
    const pct = totalTasks > 0
      ? Math.round((salesRatio * 0.6 + (doneTasks / totalTasks) * 0.4) * 100)
      : Math.round(salesRatio * 100);
    if (pct < 70 || pct >= 100) return null;
    if (dayPts < dayTargetPts) {
      const gap = dayTargetPts - dayPts;
      return {
        pct,
        text: `今日達成率 ${pct}%！再補 ${gap} 分南山活動（約訪 +1／面談 +2／建議書 +5）就達標`
      };
    }
    const undone = totalTasks - doneTasks;
    return {
      pct,
      text: `今日達成率 ${pct}%！再勾完 ${undone} 項關鍵任務就 100% 達標`
    };
  }, [mode, nsMetrics?.daySalesPts, keyTasks]);

  const hasRadar = radarItems.coldClients.length > 0 || radarItems.dueHp.length > 0;
  const hasAlmostThere =
    Boolean(nudgeHint) ||
    almostThere.nsPendingClose.length > 0 ||
    almostThere.hpPendingWon.length > 0 ||
    almostThere.stalledTasks.length > 0;

  const handleMorningCheckin = () => {
    onSaveDailyLog({
      date: todayStr,
      sleep_time: sleepTime,
      wake_time: wakeTime,
      sleep_minutes: computeSleepMinutes(sleepTime, wakeTime),
      morning_energy: energy,
      mode
    });
  };

  const toggleKeyTask = (taskId) => {
    const next = keyTasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    onSaveDailyLog({ date: todayStr, key_tasks_json: JSON.stringify(next) });
  };

  const addKeyTask = (e) => {
    e.preventDefault();
    if (!newTaskText.trim() || keyTasks.length >= 3) return;
    const next = [...keyTasks, { id: `kt_${Date.now()}`, label: newTaskText.trim(), done: false }];
    onSaveDailyLog({ date: todayStr, key_tasks_json: JSON.stringify(next) });
    setNewTaskText('');
  };

  const toggleRoutine = (rId) => {
    const next = routine.map((r) => (r.id === rId ? { ...r, done: !r.done } : r));
    onSaveDailyLog({ date: todayStr, routine_json: JSON.stringify(next) });
  };

  const handleSaveCal = (e) => {
    e.preventDefault();
    if (!calTitle.trim()) return;
    onAddCalendarEvent({
      title: calTitle.trim(),
      date: todayStr,
      start_hhmm: calStart,
      end_hhmm: calEnd,
      start_iso: `${todayStr}T${calStart}:00+08:00`,
      end_iso: `${todayStr}T${calEnd}:00+08:00`,
      category: calCat,
      description: ''
    });
    setCalTitle('');
    setShowCalForm(false);
  };

  const todayEvents = (calendarEvents || [])
    .filter((ev) => ev.date === todayStr)
    .sort((a, b) => String(a.start_hhmm).localeCompare(String(b.start_hhmm)));

  const mm = String(Math.floor(timerSec / 60)).padStart(2, '0');
  const ss = String(timerSec % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      {/* 狀態切換主卡 */}
      {!hasCheckin ? (
        <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-3xl p-5 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sun className="w-5 h-5 text-amber-400" />
              <h2 className="font-bold text-base">晨間打卡（6 次點擊內完成）</h2>
            </div>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-sky-200">{mode}模式</span>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="bg-white/10 rounded-2xl p-3">
              <label className="text-[11px] text-slate-300 block mb-1">昨晚入睡時間</label>
              <input
                type="time"
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
                className="w-full bg-transparent text-white font-mono text-base font-bold focus:outline-none"
              />
            </div>
            <div className="bg-white/10 rounded-2xl p-3">
              <label className="text-[11px] text-slate-300 block mb-1">今早起床時間</label>
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="w-full bg-transparent text-white font-mono text-base font-bold focus:outline-none"
              />
            </div>
          </div>

          <div className="mb-4">
            <div className="text-[11px] text-slate-300 mb-1.5">今早精神狀態（1–5 分）</div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEnergy(n)}
                  className={`py-2 rounded-xl font-bold text-sm transition-all ${
                    energy === n ? 'bg-amber-400 text-slate-950 scale-105' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleMorningCheckin}
            className="w-full py-3 rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm transition-colors"
          >
            完成晨間打卡，開啟今日首發任務
          </button>
        </section>
      ) : isUnlocked ? (
        <section className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-3xl p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-300" />
              <h2 className="font-bold text-base">無罪娛樂已解鎖！</h2>
            </div>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/20">今日得分 {todayLog?.day_score || 0}</span>
          </div>
          <p className="text-xs text-emerald-100 mt-1">
            晨間打卡與今日首發關鍵任務已全部達標，安心享受 45–60 分鐘無罪娛樂。
          </p>

          <div className="mt-4 bg-black/20 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-emerald-200">娛樂倒數計時</div>
              <div className="font-mono text-3xl font-black tracking-wider">{mm}:{ss}</div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setTimerSec(45 * 60)} className="px-2.5 py-1.5 rounded-xl bg-white/15 text-xs font-semibold">45m</button>
              <button type="button" onClick={() => setTimerSec(60 * 60)} className="px-2.5 py-1.5 rounded-xl bg-white/15 text-xs font-semibold">60m</button>
              <button type="button" onClick={() => setTimerRunning((r) => !r)} className="p-2.5 rounded-xl bg-white text-emerald-800">
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button type="button" onClick={() => { setTimerRunning(false); setTimerSec(60 * 60); }} className="p-2.5 rounded-xl bg-white/15 text-white">
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-bold text-slate-900 text-base">今日首發關鍵任務（1–3 項）</h2>
              <p className="text-[11px] text-slate-500">全部完成即解鎖 45–60 分鐘無罪娛樂（不可只按 +1 解鎖）</p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
              {keyTasks.filter((t) => t.done).length}/{keyTasks.length}
            </span>
          </div>

          <div className="space-y-2">
            {keyTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => toggleKeyTask(t.id)}
                className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-left transition-all ${
                  t.done ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
                }`}
              >
                {t.done ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <Circle className="w-5 h-5 text-slate-400 shrink-0" />}
                <span className={`text-sm font-medium ${t.done ? 'line-through opacity-75' : ''}`}>{t.label}</span>
              </button>
            ))}
          </div>

          {keyTasks.length < 3 && (
            <form onSubmit={addKeyTask} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="新增首發關鍵任務（最多 3 項）…"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button type="submit" className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
                新增
              </button>
            </form>
          )}
        </section>
      )}

      {/* 實戰加分 #2：防冷掉雷達 */}
      {hasRadar && (
        <section className="bg-amber-50/90 border border-amber-200 rounded-3xl p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-amber-950 flex items-center gap-1.5">
              <BellRing className="w-4 h-4 text-amber-600" />
              防冷掉雷達（&gt;7 天未聯重點名單／3 天內到期案）
            </h3>
          </div>

          <div className="space-y-1.5">
            {radarItems.coldClients.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-2xl px-3 py-2 border border-amber-100 flex items-center justify-between gap-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onSelectClient && onSelectClient(c)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-extrabold shrink-0">
                      {computeCompositeTier(c)}
                    </span>
                    <span className="font-bold text-slate-900 truncate">{c.display_name}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    上次聯絡：{c.last_contact_date || '尚未記錄'}
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {c.phone && (
                    <a
                      href={`tel:${c.phone}`}
                      className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      title="直接撥號"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={quickBusy}
                    onClick={() =>
                      handleQuickRecord({
                        client_id: c.id,
                        card: 'sales',
                        step_code: 'appt',
                        note: '防冷掉雷達｜打完 +1'
                      })
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-bold disabled:opacity-50"
                  >
                    打完 +1
                  </button>
                </div>
              </div>
            ))}

            {radarItems.dueHp.map((p) => (
              <div
                key={p.id}
                className="bg-white rounded-2xl px-3 py-2 border border-orange-200 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-orange-900 truncate">
                    HY.Pingu｜{hpClientMap[p.client_id]?.business_name || '未命名客戶'}
                  </div>
                  <div className="text-[10px] text-orange-700">
                    {p._radarReason}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-800 text-[10px] font-bold shrink-0">
                  {p.packages || '專案'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 三顆快打 +1（MF-1：統一送 hp_action） */}
      <section className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onQuickPlusOne('ns_appt')}
          className="bg-white border border-slate-200 hover:border-indigo-400 active:scale-95 transition-all rounded-2xl p-3 text-left shadow-sm"
        >
          <div className="flex items-center justify-between text-indigo-600 mb-1.5">
            <PhoneCall className="w-4 h-4" />
            <span className="text-[11px] font-black bg-indigo-50 px-1.5 py-0.5 rounded-md">+1</span>
          </div>
          <div className="text-xs font-bold text-slate-900">約訪 +1</div>
          <div className="text-[10px] text-slate-500 mt-0.5">本週 {nsMetrics.weekSales.counts.appt || 0} 通</div>
        </button>

        <button
          type="button"
          onClick={() => onQuickPlusOne('ns_new_prospect')}
          className="bg-white border border-slate-200 hover:border-sky-400 active:scale-95 transition-all rounded-2xl p-3 text-left shadow-sm"
        >
          <div className="flex items-center justify-between text-sky-600 mb-1.5">
            <UserPlus className="w-4 h-4" />
            <span className="text-[11px] font-black bg-sky-50 px-1.5 py-0.5 rounded-md">+1</span>
          </div>
          <div className="text-xs font-bold text-slate-900">新準 +1</div>
          <div className="text-[10px] text-slate-500 mt-0.5">今日南山 {nsMetrics.daySalesPts} 分</div>
        </button>

        <button
          type="button"
          onClick={() => onQuickPlusOne('hp_action')}
          className="bg-white border border-slate-200 hover:border-orange-400 active:scale-95 transition-all rounded-2xl p-3 text-left shadow-sm"
        >
          <div className="flex items-center justify-between text-orange-600 mb-1.5">
            <Megaphone className="w-4 h-4" />
            <span className="text-[11px] font-black bg-orange-50 px-1.5 py-0.5 rounded-md">+1</span>
          </div>
          <div className="text-xs font-bold text-slate-900">HY.Pingu +1</div>
          <div className="text-[10px] text-slate-500 mt-0.5">今日對外 {hpTodayActions} 次</div>
        </button>
      </section>

      {/* 實戰加分 #1：3 秒外勤快記 */}
      {recentClients.length > 0 && onQuickClientActivity && (
        <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-indigo-600" />
              3 秒外勤快記（選客戶 → 一鍵入百分卡）
            </h3>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {recentClients.map((c) => {
              const selected = activeQuickClientId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setQuickClientId(c.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition-colors ${
                    selected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {c.display_name} ({computeCompositeTier(c)})
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { code: 'appt', label: '通話約訪', pts: '+1' },
              { code: 'meeting', label: '外勤面談', pts: '+2' },
              { code: 'new_prospect', label: '陌生接觸', pts: '+1' }
            ].map((act) => (
              <button
                key={act.code}
                type="button"
                disabled={quickBusy}
                onClick={() =>
                  handleQuickRecord({
                    client_id: activeQuickClientId,
                    card: 'sales',
                    step_code: act.code,
                    note: `3秒外勤快記｜${act.label}`
                  })
                }
                className="py-2 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-900 text-xs font-bold transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <span>{act.label}</span>
                <span className="text-[10px] opacity-75">{act.pts}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 實戰加分 #5：差一步就得分（專治 70% 卡關） */}
      {hasAlmostThere && (
        <section className="bg-white border border-indigo-200 rounded-3xl p-4 shadow-sm space-y-2.5">
          <h3 className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
            <Target className="w-4 h-4 text-indigo-600" />
            差一步就得分（臨門一腳清單）
          </h3>
          <div className="space-y-1.5 text-xs">
            {nudgeHint && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-bold flex items-center justify-between gap-2">
                <span>🎯 {nudgeHint.text}</span>
                <span className="px-2 py-0.5 rounded-md bg-amber-200/80 text-amber-900 text-[10px] font-black shrink-0">
                  {nudgeHint.pct}%
                </span>
              </div>
            )}
            {almostThere.nsPendingClose.map((cs) => {
              const cli = nsClientMap[cs.client_id];
              return (
                <div
                  key={cs.id}
                  onClick={() => cli && onSelectClient && onSelectClient(cli)}
                  className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-indigo-900">南山待促約｜{cli?.display_name || '客戶'}</span>
                    <div className="text-[10px] text-slate-500">{cs.product_line}・建議書 {cs.proposal_date || '已送出'}</div>
                  </div>
                  <span className="font-bold text-emerald-700 shrink-0">{formatNtd(cs.weighted_premium)}</span>
                </div>
              );
            })}
            {almostThere.hpPendingWon.map((p) => (
              <div key={p.id} className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-100 flex items-center justify-between">
                <div>
                  <span className="font-bold text-orange-900">HY.Pingu 待追訂金｜{hpClientMap[p.client_id]?.business_name || '店家'}</span>
                  <div className="text-[10px] text-slate-500">{p.packages || '方案'}・報價日 {p.quote_date}</div>
                </div>
                <span className="font-bold text-orange-700 shrink-0">{formatNtd(p.quote_amount)}</span>
              </div>
            ))}
            {almostThere.stalledTasks.map((st, idx) => (
              <div key={`${st.date}_${idx}`} className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 flex items-center justify-between">
                <span className="font-semibold text-rose-900 truncate">卡 &gt;3 天任務：{st.label}</span>
                <span className="text-[10px] text-rose-600 shrink-0 ml-2">{st.date}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 今日日常 Routine 精簡清單 */}
      {routine.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm">
          <div className="text-xs font-bold text-slate-500 mb-2">基礎作息清單</div>
          <div className="space-y-1.5">
            {routine.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => toggleRoutine(r.id)}
                className="w-full flex items-center gap-2.5 text-left py-1 text-xs text-slate-700"
              >
                {r.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Circle className="w-4 h-4 text-slate-300 shrink-0" />}
                <span className={r.done ? 'line-through text-slate-400' : ''}>{r.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 動態行事曆（08:00–22:00 結構＋9 類顏色） */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <CalendarIcon className="w-4 h-4 text-slate-700" />
            <h3 className="font-bold text-sm text-slate-900">今日動態行事曆（08:00–22:00）</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowCalForm((v) => !v)}
            className="text-xs font-semibold text-indigo-600 flex items-center gap-0.5"
          >
            <Plus className="w-3.5 h-3.5" /> 新增行程
          </button>
        </div>

        {showCalForm && (
          <form onSubmit={handleSaveCal} className="mb-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <input
              type="text"
              value={calTitle}
              onChange={(e) => setCalTitle(e.target.value)}
              placeholder="行程名稱（如：南山面談、HY.Pingu 提案）"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input type="time" value={calStart} onChange={(e) => setCalStart(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white" />
              <input type="time" value={calEnd} onChange={(e) => setCalEnd(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white" />
              <select value={calCat} onChange={(e) => setCalCat(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white">
                {Object.entries(CALENDAR_CATEGORIES).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
              寫入 Google 日曆
            </button>
          </form>
        )}

        {todayEvents.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-4">今日尚無排定行程，點擊右上角即可寫入日曆。</div>
        ) : (
          <div className="space-y-2">
            {todayEvents.map((ev) => {
              const cat = CALENDAR_CATEGORIES[ev.category] || CALENDAR_CATEGORIES.meeting_class;
              return (
                <div key={ev.event_id || ev.id} className="flex items-start gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="font-mono text-[11px] font-bold text-slate-600 pt-0.5 w-12 shrink-0">
                    {ev.start_hhmm}
                  </div>
                  <div className="w-1 self-stretch rounded-full shrink-0" style={{ backgroundColor: cat.hex }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{ev.title}</div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${cat.badge}`}>{cat.label}</span>
                      <span className="text-[10px] text-slate-400">{ev.start_hhmm}–{ev.end_hhmm}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
