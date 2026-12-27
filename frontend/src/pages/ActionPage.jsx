import React, { useMemo, useState } from 'react';
import { Minus, Plus, Gift, Activity, FileBarChart2 } from 'lucide-react';
import DualScaleBar from '../components/DualScaleBar.jsx';
import BusinessPage from './BusinessPage.jsx';
import { NS_SALES_STEPS, NS_RECRUIT_STEPS, HP_STEPS, computeCompositeTier } from '../lib/scoring.js';

const TABS = [
  { id: 'ns', label: '南山推銷' },
  { id: 'hp', label: 'HY.Pingu 行銷' },
  { id: 'recruit', label: '南山增員' }
];

const LINE_COLOR = { ns: 'bg-sky-500', hp: 'bg-orange-500', recruit: 'bg-purple-400' };
const UNIT_HINT = { meeting: '人', proposal: '件主約', application: '張保單', issued: '張保單' };

/**
 * 行動量表（v2.4）：三條線分開累計，各自顯示日／週／月分數、雙層刻度、件數與漏斗斷點。
 * 只放按鈕與數字，不放話術或教學步驟。
 */
export default function ActionPage({
  tables,
  todayStr,
  scoreboard,
  onRecordActivity,
  onSelectClient,
  onUpsertClient,
  onUpdateNextContact,
  onRevertNsStage,
  onCreateHpDeal,
  onAdvanceHpStage,
  onUpdateHpProject,
  onOpenSupervisorReport
}) {
  const [tab, setTab] = useState('ns');
  const [units, setUnits] = useState(1);
  const [targetId, setTargetId] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const t = scoreboard.targets;
  const line = scoreboard.lines[tab] || { day: 0, week: 0, month: 0, counts_week: {}, counts_month: {}, counts_day: {} };
  const steps = tab === 'recruit' ? NS_RECRUIT_STEPS : tab === 'hp' ? HP_STEPS : NS_SALES_STEPS;
  const funnel = tab === 'recruit' ? null : scoreboard.funnel[tab];

  const nsClients = useMemo(() => (tables.ns_clients || []).filter((c) => !c.is_deleted), [tables.ns_clients]);
  const hpProjects = useMemo(() => (tables.hp_projects || []).filter((p) => !p.is_deleted && p.status !== 'cancelled'), [tables.hp_projects]);
  const hpClientMap = useMemo(() => Object.fromEntries((tables.hp_clients || []).map((c) => [c.id, c])), [tables.hp_clients]);

  const switchTab = (id) => {
    setTab(id);
    setTargetId('');
    setUnits(1);
  };

  const record = async (step) => {
    const key = `${tab}:${step.code}`;
    if (busyKey === key) return;
    setBusyKey(key);
    const payload = { line: tab, step_code: step.code, units: step.standalone ? 1 : units };
    if (targetId) {
      if (tab === 'hp') payload.project_id = targetId;
      else payload.client_id = targetId;
    }
    try {
      await onRecordActivity(payload);
    } finally {
      setTimeout(() => setBusyKey((k) => (k === key ? '' : k)), 400);
    }
  };

  const lineTargets = tab === 'recruit' ? t.recruit : t[tab];
  const isMain = tab !== 'recruit';
  const official = t.scales.official;
  const personal = t.scales.personal;

  return (
    <div className="space-y-4">
      <div className="bg-slate-200/80 p-1 rounded-2xl grid grid-cols-3 gap-1 text-xs font-bold" role="tablist">
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            onClick={() => switchTab(x.id)}
            className={`py-2 rounded-xl transition-all ${tab === x.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {/* 分數卡：日／週／月 + 雙層刻度 */}
      <section className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Activity className="w-4 h-4" />
            {TABS.find((x) => x.id === tab).label}分
            {!isMain && <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-bold">Bonus 加分線・未達標不扣分</span>}
            {t.holiday && <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">今天是假期</span>}
          </div>
          {tab === 'ns' && (
            <button type="button" onClick={onOpenSupervisorReport} className="text-[11px] text-indigo-600 font-bold flex items-center gap-1">
              <FileBarChart2 className="w-3.5 h-3.5" />主管週報
            </button>
          )}
        </div>
        {isMain ? (
          <>
            <DualScaleBar label={`今日（${t.day_mode === 'holiday' ? '假期 0–5 分' : `目標 ${lineTargets.daily}`}）`} value={line.day} official={official.daily} personal={personal.daily} color={LINE_COLOR[tab]} />
            <DualScaleBar label={`本週（達標 ${lineTargets.weekly}・高標 ${lineTargets.weekly_high}）`} value={line.week} official={official.weekly} personal={personal.weekly} personalHigh={personal.weekly_high} prorated={t.week.prorated} color={LINE_COLOR[tab]} />
            <DualScaleBar label={`本月（月標 ${lineTargets.monthly}）`} value={line.month} official={official.monthly} personal={personal.monthly} prorated={t.month.prorated} color={LINE_COLOR[tab]} />
          </>
        ) : (
          <>
            <DualScaleBar label={`本週（Bonus 門檻 ${t.recruit.weekly}）`} value={line.week} official={t.recruit.weekly} personal={0} prorated={t.week.prorated} color={LINE_COLOR.recruit} warn={false} />
            <DualScaleBar label={`本月（Bonus 門檻 ${t.recruit.monthly}）`} value={line.month} official={t.recruit.monthly} personal={0} prorated={t.month.prorated} color={LINE_COLOR.recruit} warn={false} />
          </>
        )}
      </section>

      {/* 計分按鈕 */}
      <section className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <select
            aria-label="計分對象"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">{tab === 'hp' ? '不綁定案件' : '不指定對象'}</option>
            {tab === 'hp'
              ? hpProjects.map((p) => (
                  <option key={p.id} value={p.id}>{(hpClientMap[p.client_id] || {}).business_name || p.id}｜{p.packages || '未指定方案'}</option>
                ))
              : nsClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.display_name}（{computeCompositeTier(c)}）</option>
                ))}
          </select>
          <div className="flex items-center gap-1 shrink-0" aria-label="件數">
            <button type="button" aria-label="件數減一" onClick={() => setUnits((u) => Math.max(1, u - 1))} className="p-2 rounded-xl bg-slate-100"><Minus className="w-3.5 h-3.5" /></button>
            <span className="w-8 text-center text-sm font-black" data-testid="units">{units}</span>
            <button type="button" aria-label="件數加一" onClick={() => setUnits((u) => Math.min(50, u + 1))} className="p-2 rounded-xl bg-slate-100"><Plus className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {steps.filter((s) => !s.standalone).map((s) => (
            <button
              key={s.code}
              type="button"
              disabled={busyKey === `${tab}:${s.code}`}
              onClick={() => record(s)}
              className="py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold disabled:opacity-60 flex flex-col items-center"
            >
              <span>{s.label}</span>
              <span className="text-[10px] font-normal text-slate-300">
                +{s.points * units}{units > 1 && UNIT_HINT[s.code] ? `（${units} ${UNIT_HINT[s.code]}）` : ''}
              </span>
              <span className="text-[10px] font-normal text-slate-400">本週 {line.counts_week?.[s.code] || 0}</span>
            </button>
          ))}
        </div>
        {isMain && (
          <button
            type="button"
            disabled={busyKey === `${tab}:${tab === 'hp' ? 'hp_ask_referral' : 'ask_referral'}`}
            onClick={() => record(steps.find((s) => s.standalone))}
            className="w-full py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Gift className="w-4 h-4" />要求轉介紹 +1
            <span className="font-normal text-emerald-100">（本週 {line.counts_week?.[tab === 'hp' ? 'hp_ask_referral' : 'ask_referral'] || 0}）</span>
          </button>
        )}
        <p className="text-[10px] text-slate-400">
          {tab === 'ns' && '面談起自動往前補記（不補新增準客戶）；轉介紹獨立計分。計分後 5 秒內可復原。'}
          {tab === 'hp' && '實機 DEMO 起自動往前補記（不補新增準客戶）；綁定案件時同案已記過的步驟不重複補。計分後 5 秒內可復原。'}
          {tab === 'recruit' && '初次面談起自動往前補記（不補新增員名單）。計分後 5 秒內可復原。'}
        </p>
      </section>

      {/* 每週漏斗斷點診斷 */}
      {funnel && (
        <section className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-2" aria-label="漏斗斷點診斷">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-800">本週漏斗斷點</div>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${funnel.diagnosis.key === 'ok' || funnel.diagnosis.key === 'holiday' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
              {funnel.diagnosis.label}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1 text-center">
            {funnel.stages.map((s) => (
              <div key={s.code} className="rounded-xl bg-slate-50 py-1.5">
                <div className="text-[10px] text-slate-500 truncate">{s.label}</div>
                <div className="text-xs font-black text-slate-900">{s.actual}</div>
                <div className="text-[9px] text-slate-400">基準 {s.benchmark}</div>
              </div>
            ))}
          </div>
          {funnel.hint && <div className="text-[11px] text-indigo-700 font-bold">→ {funnel.hint}</div>}
        </section>
      )}

      {/* 名單與案件 */}
      {tab !== 'recruit' && (
        <BusinessPage
          section={tab}
          tables={tables}
          todayStr={todayStr}
          onSelectClient={onSelectClient}
          onUpsertClient={onUpsertClient}
          onUpdateNextContact={onUpdateNextContact}
          onRevertNsStage={onRevertNsStage}
          onCreateHpDeal={onCreateHpDeal}
          onAdvanceHpStage={onAdvanceHpStage}
          onUpdateHpProject={onUpdateHpProject}
          onAskHpReferral={(p) => onRecordActivity({ line: 'hp', step_code: 'hp_ask_referral', units: 1, project_id: p.id, client_id: p.client_id || '' })}
        />
      )}
    </div>
  );
}
