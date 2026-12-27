import React, { useMemo, useState } from 'react';
import { Sword, Flame, Gift, Shield, Coins, Trophy, Star, Plus, CheckCircle2, Circle, Pencil, Moon } from 'lucide-react';
import { formatNtd, safeJson } from '../lib/scoring.js';

const DEFAULT_MILESTONES = [
  { id: 'exam_ins', kind: 'exam', label: '產險證照', deadline: '2027-02-28', done: false },
  { id: 'exam_toeic', kind: 'exam', label: '英文 TOEIC 300–400', deadline: '2027-04-30', done: false },
  { id: 'exam_ja', kind: 'exam', label: '日文檢定', deadline: '2027-12-31', done: false },
  { id: 'exam_ko', kind: 'exam', label: '韓文檢定', deadline: '2027-12-31', done: false }
];
const PREMIUM_GOALS = [
  { label: '南山加權保費 150 萬', target: 1500000, deadline: '2027-03-01' },
  { label: '南山加權保費 290 萬', target: 2900000, deadline: '2027-05-31' }
];
const REWARD_LABEL = {
  rest_period: '純休息時段',
  half_day_off: '純放風特權',
  wish_token: '願望進度代幣',
  shield_card: '補簽免死金牌',
  fund_unlock: '基金／額度解鎖',
  wishlist_unlock: '願望兌換解鎖',
  badge: '徽章'
};

function Bar({ pct, cls }) {
  return (
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
      <div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

function describeReward(r) {
  const base = REWARD_LABEL[r.reward_type] || r.reward_type;
  if (r.reward_type === 'rest_period') return `${base} ${r.amount_or_min} 分鐘`;
  if (r.reward_type === 'half_day_off') return Number(r.amount_or_min) >= 1 ? (r.note || '一整天') : `${base}半天（不排課表）`;
  if (r.reward_type === 'wish_token') return `${base} +${r.token_delta}`;
  if (r.reward_type === 'shield_card') return Number(r.token_delta) > 0 ? `${base} +${r.token_delta}` : `${base}（已達持有上限 2 張）`;
  if (r.reward_type === 'fund_unlock') return `${r.note || base}${Number(r.amount_or_min) > 0 ? `：${formatNtd(r.amount_or_min)}` : ''}`;
  return r.note || base;
}

/**
 * BOSS 進度與獎勵櫃（v2.4）：BOSS 進度、三層獎勵解鎖櫃、個人願望清單。
 * 現金類獎勵只顯示「分數達標＋實領淨利提撥上限」，絕不動 80 萬還款本金。
 */
export default function BossPage({
  todayStr,
  tables,
  configMap,
  bossMetrics,
  nsMetrics,
  rewards,
  onRecordMoneyLog,
  onToggleMilestone,
  onClaimReward
}) {
  const [moneyKind, setMoneyKind] = useState('repayment');
  const [moneyAmount, setMoneyAmount] = useState('');
  const [wishId, setWishId] = useState('');
  const [wishTitle, setWishTitle] = useState('');
  const [wishNote, setWishNote] = useState('');
  const [wishGoal, setWishGoal] = useState('');
  const [showWishForm, setShowWishForm] = useState(false);

  const milestones = useMemo(() => {
    const list = safeJson(configMap.boss_milestones_json, null);
    return (Array.isArray(list) ? list : DEFAULT_MILESTONES).filter((m) => m.kind === 'exam');
  }, [configMap.boss_milestones_json]);

  const ledger = useMemo(() => (tables.rewards_ledger || []).filter((r) => !r.is_deleted), [tables.rewards_ledger]);
  const halfDays = ledger.filter((r) => r.reward_type === 'half_day_off' && r.status === 'claimed');
  const badges = ledger.filter((r) => r.reward_type === 'badge');
  const missedDays = rewards.week.flames.filter((f) => f.state === 'out').map((f) => f.date);
  const premium = nsMetrics.seasonPremium?.net || 0;
  const t = rewards.targets;

  const saveMoney = (e) => {
    e.preventDefault();
    const amt = Number(moneyAmount);
    if (!amt) return;
    onRecordMoneyLog({ date: todayStr, kind: moneyKind, source: moneyKind === 'income' ? 'NS' : 'debt', amount: amt });
    setMoneyAmount('');
  };

  const openWish = (w) => {
    setWishId(w ? w.id : '');
    setWishTitle(w ? w.title : '');
    setWishNote(w ? w.note : '');
    setWishGoal(w && w.token_goal ? String(w.token_goal) : '');
    setShowWishForm(true);
  };
  const saveWish = (e) => {
    e.preventDefault();
    onClaimReward({ op: 'upsert_wish', id: wishId || undefined, wishlist_title: wishTitle.trim(), wishlist_note: wishNote.trim(), token_goal: Number(wishGoal || 0) });
    setShowWishForm(false);
  };

  return (
    <div className="space-y-4">
      {/* BOSS 進度 */}
      <section className="bg-slate-900 text-white rounded-3xl p-4 space-y-3 shadow-lg" aria-label="BOSS 進度">
        <div className="flex items-center gap-2 text-sm font-black"><Sword className="w-4 h-4 text-rose-400" />Season 1 BOSS</div>
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]"><span>80 萬急迫債務（2027-07-01）</span><span>剩 {formatNtd(bossMetrics.remainingHp)}</span></div>
          <Bar pct={bossMetrics.clearedPct} cls="bg-rose-500" />
          <div className="text-[10px] text-slate-400">已還 {formatNtd(bossMetrics.effectiveDamage)}・每還 20 萬破盾一次（已破 {rewards.debt.shields_broken} 次）</div>
        </div>
        {PREMIUM_GOALS.map((g) => (
          <div key={g.label} className="space-y-1">
            <div className="flex justify-between text-[11px]"><span>{g.label}（{g.deadline}）</span><span>{formatNtd(premium)}</span></div>
            <Bar pct={(premium / g.target) * 100} cls="bg-sky-500" />
          </div>
        ))}
        <div className="space-y-1.5">
          {milestones.map((m) => (
            <button key={m.id} type="button" onClick={() => onToggleMilestone(m.id)} aria-label={`檢定 ${m.label}`} className="w-full flex items-center gap-2 text-[11px] text-left">
              {m.done ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Circle className="w-4 h-4 text-slate-500" />}
              <span className={m.done ? 'line-through text-slate-400' : ''}>{m.label}</span>
              <span className="ml-auto text-slate-500">{m.deadline}</span>
            </button>
          ))}
          <div className="text-[10px] text-slate-500">日文與韓文：2027 下半年之前考完</div>
        </div>
        <form onSubmit={saveMoney} className="flex gap-1.5 text-xs">
          <select value={moneyKind} onChange={(e) => setMoneyKind(e.target.value)} aria-label="金額類型" className="px-2 py-1.5 rounded-xl bg-slate-800 border border-slate-700">
            <option value="repayment">還款</option>
            <option value="income">實領入帳</option>
          </select>
          <input type="number" value={moneyAmount} onChange={(e) => setMoneyAmount(e.target.value)} placeholder="金額" aria-label="金額" className="flex-1 min-w-0 px-2 py-1.5 rounded-xl bg-slate-800 border border-slate-700" />
          <button type="submit" className="px-3 rounded-xl bg-rose-500 font-bold">記錄</button>
        </form>
      </section>

      {/* 三層獎勵解鎖櫃 */}
      <section className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3" aria-label="獎勵櫃">
        <div className="text-sm font-black text-slate-900 flex items-center gap-1.5"><Trophy className="w-4 h-4 text-amber-500" />獎勵解鎖櫃</div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-2xl bg-emerald-50 p-2.5">
            <div className="font-bold text-emerald-900">今日純休息時段</div>
            <div className="text-slate-700">{rewards.rest.claimed ? '已啟用' : rewards.rest.available ? `可領 ${rewards.rest.available} 分鐘` : '未解鎖'}</div>
            <div className="text-[10px] text-slate-500">{rewards.rest.settle_time} 結算・00:00 前就寢才可帶到隔天</div>
          </div>
          <div className="rounded-2xl bg-orange-50 p-2.5">
            <div className="font-bold text-orange-900 flex items-center gap-1"><Flame className="w-3.5 h-3.5" />本週連勝火苗</div>
            <div className="flex gap-0.5 my-1">
              {rewards.week.flames.map((f) => (
                <span key={f.date} title={f.date} className={`w-3 h-3 rounded-full ${f.state === 'lit' ? 'bg-orange-500' : f.state === 'holiday' ? 'bg-emerald-400' : f.state === 'out' ? 'bg-slate-300' : 'bg-slate-100'}`} />
              ))}
            </div>
            <div className="text-slate-700">{rewards.week.flame_days}/{rewards.week.flame_required} 天・<Moon className="inline w-3 h-3" /> {rewards.week.bedtime_days}/{rewards.week.bedtime_required}</div>
          </div>
          <div className="rounded-2xl bg-sky-50 p-2.5">
            <div className="font-bold text-sky-900">純放風半天特權</div>
            <div className="text-slate-700">持有 {halfDays.length} 次{rewards.week.medal ? `・本週${rewards.week.medal === 'gold' ? '金' : '銀'}牌` : ''}</div>
            {halfDays[0] && <button type="button" onClick={() => onClaimReward({ op: 'use', ledger_id: halfDays[0].id })} className="mt-1 px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold">使用一次</button>}
          </div>
          <div className="rounded-2xl bg-amber-50 p-2.5">
            <div className="font-bold text-amber-900 flex items-center gap-1"><Coins className="w-3.5 h-3.5" />代幣與免死金牌</div>
            <div className="text-slate-700">代幣 {rewards.holdings.tokens} 枚・<Shield className="inline w-3 h-3" /> {rewards.holdings.shield_cards}/{rewards.holdings.shield_cap} 張</div>
            {rewards.holdings.shield_cards > 0 && missedDays[0] && (
              <button type="button" onClick={() => onClaimReward({ op: 'use_shield', date: missedDays[0] })} className="mt-1 px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold">補簽 {missedDays[0].slice(5)}</button>
            )}
          </div>
          <div className="rounded-2xl bg-indigo-50 p-2.5">
            <div className="font-bold text-indigo-900">月度 {t.ns.monthly} 與願望基金</div>
            <div className="text-slate-700">南山 {rewards.month.ns}・HY {rewards.month.hp}</div>
            <div className="text-[10px] text-slate-500">本月實領 {formatNtd(rewards.month.net_income)}・裝備額度上限 {formatNtd(rewards.month.gear_amount)}{rewards.month.prorated ? '・已依假期折算' : ''}</div>
          </div>
          <div className="rounded-2xl bg-purple-50 p-2.5">
            <div className="font-bold text-purple-900">增員 Bonus 徽章</div>
            <div className="text-slate-700">本週 {rewards.week.recruit}/{t.recruit.weekly}・本月 {rewards.month.recruit}/{t.recruit.monthly}</div>
            <div className="text-[10px] text-slate-500">已得徽章 {badges.length} 枚（未達標不扣分）</div>
          </div>
        </div>

        {rewards.claimable.length > 0 ? (
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-700">可以領了</div>
            {rewards.claimable.map((c) => (
              <div key={c.trigger_rule} className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-2.5">
                <Gift className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-900">{c.label}</div>
                  <div className="text-[10px] text-slate-600">{c.rewards.map(describeReward).join('、')}</div>
                </div>
                <button type="button" onClick={() => onClaimReward({ op: 'claim', trigger_rule: c.trigger_rule })} className="px-2.5 py-1 rounded-full bg-amber-500 text-white text-[11px] font-bold shrink-0">領取</button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-slate-400">目前沒有可領的獎勵，達標就會出現在這裡。</div>
        )}
        <div className="text-[10px] text-slate-400">現金類一律「分數達標＋真實入帳淨利提撥上限」，絕不動 80 萬還款本金，也不用未入帳金額預支。</div>
      </section>

      {/* 個人願望清單 */}
      <section className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3" aria-label="個人願望清單">
        <div className="flex items-center justify-between">
          <div className="text-sm font-black text-slate-900 flex items-center gap-1.5"><Star className="w-4 h-4 text-fuchsia-500" />個人願望清單</div>
          <button type="button" onClick={() => openWish(null)} className="px-2.5 py-1 rounded-full bg-fuchsia-600 text-white text-[11px] font-bold flex items-center gap-1"><Plus className="w-3.5 h-3.5" />新增願望</button>
        </div>
        {showWishForm && (
          <form onSubmit={saveWish} className="space-y-2 bg-fuchsia-50 rounded-2xl p-3">
            <input value={wishTitle} onChange={(e) => setWishTitle(e.target.value)} maxLength={60} placeholder="想要的東西或想做的事（沒想好可以先空著）" aria-label="願望名稱" className="w-full px-3 py-2 rounded-xl border border-fuchsia-200 text-xs" />
            <input value={wishNote} onChange={(e) => setWishNote(e.target.value)} maxLength={200} placeholder="備註（選填）" aria-label="願望備註" className="w-full px-3 py-2 rounded-xl border border-fuchsia-200 text-xs" />
            <div className="flex gap-2">
              <input type="number" min="0" value={wishGoal} onChange={(e) => setWishGoal(e.target.value)} placeholder="需要幾枚代幣（選填）" aria-label="需要代幣" className="flex-1 px-3 py-2 rounded-xl border border-fuchsia-200 text-xs" />
              <button type="submit" className="px-3 rounded-xl bg-fuchsia-600 text-white text-xs font-bold">儲存願望</button>
            </div>
          </form>
        )}
        {rewards.wishes.length === 0 && !showWishForm && <div className="text-[11px] text-slate-400">還沒有願望。月標 600、還債里程碑、考過檢定都會解鎖兌換資格。</div>}
        {rewards.wishes.map((w) => (
          <div key={w.id} className="rounded-2xl border border-slate-200 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 truncate">{w.title || '（還沒想好）'}</div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${w.status === 'redeemed' ? 'bg-slate-200 text-slate-600' : w.status === 'unlocked' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                {w.status === 'redeemed' ? '已兌換' : w.status === 'unlocked' ? '已解鎖・可兌換' : '未解鎖'}
              </span>
            </div>
            {w.note && <div className="text-[11px] text-slate-500">{w.note}</div>}
            {w.token_goal > 0 && (
              <div className="space-y-0.5">
                <Bar pct={(w.token_progress / w.token_goal) * 100} cls="bg-fuchsia-500" />
                <div className="text-[10px] text-slate-500">代幣 {w.token_progress}/{w.token_goal}</div>
              </div>
            )}
            <div className="flex gap-1.5">
              {w.status !== 'redeemed' && <button type="button" onClick={() => openWish(w)} aria-label={`編輯願望-${w.id}`} className="px-2 py-0.5 rounded-lg bg-slate-100 text-[10px] font-bold flex items-center gap-1"><Pencil className="w-3 h-3" />編輯</button>}
              {w.status === 'unlocked' && <button type="button" onClick={() => onClaimReward({ op: 'redeem_wish', id: w.id })} className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold">兌換</button>}
            </div>
          </div>
        ))}
        <div className="text-[10px] text-slate-400">涉及花錢的願望只從真實入帳淨利提撥，不動 80 萬還款本金。</div>
      </section>
    </div>
  );
}
