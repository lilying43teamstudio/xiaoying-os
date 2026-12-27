/**
 * 小穎 OS v2.4 — 共用規則引擎（前端與 GAS 共用同一份邏輯）
 *
 * 單一來源：本檔 @shared-rules-begin 與 @shared-rules-end 之間的程式碼，
 * 由 `node scripts/sync-rules.mjs` 原封不動複製成 gas/Rules.gs。
 * 驗收測試 C12 會比對兩份是否一致，請只改這裡，改完再跑一次 sync。
 *
 * 內容：三條活動量線計分、假期折算、雙層刻度、三層遊戲化獎勵、漏斗斷點診斷。
 * 規則本身只有數字與判斷，不含任何話術或教學文字。
 */

// @shared-rules-begin
var XYRules = (function () {
  'use strict';

  /* ------------------------------------------------------------------
   * 1. 步驟定義（顯示名稱用官方名稱，代碼不變）
   * ------------------------------------------------------------------ */
  var NS_SALES_STEPS = [
    { code: 'new_prospect', label: '新增準客戶', points: 1, order: 1 },
    { code: 'appt', label: '約訪', points: 1, order: 2 },
    { code: 'meeting', label: '面談', points: 2, order: 3 },
    { code: 'proposal', label: '送建議書', points: 3, order: 4 },
    { code: 'application', label: '要保受理', points: 4, order: 5 },
    { code: 'issued', label: '核保發單', points: 5, order: 6 },
    { code: 'ask_referral', label: '要求轉介紹', points: 1, order: 0, standalone: true }
  ];
  var NS_RECRUIT_STEPS = [
    { code: 'r_new', label: '新增員名單', points: 3, order: 1 },
    { code: 'r_appt', label: '約訪接觸', points: 3, order: 2 },
    { code: 'r_first', label: '初次面談', points: 6, order: 3 },
    { code: 'r_deep', label: '深度面談', points: 9, order: 4 },
    { code: 'r_key', label: '關鍵面談', points: 12, order: 5 },
    { code: 'r_reg', label: '登錄南山', points: 15, order: 6 }
  ];
  var HP_STEPS = [
    { code: 'hp_inquiry', label: '新增準客戶', points: 1, order: 1, stage: 'inquiry' },
    { code: 'hp_contact', label: '有效接觸', points: 1, order: 2, stage: '' },
    { code: 'hp_diagnosis', label: '實機 DEMO', points: 2, order: 3, stage: 'diagnosis' },
    { code: 'hp_proposal', label: '正式報價', points: 3, order: 4, stage: 'proposal' },
    { code: 'hp_won', label: '收訂開工', points: 4, order: 5, stage: 'won' },
    { code: 'hp_delivered', label: '交機收尾款', points: 5, order: 6, stage: 'delivered' },
    { code: 'hp_ask_referral', label: '要求轉介紹', points: 1, order: 0, standalone: true, stage: '' }
  ];
  /** 補記起點：order >= 3（面談／初次面談／診斷起） */
  var BACKFILL_FROM_ORDER = 3;

  function stepsForLine(line) {
    if (line === 'recruit') return NS_RECRUIT_STEPS;
    if (line === 'hp') return HP_STEPS;
    return NS_SALES_STEPS;
  }
  function findStep(line, code) {
    var list = stepsForLine(line);
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    return null;
  }
  /** 回傳要連帶補記的步驟（不含新增名單／詢問、不含轉介紹） */
  function backfillStepsFor(line, code) {
    var step = findStep(line, code);
    if (!step || step.standalone || step.order < BACKFILL_FROM_ORDER) return [];
    return stepsForLine(line).filter(function (s) {
      return !s.standalone && s.order >= 2 && s.order < step.order;
    });
  }

  /* ------------------------------------------------------------------
   * 2. 預設門檻（system_config.unlock_rules_json 可覆寫）
   * ------------------------------------------------------------------ */
  var DEFAULT_RULES = {
    version: '2.4',
    lines: {
      ns: {
        sprint: { daily: 30, weekly: 150, weekly_high: 200, monthly: 600 },
        normal: { daily: 20, weekly: 100, weekly_high: 100, monthly: 400 },
        low_battery: { daily: 10, weekly: 50, weekly_high: 50, monthly: 200 }
      },
      hp: {
        sprint: { daily: 30, weekly: 150, weekly_high: 200, monthly: 600 },
        normal: { daily: 20, weekly: 100, weekly_high: 100, monthly: 400 },
        low_battery: { daily: 10, weekly: 50, weekly_high: 50, monthly: 200 }
      },
      recruit: { weekly: 20, monthly: 100, bonus_only: true }
    },
    official_baseline: { daily: 20, weekly: 100, monthly: 400 },
    personal_high: { daily: 30, weekly: 150, weekly_high: 200, monthly: 600 },
    multipliers: { daily_combined: 1.2, silver_combined: 1.3, silver_single_min: 0.4 },
    daily_ai_task_min_ratio: 0.8,
    low_battery_flame_min: 10,
    rest_minutes: 60,
    rest_settle_time: '23:30',
    bedtime_redline: '00:00',
    weekly_bedtime_days: 5,
    weekly_flame_days: 5,
    gold_requires_bedtime: false,
    shield_card_cap: 2,
    holiday: { daily_min: 0, daily_max: 5, default_daily: 0, keep_flame: true, base_workdays_week: 5, base_workdays_month: 20 },
    monthly_rewards: { gear_pct: 0.03, gear_cap: 3000, travel_fund: 3000 },
    debt: { per_shield: 200000, meal_cap: 1500 },
    exam: { voucher: 1000 },
    funnel_monthly: {
      ns: { new_prospect: 60, appt: 180, meeting: 60, proposal: 20, application: 8, issued: 4 },
      hp: { hp_inquiry: 60, hp_contact: 180, hp_diagnosis: 60, hp_proposal: 20, hp_won: 8, hp_delivered: 4 }
    }
  };

  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function deepMerge(base, over) {
    var out = {};
    var k;
    for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = isObj(base[k]) ? deepMerge(base[k], {}) : base[k];
    if (!isObj(over)) return out;
    for (k in over) {
      if (!Object.prototype.hasOwnProperty.call(over, k)) continue;
      if (isObj(over[k]) && isObj(out[k])) out[k] = deepMerge(out[k], over[k]);
      else out[k] = over[k];
    }
    return out;
  }
  function parseJson(v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    if (typeof v !== 'string') return v;
    try { return JSON.parse(v); } catch (e) { return fallback; }
  }
  function configMapOf(configRows) {
    var map = {};
    (configRows || []).forEach(function (r) { if (r && r.config_key && !truthy(r.is_deleted)) map[r.config_key] = r.config_value; });
    return map;
  }
  /** v2.3 之前的 unlock_rules_json（只有 modes）不覆蓋 v2.4 門檻 */
  function parseRules(configMap) {
    var raw = parseJson(configMap && configMap.unlock_rules_json, {});
    if (!isObj(raw) || String(raw.version || '') !== '2.4') return deepMerge(DEFAULT_RULES, {});
    return deepMerge(DEFAULT_RULES, raw);
  }

  /* ------------------------------------------------------------------
   * 3. 日期工具（純字串運算，不受時區影響）
   * ------------------------------------------------------------------ */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function toUtc(dateStr) {
    var p = String(dateStr).split('-');
    return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function fromUtc(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function addDays(dateStr, n) { return fromUtc(toUtc(dateStr) + n * 86400000); }
  /** 0=日 … 6=六 */
  function weekday(dateStr) { return new Date(toUtc(dateStr)).getUTCDay(); }
  function isWorkday(dateStr) { var w = weekday(dateStr); return w >= 1 && w <= 5; }
  function weekRange(dateStr) {
    var w = weekday(dateStr);
    var start = addDays(dateStr, w === 0 ? -6 : 1 - w);
    return { start: start, end: addDays(start, 6) };
  }
  function monthRange(dateStr) {
    var y = Number(dateStr.slice(0, 4));
    var m = Number(dateStr.slice(5, 7));
    var start = y + '-' + pad2(m) + '-01';
    var next = m === 12 ? (y + 1) + '-01-01' : y + '-' + pad2(m + 1) + '-01';
    return { start: start, end: addDays(next, -1), key: start.slice(0, 7) };
  }
  function eachDate(start, end) {
    var out = [];
    var cur = start;
    var guard = 0;
    while (cur <= end && guard < 400) { out.push(cur); cur = addDays(cur, 1); guard++; }
    return out;
  }
  function isDateStr(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function truthy(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1 || v === '1'; }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function unitsOf(row) { var u = Number(row && row.units); return isFinite(u) && u > 0 ? u : (row && row.count && Number(row.count) > 0 && !row.step_code ? Number(row.count) : 1); }
  function active(list) { return (list || []).filter(function (r) { return r && !truthy(r.is_deleted); }); }

  /* ------------------------------------------------------------------
   * 4. 模式與假期
   * ------------------------------------------------------------------ */
  var MODE_ALIASES = {
    sprint: 'sprint', '衝刺': 'sprint',
    normal: 'normal', '平常': 'normal', '一般': 'normal',
    low_battery: 'low_battery', '低電量': 'low_battery', '軍旅': 'low_battery',
    holiday: 'holiday', '假期': 'holiday', '返鄉': 'holiday'
  };
  var MODE_LABELS = { sprint: '衝刺', normal: '平常', low_battery: '低電量', holiday: '假期' };
  function normalizeMode(m) { return MODE_ALIASES[String(m || '').trim()] || ''; }

  function buildContext(tables, configMap) {
    tables = tables || {};
    configMap = configMap || configMapOf(tables.system_config);
    var rules = parseRules(configMap);
    var ranges = parseJson(configMap.holiday_ranges_json, []);
    if (!Array.isArray(ranges)) ranges = [];
    var logByDate = {};
    active(tables.daily_log).forEach(function (l) { if (l.date) logByDate[String(l.date)] = l; });
    var baseMode = normalizeMode(configMap.mode) || 'sprint';
    if (baseMode === 'holiday') baseMode = 'normal';
    return {
      tables: tables,
      configMap: configMap,
      rules: rules,
      ranges: ranges.filter(function (r) { return r && isDateStr(r.start) && isDateStr(r.end || r.start); }),
      logByDate: logByDate,
      baseMode: baseMode
    };
  }
  function holidayRangeOf(ctx, dateStr) {
    for (var i = 0; i < ctx.ranges.length; i++) {
      var r = ctx.ranges[i];
      if (dateStr >= r.start && dateStr <= (r.end || r.start)) return r;
    }
    return null;
  }
  /** 假期優先：區間或當日 day_mode=holiday */
  function isHoliday(ctx, dateStr) {
    if (holidayRangeOf(ctx, dateStr)) return true;
    var log = ctx.logByDate[dateStr];
    return Boolean(log && normalizeMode(log.day_mode) === 'holiday');
  }
  function dayModeOf(ctx, dateStr) {
    if (isHoliday(ctx, dateStr)) return 'holiday';
    var log = ctx.logByDate[dateStr];
    var m = log ? normalizeMode(log.day_mode) : '';
    return m || ctx.baseMode;
  }
  /** 折算比例 =（基準工作天 − 期間內落在工作天的假期天數）÷ 基準工作天，最低 0；週末假期不重複扣 */
  function prorationRatio(ctx, start, end, baseDays) {
    var off = 0;
    eachDate(start, end).forEach(function (d) { if (isWorkday(d) && isHoliday(ctx, d)) off += 1; });
    return { ratio: Math.max(0, (baseDays - off) / baseDays), holiday_workdays: off };
  }

  /* ------------------------------------------------------------------
   * 5. 目標（含雙層刻度與假期折算）
   * ------------------------------------------------------------------ */
  function targetsFor(ctx, dateStr) {
    var R = ctx.rules;
    var dayMode = dayModeOf(ctx, dateStr);
    var weekMode = ctx.baseMode;
    var wk = weekRange(dateStr);
    var mo = monthRange(dateStr);
    var pw = prorationRatio(ctx, wk.start, wk.end, R.holiday.base_workdays_week);
    var pm = prorationRatio(ctx, mo.start, mo.end, R.holiday.base_workdays_month);
    var line = R.lines.ns[weekMode] || R.lines.ns.normal;
    var hpLine = R.lines.hp[weekMode] || R.lines.hp.normal;
    var rw = function (v) { return Math.round(num(v) * pw.ratio); };
    var rm = function (v) { return Math.round(num(v) * pm.ratio); };
    var dailyOf = function (L) {
      if (dayMode === 'holiday') return num(R.holiday.default_daily);
      return num((L[dayMode] || L.normal).daily);
    };
    var nsDaily = dailyOf(R.lines.ns);
    var hpDaily = dailyOf(R.lines.hp);
    var weekly = rw(line.weekly);
    return {
      date: dateStr,
      day_mode: dayMode,
      week_mode: weekMode,
      holiday: dayMode === 'holiday',
      holiday_label: (holidayRangeOf(ctx, dateStr) || {}).label || '',
      holiday_daily_max: num(R.holiday.daily_max),
      ns: { daily: nsDaily, weekly: weekly, weekly_high: rw(line.weekly_high), monthly: rm(line.monthly) },
      hp: { daily: hpDaily, weekly: rw(hpLine.weekly), weekly_high: rw(hpLine.weekly_high), monthly: rm(hpLine.monthly) },
      recruit: { weekly: rw(R.lines.recruit.weekly), monthly: rm(R.lines.recruit.monthly), bonus_only: true },
      daily_combined: Math.round(Math.max(nsDaily, hpDaily) * num(R.multipliers.daily_combined)),
      silver_combined: rw(num(line.weekly) * num(R.multipliers.silver_combined)),
      silver_single_min: rw(num(line.weekly) * num(R.multipliers.silver_single_min)),
      gold_single: weekly,
      scales: {
        official: { daily: dayMode === 'holiday' ? 0 : num(R.official_baseline.daily), weekly: rw(R.official_baseline.weekly), monthly: rm(R.official_baseline.monthly) },
        personal: { daily: dayMode === 'holiday' ? 0 : num(R.personal_high.daily), weekly: rw(R.personal_high.weekly), weekly_high: rw(R.personal_high.weekly_high), monthly: rm(R.personal_high.monthly) }
      },
      week: { start: wk.start, end: wk.end, ratio: pw.ratio, holiday_workdays: pw.holiday_workdays, prorated: pw.ratio < 1 },
      month: { start: mo.start, end: mo.end, key: mo.key, ratio: pm.ratio, holiday_workdays: pm.holiday_workdays, prorated: pm.ratio < 1 }
    };
  }

  /* ------------------------------------------------------------------
   * 6. 三條線分數與件數
   * ------------------------------------------------------------------ */
  function lineRows(tables, line) {
    if (line === 'hp') {
      return active(tables.hp_activities).map(function (a) {
        return { date: String(a.date || ''), code: String(a.type || ''), points: num(a.points), units: unitsOf(a), backfill: truthy(a.is_backfill), client_id: a.client_id || '' };
      });
    }
    var card = line === 'recruit' ? 'recruit' : 'sales';
    return active(tables.ns_activities).filter(function (a) { return (a.card || 'sales') === card; }).map(function (a) {
      return { date: String(a.date || ''), code: String(a.step_code || ''), points: num(a.points), units: unitsOf(a), backfill: truthy(a.is_backfill), client_id: a.client_id || '' };
    });
  }
  function summarizeRange(rows, line, start, end) {
    var counts = {};
    stepsForLine(line).forEach(function (s) { counts[s.code] = 0; });
    var points = 0;
    rows.forEach(function (r) {
      if (r.date < start || r.date > end) return;
      points += r.points;
      if (counts[r.code] !== undefined) counts[r.code] += r.units;
    });
    return { points: points, counts: counts };
  }
  function pointsByDate(rows) {
    var map = {};
    rows.forEach(function (r) { map[r.date] = (map[r.date] || 0) + r.points; });
    return map;
  }

  /* ------------------------------------------------------------------
   * 7. 漏斗斷點診斷（只輸出診斷標籤與教練代號，不含話術）
   * ------------------------------------------------------------------ */
  var FUNNEL_TRANSITIONS = {
    ns: [
      { from: 'new_prospect', to: 'appt', key: 'prospect_to_appt', label: '新準 → 約訪斷點', coach: '開發教練' },
      { from: 'appt', to: 'meeting', key: 'appt_to_meeting', label: '約訪 → 面談斷點', coach: '邀約教練' },
      { from: 'meeting', to: 'proposal', key: 'meeting_to_proposal', label: '面談 → 建議書斷點', coach: '需求分析教練' },
      { from: 'proposal', to: 'application', key: 'close', label: 'Close 斷點（建議書 → 要保）', coach: '促成教練' },
      { from: 'application', to: 'issued', key: 'issue', label: '要保 → 核保斷點', coach: '核保跟進教練' }
    ],
    hp: [
      { from: 'hp_inquiry', to: 'hp_contact', key: 'inquiry_to_contact', label: '新增準客戶 → 有效接觸斷點', coach: '開發教練' },
      { from: 'hp_contact', to: 'hp_diagnosis', key: 'contact_to_diagnosis', label: '有效接觸 → 實機 DEMO 斷點', coach: '邀約教練' },
      { from: 'hp_diagnosis', to: 'hp_proposal', key: 'diagnosis_to_proposal', label: '實機 DEMO → 正式報價斷點', coach: '需求分析教練' },
      { from: 'hp_proposal', to: 'hp_won', key: 'close', label: 'Close 斷點（正式報價 → 收訂開工）', coach: '促成教練' },
      { from: 'hp_won', to: 'hp_delivered', key: 'deliver', label: '收訂開工 → 交機收尾款斷點', coach: '交付管理教練' }
    ]
  };
  function diagnoseFunnel(line, counts, weeklyPoints, weeklyTarget, weekRatio, rules) {
    var monthly = (rules.funnel_monthly || {})[line] || {};
    var factor = 0.25 * weekRatio; // 週基準 = 月結構 ÷ 4 × 假期比例
    var stages = Object.keys(monthly).map(function (code) {
      var bench = Math.round(num(monthly[code]) * factor * 10) / 10;
      var actual = num(counts[code]);
      return { code: code, label: (findStep(line, code) || {}).label || code, actual: actual, benchmark: bench, pct: bench > 0 ? Math.round((actual / bench) * 100) : 0 };
    });
    var byCode = {};
    stages.forEach(function (s) { byCode[s.code] = s; });
    var transitions = (FUNNEL_TRANSITIONS[line] || []).map(function (t) {
      var a = byCode[t.from] || { actual: 0, benchmark: 0 };
      var b = byCode[t.to] || { actual: 0, benchmark: 0 };
      var rate = a.actual > 0 ? b.actual / a.actual : 0;
      var benchRate = a.benchmark > 0 ? b.benchmark / a.benchmark : 0;
      return {
        key: t.key, label: t.label, coach: t.coach, from: t.from, to: t.to,
        rate_pct: Math.round(rate * 100), benchmark_pct: Math.round(benchRate * 100),
        health: benchRate > 0 ? Math.round((rate / benchRate) * 100) : 100,
        enough_upstream: a.actual >= Math.max(1, a.benchmark * 0.7)
      };
    });
    var top = stages.slice(0, 2);
    var volumeLow = top.every(function (s) { return s.actual < s.benchmark * 0.7; });
    var diagnosis = { key: 'ok', label: '節奏正常', coach: '' };
    if (factor <= 0) {
      diagnosis = { key: 'holiday', label: '假期週・不診斷', coach: '' };
    } else if (weeklyPoints < weeklyTarget && volumeLow) {
      diagnosis = { key: 'volume', label: '總分不足＝量不夠', coach: '開發教練' };
    } else {
      var worst = null;
      transitions.forEach(function (t) {
        if (!t.enough_upstream) return;
        if (t.health >= 70) return;
        if (!worst || t.health < worst.health) worst = t;
      });
      if (worst) diagnosis = { key: worst.key, label: worst.label, coach: worst.coach };
      else if (weeklyPoints < weeklyTarget) diagnosis = { key: 'volume', label: '總分不足＝量不夠', coach: '開發教練' };
    }
    return { line: line, stages: stages, transitions: transitions, diagnosis: diagnosis, hint: diagnosis.coach ? '到 Grok「' + diagnosis.coach + '」特訓' : '' };
  }

  /* ------------------------------------------------------------------
   * 8. 計分總表
   * ------------------------------------------------------------------ */
  function computeScoreboard(tables, configMap, todayStr) {
    var ctx = buildContext(tables, configMap);
    var t = targetsFor(ctx, todayStr);
    var out = { date: todayStr, targets: t, lines: {}, funnel: {} };
    ['ns', 'hp', 'recruit'].forEach(function (line) {
      var rows = lineRows(ctx.tables, line);
      var d = summarizeRange(rows, line, todayStr, todayStr);
      var w = summarizeRange(rows, line, t.week.start, t.week.end);
      var m = summarizeRange(rows, line, t.month.start, t.month.end);
      out.lines[line] = { day: d.points, week: w.points, month: m.points, counts_day: d.counts, counts_week: w.counts, counts_month: m.counts };
    });
    out.funnel.ns = diagnoseFunnel('ns', out.lines.ns.counts_week, out.lines.ns.week, t.ns.weekly, t.week.ratio, ctx.rules);
    out.funnel.hp = diagnoseFunnel('hp', out.lines.hp.counts_week, out.lines.hp.week, t.hp.weekly, t.week.ratio, ctx.rules);
    return out;
  }

  /* ------------------------------------------------------------------
   * 9. 三層遊戲化獎勵
   * ------------------------------------------------------------------ */
  function aiTaskRatio(tables, dateStr) {
    var list = active(tables.ai_tasks).filter(function (x) { return String(x.date) === dateStr && x.status !== 'cancelled'; });
    if (list.length === 0) return { total: 0, done: 0, ratio: 1 };
    var done = list.filter(function (x) { return x.status === 'done'; }).length;
    return { total: list.length, done: done, ratio: done / list.length };
  }
  function ledgerRows(tables) { return active(tables.rewards_ledger); }
  function shieldDates(tables) {
    var set = {};
    ledgerRows(tables).forEach(function (r) {
      var m = String(r.trigger_rule || '').match(/^shield_use:(\d{4}-\d{2}-\d{2})$/);
      if (m) set[m[1]] = true;
    });
    return set;
  }
  function evaluateDay(ctx, nsByDate, hpByDate, shields, dateStr) {
    var t = targetsFor(ctx, dateStr);
    var ns = nsByDate[dateStr] || 0;
    var hp = hpByDate[dateStr] || 0;
    var R = ctx.rules;
    var tasks = aiTaskRatio(ctx.tables, dateStr);
    var scoreMet = ns >= t.ns.daily || hp >= t.hp.daily || ns + hp >= t.daily_combined;
    var tasksMet = tasks.ratio >= num(R.daily_ai_task_min_ratio);
    var tier1 = t.holiday ? true : (scoreMet && tasksMet);
    var lowBatteryGuard = Math.max(ns, hp) >= num(R.low_battery_flame_min);
    var flame = tier1 || lowBatteryGuard || (t.holiday && R.holiday.keep_flame !== false) || Boolean(shields[dateStr]);
    var log = ctx.logByDate[dateStr] || {};
    return {
      date: dateStr, ns: ns, hp: hp, holiday: t.holiday, day_mode: t.day_mode,
      targets: { ns: t.ns.daily, hp: t.hp.daily, combined: t.daily_combined },
      tasks: tasks, score_met: scoreMet || t.holiday, tasks_met: tasksMet, tier1: tier1,
      low_battery_guard: lowBatteryGuard, shield_used: Boolean(shields[dateStr]), flame: flame,
      bedtime_ok: truthy(log.sleep_before_midnight)
    };
  }

  function computeRewards(tables, configMap, todayStr, opts) {
    opts = opts || {};
    var ctx = buildContext(tables, configMap);
    var R = ctx.rules;
    var nsByDate = pointsByDate(lineRows(ctx.tables, 'ns'));
    var hpByDate = pointsByDate(lineRows(ctx.tables, 'hp'));
    var recruitRows = lineRows(ctx.tables, 'recruit');
    var shields = shieldDates(ctx.tables);
    var ledger = ledgerRows(ctx.tables);
    var claimedRules = {};
    ledger.forEach(function (r) { if (r.trigger_rule) claimedRules[String(r.trigger_rule)] = true; });
    var cache = {};
    var day = function (d) { if (!cache[d]) cache[d] = evaluateDay(ctx, nsByDate, hpByDate, shields, d); return cache[d]; };

    // --- 第 1 層：每日 ---
    var today = day(todayStr);
    var yesterday = day(addDays(todayStr, -1));
    var restMin = num(R.rest_minutes);
    var yRestClaimed = claimedRules['daily:' + yesterday.date];
    var yRestUsed = ledger.some(function (r) { return r.trigger_rule === 'daily:' + yesterday.date && r.status === 'used'; });
    // 純休息時段 23:30 結算；前一晚 00:00 前就寢才可把沒用完的時段帶到隔天（最多疊 1 天）
    var carry = yesterday.tier1 && yesterday.bedtime_ok && !yRestUsed && !yRestClaimed ? restMin : 0;
    var streak = 0;
    var cursor = today.flame ? todayStr : addDays(todayStr, -1);
    for (var i = 0; i < 120; i++) {
      if (!day(cursor).flame) break;
      streak += 1;
      cursor = addDays(cursor, -1);
    }

    // --- 第 2 層：每週 ---
    var t = targetsFor(ctx, todayStr);
    var weekDays = eachDate(t.week.start, t.week.end).filter(function (d) { return d <= todayStr; });
    var flameDays = weekDays.filter(function (d) { return day(d).flame; }).length;
    var bedtimeDays = weekDays.filter(function (d) { return !day(d).holiday && day(d).bedtime_ok; }).length;
    var bedtimeRequired = Math.round(num(R.weekly_bedtime_days) * t.week.ratio);
    var flameRequired = Math.min(num(R.weekly_flame_days), 7);
    var wkNs = 0, wkHp = 0;
    eachDate(t.week.start, t.week.end).forEach(function (d) { wkNs += nsByDate[d] || 0; wkHp += hpByDate[d] || 0; });
    var wkRecruit = summarizeRange(recruitRows, 'recruit', t.week.start, t.week.end).points;
    var eligible = flameDays >= flameRequired;
    var bedtimeMet = bedtimeDays >= bedtimeRequired;
    var goldScore = wkNs >= t.gold_single && wkHp >= t.gold_single;
    var silverScore = wkNs + wkHp >= t.silver_combined && wkNs >= t.silver_single_min && wkHp >= t.silver_single_min;
    var gold = eligible && goldScore && (!R.gold_requires_bedtime || bedtimeMet);
    var silver = !gold && eligible && silverScore && bedtimeMet;
    var medal = gold ? 'gold' : (silver ? 'silver' : '');
    var recruitWeekMet = wkRecruit >= t.recruit.weekly && t.recruit.weekly > 0;

    var prevWeekStart = addDays(t.week.start, -7);
    var prevMedal = claimedRules['week_gold:' + prevWeekStart] || claimedRules['week_silver:' + prevWeekStart];

    // --- 第 3 層：每月 ---
    var mNs = 0, mHp = 0;
    eachDate(t.month.start, t.month.end).forEach(function (d) { mNs += nsByDate[d] || 0; mHp += hpByDate[d] || 0; });
    var mRecruit = summarizeRange(recruitRows, 'recruit', t.month.start, t.month.end).points;
    var monthNet = 0, totalRepay = 0, totalAdjust = 0;
    active(ctx.tables.money_logs).forEach(function (m) {
      var amt = num(m.amount);
      if (m.kind === 'income' && String(m.date || '').slice(0, 7) === t.month.key) monthNet += amt;
      else if (m.kind === 'repayment') totalRepay += amt;
      else if (m.kind === 'adjust') totalAdjust += amt;
    });
    var bosses = active(ctx.tables.seasons_boss);
    var mainBoss = null;
    bosses.forEach(function (b) { if (!mainBoss && b.kind === 'main') mainBoss = b; });
    var debtTarget = mainBoss ? num(mainBoss.target_value) || 800000 : 800000;
    var repaid = Math.max(0, totalRepay - totalAdjust);
    var gearAmt = Math.min(Math.round(Math.max(0, monthNet) * num(R.monthly_rewards.gear_pct)), num(R.monthly_rewards.gear_cap));
    var fundAmt = Math.min(num(R.monthly_rewards.travel_fund), Math.max(0, monthNet - gearAmt));
    var nsKing = mNs >= t.ns.monthly && t.ns.monthly > 0;
    var hpKing = mHp >= t.hp.monthly && t.hp.monthly > 0;

    // --- 持有：代幣、免死金牌、願望解鎖額度 ---
    var tokens = 0, shieldEarned = 0, shieldUsed = 0, unlockCredits = 0, creditsUsed = 0;
    ledger.forEach(function (r) {
      if (r.reward_type === 'wish_token') tokens += num(r.token_delta);
      if (r.reward_type === 'shield_card') { if (num(r.token_delta) > 0) shieldEarned += num(r.token_delta); else shieldUsed += -num(r.token_delta); }
      if (r.reward_type === 'wishlist_unlock' && r.tier !== 'wishlist') { unlockCredits += 1; if (r.status === 'used') creditsUsed += 1; }
    });
    var shieldHeld = Math.max(0, shieldEarned - shieldUsed);
    var wishes = ledger.filter(function (r) { return r.tier === 'wishlist'; }).map(function (w) {
      var goal = num(w.amount_or_min);
      var redeemed = w.status === 'redeemed';
      var byTokens = goal > 0 && tokens >= goal;
      var byCredit = unlockCredits - creditsUsed > 0;
      return {
        id: w.id, wishlist_id: w.wishlist_id || w.id, title: w.wishlist_title || '', note: w.wishlist_note || '',
        token_goal: goal, token_progress: Math.min(goal || tokens, Math.max(0, tokens)),
        status: redeemed ? 'redeemed' : ((byTokens || byCredit) ? 'unlocked' : 'locked'),
        unlock_via: byTokens ? 'tokens' : (byCredit ? 'milestone' : '')
      };
    });

    // --- 可領取清單 ---
    var claimable = [];
    var add = function (rule, tier, label, rewards, ok) {
      if (!ok || claimedRules[rule]) return;
      claimable.push({ trigger_rule: rule, tier: tier, label: label, rewards: rewards });
    };
    add('daily:' + todayStr, 'daily', '今日達標小獎：無罪惡感純休息時段', [
      { reward_type: 'rest_period', amount_or_min: restMin + carry, note: carry ? '含昨晚準時就寢帶過來的時段' : '' }
    ], today.tier1);
    var shieldGain = function (n) { return Math.min(n, Math.max(0, num(R.shield_card_cap) - shieldHeld)); };
    if (gold) {
      var upgraded = claimedRules['week_silver:' + t.week.start];
      if (upgraded) {
        add('week_gold:' + t.week.start, 'weekly', '金牌週（由銀牌升級）', [
          { reward_type: 'wish_token', token_delta: 1 },
          { reward_type: 'shield_card', token_delta: shieldGain(1) }
        ], true);
      } else {
        add('week_gold:' + t.week.start, 'weekly', '金牌週', [
          { reward_type: 'half_day_off', amount_or_min: 0.5 },
          { reward_type: 'wish_token', token_delta: 2 },
          { reward_type: 'shield_card', token_delta: shieldGain(1) }
        ], true);
      }
    }
    if (silver && !claimedRules['week_gold:' + t.week.start]) {
      add('week_silver:' + t.week.start, 'weekly', '銀牌週', [
        { reward_type: 'half_day_off', amount_or_min: 0.5 },
        { reward_type: 'wish_token', token_delta: 1 }
      ], true);
    }
    add('week_triple:' + t.week.start, 'weekly', '三線滿貫徽章', [{ reward_type: 'badge', note: '三線滿貫' }], Boolean(medal) && recruitWeekMet);
    add('week_recruit:' + t.week.start, 'recruit_bonus', '增員週 Bonus 徽章', [{ reward_type: 'badge', note: '增員週 Bonus' }], recruitWeekMet);
    var gearGiven = claimedRules['month_king_ns:' + t.month.key] || claimedRules['month_king_hp:' + t.month.key];
    var kingRewards = function () {
      var list = [{ reward_type: 'badge', note: '月度王者' }, { reward_type: 'wishlist_unlock', note: '月標達成解鎖願望兌換' }];
      if (!gearGiven) list.push({ reward_type: 'fund_unlock', amount_or_min: gearAmt, note: '裝備升級額度（當月實領淨利 3%，上限 NT$3,000）' });
      return list;
    };
    add('month_king_ns:' + t.month.key, 'monthly', '南山推銷月度王者', kingRewards(), nsKing);
    if (!(nsKing && !claimedRules['month_king_ns:' + t.month.key])) {
      add('month_king_hp:' + t.month.key, 'monthly', 'HY.Pingu 月度王者', kingRewards(), hpKing);
    }
    add('month_double:' + t.month.key, 'monthly', '雙線皆達月標', [
      { reward_type: 'fund_unlock', amount_or_min: fundAmt, note: '旅遊基金罐（限實領淨利）' },
      { reward_type: 'half_day_off', amount_or_min: 1, note: '一日斷網充電日' }
    ], nsKing && hpKing);
    add('month_recruit:' + t.month.key, 'recruit_bonus', '增員月度 Bonus 徽章', [{ reward_type: 'badge', note: '增員月 Bonus' }], mRecruit >= t.recruit.monthly && t.recruit.monthly > 0);
    var perShield = num(R.debt.per_shield) || 200000;
    var shieldsBroken = Math.floor(repaid / perShield);
    for (var s = 1; s <= shieldsBroken; s++) {
      add('debt_shield:' + s, 'boss', '債務破盾 ' + s + '（累計還款 ' + (s * perShield) + '）', [
        { reward_type: 'fund_unlock', amount_or_min: Math.min(num(R.debt.meal_cap), Math.max(0, monthNet)), note: '破盾大餐（上限 NT$1,500，限實領淨利）' },
        { reward_type: 'wishlist_unlock', note: '還債里程碑解鎖願望兌換' }
      ], true);
    }
    add('debt_zero', 'boss', '急迫債務歸零', [
      { reward_type: 'fund_unlock', amount_or_min: 0, note: '解鎖旅遊基金提領權' },
      { reward_type: 'wishlist_unlock', note: '債務歸零解鎖願望兌換' }
    ], repaid >= debtTarget);
    var milestones = parseJson(ctx.configMap.boss_milestones_json, []);
    (Array.isArray(milestones) ? milestones : []).forEach(function (ms) {
      if (!ms || !ms.id || ms.kind !== 'exam' || !ms.done) return;
      add('exam:' + ms.id, 'boss', '考過：' + (ms.label || ms.id), [
        { reward_type: 'half_day_off', amount_or_min: 1, note: '整天免課表慶功日' },
        { reward_type: 'fund_unlock', amount_or_min: num(R.exam.voucher), note: '犒賞券（限實領淨利）' },
        { reward_type: 'wishlist_unlock', note: '檢定通過解鎖願望兌換' }
      ], true);
    });

    var weekFlames = eachDate(t.week.start, t.week.end).map(function (d) {
      if (d > todayStr) return { date: d, state: 'future' };
      var e = day(d);
      return { date: d, state: e.flame ? (e.holiday ? 'holiday' : 'lit') : 'out', bedtime_ok: e.bedtime_ok };
    });

    return {
      date: todayStr,
      targets: t,
      today: today,
      rest: { earned: today.tier1 ? restMin : 0, carry: carry, available: today.tier1 ? restMin + carry : 0, claimed: Boolean(claimedRules['daily:' + todayStr]), settle_time: R.rest_settle_time },
      streak: streak,
      week: {
        start: t.week.start, end: t.week.end, ns: wkNs, hp: wkHp, recruit: wkRecruit,
        flame_days: flameDays, flame_required: flameRequired, bedtime_days: bedtimeDays, bedtime_required: bedtimeRequired,
        eligible: eligible, medal: medal, recruit_met: recruitWeekMet, dual_weight_unlocked: Boolean(prevMedal && medal),
        flames: weekFlames, prorated: t.week.prorated, ratio: t.week.ratio
      },
      month: { key: t.month.key, ns: mNs, hp: mHp, recruit: mRecruit, ns_king: nsKing, hp_king: hpKing, net_income: monthNet, gear_amount: gearAmt, fund_amount: fundAmt, prorated: t.month.prorated },
      debt: { target: debtTarget, repaid: repaid, remaining: Math.max(0, debtTarget - repaid), shields_broken: shieldsBroken, per_shield: perShield },
      holdings: { tokens: tokens, shield_cards: shieldHeld, shield_cap: num(R.shield_card_cap), unlock_credits: Math.max(0, unlockCredits - creditsUsed) },
      wishes: wishes,
      claimable: claimable,
      claimed_rules: Object.keys(claimedRules)
    };
  }

  /**
   * v2.4.6 每日感恩：連續天數（純鼓勵、不計分）
   * 一天記滿 minPerDay（預設 3）件算「睡前感恩儀式完成」。
   * 今天還沒完成時，從昨天往回算，讓連續天數在睡前之前不會歸零。
   */
  function gratitudeStreak(countsByDate, todayStr, minPerDay) {
    var min = num(minPerDay) > 0 ? num(minPerDay) : 3;
    var counts = countsByDate || {};
    var todayDone = num(counts[todayStr]) >= min;
    var d = todayDone ? todayStr : addDays(todayStr, -1);
    var days = 0;
    var through = '';
    while (num(counts[d]) >= min && days < 3660) {
      if (!through) through = d;
      days += 1;
      d = addDays(d, -1);
    }
    return { days: days, through: through, today_done: todayDone, today_count: num(counts[todayStr]), min_per_day: min };
  }

  /**
   * v2.4.7 每日任務表：時段、分類、預設習慣與分組（前後端同一份；純生活管理、不計分）
   */
  var DAILY_TASK_SLOTS = [
    { key: 'morning', label: '早上' },
    { key: 'afternoon', label: '下午' },
    { key: 'evening', label: '晚上' },
    { key: 'bedtime', label: '睡前' },
    { key: 'anytime', label: '隨時' }
  ];
  var DAILY_TASK_CATEGORIES = [
    { key: 'nanshan', label: '南山人壽' },
    { key: 'hypingu', label: 'HY.Pingu' },
    { key: 'languages', label: '三語學習' },
    { key: 'life', label: '生活習慣' },
    { key: 'personal', label: '個人待辦' }
  ];
  var DAILY_TASK_SOURCES = { habit: '固定習慣', coach: '教練派發', manual: '臨時待辦' };
  var DEFAULT_HABIT_TEMPLATES = [
    { template_id: 'HBT-WATER', title: '喝水達標（2000ml）', time_slot: 'anytime', category: 'life', sort_order: 10 },
    { template_id: 'HBT-LANG', title: '三語微練習（英／日／韓）', time_slot: 'evening', category: 'languages', sort_order: 20 },
    { template_id: 'HBT-GRATITUDE', title: '睡前感恩 3–5 件事', time_slot: 'bedtime', category: 'life', sort_order: 30 },
    { template_id: 'HBT-SLEEP', title: '00:00 前準備就寢', time_slot: 'bedtime', category: 'life', sort_order: 40 }
  ];
  var DAILY_TASK_CARRY_DAYS = 3;
  function isDailySlot(k) { return DAILY_TASK_SLOTS.some(function (s) { return s.key === k; }); }
  function isDailyCategory(k) { return DAILY_TASK_CATEGORIES.some(function (s) { return s.key === k; }); }
  /** 依視角（time_slot | category）分組；固定順序、空組保留 count 0。組內：未完成在前 → 固定習慣 → 教練 → 臨時 → 建立時間 */
  function groupDailyTasks(tasks, view) {
    var defs = view === 'category' ? DAILY_TASK_CATEGORIES : DAILY_TASK_SLOTS;
    var field = view === 'category' ? 'category' : 'time_slot';
    var fallback = view === 'category' ? 'personal' : 'anytime';
    var srcOrder = { habit: 0, coach: 1, manual: 2 };
    var groups = defs.map(function (d) { return { key: d.key, label: d.label, items: [], done: 0 }; });
    (tasks || []).forEach(function (t) {
      var k = t[field];
      var g = groups.filter(function (x) { return x.key === k; })[0] || groups.filter(function (x) { return x.key === fallback; })[0];
      g.items.push(t);
      if (t.status === 'done') g.done += 1;
    });
    groups.forEach(function (g) {
      g.items.sort(function (a, b) {
        var da = a.status === 'done' ? 1 : 0; var db = b.status === 'done' ? 1 : 0;
        if (da !== db) return da - db;
        var sa = srcOrder[a.source] === undefined ? 3 : srcOrder[a.source];
        var sb = srcOrder[b.source] === undefined ? 3 : srcOrder[b.source];
        if (sa !== sb) return sa - sb;
        if (num(a.sort_order) !== num(b.sort_order)) return num(a.sort_order) - num(b.sort_order);
        return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });
    });
    return groups;
  }
  function dailyTaskProgress(tasks) {
    var list = tasks || [];
    var done = list.filter(function (t) { return t.status === 'done'; }).length;
    var total = list.length;
    return { done: done, total: total, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  return {
    NS_SALES_STEPS: NS_SALES_STEPS,
    NS_RECRUIT_STEPS: NS_RECRUIT_STEPS,
    HP_STEPS: HP_STEPS,
    BACKFILL_FROM_ORDER: BACKFILL_FROM_ORDER,
    DEFAULT_RULES: DEFAULT_RULES,
    MODE_LABELS: MODE_LABELS,
    stepsForLine: stepsForLine,
    findStep: findStep,
    backfillStepsFor: backfillStepsFor,
    parseRules: parseRules,
    configMapOf: configMapOf,
    normalizeMode: normalizeMode,
    buildContext: buildContext,
    isHoliday: isHoliday,
    dayModeOf: dayModeOf,
    targetsFor: targetsFor,
    computeScoreboard: computeScoreboard,
    computeRewards: computeRewards,
    diagnoseFunnel: diagnoseFunnel,
    addDays: addDays,
    weekRange: weekRange,
    monthRange: monthRange,
    eachDate: eachDate,
    isWorkday: isWorkday,
    isDateStr: isDateStr,
    gratitudeStreak: gratitudeStreak,
    DAILY_TASK_SLOTS: DAILY_TASK_SLOTS,
    DAILY_TASK_CATEGORIES: DAILY_TASK_CATEGORIES,
    DAILY_TASK_SOURCES: DAILY_TASK_SOURCES,
    DEFAULT_HABIT_TEMPLATES: DEFAULT_HABIT_TEMPLATES,
    DAILY_TASK_CARRY_DAYS: DAILY_TASK_CARRY_DAYS,
    isDailySlot: isDailySlot,
    isDailyCategory: isDailyCategory,
    groupDailyTasks: groupDailyTasks,
    dailyTaskProgress: dailyTaskProgress
  };
})();
// @shared-rules-end

export default XYRules;
export const {
  NS_SALES_STEPS: RULE_NS_SALES_STEPS,
  NS_RECRUIT_STEPS: RULE_NS_RECRUIT_STEPS,
  HP_STEPS,
  DEFAULT_RULES,
  MODE_LABELS,
  stepsForLine,
  findStep,
  backfillStepsFor,
  parseRules,
  normalizeMode,
  targetsFor,
  computeScoreboard,
  computeRewards
} = XYRules;
