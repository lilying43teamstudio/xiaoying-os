import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CheckSquare, Square, Plus, Coffee, Flame, Palmtree, X } from 'lucide-react';
import XYRules from '../lib/rules.js';
import { eventDates, eventTimeLabel } from '../lib/calendarSpan.js';
import DailyWidgets from '../components/DailyWidgets.jsx';

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const BAR_STYLES = [
  { key: 'shift', cls: 'bg-slate-400', label: '班表' },
  { key: 'ns', cls: 'bg-sky-500', label: '南山' },
  { key: 'hp', cls: 'bg-orange-500', label: 'HY.Pingu' },
  { key: 'learning', cls: 'bg-amber-400', label: '學習' }
];
const TASK_LINES = [
  { code: 'ns', label: '南山' },
  { code: 'hp', label: 'HY.Pingu' },
  { code: 'recruit', label: '增員' },
  { code: 'learning', label: '學習' },
  { code: 'life', label: '生活' }
];
const MODES = [
  { code: 'sprint', label: '衝刺' },
  { code: 'normal', label: '平常' },
  { code: 'low_battery', label: '低電量' },
  { code: 'holiday', label: '假期' }
];

function monthCells(anchor) {
  const first = `${anchor.slice(0, 7)}-01`;
  const w = new Date(`${first}T12:00:00Z`).getUTCDay();
  const start = XYRules.addDays(first, w === 0 ? -6 : 1 - w);
  return Array.from({ length: 42 }, (_, i) => XYRules.addDays(start, i));
}

function shiftMonth(dateStr, n) {
  let y = Number(dateStr.slice(0, 4));
  let m = Number(dateStr.slice(5, 7)) + n;
  while (m > 12) { m -= 12; y += 1; }
  while (m < 1) { m += 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

/**
 * 月曆主頁（v2.4）：TimeTree 風白底、4 色細橫條、今日達標進度＋純休息時段膠囊、點日期展開 AI 任務卡一鍵打勾。
 * 不放任何話術或教學。
 */
export default function CalendarPage({
  todayStr,
  tables,
  calendarEvents,
  scoreboard,
  rewards,
  onToggleTask,
  onUpsertTask,
  onSetDayMode,
  onCancelEvent,
  dailyWidgets,
  isDemo = false,
  onClaimReward
}) {
  const [anchor, setAnchor] = useState(`${todayStr.slice(0, 7)}-01`);
  const [selected, setSelected] = useState(todayStr);
  const [newTitle, setNewTitle] = useState('');
  const [newLine, setNewLine] = useState('ns');
  const [rangeEnd, setRangeEnd] = useState('');
  const [rangeLabel, setRangeLabel] = useState('');

  const cells = useMemo(() => monthCells(anchor), [anchor]);
  const ctx = useMemo(() => XYRules.buildContext(tables), [tables]);

  const marks = useMemo(() => {
    // m[日期][色條] = { left, right }：left／right 表示跨日行程往前一天／後一天貫穿
    const m = {};
    const add = (date, key, left = false, right = false) => {
      if (!date) return;
      const d = String(date).slice(0, 10);
      if (!m[d]) m[d] = {};
      const cur = m[d][key] || { left: false, right: false };
      m[d][key] = { left: cur.left || left, right: cur.right || right };
    };
    (calendarEvents || []).forEach((ev) => {
      const cat = String(ev.category || '');
      const key = cat.startsWith('ns_') ? 'ns' : cat === 'hp_client' ? 'hp' : cat === 'growth_study' ? 'learning' : 'shift';
      const dates = eventDates(ev);
      dates.forEach((d, i) => add(d, key, i > 0, i < dates.length - 1));
    });
    (tables.ns_activities || []).forEach((a) => { if (!a.is_deleted) add(a.date, 'ns'); });
    (tables.hp_activities || []).forEach((a) => { if (!a.is_deleted) add(a.date, 'hp'); });
    (tables.learning_stats || []).forEach((a) => { if (!a.is_deleted) add(a.date, 'learning'); });
    (tables.ai_tasks || []).forEach((t) => {
      if (t.is_deleted || t.status === 'cancelled') return;
      const key = t.line === 'recruit' ? 'ns' : t.line === 'shift' ? 'shift' : t.line;
      if (['ns', 'hp', 'learning', 'shift'].includes(key)) add(t.date, key);
    });
    return m;
  }, [calendarEvents, tables]);

  const dayTasks = useMemo(
    () => (tables.ai_tasks || []).filter((t) => !t.is_deleted && String(t.date) === selected && t.status !== 'cancelled'),
    [tables.ai_tasks, selected]
  );
  const dayEvents = useMemo(
    () => (calendarEvents || [])
      .filter((ev) => eventDates(ev).includes(selected))
      .sort((a, b) => String(a.start_iso).localeCompare(String(b.start_iso))),
    [calendarEvents, selected]
  );
  // 取消行程二次確認：點一下變「確認取消？」，4 秒沒按就自動恢復，避免手機誤觸
  const evKey = (ev) => `${ev.event_id}|${ev.start_iso}`;
  const [confirmEv, setConfirmEv] = useState('');
  useEffect(() => {
    if (!confirmEv) return undefined;
    const t = setTimeout(() => setConfirmEv(''), 4000);
    return () => clearTimeout(t);
  }, [confirmEv]);
  const selectedMode = XYRules.dayModeOf(ctx, selected);

  const t = scoreboard.targets;
  const nsDay = scoreboard.lines.ns.day;
  const hpDay = scoreboard.lines.hp.day;
  const restClaimable = rewards.claimable.find((c) => c.trigger_rule === `daily:${todayStr}`);

  const addTask = (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onUpsertTask({ date: selected, title, line: newLine, status: 'open' });
    setNewTitle('');
  };

  const markRange = (e) => {
    e.preventDefault();
    if (!rangeEnd || rangeEnd < selected) return;
    onSetDayMode({ start: selected, end: rangeEnd, day_mode: 'holiday', label: rangeLabel.trim() || '假期' });
    setRangeEnd('');
    setRangeLabel('');
  };

  return (
    <div className="space-y-3">
      {/* 頂部膠囊：今日達標進度＋純休息時段 */}
      {/* v2.4.5 每日小卡：八字鵝提醒＋7–8 天氣象 */}
      <DailyWidgets fortune={dailyWidgets?.fortune || null} weather={dailyWidgets?.weather || null} todayStr={todayStr} isDemo={isDemo} />

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-3 space-y-2" aria-label="今日達標進度">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Flame className={`w-4 h-4 ${rewards.today.flame ? 'text-orange-500' : 'text-slate-300'}`} />
            連勝 {rewards.streak} 天
            {t.holiday && <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px]">假期・目標 0–5 分</span>}
          </div>
          <div className="text-[11px] text-slate-500">{XYRules.MODE_LABELS[t.day_mode] || ''}模式</div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-2xl bg-sky-50 px-3 py-2">
            <div className="text-sky-800 font-bold">南山推銷</div>
            <div className="text-sm font-black text-slate-900">{nsDay} <span className="text-[10px] font-normal text-slate-500">/ {t.ns.daily}</span></div>
          </div>
          <div className="rounded-2xl bg-orange-50 px-3 py-2">
            <div className="text-orange-800 font-bold">HY.Pingu 行銷</div>
            <div className="text-sm font-black text-slate-900">{hpDay} <span className="text-[10px] font-normal text-slate-500">/ {t.hp.daily}</span></div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-full bg-slate-900 text-white px-3 py-1.5 text-[11px]">
          <span className="flex items-center gap-1.5"><Coffee className="w-3.5 h-3.5" />純休息時段</span>
          {rewards.rest.claimed ? (
            <span className="font-bold text-emerald-300">已啟用・{rewards.rest.settle_time} 結算</span>
          ) : restClaimable ? (
            <button type="button" onClick={() => onClaimReward({ op: 'claim', trigger_rule: restClaimable.trigger_rule })} className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-bold">
              領取 {rewards.rest.available} 分鐘
            </button>
          ) : (
            <span className="text-slate-300">未解鎖（任一主力線達日標，且 AI 任務 ≥ 80%）</span>
          )}
        </div>
      </div>

      {/* 月曆 */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-3">
        <div className="flex items-center justify-between mb-2">
          <button type="button" aria-label="上個月" onClick={() => setAnchor((a) => shiftMonth(a, -1))} className="p-1.5 rounded-full hover:bg-slate-100"><ChevronLeft className="w-4 h-4" /></button>
          <div className="text-sm font-black text-slate-900">{anchor.slice(0, 4)} 年 {Number(anchor.slice(5, 7))} 月</div>
          <button type="button" aria-label="下個月" onClick={() => setAnchor((a) => shiftMonth(a, 1))} className="p-1.5 rounded-full hover:bg-slate-100"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px] text-slate-400 mb-1">
          {WEEK_LABELS.map((w) => <div key={w}>{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-px bg-slate-100 rounded-xl overflow-hidden">
          {cells.map((d) => {
            const inMonth = d.slice(0, 7) === anchor.slice(0, 7);
            const hol = XYRules.isHoliday(ctx, d);
            const mk = marks[d] || {};
            return (
              <button
                key={d}
                type="button"
                aria-label={`日期 ${d}`}
                onClick={() => setSelected(d)}
                className={`bg-white min-h-[54px] px-1 pt-1 pb-1 text-left flex flex-col ${selected === d ? 'ring-2 ring-inset ring-slate-900' : ''}`}
              >
                <span className={`text-[11px] font-bold ${d === todayStr ? 'bg-slate-900 text-white rounded-full w-5 h-5 flex items-center justify-center' : inMonth ? 'text-slate-800' : 'text-slate-300'}`}>
                  {Number(d.slice(8, 10))}
                </span>
                {hol && <span className="text-[9px] text-emerald-600 font-bold leading-tight">假</span>}
                <span className="mt-auto space-y-0.5 w-full">
                  {BAR_STYLES.filter((b) => mk[b.key]).map((b) => {
                    const { left, right } = mk[b.key];
                    const span = left && right ? 'middle' : left ? 'end' : right ? 'start' : 'single';
                    // 跨日貫穿：往左延伸蓋過格子內距＋1px 格線、往右延伸到格子邊緣，相鄰兩格的色條接成一條
                    const style = { marginLeft: left ? '-5px' : 0, marginRight: right ? '-4px' : 0 };
                    const round = left && right ? 'rounded-none' : left ? 'rounded-r-full' : right ? 'rounded-l-full' : 'rounded-full';
                    return <span key={b.key} data-bar={b.key} data-span={span} style={style} className={`block h-1 ${round} ${b.cls}`} />;
                  })}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex gap-3 mt-2 text-[10px] text-slate-500">
          {BAR_STYLES.map((b) => (
            <span key={b.key} className="flex items-center gap-1"><span className={`w-3 h-1 rounded-full ${b.cls}`} />{b.label}</span>
          ))}
        </div>
      </div>

      {/* 選取日期：AI 任務卡、模式、假期 */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-3 space-y-3" aria-label="當日任務">
        <div className="flex items-center justify-between">
          <div className="text-xs font-black text-slate-900">{selected}</div>
          <div className="flex gap-1">
            {MODES.map((m) => (
              <button
                key={m.code}
                type="button"
                aria-label={`設為${m.label}-${selected}`}
                onClick={() => onSetDayMode({ date: selected, day_mode: selectedMode === m.code ? 'clear' : m.code })}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${selectedMode === m.code ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          {dayTasks.length === 0 && <div className="text-[11px] text-slate-400">這天還沒有任務卡（Grok 排好會自動出現）</div>}
          {dayTasks.map((task) => {
            const done = task.status === 'done';
            return (
              <button
                key={task.id}
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={task.title}
                onClick={() => onToggleTask(task)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-50 text-left"
              >
                {done ? <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                <span className={`text-xs flex-1 ${done ? 'line-through text-slate-400' : 'text-slate-800'}`}>{task.title}</span>
                {task.start_iso && <span className="text-[10px] text-slate-400">{String(task.start_iso).slice(11, 16)}</span>}
                {Number(task.target_count) > 0 && <span className="text-[10px] text-slate-500">{task.done_count || 0}/{task.target_count}</span>}
              </button>
            );
          })}
        </div>

        <form onSubmit={addTask} className="flex gap-1.5">
          <select aria-label="任務類別" value={newLine} onChange={(e) => setNewLine(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 text-[11px] bg-white">
            {TASK_LINES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={40} placeholder="新增任務（40 字內）" aria-label="新增任務" className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 text-xs" />
          <button type="submit" aria-label="加入任務" className="px-2.5 rounded-xl bg-slate-900 text-white"><Plus className="w-4 h-4" /></button>
        </form>

        {dayEvents.length > 0 && (
          <div className="space-y-1">
            {dayEvents.map((ev) => {
              const k = evKey(ev);
              const confirming = confirmEv === k;
              return (
                <div key={k} className="text-[11px] text-slate-600 flex items-center gap-2 min-h-[28px]" data-event-row={k}>
                  {(() => {
                    const multi = eventDates(ev).length > 1;
                    return (
                      <>
                        <span className={`text-slate-400 shrink-0 ${multi ? '' : 'w-10'}`} data-testid="event-time">{eventTimeLabel(ev)}</span>
                        <span className="truncate flex-1 min-w-0">
                          {multi && <span className="mr-1 px-1 py-0.5 rounded bg-slate-100 text-[10px] text-slate-500 font-bold">跨日</span>}
                          {ev.title}
                          {ev.recurring ? <span className="ml-1 text-[10px] text-slate-400">（重複）</span> : null}
                        </span>
                      </>
                    );
                  })()}
                  {onCancelEvent && (confirming ? (
                    <span className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`確認取消行程-${ev.start_hhmm}-${ev.title}`}
                        onClick={() => { setConfirmEv(''); onCancelEvent(ev); }}
                        className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold"
                      >
                        {ev.recurring ? '確認取消（只取消這一天）？' : '確認取消？'}
                      </button>
                      <button type="button" aria-label={`不取消-${ev.start_hhmm}-${ev.title}`} onClick={() => setConfirmEv('')} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600">不要</button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`取消行程-${ev.start_hhmm}-${ev.title}`}
                      onClick={() => setConfirmEv(k)}
                      className="px-2 py-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center gap-0.5 shrink-0"
                    >
                      <X className="w-3 h-3" />取消
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={markRange} className="flex items-center gap-1.5 text-[11px] bg-emerald-50 rounded-2xl p-2">
          <Palmtree className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="shrink-0">假期區間 {selected} 到</span>
          <input type="date" aria-label="假期結束日" value={rangeEnd} min={selected} onChange={(e) => setRangeEnd(e.target.value)} className="px-1.5 py-1 rounded-lg border border-emerald-200 bg-white" />
          <input value={rangeLabel} onChange={(e) => setRangeLabel(e.target.value)} maxLength={20} placeholder="例：過年返鄉" aria-label="假期名稱" className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-emerald-200 bg-white" />
          <button type="submit" className="px-2 py-1 rounded-lg bg-emerald-600 text-white font-bold shrink-0">標記</button>
        </form>
      </div>
    </div>
  );
}
