import { addDays, getLogicalDate } from './scoring.js';

/**
 * 本機試用模式資料集（未連接 GAS Web App 前即可完整點擊操作）
 */
export function createDemoState() {
  const today = getLogicalDate();
  const yest = addDays(today, -1);
  const d2 = addDays(today, -2);
  const d3 = addDays(today, -3);
  const d5 = addDays(today, -5);

  const dailyLogs = [
    {
      id: `DAY-${today}`,
      date: today,
      sleep_time: '',
      wake_time: '',
      sleep_minutes: 0,
      morning_energy: 0,
      routine_json: JSON.stringify([
        { id: 'r1', label: '喝水 500ml ＋ 伸展 5 分鐘', done: false },
        { id: 'r2', label: '盤點今日 9 通約訪名單', done: false },
        { id: 'r3', label: '三語 / 產險 25 分鐘專注練習', done: false }
      ]),
      key_tasks_json: JSON.stringify([
        { id: 'kt1', label: '完成 3 位 A 級名單電話約訪', done: false },
        { id: 'kt2', label: '確認 HY.Pingu 種子客戶提案簡報', done: false },
        { id: 'kt3', label: '產險題庫錯題複習 20 題', done: false }
      ]),
      mode: '衝刺',
      targets_snapshot_json: JSON.stringify({ daily_ns_pts: 20, weekly_ns_pts: 100, daily_hp_actions: 3, key_tasks_min: 2 }),
      day_score: 0,
      unlocked: false,
      excused: false,
      daily_3_questions: ''
    }
  ];

  // 補上過去 21 天模擬熱力圖資料供試用預覽
  for (let i = 1; i <= 21; i++) {
    const dt = addDays(today, -i);
    const excused = i === 10;
    const score = excused ? 0 : [65, 80, 95, 75, 100, 50, 85][i % 7];
    dailyLogs.push({
      id: `DAY-${dt}`,
      date: dt,
      sleep_time: '23:45',
      wake_time: '07:15',
      sleep_minutes: 450,
      morning_energy: [4, 3, 5, 4, 4, 2, 5][i % 7],
      routine_json: '[]',
      key_tasks_json: '[]',
      mode: '衝刺',
      targets_snapshot_json: JSON.stringify({ daily_ns_pts: 20 }),
      day_score: score,
      unlocked: score >= 75,
      excused,
      daily_3_questions: ''
    });
  }

  return {
    rev: 1,
    logical_date: today,
    tables: {
      system_config: [
        { id: 'CFG-001', config_key: 'mode', config_value: '衝刺' },
        { id: 'CFG-002', config_key: 'week_start', config_value: 'monday' },
        { id: 'CFG-003', config_key: 'day_rollover_hour', config_value: '4' },
        { id: 'CFG-004', config_key: 'backfill_mode', config_value: 'per_event' },
        { id: 'CFG-005', config_key: 'supervisor_name', config_value: '張育銓' },
        { id: 'CFG-006', config_key: 'current_season', config_value: '1' }
      ],
      daily_log: dailyLogs,
      ns_clients: [
        {
          id: 'NS-DEMO-01',
          display_name: '陳志明（試用範例）',
          nickname: '志明學長',
          phone: '0912-000-001',
          line_id: 'demo_cm',
          tier: 'A1',
          tier_history_json: '[]',
          household_id: 'HH-01',
          referred_by: '大學社團',
          consent_date: '2026-12-01',
          consent_method: 'LINE 同意',
          dnc_flag: false,
          kyc_m: '科技業主管',
          kyc_a: '剛成家有房貸',
          kyc_n_tag: '醫療實支＋定期壽險',
          preferences_notes: '偏好平日晚上 20:00 後聯繫，重視數據圖表。',
          last_contact_date: d5,
          next_contact_date: yest,
          cadence_days: 7
        },
        {
          id: 'NS-DEMO-02',
          display_name: '林雅婷（試用範例）',
          nickname: '雅婷',
          phone: '0912-000-002',
          line_id: 'demo_yt',
          tier: 'B1',
          tier_history_json: '[]',
          household_id: 'HH-02',
          referred_by: '志明學長轉介',
          consent_date: '2026-12-10',
          consent_method: '面談口頭',
          dnc_flag: false,
          kyc_m: '護理師',
          kyc_a: '穩定儲蓄',
          kyc_n_tag: '重大傷病＋長照',
          preferences_notes: '輪班制，週三下午較方便。',
          last_contact_date: d2,
          next_contact_date: addDays(today, 5),
          cadence_days: 14
        }
      ],
      ns_family_members: [
        {
          id: 'NS-FAM-01',
          client_id: 'NS-DEMO-01',
          side: '本人家庭',
          relation: '配偶',
          birth_order: '1',
          gender: '女',
          birth_year: '1994',
          label_name: '太太（設計業）',
          is_deceased: false,
          death_tag: '',
          illness_tag: '無特殊病史',
          is_non_legal: false
        }
      ],
      ns_cases: [
        {
          id: 'NS-CASE-01',
          client_id: 'NS-DEMO-01',
          product_line: 'A&H',
          proposal_date: d3,
          application_date: yest,
          issue_date: '',
          annual_premium: 48000,
          weighted_premium: 144000,
          status: '要保受理中',
          cancel_date: '',
          kyp_notes: '實支實付＋重大傷病組合'
        }
      ],
      ns_activities: [
        { id: 'NS-ACT-01', date: d3, client_id: 'NS-DEMO-01', case_id: 'NS-CASE-01', card: 'sales', step_code: 'meeting', points: 2, is_backfill: false, note: '初次需求面談，確認房貸與家庭責任額' },
        { id: 'NS-ACT-02', date: d3, client_id: 'NS-DEMO-01', case_id: 'NS-CASE-01', card: 'sales', step_code: 'appt', points: 1, is_backfill: true, parent_act_id: 'NS-ACT-01', note: '連帶補記' },
        { id: 'NS-ACT-03', date: d2, client_id: 'NS-DEMO-01', case_id: 'NS-CASE-01', card: 'sales', step_code: 'proposal', points: 3, is_backfill: false, note: '送出兩版保障建議書' },
        { id: 'NS-ACT-04', date: yest, client_id: 'NS-DEMO-01', case_id: 'NS-CASE-01', card: 'sales', step_code: 'application', points: 4, is_backfill: false, accompany_type: '張育銓主管陪訪', note: '順利簽約要保受理' },
        { id: 'NS-ACT-05', date: yest, client_id: 'NS-DEMO-02', case_id: '', card: 'sales', step_code: 'appt', points: 1, is_backfill: false, note: '約定本週三下午咖啡廳面談' }
      ],
      ns_monthly_plan: [
        { id: 'NS-MP-01', month_key: today.slice(0, 7), slot_no: '01', client_id: 'NS-DEMO-01', category: 'A級主力', slot_status: '已受理', financial_need_total: 48000, target_fyc: 18000, target_cases: 1, note: '本月首件' }
      ],
      hp_clients: [
        {
          id: 'HP-DEMO-01',
          business_name: '北投好日咖啡（試用範例）',
          contact_name: '王店長',
          channel: '線下',
          area: '北投',
          industry: '餐飲咖啡',
          source: '陌生拜訪',
          referred_by: '',
          preferences_notes: '需要線上訂位與 LINE 會員集點。',
          consent_date: d5,
          dnc_flag: false
        },
        {
          id: 'HP-DEMO-02',
          business_name: '天母光澤美甲（試用範例）',
          contact_name: '許老師',
          channel: '線上',
          area: '天母',
          industry: '美業工作室',
          source: 'IG 開發',
          referred_by: '',
          preferences_notes: '重視作品集質感與自動預約提醒。',
          consent_date: d2,
          dnc_flag: false
        }
      ],
      hp_projects: [
        {
          id: 'HP-PRJ-01',
          client_id: 'HP-DEMO-01',
          packages: '品牌官網,LINE 官方帳號,預約系統',
          quote_amount: 12000,
          inquiry_date: d5,
          diagnosis_date: d3,
          proposal_date: d2,
          quote_date: yest,
          won_date: '',
          lost_date: '',
          lost_reason: '',
          due_date: addDays(today, 14),
          delivered_date: '',
          free_update_until: '',
          updates_used: 0
        },
        {
          id: 'HP-PRJ-02',
          client_id: 'HP-DEMO-02',
          packages: 'LINE 官方帳號,預約系統',
          quote_amount: 9800,
          inquiry_date: d3,
          diagnosis_date: d2,
          proposal_date: '',
          quote_date: '',
          won_date: '',
          lost_date: '',
          lost_reason: '',
          due_date: '',
          delivered_date: '',
          free_update_until: '',
          updates_used: 0
        }
      ],
      hp_activities: [
        { id: 'HP-ACT-01', date: yest, type: '拜訪', channel: '線下', area: '北投', count: 2, project_code: 'HP-PRJ-01' },
        { id: 'HP-ACT-02', date: today, type: '發文', channel: '線上', area: '天母', count: 1, project_code: '' }
      ],
      learning_stats: [
        { id: 'LRN-01', date: d5, session_id: 'S1', session_type: 'mock', subject: '英文', dimension: '聽讀', tag: 'TOEIC模考', attempts: 200, correct: 108, score: 365, source: '官方模擬題' },
        { id: 'LRN-02', date: d3, session_id: 'S2', session_type: 'practice', subject: '產險', dimension: '法規', tag: '火險共保條款', attempts: 10, correct: 8, score: 80, source: '題庫 App' },
        { id: 'LRN-03', date: d2, session_id: 'S3', session_type: 'practice', subject: '產險', dimension: '法規', tag: '火險共保條款', attempts: 8, correct: 7, score: 88, source: '題庫 App' },
        { id: 'LRN-04', date: yest, session_id: 'S4', session_type: 'practice', subject: '產險', dimension: '法規', tag: '火險共保條款', attempts: 6, correct: 5, score: 83, source: '題庫 App' },
        { id: 'LRN-05', date: yest, session_id: 'S5', session_type: 'mock', subject: '日文', dimension: '綜合', tag: 'N5模考', attempts: 60, correct: 42, score: 70, source: 'N5 模擬卷' }
      ],
      learning_mistakes: [
        {
          id: 'MST-01',
          subject: '產險',
          tag: '車險代位求償',
          summary: '保險人代位權行使時點與被保險人親屬例外條件易混淆',
          correction: '保險法第 53 條：給付賠償金額後始取得代位權；家屬或受僱人非故意者不得代位。',
          next_review_date: today,
          review_count: 1,
          status: 'review'
        }
      ],
      seasons_boss: [
        {
          id: 'BOSS-S1-MAIN',
          season_no: 1,
          kind: 'main',
          name: 'Season 1 大BOSS｜急迫債務清零',
          metric: 'repayment_ntd',
          target_value: 800000,
          deadline: '2027-07-01',
          conditions_json: JSON.stringify([{ id: 'main_debt', label: '2027/07/01 前完成 NT$80 萬急迫債務清償', target: 800000, deadline: '2027-07-01', done: false }]),
          shields_json: JSON.stringify([
            { amount: 200000, label: '破盾 I（25%）', broken_date: '' },
            { amount: 400000, label: '破盾 II（50%）', broken_date: '' },
            { amount: 600000, label: '破盾 III（75%）', broken_date: '' },
            { amount: 800000, label: '擊殺大BOSS（100%）', broken_date: '' }
          ]),
          status: 'active'
        },
        {
          id: 'BOSS-S1-M1',
          season_no: 1,
          kind: 'mini',
          name: '小BOSS #1｜產險證照 ＋ HY.Pingu 首批種子案交付',
          metric: 'compound',
          target_value: 2,
          deadline: '2027-02-28',
          conditions_json: JSON.stringify([
            { id: 'm1_a', label: '2027/02 產險證照一次考過', deadline: '2027-02-28', done: false },
            { id: 'm1_b', label: 'HY.Pingu 首批種子案全部交付', deadline: '2027-02-28', done: false }
          ]),
          shields_json: '[]',
          status: 'active'
        },
        {
          id: 'BOSS-S1-M2',
          season_no: 1,
          kind: 'mini',
          name: '小BOSS #2｜南山 150 萬加權保費 ＋ HY.Pingu 週穩 2–3 案',
          metric: 'compound',
          target_value: 2,
          deadline: '2027-03-01',
          conditions_json: JSON.stringify([
            { id: 'm2_a', label: '南山加權保費達 150 萬', metric: 'ns_weighted_premium', target: 1500000, deadline: '2027-03-01', done: false },
            { id: 'm2_b', label: 'HY.Pingu 每週穩定 2–3 案（單案 NT$8,000–15,000）', deadline: '2027-03-01', done: false }
          ]),
          shields_json: '[]',
          status: 'active'
        },
        {
          id: 'BOSS-S1-M3',
          season_no: 1,
          kind: 'mini',
          name: '小BOSS #3｜南山 290 萬 ＋ 多益 400–500 ＋ 日文 N5 & JLPT',
          metric: 'compound',
          target_value: 3,
          deadline: '2027-05-31',
          conditions_json: JSON.stringify([
            { id: 'm3_a', label: '南山加權保費達 290 萬', metric: 'ns_weighted_premium', target: 2900000, deadline: '2027-05-31', done: false },
            { id: 'm3_b', label: '英文多益聽讀模考 400–500 分', metric: 'toeic_mock', target: 400, deadline: '2027-05-31', done: false },
            { id: 'm3_c', label: '日文 N5 模考過線且已報名 2027/07 JLPT（3 月報名）', deadline: '2027-05-31', done: false }
          ]),
          shields_json: '[]',
          status: 'active'
        },
        {
          id: 'BOSS-S1-M4',
          season_no: 1,
          kind: 'mini',
          name: '小BOSS #4｜確定晉升南山「主任」',
          metric: 'milestone',
          target_value: 1,
          deadline: '2027-07-31',
          conditions_json: JSON.stringify([
            { id: 'm4_a', label: '2027/06–07 確定晉升南山「主任」', deadline: '2027-07-31', done: false }
          ]),
          shields_json: '[]',
          status: 'active'
        }
      ],
      money_logs: [
        { id: 'MON-01', date: d3, kind: 'income', source: 'HP', ref_id: 'HP-PRJ-01', amount: 12000, boss_id: 'BOSS-S1-MAIN' },
        { id: 'MON-02', date: yest, kind: 'repayment', source: 'other', ref_id: '', amount: 15000, boss_id: 'BOSS-S1-MAIN' }
      ],
      inbox_raw: [
        { id: 'INB-01', created_at: `${yest}T19:30:00+08:00`, logical_date: yest, slot: '晚', text: '提醒自己明早回電 @志明學長 確認體檢時間', mentions_json: JSON.stringify(['@志明學長']), status: 'open', ticket_id: '' }
      ],
      ai_tickets: [
        {
          id: 'TKT-DEMO-01',
          created_at: `${today}T06:05:00+08:00`,
          slot: '早',
          direction: 'ai_to_user',
          target_ai: 'grok',
          category: 'morning_brief',
          payload: '檢視逾期定聯與本週南山活動量進度（已脫敏）',
          status: 'answered',
          claimed_by: 'grok_supervisor',
          answer: '早班戰情回報：\n1. 目前有 1 位 A 級名單逾期定聯，建議優先於 10:00 前完成回訪。\n2. 本週南山銷售進度已累積 11 分，建議今日補足 9 通約訪以拉高面談漏斗。\n3. 產險「火險共保條款」近 14 天已達 24 題、橫跨 3 天、正確率 83%，恭喜擊殺該弱點 Boss！',
          doc_link: '',
          answered_at: `${today}T06:06:00+08:00`
        }
      ],
      briefs: [
        {
          id: 'BRF-DEMO-W1',
          period: 'weekly',
          period_key: `${d5}_${today}`,
          metrics_json: JSON.stringify({ ns_week_pts: 11, hp_actions: 3, month_income: 12000 }),
          narrative: '試用模式週報範例：正式上線後每週日 01:00 由 GAS 自動結算 metrics_json，再由 Grok 監軍填入策略建議。',
          prescriptions_json: JSON.stringify(['每日晨間先完成 1–3 項首發關鍵任務再解鎖娛樂', '維持南山週百分卡 100 分節奏'])
        }
      ]
    },
    calendar_events: [
      {
        event_id: 'CAL-DEMO-1',
        title: '南山早會＆商品研討',
        date: today,
        start_hhmm: '08:30',
        end_hhmm: '10:00',
        start_iso: `${today}T08:30:00+08:00`,
        end_iso: `${today}T10:00:00+08:00`,
        category: 'meeting_class',
        description: '開會上課固定使用石墨灰'
      },
      {
        event_id: 'CAL-DEMO-2',
        title: 'HY.Pingu 北投好日咖啡 報價確認',
        date: today,
        start_hhmm: '14:00',
        end_hhmm: '15:00',
        start_iso: `${today}T14:00:00+08:00`,
        end_iso: `${today}T15:00:00+08:00`,
        category: 'hp_client',
        description: '確認 LINE 官方帳號＋預約系統交付時程'
      },
      {
        event_id: 'CAL-DEMO-3',
        title: '產險題庫＋日文 N5 晚間專注',
        date: today,
        start_hhmm: '20:30',
        end_hhmm: '21:30',
        start_iso: `${today}T20:30:00+08:00`,
        end_iso: `${today}T21:30:00+08:00`,
        category: 'growth_study',
        description: '針對錯題本複習'
      }
    ]
  };
}
