import React, { useState, useMemo } from 'react';
import {
  Brain,
  RotateCcw,
  Copy,
  Check,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ShieldAlert,
  CheckCircle2,
  Zap
} from 'lucide-react';
import {
  LEARNING_SUBJECTS,
  computeWeaknessBosses,
  computeDueMistakes
} from '../lib/scoring.js';

const SUBJECT_BADGE = {
  en: { label: '英文', cls: 'bg-sky-100 text-sky-800', dim: 'grammar' },
  ja: { label: '日文', cls: 'bg-rose-100 text-rose-800', dim: 'grammar' },
  ko: { label: '韓文', cls: 'bg-indigo-100 text-indigo-800', dim: 'grammar' },
  ins: { label: '產險', cls: 'bg-emerald-100 text-emerald-800', dim: 'law' },
  macro: { label: '總經', cls: 'bg-amber-100 text-amber-900', dim: 'macro' },
  英文: { label: '英文', cls: 'bg-sky-100 text-sky-800', dim: 'grammar' },
  日文: { label: '日文', cls: 'bg-rose-100 text-rose-800', dim: 'grammar' },
  韓文: { label: '韓文', cls: 'bg-indigo-100 text-indigo-800', dim: 'grammar' },
  產險: { label: '產險', cls: 'bg-emerald-100 text-emerald-800', dim: 'law' },
  總經: { label: '總經', cls: 'bg-amber-100 text-amber-900', dim: 'macro' }
};

function getSubjectInfo(subj) {
  return SUBJECT_BADGE[subj] || { label: subj || '學習', cls: 'bg-slate-100 text-slate-700', dim: 'practice' };
}

/**
 * MF-9：Grok 範本嚴格遵循契約 v1（session_type: 'practice' + 各科合法 dimension）
 */
function buildGrokTrainingPrompt(subjectLabel, subjectCode, tag, todayStr) {
  const dim = getSubjectInfo(subjectCode).dim || 'practice';
  return [
    `你是我的「${subjectLabel}」AI 教練。請針對弱點標籤「${tag}」出 10 題精選特訓（一題一題互動或一次出題皆可）。`,
    `我作答完畢後，請在結尾額外輸出一塊嚴格符合小穎 OS v2.3 契約 v1 的純 JSON 成績條，方便我直接貼回系統（請勿包含任何個人姓名、手機、Email 或身分證字號）：`,
    '```json',
    JSON.stringify({
      v: 1,
      subject: subjectCode,
      session_type: 'practice',
      date: todayStr,
      duration_min: 15,
      stats: [{ dimension: dim, tag, attempts: 10, correct: 8 }],
      mistakes: [
        {
          dimension: dim,
          tag,
          prompt: '錯題題目或考點摘要（200字內）',
          my_answer: '我當時的錯誤作答',
          answer: '正確答案（100字內）',
          explain: '一句話白話解析',
          count: 1
        }
      ]
    }, null, 2),
    '```'
  ].join('\n');
}

function extractJsonObject(rawText) {
  const s = String(rawText || '').trim();
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first === -1 || last === -1 || last <= first) {
    throw new Error('找不到有效的 JSON 成績條（請確認內容包含 { ... }）');
  }
  return JSON.parse(s.slice(first, last + 1));
}

export default function GrowthPage({
  tables,
  todayStr,
  onReviewMistake,
  onLogLearningSession
}) {
  const [flipped, setFlipped] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // 實戰加分功能 #4：我有 3 分鐘（碎片刷 5 題快速模式）
  const [sprintActive, setSprintActive] = useState(false);
  const [sprintTarget, setSprintTarget] = useState(5);
  const [sprintDoneCount, setSprintDoneCount] = useState(0);
  const [sprintFinished, setSprintFinished] = useState(false);

  // 貼上 Grok 成績條備援框
  const [pasteText, setPasteText] = useState('');
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteStatus, setPasteStatus] = useState(null);

  // 摺疊式手動補登外部模考分數（MF-9：session_type = 'mock' + mock: { test, score, max }）
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualSubject, setManualSubject] = useState('ins');
  const [manualTest, setManualTest] = useState('');
  const [manualScore, setManualScore] = useState('78');
  const [manualMax, setManualMax] = useState('100');
  const [manualDuration, setManualDuration] = useState('45');
  const [manualBusy, setManualBusy] = useState(false);

  const dueMistakes = useMemo(
    () => computeDueMistakes(tables.learning_mistakes || [], todayStr),
    [tables.learning_mistakes, todayStr]
  );

  const weaknessBosses = useMemo(
    () => computeWeaknessBosses(tables.learning_stats || [], todayStr),
    [tables.learning_stats, todayStr]
  );

  const activeQueue = sprintActive ? dueMistakes.slice(0, Math.max(0, sprintTarget - sprintDoneCount)) : dueMistakes;
  const currentCard = activeQueue[0] || null;

  const startThreeMinSprint = () => {
    const count = Math.min(5, dueMistakes.length);
    if (count === 0) return;
    setSprintTarget(count);
    setSprintDoneCount(0);
    setSprintFinished(false);
    setSprintActive(true);
    setFlipped(false);
  };

  const exitSprint = () => {
    setSprintActive(false);
    setSprintFinished(false);
    setSprintDoneCount(0);
  };

  const handleGrade = async (grade) => {
    if (!currentCard || submittingReview) return;
    setSubmittingReview(true);
    setFlipped(false);
    try {
      await onReviewMistake(currentCard.id, grade);
      if (sprintActive) {
        const nextDone = sprintDoneCount + 1;
        setSprintDoneCount(nextDone);
        if (nextDone >= sprintTarget) {
          setSprintFinished(true);
        }
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCopyPrompt = async (w) => {
    const subjObj = LEARNING_SUBJECTS.find((s) => s.code === w.subject || s.label === w.subject);
    const code = subjObj ? subjObj.code : 'ins';
    const label = subjObj ? subjObj.label : w.subject;
    const text = buildGrokTrainingPrompt(label, code, w.tag, todayStr);
    const key = `${w.subject}|${w.tag}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      setPasteStatus({ type: 'error', text: '無法自動複製，請確認瀏覽器剪貼簿權限' });
    }
  };

  const handlePasteSubmit = async (e) => {
    e.preventDefault();
    if (!pasteText.trim() || pasteBusy) return;
    setPasteBusy(true);
    setPasteStatus(null);
    try {
      const parsed = extractJsonObject(pasteText);
      const res = await onLogLearningSession(parsed);
      // MF-4：401 或離線回傳 null / queued 時絕不顯示假成功，也不清空輸入框
      if (!res || res.queued) {
        setPasteStatus({
          type: 'warn',
          text: '已暫存於本機佇列，恢復連線或重新解鎖後將自動補送（SHA-256 去重）。'
        });
        return;
      }
      if (res.deduped) {
        setPasteStatus({ type: 'ok', text: '這筆成績條已匯入過（系統自動冪等去重，不重複計分）。' });
      } else {
        const sCount = res.stats_written ?? (parsed.stats || []).length;
        const mCount = (res.mistakes_created || 0) + (res.mistakes_remissed || 0);
        setPasteStatus({ type: 'ok', text: `匯入完成：寫入 ${sCount} 筆練習數據、更新 ${mCount} 題錯題本。` });
      }
      setPasteText('');
    } catch (err) {
      setPasteStatus({ type: 'error', text: err.message || '成績條格式解析失敗' });
    } finally {
      setPasteBusy(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualTest.trim() || manualBusy) return;
    setManualBusy(true);
    try {
      const res = await onLogLearningSession({
        v: 1,
        subject: manualSubject,
        session_type: 'mock',
        date: todayStr,
        duration_min: Math.max(0, Math.min(300, Number(manualDuration) || 0)),
        mock: {
          test: manualTest.trim(),
          score: Math.max(0, Number(manualScore) || 0),
          max: Math.max(1, Number(manualMax) || 100)
        },
        stats: [],
        mistakes: []
      });
      if (res && !res.queued) {
        setManualTest('');
        setShowManualForm(false);
      }
    } finally {
      setManualBusy(false);
    }
  };

  const totalOpenMistakes = (tables.learning_mistakes || []).filter(
    (m) => !m.is_deleted && String(m.status || 'open') !== 'mastered'
  ).length;
  const totalMastered = (tables.learning_mistakes || []).filter(
    (m) => !m.is_deleted && String(m.status || '') === 'mastered'
  ).length;

  return (
    <div className="space-y-4">
      {/* 1. 頂部主角：今日 AI 教練待複習佇列 (N 題) + 我有 3 分鐘（碎片刷 5 題） */}
      <section className="bg-slate-900 text-white rounded-3xl p-4 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Brain className="w-5 h-5 text-sky-400 shrink-0" />
            <h2 className="font-bold text-sm truncate">
              {sprintActive
                ? `⚡ 3 分鐘快刷模式 (${Math.min(sprintDoneCount, sprintTarget)}/${sprintTarget})`
                : `今日 AI 教練待複習佇列 (${dueMistakes.length} 題)`}
            </h2>
          </div>

          {!sprintActive && dueMistakes.length > 0 ? (
            <button
              type="button"
              onClick={startThreeMinSprint}
              className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black flex items-center gap-1 shrink-0 transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              我有 3 分鐘 → 抽 {Math.min(5, dueMistakes.length)} 題
            </button>
          ) : sprintActive ? (
            <button
              type="button"
              onClick={exitSprint}
              className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold shrink-0"
            >
              返回完整佇列
            </button>
          ) : (
            <span className="text-[11px] text-slate-400 shrink-0">
              進行中 {totalOpenMistakes}・已掌握 {totalMastered}
            </span>
          )}
        </div>

        {sprintActive && sprintFinished ? (
          <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-2xl p-5 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
            <div className="text-sm font-bold text-white">
              3 分鐘碎片快刷完成！剛剛消化了 {sprintTarget} 題最高優先錯題
            </div>
            <div className="text-xs text-emerald-200/80">
              今日還剩 {dueMistakes.length} 題待複習，隨時有空再來一輪。
            </div>
            <div className="flex justify-center gap-2 pt-1">
              {dueMistakes.length > 0 && (
                <button
                  type="button"
                  onClick={startThreeMinSprint}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black"
                >
                  再刷 {Math.min(5, dueMistakes.length)} 題
                </button>
              )}
              <button
                type="button"
                onClick={exitSprint}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold"
              >
                收工
              </button>
            </div>
          </div>
        ) : currentCard ? (
          <div className="bg-slate-800/90 border border-slate-700 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getSubjectInfo(currentCard.subject).cls}`}>
                  {getSubjectInfo(currentCard.subject).label}
                </span>
                {currentCard.tag && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-700 text-slate-200 text-[11px] font-medium">
                    #{currentCard.tag}
                  </span>
                )}
                {Number(currentCard.seen_count || 1) > 1 && Number(currentCard.streak || 0) === 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-400/30 text-[10px] font-bold">
                    再錯 {currentCard.seen_count} 次・優先
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-400">
                連對 {Number(currentCard.streak || 0)}/4・複習 {Number(currentCard.review_count || 0)} 次
              </span>
            </div>

            <div className="text-sm font-semibold text-white leading-relaxed whitespace-pre-wrap">
              {currentCard.prompt || currentCard.summary || '（無題目內容）'}
            </div>

            {currentCard.my_answer && (
              <div className="text-xs text-rose-300/90 bg-rose-950/40 border border-rose-500/20 rounded-xl px-3 py-2">
                上次誤答：{currentCard.my_answer}
              </div>
            )}

            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                點擊翻牌看正確答案與解析
              </button>
            ) : (
              <div className="space-y-3 pt-1 border-t border-slate-700">
                <div className="bg-emerald-950/50 border border-emerald-500/30 rounded-xl p-3 space-y-1">
                  <div className="text-[11px] font-bold text-emerald-300">正確答案</div>
                  <div className="text-sm font-bold text-white whitespace-pre-wrap">
                    {currentCard.answer || currentCard.correction || '（無標準答案）'}
                  </div>
                  {currentCard.explain && (
                    <div className="text-xs text-slate-300 pt-1 whitespace-pre-wrap">
                      {currentCard.explain}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => handleGrade('again')}
                    className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex flex-col items-center disabled:opacity-50"
                  >
                    <span>不會</span>
                    <span className="text-[10px] opacity-80 font-normal">明天重來</span>
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => handleGrade('fuzzy')}
                    className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex flex-col items-center disabled:opacity-50"
                  >
                    <span>模糊</span>
                    <span className="text-[10px] opacity-80 font-normal">3 天後再看</span>
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => handleGrade('good')}
                    className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex flex-col items-center disabled:opacity-50"
                  >
                    <span>記住了</span>
                    <span className="text-[10px] opacity-80 font-normal">
                      {Number(currentCard.streak || 0) >= 3 ? '標記已掌握' : '拉長間隔'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
            <div className="text-sm font-bold text-white">今日 AI 錯題佇列已全部清空</div>
            <div className="text-xs text-slate-400">
              可從下方弱點卡複製 Grok 10 題特訓指令，練完後自動或貼上匯入。
            </div>
          </div>
        )}
      </section>

      {/* 2. 弱點怪清單（附一鍵複製 Grok 10 題特訓指令） */}
      <section className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-500" />
            近 14 天弱點追蹤（擊殺標準：≥20 題・≥3 天・≥80%）
          </h3>
        </div>

        {weaknessBosses.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-4">
            尚無近 14 天練習紀錄，請由 Grok 教練寫入或從下方貼上成績條。
          </div>
        ) : (
          <div className="space-y-2.5">
            {weaknessBosses.map((w) => {
              const info = getSubjectInfo(w.subject);
              const key = `${w.subject}|${w.tag}`;
              const copied = copiedKey === key;
              return (
                <div
                  key={key}
                  className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${info.cls}`}>
                        {info.label}
                      </span>
                      <span className="font-bold text-sm text-slate-900 truncate">{w.tag}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        w.killed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {w.killed ? '已擊殺' : `正確率 ${w.accuracy}%`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      累計 {w.correct}/{w.attempts} 題・練習 {w.distinctDays} 天
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(w)}
                      className="px-2.5 py-1 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white font-semibold flex items-center gap-1 transition-colors"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? '已複製指令' : '複製 Grok 10 題特訓指令'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. 貼上 Grok 成績條（備援輸入框，走 /api/gas aiLogLearningSession） */}
      <section className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm space-y-2.5">
        <div className="flex items-center gap-1.5">
          <ClipboardPaste className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">貼上 Grok 成績條（備援匯入）</h3>
        </div>
        <p className="text-[11px] text-slate-500">
          若當次未走 iPhone 捷徑自動寫入，直接整段複製 Grok 結尾回覆貼入即可，系統會自動擷取 JSON 成績條並寫入錯題本。
        </p>
        <form onSubmit={handlePasteSubmit} className="space-y-2">
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'貼上 Grok 回覆（含 {"v":1,"subject":"ins","session_type":"practice",...}）'}
            className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {pasteStatus && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-center gap-1.5 ${
                pasteStatus.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : pasteStatus.type === 'warn'
                    ? 'bg-amber-50 text-amber-900 border border-amber-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {pasteStatus.type !== 'ok' && <ShieldAlert className="w-4 h-4 shrink-0" />}
              <span>{pasteStatus.text}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={!pasteText.trim() || pasteBusy}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold transition-colors"
          >
            {pasteBusy ? '匯入中…' : '解析並寫入 AI 錯題本'}
          </button>
        </form>
      </section>

      {/* 4. 摺疊藏於底部：手動補登外部模考分數（MF-9：session_type='mock' + mock 物件） */}
      <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowManualForm((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-500 hover:bg-slate-50"
        >
          <span>手動補登外部模考分數（紙本／題庫 App 用）</span>
          {showManualForm ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showManualForm && (
          <form onSubmit={handleManualSubmit} className="px-4 pb-4 pt-1 space-y-2.5 border-t border-slate-100">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={manualSubject}
                onChange={(e) => setManualSubject(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {LEARNING_SUBJECTS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={manualTest}
                onChange={(e) => setManualTest(e.target.value)}
                placeholder="模考名稱（如：產險模擬考 #3）"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">得分 (score)</label>
                <input
                  type="number"
                  min="0"
                  value={manualScore}
                  onChange={(e) => setManualScore(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">滿分 (max)</label>
                <input
                  type="number"
                  min="1"
                  value={manualMax}
                  onChange={(e) => setManualMax(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">時長(分)</label>
                <input
                  type="number"
                  min="0"
                  max="300"
                  value={manualDuration}
                  onChange={(e) => setManualDuration(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!manualTest.trim() || manualBusy}
              className="w-full py-2 rounded-xl bg-slate-900 disabled:opacity-40 text-white text-xs font-bold"
            >
              {manualBusy ? '寫入中…' : '補登本次外部模考成績'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
