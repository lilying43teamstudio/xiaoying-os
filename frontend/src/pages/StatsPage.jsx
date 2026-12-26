import React, { useMemo, useState } from 'react';
import {
  Sword, Shield, Flame, Plus, CheckCircle2, Circle, FileSpreadsheet, Calendar
} from 'lucide-react';
import { addDays, formatNtd, safeJson } from '../lib/scoring.js';

/**
 * 戰績分頁：
 * 1. 大 BOSS 血條（嚴格區分「攻擊力 = 入帳 income」與「BOSS 血量 = 80 萬 - 實際還款 repayment + adjust」）
 * 2. 四隻 Season 1 小 BOSS（支援多條件 A+B 各自計時與勾選）＋ 支援無限接力 Season 2+
 * 3. 365 天活動熱力圖（依當日快照分數著色，不計分日 excused 顯示灰色）
 * 4. 張育銓主管週／月報表一鍵入口
 */
export default function StatsPage({
  todayStr,
  bossMetrics,
  dailyLogs,
  onRecordMoneyLog,
  onToggleMiniBossCondition,
  onOpenSupervisorReport
}) {
  const [showMoneyForm, setShowMoneyForm] = useState(false);
  const [moneyKind, setMoneyKind] = useState('repayment');
  const [moneySource, setMoneySource] = useState('NS');
  const [moneyAmount, setMoneyAmount] = useState('');

  const shields = safeJson(bossMetrics.mainBoss?.shields_json, []);

  // 近 105 天（15 週 x 7 天，手機單手好讀，支援 365 天資料累積）
  const heatmapDays = useMemo(() => {
    const logMap = Object.fromEntries((dailyLogs || []).map((l) => [l.date, l]));
    const arr = [];
    for (let i = 104; i >= 0; i--) {
      const d = addDays(todayStr, -i);
      const row = logMap[d];
      arr.push({
        date: d,
        excused: Boolean(row?.excused),
        score: Number(row?.day_score || 0)
      });
    }
    return arr;
  }, [dailyLogs, todayStr]);

  const getCellColor = (cell) => {
    if (cell.excused) return 'bg-slate-300'; // 不計分日顯示灰色
    if (cell.score >= 85) return 'bg-emerald-600';
    if (cell.score >= 60) return 'bg-emerald-400';
    if (cell.score >= 25) return 'bg-emerald-200';
    return 'bg-slate-100';
  };

  const handleSaveMoney = (e) => {
    e.preventDefault();
    const amt = Number(moneyAmount);
    if (!amt) return;
    onRecordMoneyLog({
      date: todayStr,
      kind: moneyKind,
      source: moneySource,
      amount: amt,
      boss_id: bossMetrics.mainBoss?.id || 'BOSS-S1-MAIN'
    });
    setMoneyAmount('');
    setShowMoneyForm(false);
  };

  return (
    <div className="space-y-4">
      {/* 大 BOSS 血條卡片 */}
      <section className="bg-gradient-to-br from-slate-900 via-rose-950 to-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] text-rose-300 font-semibold flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> 期限：{bossMetrics.mainBoss?.deadline || '2027-07-01'}
            </div>
            <h2 className="font-black text-base mt-0.5">{bossMetrics.mainBoss?.name || 'Season 1 大BOSS｜急迫債務清零'}</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowMoneyForm((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> 記帳/還款
          </button>
        </div>

        {/* 剩餘血量進度條 */}
        <div>
          <div className="flex items-baseline justify-between text-xs mb-1">
            <span className="text-rose-200">BOSS 剩餘血量（未清債務）</span>
            <span className="font-mono font-black text-base text-white">
              {formatNtd(bossMetrics.remainingHp)} <span className="text-xs font-normal text-slate-400">/ {formatNtd(bossMetrics.target)}</span>
            </span>
          </div>
          <div className="w-full h-3.5 bg-white/10 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-amber-400 rounded-full transition-all duration-500"
              style={{ width: `${bossMetrics.hpPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-slate-300 mt-1">
            <span>已實際還款：{formatNtd(bossMetrics.effectiveDamage)}（進度 {bossMetrics.clearedPct}%）</span>
            <span>剩餘 {bossMetrics.hpPct}%</span>
          </div>
        </div>

        {/* 嚴格區分：攻擊力（入帳） vs 破盾進度 */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div className="bg-white/10 rounded-2xl p-3">
            <div className="text-[11px] text-amber-300 flex items-center gap-1 font-semibold">
              <Sword className="w-3.5 h-3.5" /> 本月攻擊力（真實入帳）
            </div>
            <div className="font-mono text-lg font-black mt-0.5">{formatNtd(bossMetrics.monthAttackIncome)}</div>
            <div className="text-[10px] text-slate-300">本週入帳：{formatNtd(bossMetrics.weekAttackIncome)}</div>
          </div>
          <div className="bg-white/10 rounded-2xl p-3">
            <div className="text-[11px] text-sky-300 flex items-center gap-1 font-semibold">
              <Shield className="w-3.5 h-3.5" /> 破盾里程碑
            </div>
            <div className="flex gap-1 mt-1.5">
              {shields.map((sh, i) => {
                const broken = bossMetrics.effectiveDamage >= Number(sh.amount || 0);
                return (
                  <div
                    key={i}
                    title={sh.label}
                    className={`flex-1 h-2.5 rounded-full ${broken ? 'bg-emerald-400' : 'bg-white/15'}`}
                  />
                );
              })}
            </div>
            <div className="text-[10px] text-slate-300 mt-1.5">
              已破 {shields.filter((sh) => bossMetrics.effectiveDamage >= Number(sh.amount || 0)).length} / {shields.length} 盾
            </div>
          </div>
        </div>

        {showMoneyForm && (
          <form onSubmit={handleSaveMoney} className="bg-white text-slate-900 rounded-2xl p-3.5 space-y-2.5 mt-2">
            <div className="text-xs font-bold">新增金流紀錄（嚴格區分入帳與還款）</div>
            <div className="grid grid-cols-3 gap-2">
              <select value={moneyKind} onChange={(e) => setMoneyKind(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="repayment">實際還款（扣血）</option>
                <option value="income">真實入帳（攻擊力）</option>
                <option value="adjust">對帳調整</option>
              </select>
              <select value={moneySource} onChange={(e) => setMoneySource(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="NS">南山佣金</option>
                <option value="HP">HY.Pingu 收款</option>
                <option value="other">其他</option>
              </select>
              <input type="number" value={moneyAmount} onChange={(e) => setMoneyAmount(e.target.value)} placeholder="金額 NT$" className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
              寫入 money_logs
            </button>
          </form>
        )}
      </section>

      {/* Season 1 四隻小 BOSS */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Season 1 階段小 BOSS（4 關卡）</h3>
          <span className="text-[10px] text-slate-400">可接力 Season 2+</span>
        </div>
        <div className="space-y-2.5">
          {bossMetrics.miniBosses.map((mb) => {
            const conds = safeJson(mb.conditions_json, []);
            const doneCount = conds.filter((c) => c.done).length;
            return (
              <div key={mb.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs text-slate-900">{mb.name}</div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                    {doneCount}/{conds.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {conds.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onToggleMiniBossCondition(mb, c.id)}
                      className="w-full flex items-center gap-2 text-left text-xs text-slate-700"
                    >
                      {c.done ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Circle className="w-4 h-4 text-slate-400 shrink-0" />}
                      <span className={c.done ? 'line-through text-slate-400' : ''}>{c.label}</span>
                    </button>
                  ))}
                </div>
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> 期限：{mb.deadline}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 365 天活動熱力圖（近 15 週高密度顯示） */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">每日執行熱力圖（不改寫過去模式快照）</h3>
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 inline-block" /> 不計分
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-200 inline-block ml-1" /> 低
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block ml-1" /> 達標
          </div>
        </div>
        <div className="grid grid-cols-15 gap-1" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>
          {heatmapDays.map((cell) => (
            <div
              key={cell.date}
              title={`${cell.date}：${cell.excused ? '不計分日' : `${cell.score} 分`}`}
              className={`aspect-square rounded-[4px] ${getCellColor(cell)}`}
            />
          ))}
        </div>
      </section>

      {/* 主管週／月報表快捷按鈕 */}
      <button
        type="button"
        onClick={onOpenSupervisorReport}
        className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 shadow"
      >
        <FileSpreadsheet className="w-4 h-4 text-sky-400" />
        開啟「張育銓主管」週／月活動與轉換率報表
      </button>
    </div>
  );
}
