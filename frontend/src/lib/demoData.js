import { getLogicalDate, addDays } from './scoring.js';

/**
 * 純 /demo 展示用假資料（嚴格對齊後端真實表名與欄位名，絕不呼叫真實 /api）
 */
export function createDemoState() {
  const today = getLogicalDate();
  const yesterday = addDays(today, -1);
  const tenDaysAgo = addDays(today, -10);
  const inTwoDays = addDays(today, 2);

  return {
    rev: 1,
    tables: {
      system_config: [
        { id: 'CFG-001', config_key: 'mode', config_value: '衝刺' },
        { id: 'CFG-002', config_key: 'backfill_mode', config_value: 'per_event' },
        { id: 'CFG-003', config_key: 'supervisor_name', config_value: '張育銓' }
      ],
      daily_log: [
        {
          id: `DAY-${today}`,
          date: today,
          sleep_time: '23:30',
          wake_time: '07:00',
          sleep_minutes: 450,
          morning_energy: 4,
          routine_json: JSON.stringify([
            { id: 'r1', label: '喝水 500ml + 伸展 5 分鐘', done: true },
            { id: 'r2', label: '盤點今日 9 通約訪名單', done: false }
          ]),
          key_tasks_json: JSON.stringify([
            { id: 't1', label: '完成 2 位 a 級名單約訪', done: false },
            { id: 't2', label: '清空今日 AI 產險錯題佇列', done: false }
          ]),
          mode: '衝刺',
          day_score: 38,
          unlocked: false,
          excused: false
        }
      ],
      ns_clients: [
        {
          id: 'NS-DEMO-1',
          display_name: '林小美',
          nickname: '大學學姐',
          phone: '0912-345-678',
          trust_code: 'a',
          customer_grade: 'B',
          repurchase_1y: 'yes',
          recruit_status: 'p',
          tier: 'B1・p',
          last_contact_date: tenDaysAgo,
          next_contact_date: yesterday,
          cadence_days: 14,
          preferences_notes: '重視實支實付與小孩醫療保障'
        },
        {
          id: 'NS-DEMO-2',
          display_name: '陳志明',
          nickname: '健身房球友',
          phone: '0922-888-111',
          trust_code: 'c',
          customer_grade: '',
          repurchase_1y: '',
          recruit_status: '',
          tier: 'c',
          last_contact_date: today,
          next_contact_date: addDays(today, 7),
          cadence_days: 14,
          preferences_notes: '12 杯咖啡暖身階段'
        }
      ],
      ns_family_members: [],
      ns_cases: [
        {
          id: 'NS-CASE-1',
          client_id: 'NS-DEMO-1',
          product_line: 'A&H',
          proposal_date: yesterday,
          application_date: '',
          issue_date: '',
          annual_premium: 36000,
          weighted_premium: 36000,
          status: '建議書中',
          kyp_notes: '實支實付＋意外日額補強'
        }
      ],
      ns_activities: [
        {
          id: 'NS-ACT-1',
          date: today,
          client_id: 'NS-DEMO-1',
          card: 'sales',
          step_code: 'appt',
          points: 1,
          is_backfill: false,
          note: '約定週四下午喝咖啡聊保單健檢'
        }
      ],
      ns_monthly_plan: [],
      hp_clients: [
        {
          id: 'HP-CLI-1',
          business_name: '北投老字號手沖咖啡',
          area: '北投'
        }
      ],
      hp_projects: [
        {
          id: 'HP-PRJ-1',
          client_id: 'HP-CLI-1',
          packages: '品牌官網',
          quote_amount: 12000,
          inquiry_date: tenDaysAgo,
          diagnosis_date: addDays(today, -8),
          proposal_date: addDays(today, -5),
          quote_date: yesterday,
          won_date: '',
          in_progress_date: '',
          delivered_date: '',
          due_date: inTwoDays
        }
      ],
      hp_activities: [
        { id: 'HP-ACT-1', date: today, type: 'outreach', count: 1 }
      ],
      learning_stats: [
        {
          id: 'LRN-1',
          date: today,
          session_type: 'practice',
          subject: '產險',
          dimension: 'law',
          tag: '火災保險',
          attempts: 10,
          correct: 6,
          score: 60,
          score_max: 100
        }
      ],
      learning_mistakes: [
        {
          id: 'MST-1',
          subject: '產險',
          tag: '火災保險',
          dimension: 'law',
          prompt: '住宅火災保險之「臨時住宿費用」每日最高賠償限額與總限額為何？',
          my_answer: '每日 3,000 元，總限額 10 萬元',
          answer: '每日最高 NT$5,000，每次事故總限額 NT$20 萬',
          explain: '現行住宅火險標準條款規定臨時住宿費用每日最高 5,000 元、最高 20 萬元。',
          summary: '住宅火險臨時住宿費用限額',
          correction: '每日最高 NT$5,000，每次事故總限額 NT$20 萬',
          seen_count: 2,
          streak: 0,
          review_count: 1,
          status: 'open',
          next_review_date: today
        }
      ],
      seasons_boss: [
        {
          id: 'BOSS-S1-MAIN',
          season_no: 1,
          kind: 'main',
          name: 'Season 1 大BOSS｜急迫債務清零',
          target_value: 800000,
          deadline: '2027-07-01',
          conditions_json: '[]',
          shields_json: JSON.stringify([
            { amount: 200000, label: '破盾 I (25%)', broken_date: '' },
            { amount: 400000, label: '破盾 II (50%)', broken_date: '' }
          ]),
          status: 'active'
        }
      ],
      money_logs: [],
      inbox_raw: [],
      ai_tickets: [
        {
          id: 'TKT-DEMO-1',
          slot: '早',
          target_ai: 'grok',
          payload: '請檢視本週產險弱點與今日優先順序',
          status: 'answered',
          answer: '今日優先把「火災保險」錯題卡清空，再完成 2 通 a 級名單約訪！'
        }
      ],
      briefs: []
    },
    calendarEvents: []
  };
}
