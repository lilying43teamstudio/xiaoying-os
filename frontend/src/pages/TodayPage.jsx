import React, { useEffect, useState } from 'react';
import {
  CheckCircle2, Circle, Sparkles, PhoneCall, UserPlus, Megaphone,
  Calendar as CalendarIcon, Plus, Play, Pause, RotateCcw, Sun
} from 'lucide-react';
import { CALENDAR_CATEGORIES, computeSleepMinutes, safeJson } from '../lib/scoring.js';

/**
 * 首頁（今日）：
 * 1. 狀態切換主卡：未打卡（6 次點擊內完成晨間打卡）→ 打卡後（今日 1–3 項首發任務）→ 達標（無罪娛樂解鎖＋倒數）
 * 2. 三顆快打 +1（約訪 +1 / 新準 +1 / HY.Pingu 對外 +1）；面談以上引導至業務頁客戶抽屜
 * 3. 動態 Google 行事曆（08:00–22:00 結構＋9 類顏色，含石墨灰開會上課）
 */
export default function TodayPage({
  todayStr,
  todayLog,
  nsMetrics,
  hpTodayActions,
  calendarEvents,
  mode,
  onSaveDailyLog,
  onQuickPlusOne,
  onAddCalendarEvent
}) {
  const hasCheckin = Boolean(todayLog && todayLog.wake_time && Number(todayLog.morning_energy) >= 1);
  const keyTasks = safeJson(todayLog?.key_tasks_json, []);
  const routine = safeJson(todayLog?.routine_json, []);
  const isUnlocked = Boolean(todayLog?.unlocked);

  // 晨間打卡快速表單（6 次點擊內完成）
  const [sleepTime, setSleepTime] = useState(todayLog?.sleep_time || '23:30');
  const [wakeTime, setWakeTime] = useState(todayLog?.wake_time || '07:00');
  const [energy, setEnergy] = useState(Number(todayLog?.morning_energy) || 4);

  // 新增首發任務
  const [newTaskText, setNewTaskText] = useState('');

  // 無罪娛樂 45–60 分鐘倒數計時器
  const [timerSec, setTimerSec] = useState(60 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // 行事曆快速新增
  const [showCalForm, setShowCalForm] = useState(false);
  const [calTitle, setCalTitle] = useState('');
  const [calStart, setCalStart] = useState('10:00');
  const [calEnd, setCalEnd] = useState('11:00');
  const [calCat, setCalCat] = useState('meeting_class');

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setTimerSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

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
              <button
                type="button"
                onClick={() => setTimerSec(45 * 60)}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 text-xs font-semibold"
              >
                45m
              </button>
              <button
                type="button"
                onClick={() => setTimerSec(60 * 60)}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 text-xs font-semibold"
              >
                60m
              </button>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="p-2.5 rounded-xl bg-white text-emerald-800"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => { setTimerRunning(false); setTimerSec(60 * 60); }}
                className="p-2.5 rounded-xl bg-white/15 text-white"
              >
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

      {/* 三顆快打 +1（面談以上走客戶抽屜） */}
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
          onClick={() => onQuickPlusOne('hp_outreach')}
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
                <div key={ev.event_id} className="flex items-start gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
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
