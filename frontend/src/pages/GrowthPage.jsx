import React, { useState } from 'react';
import { BookOpen, Skull, CheckCircle2, Eye, Plus, Sparkles } from 'lucide-react';
import {
  LEARNING_SUBJECTS, computeWeaknessBosses, computeBlindSpotCorrelation
} from '../lib/scoring.js';

/**
 * 成長分頁：
 * - 語言與考證能力卡（顯示最近一次模考 mock ＋ 近 14 天練習趨勢）
 * - 弱點 Boss 擊殺條件（近 14 天同標籤 >= 20 題、橫跨 >= 3 天、正確率 >= 80%）
 * - 錯題複習本 (learning_mistakes)
 * - 盲點相關性觀察卡（睡眠／精神分 vs 每日活動分數，累積 >= 28 天才顯示並標註「觀察」）
 */
export default function GrowthPage({
  todayStr,
  learningStats,
  learningMistakes,
  dailyLogs,
  onAddLearningStat,
  onAddMistake
}) {
  const [showLogForm, setShowLogForm] = useState(false);
  const [subject, setSubject] = useState('產險');
  const [sessionType, setSessionType] = useState('practice');
  const [tag, setTag] = useState('');
  const [attempts, setAttempts] = useState('20');
  const [correct, setCorrect] = useState('16');
  const [score, setScore] = useState('');

  const [showMistakeForm, setShowMistakeForm] = useState(false);
  const [mSubject, setMSubject] = useState('產險');
  const [mTag, setMTag] = useState('');
  const [mSummary, setMSummary] = useState('');
  const [mCorrection, setMCorrection] = useState('');

  const activeStats = (learningStats || []).filter((s) => !s.is_deleted);
  const activeMistakes = (learningMistakes || []).filter((m) => !m.is_deleted);
  const weaknessBosses = computeWeaknessBosses(activeStats, todayStr);
  const blindSpot = computeBlindSpotCorrelation(dailyLogs);

  const subjectCards = LEARNING_SUBJECTS.map((subj) => {
    const subjRows = activeStats.filter((s) => s.subject === subj);
    const mocks = subjRows.filter((s) => s.session_type === 'mock').sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const practices = subjRows.filter((s) => s.session_type === 'practice');
    const totalAttempts = practices.reduce((sum, r) => sum + Number(r.attempts || 0), 0);
    const totalCorrect = practices.reduce((sum, r) => sum + Number(r.correct || 0), 0);
    const acc = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null;
    return {
      subject: subj,
      latestMock: mocks[0] || null,
      practiceAttempts: totalAttempts,
      practiceAccuracy: acc
    };
  });

  const handleSaveStat = (e) => {
    e.preventDefault();
    const att = Number(attempts) || 0;
    const cor = Number(correct) || 0;
    const calcScore = score ? Number(score) : (att > 0 ? Math.round((cor / att) * 100) : 0);
    onAddLearningStat({
      date: todayStr,
      session_type: sessionType,
      subject,
      dimension: sessionType === 'mock' ? '模考校準' : '刷題練習',
      tag: tag.trim() || `${subject}綜合`,
      attempts: att,
      correct: cor,
      score: calcScore,
      source: '手動輸入'
    });
    setTag('');
    setScore('');
    setShowLogForm(false);
  };

  const handleSaveMistake = (e) => {
    e.preventDefault();
    if (!mSummary.trim()) return;
    onAddMistake({
      subject: mSubject,
      tag: mTag.trim() || '重點錯題',
      summary: mSummary.trim(),
      correction: mCorrection.trim(),
      next_review_date: todayStr,
      review_count: 0,
      status: 'review'
    });
    setMTag('');
    setMSummary('');
    setMCorrection('');
    setShowMistakeForm(false);
  };

  return (
    <div className="space-y-4">
      {/* 語言／產險／總經能力卡 */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            <h2 className="font-bold text-sm text-slate-900">三語／產險／總經能力卡</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowLogForm((v) => !v)}
            className="px-2.5 py-1 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> 記錄練習/模考
          </button>
        </div>

        {showLogForm && (
          <form onSubmit={handleSaveStat} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select value={subject} onChange={(e) => setSubject(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                {LEARNING_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={sessionType} onChange={(e) => setSessionType(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="practice">刷題練習 (practice)</option>
                <option value="mock">模考校準 (mock)</option>
              </select>
            </div>
            <input type="text" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="弱點標籤（如：火險共保條款 / 多益 Part 5）" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white" />
            <div className="grid grid-cols-3 gap-2">
              <input type="number" value={attempts} onChange={(e) => setAttempts(e.target.value)} placeholder="題數" className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white" />
              <input type="number" value={correct} onChange={(e) => setCorrect(e.target.value)} placeholder="答對數" className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white" />
              <input type="number" value={score} onChange={(e) => setScore(e.target.value)} placeholder="模考分數(選填)" className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white" />
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
              儲存學習紀錄
            </button>
          </form>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          {subjectCards.map((c) => (
            <div key={c.subject} className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="font-bold text-xs text-slate-900">{c.subject}</div>
              <div className="mt-1.5 text-[11px] text-slate-600">
                最近模考：
                <span className="font-bold text-indigo-700">
                  {c.latestMock ? `${c.latestMock.score} 分 (${c.latestMock.date.slice(5)})` : '尚無模考'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                練習趨勢：{c.practiceAttempts > 0 ? `${c.practiceAttempts} 題｜正確率 ${c.practiceAccuracy}%` : '尚無練習'}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 弱點 Boss 擊殺追蹤 */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Skull className="w-4 h-4 text-rose-600" />
            <h3 className="font-bold text-sm text-slate-900">弱點 Boss 擊殺條件</h3>
          </div>
          <span className="text-[10px] text-slate-400">14天 ≥20題・≥3天・≥80%</span>
        </div>

        {weaknessBosses.length === 0 ? (
          <div className="text-xs text-slate-400 py-3 text-center">近 14 天尚無帶標籤的練習紀錄。</div>
        ) : (
          <div className="space-y-2">
            {weaknessBosses.map((wb) => (
              <div key={`${wb.subject}-${wb.tag}`} className={`p-3 rounded-2xl border text-xs ${
                wb.killed ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between font-bold">
                  <span className="text-slate-900">{wb.subject}｜{wb.tag}</span>
                  {wb.killed ? (
                    <span className="text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> 已擊殺</span>
                  ) : (
                    <span className="text-rose-600">攻略中</span>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-600">
                  <span>題數：{wb.attempts}/20</span>
                  <span>天數：{wb.distinctDays}/3</span>
                  <span>正確率：{wb.accuracy}% / 80%</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 錯題複習本 */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">錯題本（間隔複習）</h3>
          <button type="button" onClick={() => setShowMistakeForm((v) => !v)} className="text-xs font-semibold text-indigo-600">
            + 記錯題
          </button>
        </div>

        {showMistakeForm && (
          <form onSubmit={handleSaveMistake} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select value={mSubject} onChange={(e) => setMSubject(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">
                {LEARNING_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input type="text" value={mTag} onChange={(e) => setMTag(e.target.value)} placeholder="標籤" className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white" />
            </div>
            <input type="text" value={mSummary} onChange={(e) => setMSummary(e.target.value)} placeholder="錯題盲點摘要*" className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white" />
            <input type="text" value={mCorrection} onChange={(e) => setMCorrection(e.target.value)} placeholder="正確觀念／口訣" className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white" />
            <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">加入錯題本</button>
          </form>
        )}

        <div className="space-y-2">
          {activeMistakes.map((m) => (
            <div key={m.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs space-y-1">
              <div className="font-bold text-slate-800">[{m.subject}] {m.tag}</div>
              <div className="text-slate-600">{m.summary}</div>
              {m.correction && <div className="text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-xl mt-1">正解：{m.correction}</div>}
            </div>
          ))}
        </div>
      </section>

      {/* 盲點相關性觀察卡（>= 28 天才解鎖並標註「觀察」） */}
      <section className="bg-slate-900 text-white rounded-3xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-amber-400" />
            <h3 className="font-bold text-sm">作息與活動力盲點相關性</h3>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 text-amber-300">僅供觀察</span>
        </div>
        {!blindSpot.ready ? (
          <div className="text-xs text-slate-300">
            為避免小樣本誤判，需累積至少 28 天有效作息與活動分數才顯示觀察結果（目前進度：<span className="font-bold text-white">{blindSpot.count} / 28 天</span>）。
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 text-center mt-2">
            <div className="bg-white/10 rounded-xl p-2.5">
              <div className="text-[10px] text-slate-300">高精神日均分</div>
              <div className="text-lg font-black text-emerald-300">{blindSpot.highEnergyAvgScore}</div>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5">
              <div className="text-[10px] text-slate-300">低精神日均分</div>
              <div className="text-lg font-black text-rose-300">{blindSpot.lowEnergyAvgScore}</div>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5">
              <div className="text-[10px] text-slate-300">平均睡眠</div>
              <div className="text-lg font-black text-sky-300">{blindSpot.avgSleepHours}h</div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
