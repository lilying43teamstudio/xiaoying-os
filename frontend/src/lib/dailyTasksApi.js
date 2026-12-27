/**
 * v2.4.7 每日任務表 API 介面
 * - 正式模式：讀取直接打 /api/gas；寫入走 App 的 mutateRemote（斷線時進離線佇列，恢復連線自動補送）
 *   新增任務由前端先產生 task_id，所以離線新增後馬上打勾／順延也對得上同一筆
 * - /demo：純本機記憶體資料（含固定習慣冪等生成、順延、帶入），零後端呼叫
 */
import { ACTIONS } from './contract.js';
import XYRules from './rules.js';

const dataOf = (res) => (res && res.data) || {};

export function createDailyTasksApi({ call, mutate, newId }) {
  return {
    demo: false,
    newTaskId: () => `DT-${newId()}`,
    get: async (date) => dataOf(await call(ACTIONS.GET_DAILY_TASKS, { date }, '')),
    templates: async () => dataOf(await call(ACTIONS.LIST_HABIT_TEMPLATES, {}, '')),
    add: (payload) => mutate(ACTIONS.ADD_DAILY_TASK, payload),
    toggle: (task_id, done) => mutate(ACTIONS.TOGGLE_DAILY_TASK, { task_id, done }),
    update: (task_id, patch) => mutate(ACTIONS.UPDATE_DAILY_TASK, { task_id, ...patch }),
    remove: (task_id) => mutate(ACTIONS.DELETE_DAILY_TASK, { task_id }),
    carry: (task_id) => mutate(ACTIONS.CARRY_OVER_TASK, { task_id }),
    pull: (task_ids) => mutate(ACTIONS.PULL_YESTERDAY_TASKS, { task_ids }),
    // 範本要即時回寫（停用／改名會同步今天的任務），不進離線佇列
    saveTemplate: async (payload) => dataOf(await call(ACTIONS.SAVE_HABIT_TEMPLATE, payload, newId()))
  };
}

function nowIso() {
  const d = new Date(Date.now() + 8 * 3600e3);
  return `${d.toISOString().slice(0, 19)}+08:00`;
}

export function createDemoDailyTasksApi(todayStr) {
  const add = (n) => XYRules.addDays(todayStr, n);
  let seq = 0;
  const nid = () => `DT-DEMO-${++seq}`;
  let templates = XYRules.DEFAULT_HABIT_TEMPLATES.map((t) => ({ ...t, active: true }));
  const mk = (o) => ({ task_id: nid(), status: 'pending', note: '', assigned_by: '', template_id: '', carry_over_count: 0, created_at: nowIso(), completed_at: '', ...o });
  let tasks = [
    mk({ task_date: todayStr, title: '範例：整理本週客戶回訪清單', time_slot: 'afternoon', category: 'nanshan', source: 'coach', assigned_by: '大腦企鵝', note: '先排出 3 位最久沒聯絡的' }),
    mk({ task_date: todayStr, title: '範例：英文跟讀 10 分鐘', time_slot: 'evening', category: 'languages', source: 'coach', assigned_by: '英文鵝鵝', note: '用昨天那篇短文' }),
    mk({ task_date: todayStr, title: '範例：確認 HY.Pingu 官網首頁文案', time_slot: 'morning', category: 'hypingu', source: 'manual' }),
    mk({ task_date: todayStr, title: '範例：買牙膏', time_slot: 'evening', category: 'personal', source: 'manual' }),
    mk({ task_date: add(-1), title: '範例：回覆報價詢問', time_slot: 'afternoon', category: 'hypingu', source: 'manual' }),
    mk({ task_date: add(-2), title: '範例：整理發票收據', time_slot: 'anytime', category: 'personal', source: 'coach', assigned_by: '大腦企鵝' })
  ];
  const deletedHabit = new Set();
  const habitId = (date, tid) => `DT-H-${date.replace(/-/g, '')}-${tid}`;
  const gen = (date) => {
    if (date < add(-1) || date > add(7)) return 0;
    let n = 0;
    templates.filter((t) => t.active).forEach((t) => {
      const id = habitId(date, t.template_id);
      if (deletedHabit.has(id) || tasks.some((x) => x.task_id === id)) return;
      tasks.push(mk({ task_id: id, task_date: date, title: t.title, time_slot: t.time_slot, category: t.category, source: 'habit', template_id: t.template_id }));
      n += 1;
    });
    return n;
  };
  gen(todayStr);
  // 範例：早上的喝水已打勾
  const w = tasks.find((x) => x.template_id === 'HBT-WATER' && x.task_date === todayStr);
  if (w) { w.status = 'done'; w.completed_at = nowIso(); }
  const find = (id) => {
    const t = tasks.find((x) => x.task_id === id);
    if (!t) throw Object.assign(new Error('找不到這項任務'), { code: 'NOT_FOUND' });
    return t;
  };
  const cands = () => tasks.filter((t) => t.source !== 'habit' && t.status !== 'done' && t.task_date >= add(-XYRules.DAILY_TASK_CARRY_DAYS) && t.task_date < todayStr);
  const ok = (data) => ({ ok: true, demo: true, data });
  const sortOf = (t) => (templates.find((x) => x.template_id === t.template_id) || {}).sort_order || 0;
  return {
    demo: true,
    newTaskId: nid,
    get: async (date) => {
      const generated = gen(date);
      const list = tasks.filter((t) => t.task_date === date).map((t) => ({ ...t, sort_order: sortOf(t) }));
      return { date, today: todayStr, tasks: list, progress: XYRules.dailyTaskProgress(list), carryover_candidates: date === todayStr ? cands().map((t) => ({ ...t })) : [], generated_habits: generated };
    },
    templates: async () => ({ templates: [...templates].sort((a, b) => a.sort_order - b.sort_order).map((t) => ({ ...t })) }),
    add: async (p) => {
      const t = mk({ task_id: p.task_id || nid(), task_date: p.task_date || todayStr, title: p.title, time_slot: p.time_slot || 'anytime', category: p.category || 'personal', source: 'manual', note: p.note || '' });
      tasks.push(t);
      return ok({ task: { ...t } });
    },
    toggle: async (id, done) => { const t = find(id); t.status = done ? 'done' : 'pending'; t.completed_at = done ? nowIso() : ''; return ok({ task: { ...t } }); },
    update: async (id, patch) => { const t = find(id); Object.assign(t, patch); return ok({ task: { ...t } }); },
    remove: async (id) => { const t = find(id); if (t.source === 'habit') deletedHabit.add(id); tasks = tasks.filter((x) => x.task_id !== id); return ok({ deleted: true, task_id: id }); },
    carry: async (id) => {
      const t = find(id);
      if (t.source === 'habit') throw Object.assign(new Error('固定習慣不順延，明天會自動再出現'), { code: 'HABIT_NOT_CARRIED' });
      t.task_date = XYRules.addDays(t.task_date > todayStr ? t.task_date : todayStr, 1);
      t.carry_over_count += 1;
      return ok({ task: { ...t } });
    },
    pull: async (ids) => {
      const want = new Set(ids || []);
      const moved = cands().filter((t) => !want.size || want.has(t.task_id));
      moved.forEach((t) => { t.task_date = todayStr; t.carry_over_count += 1; });
      return ok({ moved: moved.map((t) => ({ ...t })), count: moved.length });
    },
    saveTemplate: async (p) => {
      let t = p.template_id ? templates.find((x) => x.template_id === p.template_id) : null;
      if (!t) {
        t = { template_id: `HBT-DEMO-${++seq}`, title: '', time_slot: 'anytime', category: 'life', active: true, sort_order: Math.max(0, ...templates.map((x) => x.sort_order)) + 10 };
        templates.push(t);
      }
      ['title', 'time_slot', 'category', 'active', 'sort_order'].forEach((k) => { if (p[k] !== undefined) t[k] = p[k]; });
      tasks.forEach((x) => {
        if (x.template_id === t.template_id && x.status === 'pending' && x.task_date >= todayStr) Object.assign(x, { title: t.title, time_slot: t.time_slot, category: t.category });
      });
      if (!t.active) tasks = tasks.filter((x) => !(x.template_id === t.template_id && x.status === 'pending' && x.task_date >= todayStr));
      return { template: { ...t } };
    }
  };
}
