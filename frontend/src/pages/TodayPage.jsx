import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Clock, LayoutGrid, Plus, CalendarClock, Settings2, X, Pencil, Trash2, ArrowDownToLine, StickyNote, Repeat, Sparkles } from 'lucide-react';
import XYRules from '../lib/rules.js';

/**
 * v2.4.7 每日任務表（Daily Task Board）
 * - 一鍵切換「照時段／照分類」（記在 localStorage）＋ 全部／未完成／已完成 篩選＋進度條
 * - 三種來源：固定習慣（habit）、教練派發（coach，顯示派發者）、臨時待辦（manual）
 * - 打勾樂觀更新；單次任務可「順延到明天」；前 3 天未完成的單次任務可一鍵帶入今日
 * - 純生活管理：不碰分數、XP、獎勵、模式
 */
export const VIEW_KEY = 'xy_os_task_view_v247';
const SLOTS = XYRules.DAILY_TASK_SLOTS;
const CATS = XYRules.DAILY_TASK_CATEGORIES;
const slotLabel = (k) => (SLOTS.find((s) => s.key === k) || {}).label || '隨時';
const catLabel = (k) => (CATS.find((s) => s.key === k) || {}).label || '個人待辦';
const CAT_STYLE = {
  nanshan: 'bg-blue-50 text-blue-700',
  hypingu: 'bg-orange-50 text-orange-700',
  languages: 'bg-amber-50 text-amber-700',
  life: 'bg-emerald-50 text-emerald-700',
  personal: 'bg-slate-100 text-slate-600'
};
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const md = (d) => `${Number(String(d).slice(5, 7))}/${Number(String(d).slice(8, 10))}`;
const wk = (d) => WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()] || '';

export function readViewPref() {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === 'category' ? 'category' : 'time_slot';
  } catch {
    return 'time_slot';
  }
}

/** 依目前時間預設新增任務的時段（台北時間） */
export function defaultSlotNow(date = new Date()) {
  const h = new Date(date.getTime() + 8 * 3600e3).getUTCHours();
  if (h >= 4 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  if (h >= 18 && h < 22) return 'evening';
  return 'bedtime';
}

function SourceBadge({ task }) {
  if (task.source === 'habit') return <span className="px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700 text-[10px] font-bold flex items-center gap-0.5"><Repeat className="w-2.5 h-2.5" />固定習慣</span>;
  if (task.source === 'coach') return <span className="px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[10px] font-bold">{task.assigned_by || '教練'}派發</span>;
  return <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">臨時</span>;
}

function SegBtn({ active, onClick, children, label }) {
  return (
    <button type="button" aria-pressed={active} aria-label={label} onClick={onClick} className={`flex-1 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors ${active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500'}`}>
      {children}
    </button>
  );
}

export default function TodayPage({ todayStr, api, isDemo = false, showToast }) {
  const [date, setDate] = useState(todayStr);
  const [view, setView] = useState(readViewPref);
  const [filter, setFilter] = useState('all');
  const [tasks, setTasks] = useState([]);
  const [cands, setCands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [slot, setSlot] = useState(defaultSlotNow);
  const [cat, setCat] = useState('personal');
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState('');
  const [habitsOpen, setHabitsOpen] = useState(false);
  const busy = useRef(new Set());
  const toast = (m) => (showToast ? showToast(m) : undefined);
  const isToday = date === todayStr;

  const load = useCallback(async (d) => {
    setError('');
    try {
      const res = await api.get(d);
      setTasks(res.tasks || []);
      setCands(res.carryover_candidates || []);
    } catch (e) {
      setError(e?.message || '讀取失敗');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { setLoading(true); load(date); }, [date, load]);

  const switchView = (v) => {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* 無痕模式 */ }
  };

  const progress = useMemo(() => XYRules.dailyTaskProgress(tasks), [tasks]);
  const visible = useMemo(() => tasks.filter((t) => (filter === 'all' ? true : filter === 'done' ? t.status === 'done' : t.status !== 'done')), [tasks, filter]);
  const groups = useMemo(() => XYRules.groupDailyTasks(visible, view).filter((g) => g.items.length), [visible, view]);
  const allGroups = useMemo(() => XYRules.groupDailyTasks(tasks, view), [tasks, view]);

  const replace = (task) => setTasks((prev) => prev.map((t) => (t.task_id === task.task_id ? { ...t, ...task } : t)));

  // 寫入：失敗（非離線）就還原
  const write = async (fn, rollback, okMsg) => {
    try {
      const res = await fn();
      if (res && res.queued) toast('已暫存於本機，恢復連線自動同步');
      else if (okMsg) toast(okMsg);
      return res;
    } catch (e) {
      rollback();
      toast(`${e?.message || '寫入失敗'}（已還原）`);
      return null;
    }
  };

  const toggle = async (t) => {
    if (busy.current.has(t.task_id)) return;
    busy.current.add(t.task_id);
    const done = t.status !== 'done';
    const prev = { ...t };
    replace({ task_id: t.task_id, status: done ? 'done' : 'pending', completed_at: done ? new Date().toISOString() : '' });
    const res = await write(() => api.toggle(t.task_id, done), () => replace(prev));
    if (res?.data?.task) replace(res.data.task);
    busy.current.delete(t.task_id);
  };

  const addTask = async (e) => {
    if (e) e.preventDefault();
    const tt = title.trim();
    if (!tt) { toast('先輸入任務名稱'); return; }
    const local = { task_id: api.newTaskId(), task_date: date, title: tt, time_slot: slot, category: cat, source: 'manual', assigned_by: '', status: 'pending', note: note.trim(), template_id: '', carry_over_count: 0, created_at: new Date().toISOString(), completed_at: '' };
    setTasks((prev) => [...prev, local]);
    setTitle(''); setNote(''); setShowNote(false);
    const res = await write(() => api.add({ task_id: local.task_id, task_date: date, title: tt, time_slot: slot, category: cat, note: local.note }), () => setTasks((prev) => prev.filter((x) => x.task_id !== local.task_id)), `已新增「${tt}」`);
    if (res?.data?.task) replace(res.data.task);
  };

  const carry = async (t) => {
    const prevList = tasks;
    setTasks((prev) => prev.filter((x) => x.task_id !== t.task_id));
    const to = XYRules.addDays(date > todayStr ? date : todayStr, 1);
    await write(() => api.carry(t.task_id), () => setTasks(prevList), `已順延到明天（${md(to)}）`);
  };

  const pullAll = async () => {
    if (!cands.length) return;
    const moving = cands.map((c) => ({ ...c, task_date: todayStr, carry_over_count: (Number(c.carry_over_count) || 0) + 1 }));
    const prevT = tasks; const prevC = cands;
    setTasks((prev) => [...prev, ...moving]);
    setCands([]);
    await write(() => api.pull(moving.map((m) => m.task_id)), () => { setTasks(prevT); setCands(prevC); }, `已帶入 ${moving.length} 項到今天`);
  };

  const saveEdit = async () => {
    if (!editing) return;
    const tt = editing.title.trim();
    if (!tt) { toast('任務名稱不可空白'); return; }
    const prev = tasks.find((x) => x.task_id === editing.task_id);
    const patch = { title: tt, time_slot: editing.time_slot, category: editing.category, note: editing.note.trim() };
    replace({ task_id: editing.task_id, ...patch });
    setEditing(null);
    await write(() => api.update(editing.task_id, patch), () => prev && replace(prev), '已更新');
  };

  const remove = async (t) => {
    setConfirmDel('');
    const prevList = tasks;
    setTasks((prev) => prev.filter((x) => x.task_id !== t.task_id));
    await write(() => api.remove(t.task_id), () => setTasks(prevList), t.source === 'habit' ? '今天先略過這個習慣（明天照常出現）' : '已刪除');
  };

  const goDay = (n) => { setDate((d) => XYRules.addDays(d, n)); setEditing(null); };

  return (
    <div className="space-y-3" aria-label="每日任務表">
      {/* 頂部：日期、視角切換、篩選、進度 */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="前一天任務" onClick={() => goDay(-1)} className="p-1.5 rounded-full bg-slate-100"><ChevronLeft className="w-4 h-4" /></button>
            <div className="px-1 text-center min-w-[88px]">
              <div className="text-sm font-black text-slate-900">{isToday ? '今日任務' : `${md(date)} 任務`}{isDemo && <span className="ml-1 px-1 rounded bg-amber-100 text-amber-800 text-[9px] font-bold align-middle">範例</span>}</div>
              <div className="text-[10px] text-slate-400">{md(date)}（{wk(date)}）{!isToday && <button type="button" onClick={() => setDate(todayStr)} className="ml-1 text-sky-600 font-bold">回今天</button>}</div>
            </div>
            <button type="button" aria-label="後一天任務" onClick={() => goDay(1)} className="p-1.5 rounded-full bg-slate-100"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <button type="button" onClick={() => setHabitsOpen(true)} className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center gap-1"><Settings2 className="w-3.5 h-3.5" />管理固定習慣</button>
        </div>
        <div className="flex gap-1 p-1 rounded-2xl bg-slate-100" role="group" aria-label="任務視角">
          <SegBtn active={view === 'time_slot'} onClick={() => switchView('time_slot')} label="照時段"><Clock className="w-3.5 h-3.5" />照時段</SegBtn>
          <SegBtn active={view === 'category'} onClick={() => switchView('category')} label="照分類"><LayoutGrid className="w-3.5 h-3.5" />照分類</SegBtn>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1" role="group" aria-label="任務篩選">
            {[['all', '全部'], ['pending', '未完成'], ['done', '已完成']].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${filter === k ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-500 border-slate-200'}`}>{l}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-bold text-slate-700" data-testid="task-progress">已完成 {progress.done} / {progress.total} 項 · {progress.pct}%</span>
            {progress.total > 0 && progress.done === progress.total && <span className="text-emerald-600 font-bold flex items-center gap-0.5"><Sparkles className="w-3 h-3" />全部完成</span>}
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.pct} aria-label="今日完成進度">
            <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${progress.pct}%` }} />
          </div>
        </div>
      </section>

      {/* 前日未完成提示 */}
      {isToday && cands.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2 flex items-center gap-2" role="status" aria-label="前日未完成提示">
          <CalendarClock className="w-4 h-4 text-amber-700 shrink-0" />
          <div className="flex-1 text-[11px] text-amber-900"><b>前日有 {cands.length} 項未完成待辦</b><div className="text-amber-700 truncate">{cands.map((c) => c.title).join('・')}</div></div>
          <button type="button" onClick={pullAll} className="px-2.5 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"><ArrowDownToLine className="w-3.5 h-3.5" />一鍵帶入今日</button>
        </div>
      )}

      {/* 快速新增 */}
      <form onSubmit={addTask} className="bg-white rounded-3xl border border-slate-200 p-2.5 space-y-2" aria-label="新增今日任務">
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="+ 新增今日任務" aria-label="任務名稱" className="flex-1 min-w-0 px-3 py-2.5 rounded-2xl border border-slate-200 text-sm" />
          <button type="submit" aria-label="送出任務" className="px-3.5 rounded-2xl bg-slate-900 text-white text-sm font-bold flex items-center gap-1"><Plus className="w-4 h-4" /><span className="hidden sm:inline">新增</span></button>
        </div>
        <div className="flex gap-1.5 items-center">
          <select value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="任務時段" className="flex-1 min-w-0 px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">
            {SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="任務分類" className="flex-1 min-w-0 px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">
            {CATS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <button type="button" aria-label="加備註" aria-pressed={showNote} onClick={() => setShowNote((v) => !v)} className={`p-1.5 rounded-xl border ${showNote ? 'border-slate-900 text-slate-900' : 'border-slate-200 text-slate-400'}`}><StickyNote className="w-4 h-4" /></button>
        </div>
        {showNote && <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="備註（選填）" aria-label="任務備註" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />}
      </form>

      {error && <div className="text-[11px] text-rose-600 bg-rose-50 rounded-2xl p-2 flex items-center justify-between">{error}<button type="button" onClick={() => load(date)} className="font-bold">重試</button></div>}
      {loading && !tasks.length && <div className="text-[11px] text-slate-400 text-center py-6">讀取中…</div>}
      {!loading && !error && tasks.length === 0 && <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-5 text-center text-[11px] text-slate-500">這天還沒有任務。用上面的「+ 新增今日任務」記一筆吧。</div>}
      {!loading && tasks.length > 0 && groups.length === 0 && <div className="text-center text-[11px] text-slate-400 py-4">{filter === 'done' ? '還沒有完成的項目' : '都完成了，辛苦了！'}</div>}

      {/* 分組清單 */}
      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => {
          const full = allGroups.find((x) => x.key === g.key) || g;
          return (
            <section key={g.key} className="bg-white rounded-3xl border border-slate-200 p-3" aria-label={`任務組-${g.label}`} data-task-group={g.key}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="text-xs font-black text-slate-900">{g.label}</div>
                <div className="text-[10px] text-slate-400">{full.done} / {full.items.length}</div>
              </div>
              <ul className="space-y-1.5">
                {g.items.map((t) => {
                  const done = t.status === 'done';
                  const oneOff = t.source !== 'habit';
                  return (
                    <li key={t.task_id} className={`rounded-2xl border px-2.5 py-2 ${done ? 'border-slate-100 bg-slate-50' : 'border-slate-200'}`} data-task-id={t.task_id}>
                      <div className="flex items-start gap-2.5">
                        <button type="button" role="checkbox" aria-checked={done} aria-label={`完成-${t.title}`} onClick={() => toggle(t)} className={`mt-0.5 w-6 h-6 shrink-0 rounded-lg border-2 flex items-center justify-center transition-colors ${done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 bg-white'}`}>
                          {done && <Check className="w-4 h-4" strokeWidth={3} />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm leading-snug break-words ${done ? 'line-through text-slate-400' : 'text-slate-900 font-medium'}`}>{t.title}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <SourceBadge task={t} />
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${view === 'category' ? 'bg-slate-100 text-slate-600' : CAT_STYLE[t.category] || CAT_STYLE.personal}`}>{view === 'category' ? slotLabel(t.time_slot) : catLabel(t.category)}</span>
                            {Number(t.carry_over_count) > 0 && <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-bold">順延 {t.carry_over_count} 次</span>}
                          </div>
                          {t.note && <div className="mt-1 text-[11px] text-slate-500 break-words">{t.note}</div>}
                        </div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 justify-end text-[11px]">
                        {oneOff && !done && (
                          <button type="button" aria-label={`順延到明天-${t.title}`} onClick={() => carry(t)} className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold flex items-center gap-1"><CalendarClock className="w-3 h-3" />順延到明天</button>
                        )}
                        <button type="button" aria-label={`編輯任務-${t.title}`} onClick={() => setEditing({ task_id: t.task_id, title: t.title, time_slot: t.time_slot, category: t.category, note: t.note || '', source: t.source })} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold flex items-center gap-1"><Pencil className="w-3 h-3" />編輯</button>
                        {confirmDel === t.task_id ? (
                          <>
                            <button type="button" aria-label={`確定刪除任務-${t.title}`} onClick={() => remove(t)} className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold">{t.source === 'habit' ? '今天略過' : '確定刪除'}</button>
                            <button type="button" onClick={() => setConfirmDel('')} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600">取消</button>
                          </>
                        ) : (
                          <button type="button" aria-label={`刪除任務-${t.title}`} onClick={() => setConfirmDel(t.task_id)} className="px-2 py-1 rounded-lg bg-slate-100 text-rose-600 font-bold flex items-center gap-1"><Trash2 className="w-3 h-3" />刪除</button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-3" role="dialog" aria-label="編輯任務">
          <div className="bg-white w-full max-w-md rounded-3xl p-4 space-y-2.5">
            <div className="flex items-center justify-between"><div className="text-sm font-black">編輯任務</div><button type="button" aria-label="關閉編輯" onClick={() => setEditing(null)} className="p-1.5 rounded-full bg-slate-100"><X className="w-4 h-4" /></button></div>
            <input value={editing.title} maxLength={60} onChange={(e) => setEditing((c) => ({ ...c, title: e.target.value }))} aria-label="編輯任務名稱" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            <div className="flex gap-2">
              <select value={editing.time_slot} onChange={(e) => setEditing((c) => ({ ...c, time_slot: e.target.value }))} aria-label="編輯任務時段" className="flex-1 px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">{SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
              <select value={editing.category} onChange={(e) => setEditing((c) => ({ ...c, category: e.target.value }))} aria-label="編輯任務分類" className="flex-1 px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">{CATS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </div>
            <input value={editing.note} maxLength={200} onChange={(e) => setEditing((c) => ({ ...c, note: e.target.value }))} placeholder="備註（選填）" aria-label="編輯任務備註" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            {editing.source === 'habit' && <p className="text-[10px] text-slate-400">這裡只改今天這一筆；要每天都改，請到「管理固定習慣」。</p>}
            <button type="button" onClick={saveEdit} className="w-full py-2.5 rounded-2xl bg-slate-900 text-white text-sm font-bold">儲存</button>
          </div>
        </div>
      )}

      {habitsOpen && <HabitManager api={api} onClose={(changed) => { setHabitsOpen(false); if (changed) load(date); }} toast={toast} />}
    </div>
  );
}

function HabitManager({ api, onClose, toast }) {
  const [list, setList] = useState(null);
  const [draft, setDraft] = useState(null); // { template_id?, title, time_slot, category }
  const [saving, setSaving] = useState(false);
  const changed = useRef(false);
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const reload = useCallback(async () => {
    try {
      const res = await api.templates();
      setList(res.templates || []);
    } catch (e) {
      toastRef.current(e?.message || '讀取固定習慣失敗');
      setList([]);
    }
  }, [api]);
  useEffect(() => { reload(); }, [reload]);

  const save = async (payload, msg) => {
    if (saving) return;
    setSaving(true);
    try {
      await api.saveTemplate(payload);
      changed.current = true;
      toast(msg);
      setDraft(null);
      await reload();
    } catch (e) {
      toast(e?.message || '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-3" role="dialog" aria-label="管理固定習慣">
      <div className="bg-white w-full max-w-md rounded-3xl p-4 space-y-3 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="text-sm font-black text-slate-900">管理固定習慣</div>
          <button type="button" aria-label="關閉固定習慣" onClick={() => onClose(changed.current)} className="p-1.5 rounded-full bg-slate-100"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-[10px] text-slate-400">啟用中的習慣每天自動出現在任務表；停用後今天起還沒打勾的會收起來，已完成的紀錄保留。</p>
        {list === null ? <div className="text-[11px] text-slate-400">讀取中…</div> : (
          <ul className="space-y-1.5">
            {list.map((t) => (
              <li key={t.template_id} className={`rounded-2xl border px-3 py-2 flex items-center gap-2 ${t.active ? 'border-slate-200' : 'border-slate-100 bg-slate-50'}`} data-template-id={t.template_id}>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-bold ${t.active ? 'text-slate-900' : 'text-slate-400 line-through'}`}>{t.title}</div>
                  <div className="text-[10px] text-slate-400">{slotLabel(t.time_slot)}・{catLabel(t.category)}</div>
                </div>
                <button type="button" aria-label={`編輯習慣-${t.title}`} onClick={() => setDraft({ template_id: t.template_id, title: t.title, time_slot: t.time_slot, category: t.category })} className="p-1.5 rounded-lg bg-slate-100"><Pencil className="w-3.5 h-3.5" /></button>
                <button type="button" role="switch" aria-checked={t.active} aria-label={`${t.active ? '停用' : '啟用'}習慣-${t.title}`} disabled={saving} onClick={() => save({ template_id: t.template_id, active: !t.active }, t.active ? `已停用「${t.title}」` : `已啟用「${t.title}」`)} className={`w-10 h-6 rounded-full p-0.5 transition-colors ${t.active ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                  <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${t.active ? 'translate-x-4' : ''}`} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft ? (
          <div className="rounded-2xl border border-slate-300 p-3 space-y-2" aria-label="習慣表單">
            <input value={draft.title} maxLength={40} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} placeholder="例如：伸展 10 分鐘" aria-label="習慣名稱" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            <div className="flex gap-2">
              <select value={draft.time_slot} onChange={(e) => setDraft((d) => ({ ...d, time_slot: e.target.value }))} aria-label="習慣時段" className="flex-1 px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">{SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
              <select value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))} aria-label="習慣分類" className="flex-1 px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">{CATS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDraft(null)} className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">取消</button>
              <button type="button" disabled={saving || !draft.title.trim()} onClick={() => save({ ...draft, title: draft.title.trim() }, draft.template_id ? '已更新固定習慣' : `已新增固定習慣「${draft.title.trim()}」`)} className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold disabled:opacity-50">儲存習慣</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setDraft({ title: '', time_slot: 'anytime', category: 'life' })} className="w-full py-2.5 rounded-2xl border border-dashed border-slate-300 text-slate-600 text-xs font-bold flex items-center justify-center gap-1"><Plus className="w-4 h-4" />新增固定習慣</button>
        )}
      </div>
    </div>
  );
}
