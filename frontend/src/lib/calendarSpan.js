/**
 * 跨日行程展開工具（純前端，台北時區 +08:00）。
 * - 依 ev.start_iso / ev.end_iso 算出涵蓋的所有日期（yyyy-MM-dd）
 * - 結束時間剛好是某天 00:00:00 時，那一天不算（全天事件 1/4 00:00 → 1/5 00:00 只涵蓋 1/4）
 * - 缺 end_iso、或結束不晚於開始 → 只算開始那天
 * - 最多展開 62 天，避免異常資料讓月曆卡住
 */
const TPE_OFFSET_MS = 8 * 3600 * 1000;
const DAY_MS = 86400000;
const MAX_SPAN_DAYS = 62;

function toTaipeiParts(iso) {
  const t = Date.parse(iso);
  if (!isFinite(t)) return null;
  const s = new Date(t + TPE_OFFSET_MS).toISOString(); // UTC 表示的台北牆上時間
  return { ms: t, date: s.slice(0, 10), hms: s.slice(11, 19) };
}

function addDaysStr(dateStr, n) {
  return new Date(Date.parse(`${dateStr}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function eventDates(ev) {
  const start = toTaipeiParts(ev?.start_iso);
  if (!start) return ev?.date ? [String(ev.date).slice(0, 10)] : [];
  const end = toTaipeiParts(ev?.end_iso);
  if (!end || end.ms <= start.ms) return [start.date];
  let last = end.date;
  if (end.hms === '00:00:00') last = addDaysStr(end.date, -1);
  if (last < start.date) return [start.date];
  const out = [];
  for (let d = start.date; d <= last && out.length < MAX_SPAN_DAYS; d = addDaysStr(d, 1)) out.push(d);
  return out;
}

export function isMultiDay(ev) {
  return eventDates(ev).length > 1;
}

/** 清單顯示用的時間文字：跨日「12/29 08:00 – 12/30 16:00」、全天「全天」、一般「08:00」 */
export function eventTimeLabel(ev) {
  const start = toTaipeiParts(ev?.start_iso);
  const end = toTaipeiParts(ev?.end_iso);
  const dates = eventDates(ev);
  const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const allDay = start && end && start.hms === '00:00:00' && end.hms === '00:00:00';
  if (dates.length > 1) {
    if (allDay) return `${md(dates[0])} – ${md(dates[dates.length - 1])} 全天`;
    return `${md(start.date)} ${start.hms.slice(0, 5)} – ${md(end.date)} ${end.hms.slice(0, 5)}`;
  }
  if (allDay) return '全天';
  return ev?.start_hhmm || (start ? start.hms.slice(0, 5) : '');
}
