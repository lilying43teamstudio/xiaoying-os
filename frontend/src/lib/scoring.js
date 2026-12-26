/**
 * 小穎外部作業系統 v2.3 — 核心計分、換日、南山 4 欄分級、HY.Pingu 7 階段漏斗與防假規則
 */

export const NS_SALES_STEPS = [
  { code: 'new_prospect', label: '新準', points: 1, order: 1 },
  { code: 'appt', label: '約訪', points: 1, order: 2 },
  { code: 'meeting', label: '面談', points: 2, order: 3 },
  { code: 'proposal', label: '送建議書', points: 3, order: 4 },
  { code: 'application', label: '要保受理', points: 4, order: 5 },
  { code: 'issued', label: '核保發單', points: 5, order: 6 }
];

export const NS_RECRUIT_STEPS = [
  { code: 'r_new', label: '新名單', points: 3, order: 1 },
  { code: 'r_appt', label: '約訪', points: 3, order: 2 },
  { code: 'r_first', label: '初談', points: 6, order: 3 },
  { code: 'r_deep', label: '深談', points: 9, order: 4 },
  { code: 'r_key', label: '關鍵', points: 12, order: 5 },
  { code: 'r_reg', label: '登錄', points: 15, order: 6 }
];

/**
 * 南山手冊準客戶 2×2 信任四格（新增名單必選）
 */
export const NS_TRUST_GRID = [
  { code: 'a', title: 'a｜常接觸 × 高信任', desc: '家人、摯友：可直接給建議書' },
  { code: 'b', title: 'b｜少接觸 × 高信任', desc: '親戚、師長：3 次互動、每次 30 分鐘' },
  { code: 'c', title: 'c｜常接觸 × 低信任', desc: '店家、興趣圈：12 杯咖啡暖身' },
  { code: 'd', title: 'd｜少接觸 × 低信任', desc: '陌生名單：先建立接觸點' }
];

/**
 * 已成交客戶等級（第一件核保發單後選；A1/A2/B1/B2 皆由程式組合，不手選）
 */
export const NS_CUSTOMER_GRADES = [
  { code: '', label: '尚未成交（準客戶）' },
  { code: 'A', label: 'A｜VIP 客戶' },
  { code: 'B', label: 'B｜既有客戶' },
  { code: 'C', label: 'C｜承接或 0800 客戶' },
  { code: 'D', label: 'D｜刪除附約／不便聯絡' }
];

export const NS_REPURCHASE_OPTIONS = [
  { code: 'yes', label: '是（一年內再購 → 1）' },
  { code: 'no', label: '否（一年內未再購 → 2）' },
  { code: 'under_1y', label: '未滿一年' }
];

export const NS_RECRUIT_STATUS_OPTIONS = [
  { code: '', label: '無增員評估' },
  { code: 'p', label: 'p｜評估有機會轉職' },
  { code: 'P', label: 'P｜已登錄增員' }
];

export function computeCompositeTier(cli = {}) {
  const grade = String(cli.customer_grade || '').trim();
  const rep = String(cli.repurchase_1y || '').trim();
  const trust = String(cli.trust_code || '').trim();
  const rec = String(cli.recruit_status || '').trim();

  let base = '';
  if (grade === 'A' || grade === 'B') {
    if (rep === 'yes') base = `${grade}1`;
    else if (rep === 'no') base = `${grade}2`;
    else base = grade;
  } else if (grade === 'C' || grade === 'D') {
    base = grade;
  } else if (trust) {
    base = trust;
  }

  if (base && rec) return `${base}・${rec}`;
  return base || rec || String(cli.tier || '-');
}

export const HP_AREAS = ['北投', '士林', '天母', '關渡', '其他'];
export const HP_PACKAGES = ['品牌官網', 'LINE 官方帳號', '預約系統'];

/**
 * HY.Pingu 獨立 7 階段漏斗（收到訂金或簽約記 won_date）
 */
export const HP_FUNNEL_STAGES = [
  { key: 'inquiry', label: '詢問', dateField: 'inquiry_date' },
  { key: 'diagnosis', label: '診斷', dateField: 'diagnosis_date' },
  { key: 'proposal', label: '提案', dateField: 'proposal_date' },
  { key: 'quote', label: '報價', dateField: 'quote_date' },
  { key: 'won', label: '成交', dateField: 'won_date' },
  { key: 'in_progress', label: '製作中', dateField: 'in_progress_date' },
  { key: 'delivered', label: '交付', dateField: 'delivered_date' }
];

export const CALENDAR_CATEGORIES = {
  meeting_class: { label: '開會／上課', hex: '#616161', badge: 'bg-zinc-600 text-white' },
  ns_prospect: { label: '南山約訪／開發', hex: '#3f51b5', badge: 'bg-indigo-600 text-white' },
  ns_meeting: { label: '南山面談／建議書', hex: '#039be5', badge: 'bg-sky-600 text-white' },
  ns_service: { label: '南山保單服務／定聯', hex: '#33b679', badge: 'bg-emerald-600 text-white' },
  ns_recruit: { label: '南山增員', hex: '#8e24aa', badge: 'bg-purple-600 text-white' },
  hp_client: { label: 'HY.Pingu 客戶／交付', hex: '#f4511e', badge: 'bg-orange-600 text-white' },
  growth_study: { label: '三語／產險／總經學習', hex: '#eab308', badge: 'bg-amber-500 text-slate-950' },
  personal_life: { label: '作息／運動／感情生活', hex: '#e67c73', badge: 'bg-rose-400 text-white' },
  urgent_deadline: { label: '重要期限／BOSS 結算', hex: '#d50000', badge: 'bg-red-600 text-white' }
};

export const LEARNING_SUBJECTS = [
  { code: 'en', label: '英文' },
  { code: 'ja', label: '日文' },
  { code: 'ko', label: '韓文' },
  { code: 'ins', label: '產險' },
  { code: 'macro', label: '總經' }
];

export function subjectLabelToCode(label) {
  const found = LEARNING_SUBJECTS.find((s) => s.label === label || s.code === label);
  return found ? found.code : 'ins';
}

export function getLogicalDate(date = new Date(), rolloverHour = 4) {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const taipeiMs = utcMs + 8 * 3600000 - rolloverHour * 3600000;
  const d = new Date(taipeiMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getCurrentSlot(date = new Date()) {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const h = new Date(utcMs + 8 * 3600000).getHours();
  if (h >= 5 && h < 11) return '早';
  if (h >= 11 && h < 17) return '午';
  if (h >= 17 && h < 23) return '晚';
  return '夜';
}

export function getWeekRange(dateStr) {
  const d = new Date(`${dateStr}T12:00:00+08:00`);
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d.getTime() + diffToMon * 86400000);
  const sun = new Date(mon.getTime() + 6 * 86400000);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { start: fmt(mon), end: fmt(sun) };
}

export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00+08:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeSleepMinutes(sleepTime, wakeTime) {
  if (!sleepTime || !wakeTime) return 0;
  const [sh, sm] = sleepTime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if ([sh, sm, wh, wm].some(Number.isNaN)) return 0;
  let diff = wh * 60 + wm - (sh * 60 + sm);
  if (diff < 0) diff += 1440;
  return diff;
}

export function safeJson(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

export function formatNtd(num) {
  return 'NT$' + Math.round(Number(num || 0)).toLocaleString('zh-TW');
}

export function computeNanShanMetrics(tables, todayStr) {
  const week = getWeekRange(todayStr);
  const monthKey = todayStr.slice(0, 7);
  const acts = (tables.ns_activities || []).filter((a) => !a.is_deleted);
  const cases = (tables.ns_cases || []).filter((c) => !c.is_deleted);
  const clients = (tables.ns_clients || []).filter((c) => !c.is_deleted);
  const clientMap = Object.fromEntries(clients.map((c) => [c.id, c]));

  const summarize = (list, steps) => {
    const counts = Object.fromEntries(steps.map((s) => [s.code, 0]));
    let points = 0;
    list.forEach((a) => {
      if (counts[a.step_code] !== undefined) counts[a.step_code] += 1;
      points += Number(a.points || 0);
    });
    const apptToMeet = counts.appt > 0 ? Math.round((counts.meeting / counts.appt) * 100) : 0;
    const meetToProp = counts.meeting > 0 ? Math.round((counts.proposal / counts.meeting) * 100) : 0;
    const propToApp = counts.proposal > 0 ? Math.round((counts.application / counts.proposal) * 100) : 0;

    let bottleneck = '活動量推進順暢';
    if (counts.appt < 9) bottleneck = '約訪量尚未達 9 通門檻，優先補齊約訪';
    else if (counts.meeting === 0 || apptToMeet < 25) bottleneck = '約訪 → 面談轉換偏低，需檢視邀約切入點';
    else if (counts.proposal === 0 || meetToProp < 40) bottleneck = '面談 → 建議書轉換偏低，需強化需求分析';
    else if (counts.application === 0 || propToApp < 30) bottleneck = '建議書 → 要保受理卡關，建議找張育銓主管陪訪覆盤';

    return { points, counts, conversion: { apptToMeet, meetToProp, propToApp }, bottleneck };
  };

  const daySalesPts = acts
    .filter((a) => a.card === 'sales' && a.date === todayStr)
    .reduce((s, a) => s + Number(a.points || 0), 0);

  const weekSales = summarize(acts.filter((a) => a.card === 'sales' && a.date >= week.start && a.date <= week.end), NS_SALES_STEPS);
  const monthSales = summarize(acts.filter((a) => a.card === 'sales' && String(a.date || '').slice(0, 7) === monthKey), NS_SALES_STEPS);
  const weekRecruit = summarize(acts.filter((a) => a.card === 'recruit' && a.date >= week.start && a.date <= week.end), NS_RECRUIT_STEPS);
  const monthRecruit = summarize(acts.filter((a) => a.card === 'recruit' && String(a.date || '').slice(0, 7) === monthKey), NS_RECRUIT_STEPS);

  const calcPremium = (fn) => {
    let net = 0, cancelled = 0, activeCases = 0;
    cases.forEach((cs) => {
      if (!fn(cs)) return;
      const wp = Number(cs.weighted_premium || 0);
      if (cs.cancel_date || cs.status === 'cancelled' || cs.status === '契撤') cancelled += wp;
      else { net += wp; activeCases += 1; }
    });
    return { net, cancelled, activeCases };
  };

  return {
    week,
    monthKey,
    daySalesPts,
    weekSales,
    monthSales,
    weekRecruit,
    monthRecruit,
    weekPremium: calcPremium((cs) => { const d = cs.issue_date || cs.application_date || ''; return d >= week.start && d <= week.end; }),
    monthPremium: calcPremium((cs) => { const d = cs.issue_date || cs.application_date || ''; return d.slice(0, 7) === monthKey; }),
    seasonPremium: calcPremium((cs) => { const d = cs.issue_date || cs.application_date || ''; return d >= '2026-12-01'; }),
    keyMeetingLogs: acts
      .filter((a) => a.card === 'sales' && !a.is_backfill && a.date >= week.start && a.date <= week.end && ['meeting', 'proposal', 'application', 'issued'].includes(a.step_code))
      .map((a) => ({
        ...a,
        clientName: clientMap[a.client_id]?.display_name || clientMap[a.client_id]?.nickname || '未指定客戶',
        clientTier: computeCompositeTier(clientMap[a.client_id] || {})
      })),
    overdueClients: clients.filter((c) => !c.dnc_flag && c.next_contact_date && c.next_contact_date < todayStr)
  };
}

export function computeBossMetrics(tables, todayStr) {
  const week = getWeekRange(todayStr);
  const monthKey = todayStr.slice(0, 7);
  const logs = (tables.money_logs || []).filter((m) => !m.is_deleted);
  const bosses = (tables.seasons_boss || []).filter((b) => !b.is_deleted);

  let weekAttackIncome = 0, monthAttackIncome = 0, totalIncome = 0, totalRepayment = 0, totalAdjust = 0;
  logs.forEach((m) => {
    const amt = Number(m.amount || 0);
    if (m.kind === 'income') {
      totalIncome += amt;
      if (m.date >= week.start && m.date <= week.end) weekAttackIncome += amt;
      if (String(m.date || '').slice(0, 7) === monthKey) monthAttackIncome += amt;
    } else if (m.kind === 'repayment') totalRepayment += amt;
    else if (m.kind === 'adjust') totalAdjust += amt;
  });

  const mainBoss = bosses.find((b) => b.kind === 'main' && b.status === 'active') || bosses[0];
  const miniBosses = bosses.filter((b) => b.kind === 'mini');
  const target = mainBoss ? Number(mainBoss.target_value || 800000) : 800000;
  const effectiveDamage = Math.max(0, totalRepayment - totalAdjust);
  const remainingHp = Math.max(0, target - effectiveDamage);
  const hpPct = target > 0 ? Math.max(0, Math.min(100, Math.round((remainingHp / target) * 100))) : 0;

  return {
    mainBoss, miniBosses, target, effectiveDamage, remainingHp, hpPct, clearedPct: 100 - hpPct,
    weekAttackIncome, monthAttackIncome, totalIncome, totalRepayment, totalAdjust
  };
}

export function computeWeaknessBosses(learningStats, todayStr) {
  const cutoff = addDays(todayStr, -13);
  const recent = (learningStats || []).filter((s) => !s.is_deleted && s.date >= cutoff && s.tag);
  const byTag = {};

  recent.forEach((s) => {
    const key = `${s.subject}｜${s.tag}`;
    if (!byTag[key]) byTag[key] = { subject: s.subject, tag: s.tag, attempts: 0, correct: 0, days: new Set() };
    byTag[key].attempts += Number(s.attempts || 0);
    byTag[key].correct += Number(s.correct || 0);
    byTag[key].days.add(s.date);
  });

  return Object.values(byTag).map((item) => {
    const accuracy = item.attempts > 0 ? Math.round((item.correct / item.attempts) * 100) : 0;
    const distinctDays = item.days.size;
    return {
      subject: item.subject,
      tag: item.tag,
      attempts: item.attempts,
      correct: item.correct,
      accuracy,
      distinctDays,
      killed: item.attempts >= 20 && distinctDays >= 3 && accuracy >= 80
    };
  });
}

export function computeDueMistakes(mistakes, todayStr) {
  const rows = (mistakes || []).filter((m) => {
    if (m.is_deleted) return false;
    if (String(m.status || 'open') === 'mastered') return false;
    return !m.next_review_date || String(m.next_review_date) <= todayStr;
  });
  rows.sort((a, b) => {
    const aRe = Number(a.seen_count || 1) > 1 && Number(a.streak || 0) === 0 ? 1 : 0;
    const bRe = Number(b.seen_count || 1) > 1 && Number(b.streak || 0) === 0 ? 1 : 0;
    if (aRe !== bRe) return bRe - aRe;
    if (Number(b.seen_count || 1) !== Number(a.seen_count || 1)) return Number(b.seen_count || 1) - Number(a.seen_count || 1);
    return String(a.next_review_date || '').localeCompare(String(b.next_review_date || ''));
  });
  return rows.slice(0, 30);
}

export function computeBlindSpotCorrelation(dailyLogs) {
  const valid = (dailyLogs || []).filter((d) => !d.is_deleted && !d.excused && Number(d.morning_energy) > 0 && Number(d.day_score) > 0);
  if (valid.length < 28) return { ready: false, count: valid.length, required: 28 };
  const highEnergy = valid.filter((d) => Number(d.morning_energy) >= 4);
  const lowEnergy = valid.filter((d) => Number(d.morning_energy) <= 2);
  const avg = (arr, key) => (arr.length ? Math.round(arr.reduce((s, x) => s + Number(x[key] || 0), 0) / arr.length) : 0);
  return {
    ready: true,
    count: valid.length,
    highEnergyAvgScore: avg(highEnergy, 'day_score'),
    lowEnergyAvgScore: avg(lowEnergy, 'day_score'),
    avgSleepHours: (valid.reduce((s, d) => s + Number(d.sleep_minutes || 0), 0) / valid.length / 60).toFixed(1)
  };
}
