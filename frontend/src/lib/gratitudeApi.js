/**
 * v2.4.6 感恩 API 介面：
 * - 正式模式：直接打 /api/gas（PIN session）。寫入帶 mutation_id，不進離線佇列
 *   （照片 base64 會塞爆 localStorage；失敗就提示並保留草稿讓使用者再按一次）
 * - /demo：純本機記憶體資料，2～3 筆標「範例」，零後端呼叫
 */
import { ACTIONS } from './contract.js';
import XYRules from './rules.js';

export const GRATITUDE_MAX = 5;

export function createGratitudeApi({ call, newId }) {
  const data = (res) => (res && res.data) || {};
  return {
    list: async (params) => data(await call(ACTIONS.LIST_GRATITUDE, params || {}, '')),
    upsert: async (payload) => data(await call(ACTIONS.UPSERT_GRATITUDE, payload, newId())),
    remove: async (id) => data(await call(ACTIONS.DELETE_GRATITUDE, { id }, newId())),
    photo: async (id) => data(await call(ACTIONS.GET_GRATITUDE_PHOTO, { id }, ''))
  };
}

function demoThumb(bg, fg, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" fill="${bg}"/><circle cx="120" cy="104" r="46" fill="${fg}"/><text x="120" y="200" font-size="28" text-anchor="middle" fill="#ffffff" font-family="sans-serif">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createDemoGratitudeApi(todayStr) {
  const y = XYRules.addDays(todayStr, -1);
  let seq = 0;
  let rows = [
    { id: 'GRT-DEMO-1', date: todayStr, slot_index: 1, text: '範例：同事幫我把報表順過一遍，省下半小時', photo_thumb: '', photo_file_id: '', photo_url: '' },
    { id: 'GRT-DEMO-2', date: todayStr, slot_index: 2, text: '範例：傍晚的夕陽很漂亮', photo_thumb: demoThumb('#fb923c', '#fde68a', '範例'), photo_file_id: '', photo_url: '' },
    { id: 'GRT-DEMO-3', date: y, slot_index: 1, text: '範例：家人煮了熱湯等我回家', photo_thumb: '', photo_file_id: '', photo_url: '' }
  ];
  const counts = () => rows.reduce((m, r) => ({ ...m, [r.date]: (m[r.date] || 0) + 1 }), {});
  const summary = (date) => ({ date_count: rows.filter((r) => r.date === date).length, today_count: counts()[todayStr] || 0, streak: XYRules.gratitudeStreak(counts(), todayStr) });
  return {
    demo: true,
    list: async (params = {}) => {
      const end = params.date || params.end || todayStr;
      const start = params.date || XYRules.addDays(end, -((Number(params.days) || 7) - 1));
      const items = rows.filter((r) => r.date >= start && r.date <= end).map((r) => ({ ...r }));
      return { start, end, today: todayStr, max_per_day: GRATITUDE_MAX, items, counts_by_date: counts(), today_count: counts()[todayStr] || 0, streak: XYRules.gratitudeStreak(counts(), todayStr) };
    },
    upsert: async (p) => {
      const text = String(p.text || '').trim();
      if (p.id) {
        const r = rows.find((x) => x.id === p.id);
        if (!r) throw new Error('找不到這筆紀錄');
        r.text = text;
        if (p.photo_base64) { r.photo_thumb = p.photo_thumb || p.photo_base64; r.photo_file_id = ''; }
        if (p.remove_photo) r.photo_thumb = '';
        if (!r.text && !r.photo_thumb) throw new Error('文字和照片至少要有一個');
        return { item: { ...r }, ...summary(r.date) };
      }
      const used = rows.filter((r) => r.date === p.date).map((r) => Number(r.slot_index));
      const slot = [1, 2, 3, 4, 5].find((n) => !used.includes(n));
      if (!slot) { const e = new Error('今天已經記滿 5 件了'); e.code = 'GRATITUDE_DAILY_LIMIT'; throw e; }
      seq += 1;
      // demo 只保留縮圖在記憶體，不上傳
      const r = { id: `GRT-DEMO-NEW-${seq}`, date: p.date, slot_index: slot, text, photo_thumb: p.photo_thumb || '', photo_file_id: '', photo_url: '' };
      rows.push(r);
      return { item: { ...r }, ...summary(r.date) };
    },
    remove: async (id) => {
      const r = rows.find((x) => x.id === id);
      rows = rows.filter((x) => x.id !== id);
      return { id, deleted: true, ...summary(r ? r.date : todayStr) };
    },
    photo: async (id) => {
      const r = rows.find((x) => x.id === id);
      return { id, data_url: r ? r.photo_thumb : '', photo_url: '' };
    }
  };
}
