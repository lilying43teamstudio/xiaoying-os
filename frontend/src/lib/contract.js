/**
 * 小穎外部作業系統 v2.4 — 前後端共用動作契約 (Single Source of Truth)
 * frontend/src/App.jsx 與 frontend/api/gas.js 共同引用，杜絕動作名稱分岔
 * （表名常數獨立存放於 tables.js，避免與動作白名單混淆）
 */

export const ACTIONS = {
  // 讀取與同步
  BOOTSTRAP: 'bootstrap',
  SYNC_DELTA: 'syncDelta',
  GET_SUMMARY: 'getSummary',
  GET_SUPERVISOR_REPORT: 'getSupervisorReport',
  GET_CALENDAR_EVENTS: 'getCalendarEvents',
  GET_DUE_MISTAKES: 'getDueMistakes',

  // AI 教練與間隔複習
  AI_LOG_LEARNING_SESSION: 'aiLogLearningSession',
  REVIEW_MISTAKE: 'reviewMistake',

  // 一般寫入
  BATCH_MUTATE: 'batchMutate',
  UPSERT_ROW: 'upsertRow',
  SOFT_DELETE_ROW: 'softDeleteRow',
  RECORD_NS_ACTIVITY: 'recordNsActivity',
  SAVE_DAILY_LOG: 'saveDailyLog',
  RECORD_MONEY_LOG: 'recordMoneyLog',
  ADD_INBOX_ITEM: 'addInboxItem',
  UPSERT_CALENDAR_EVENT: 'upsertCalendarEvent',
  DELETE_CALENDAR_EVENT: 'deleteCalendarEvent',
  CANCEL_CALENDAR_EVENT: 'cancelCalendarEvent',
  // v2.4.6 每日感恩五件事
  LIST_GRATITUDE: 'listGratitude',
  UPSERT_GRATITUDE: 'upsertGratitude',
  DELETE_GRATITUDE: 'deleteGratitude',
  GET_GRATITUDE_PHOTO: 'getGratitudePhoto',
  // v2.4.7 每日任務表
  GET_DAILY_TASKS: 'getDailyTasks',
  ADD_DAILY_TASK: 'addDailyTask',
  TOGGLE_DAILY_TASK: 'toggleDailyTask',
  UPDATE_DAILY_TASK: 'updateDailyTask',
  DELETE_DAILY_TASK: 'deleteDailyTask',
  CARRY_OVER_TASK: 'carryOverTask',
  PULL_YESTERDAY_TASKS: 'pullYesterdayTasks',
  LIST_HABIT_TEMPLATES: 'listHabitTemplates',
  SAVE_HABIT_TEMPLATE: 'saveHabitTemplate',
  UPDATE_CONFIG: 'updateConfig',
  UPDATE_AI_TICKET: 'updateAiTicket',

  // v2.4
  RECORD_HP_ACTIVITY: 'recordHpActivity',
  UNDO_ACTIVITY: 'undoActivity',
  UPDATE_NS_NEXT_CONTACT: 'updateNsNextContact',
  UPDATE_HP_PROJECT: 'updateHpProject',
  UPSERT_AI_TASK: 'upsertAiTask',
  TOGGLE_AI_TASK: 'toggleAiTask',
  CLAIM_REWARD: 'claimReward',
  SET_DAY_MODE: 'setDayMode'
};

export const ALLOWED_CLIENT_ACTIONS = new Set(Object.values(ACTIONS));
