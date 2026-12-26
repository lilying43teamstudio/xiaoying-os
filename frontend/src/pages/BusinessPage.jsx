import React, { useState } from 'react';
import {
  FileSpreadsheet, Plus, Search, AlertCircle, ChevronRight, Building2, ArrowRight
} from 'lucide-react';
import {
  NS_TIERS, HP_AREAS, HP_PACKAGES, HP_FUNNEL_STAGES, formatNtd
} from '../lib/scoring.js';

/**
 * 業務分頁：南山人壽 (XY_NS) ＋ HY.Pingu (XY_HP) 同頁切換，底層資料嚴格分庫隔離
 */
export default function BusinessPage({
  todayStr,
  nsMetrics,
  nsClients,
  hpClients,
  hpProjects,
  onSelectNsClient,
  onOpenSupervisorReport,
  onAddNsClient,
  onAddHpClientAndProject,
  onAdvanceHpStage
}) {
  const [bizTab, setBizTab] = useState('ns');
  const [search, setSearch] = useState('');

  // 新增南山客戶表單
  const [showAddNs, setShowAddNs] = useState(false);
  const [nsName, setNsName] = useState('');
  const [nsNick, setNsNick] = useState('');
  const [nsTier, setNsTier] = useState('B1');
  const [nsPhone, setNsPhone] = useState('');
  const [nsCadence, setNsCadence] = useState(14);

  // 新增 HY.Pingu 客戶與專案表單
  const [showAddHp, setShowAddHp] = useState(false);
  const [hpBizName, setHpBizName] = useState('');
  const [hpContact, setHpContact] = useState('');
  const [hpArea, setHpArea] = useState('北投');
  const [hpChannel, setHpChannel] = useState('線下');
  const [hpSelectedPkgs, setHpSelectedPkgs] = useState(['品牌官網', 'LINE 官方帳號']);
  const [hpQuote, setHpQuote] = useState('12000');

  const filteredNs = (nsClients || []).filter(
    (c) =>
      !c.is_deleted &&
      (!search ||
        String(c.display_name || '').includes(search) ||
        String(c.nickname || '').includes(search) ||
        String(c.tier || '').toLowerCase().includes(search.toLowerCase()))
  );

  const hpClientMap = Object.fromEntries((hpClients || []).map((c) => [c.id, c]));
  const activeHpProjects = (hpProjects || []).filter((p) => !p.is_deleted && !p.lost_date);

  const getProjectStageIndex = (p) => {
    for (let i = HP_FUNNEL_STAGES.length - 1; i >= 0; i--) {
      if (p[HP_FUNNEL_STAGES[i].dateField]) return i;
    }
    return 0;
  };

  const handleSaveNsClient = (e) => {
    e.preventDefault();
    if (!nsName.trim()) return;
    onAddNsClient({
      display_name: nsName.trim(),
      nickname: nsNick.trim() || nsName.trim(),
      tier: nsTier,
      phone: nsPhone.trim(),
      cadence_days: Number(nsCadence) || 14,
      last_contact_date: todayStr
    });
    setNsName('');
    setNsNick('');
    setNsPhone('');
    setShowAddNs(false);
  };

  const toggleHpPkg = (pkg) => {
    setHpSelectedPkgs((prev) => (prev.includes(pkg) ? prev.filter((x) => x !== pkg) : [...prev, pkg]));
  };

  const handleSaveHp = (e) => {
    e.preventDefault();
    if (!hpBizName.trim()) return;
    onAddHpClientAndProject({
      business_name: hpBizName.trim(),
      contact_name: hpContact.trim(),
      area: hpArea,
      channel: hpChannel,
      packages: hpSelectedPkgs.join(','),
      quote_amount: Number(hpQuote) || 0,
      inquiry_date: todayStr
    });
    setHpBizName('');
    setHpContact('');
    setShowAddHp(false);
  };

  return (
    <div className="space-y-4">
      {/* 雙業務分庫切換器 */}
      <div className="grid grid-cols-2 bg-slate-200/80 p-1 rounded-2xl text-xs font-bold">
        <button
          type="button"
          onClick={() => setBizTab('ns')}
          className={`py-2.5 rounded-xl transition-all ${
            bizTab === 'ns' ? 'bg-slate-900 text-white shadow' : 'text-slate-600'
          }`}
        >
          南山人壽（XY_NS）
        </button>
        <button
          type="button"
          onClick={() => setBizTab('hp')}
          className={`py-2.5 rounded-xl transition-all ${
            bizTab === 'hp' ? 'bg-orange-600 text-white shadow' : 'text-slate-600'
          }`}
        >
          HY.Pingu 接案（XY_HP）
        </button>
      </div>

      {bizTab === 'ns' ? (
        <>
          {/* 南山週／月獨立百分卡 + 主管匯出 */}
          <section className="bg-slate-900 text-white rounded-3xl p-4 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] text-sky-300 font-semibold">週與月獨立計分（月依日期歸月）</div>
                <h2 className="font-bold text-base">南山週／月百分卡</h2>
              </div>
              <button
                type="button"
                onClick={onOpenSupervisorReport}
                className="px-3 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold flex items-center gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                張育銓主管檢視
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white/10 rounded-2xl p-3">
                <div className="text-[11px] text-slate-300">本週銷售百分卡</div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl font-black text-white">{nsMetrics.weekSales.points}</span>
                  <span className="text-xs text-slate-400">/ 100 分</span>
                </div>
                <div className="w-full h-1.5 bg-white/15 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-sky-400 rounded-full" style={{ width: `${Math.min(100, nsMetrics.weekSales.points)}%` }} />
                </div>
              </div>

              <div className="bg-white/10 rounded-2xl p-3">
                <div className="text-[11px] text-slate-300">本月獨立統計 ({nsMetrics.monthKey})</div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl font-black text-emerald-300">{nsMetrics.monthSales.points}</span>
                  <span className="text-xs text-slate-400">/ 400+ 分</span>
                </div>
                <div className="text-[10px] text-slate-300 mt-1.5">
                  季累計淨加權：{formatNtd(nsMetrics.seasonPremium.net)}
                </div>
              </div>
            </div>
          </section>

          {/* 客戶搜尋與新增 */}
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋南山客戶姓名 / 暱稱 / 分級…"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddNs((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> 新增客戶
            </button>
          </div>

          {showAddNs && (
            <form onSubmit={handleSaveNsClient} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">新增南山客戶（ID 前綴 NS-）</div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={nsName} onChange={(e) => setNsName(e.target.value)} placeholder="客戶姓名*" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="text" value={nsNick} onChange={(e) => setNsNick(e.target.value)} placeholder="暱稱（@ 標記用）" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select value={nsTier} onChange={(e) => setNsTier(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  {NS_TIERS.map((t) => <option key={t} value={t}>分級 {t}</option>)}
                </select>
                <input type="tel" value={nsPhone} onChange={(e) => setNsPhone(e.target.value)} placeholder="電話" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="number" value={nsCadence} onChange={(e) => setNsCadence(e.target.value)} placeholder="定聯天數" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                建立客戶卡
              </button>
            </form>
          )}

          {/* 客戶卡列表（點擊開啟抽屜記錄面談以上動作） */}
          <div className="space-y-2.5">
            {filteredNs.map((cli) => {
              const isOverdue = !cli.dnc_flag && cli.next_contact_date && cli.next_contact_date < todayStr;
              return (
                <button
                  key={cli.id}
                  type="button"
                  onClick={() => onSelectNsClient(cli)}
                  className="w-full bg-white border border-slate-200 hover:border-indigo-400 rounded-2xl p-3.5 text-left shadow-sm flex items-center justify-between transition-all"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">{cli.tier || '-'}</span>
                      <span className="font-bold text-sm text-slate-900">{cli.display_name}</span>
                      {isOverdue && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold flex items-center gap-0.5">
                          <AlertCircle className="w-3 h-3" /> 逾期定聯
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      需求：{cli.kyc_n_tag || '待盤點'}｜下次定聯：{cli.next_contact_date || '未排'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </>
      ) : (
        /* HY.Pingu 六階段漏斗視圖 */
        <>
          <section className="bg-gradient-to-br from-orange-600 to-amber-600 text-white rounded-3xl p-4 shadow-md">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[11px] text-orange-100">HY.Pingu 行銷接案六階段漏斗</div>
                <h2 className="font-bold text-base">詢問 → 診斷 → 提案 → 報價 → 成交 → 交付</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddHp((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-white text-orange-700 text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> 新案
              </button>
            </div>
            <div className="grid grid-cols-6 gap-1 text-center">
              {HP_FUNNEL_STAGES.map((st, idx) => {
                const cnt = activeHpProjects.filter((p) => getProjectStageIndex(p) === idx).length;
                return (
                  <div key={st.key} className="bg-black/15 rounded-xl py-2 px-1">
                    <div className="text-base font-black">{cnt}</div>
                    <div className="text-[10px] text-orange-100">{st.label}</div>
                  </div>
                );
              })}
            </div>
          </section>

          {showAddHp && (
            <form onSubmit={handleSaveHp} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">新增 HY.Pingu 商案（ID 前綴 HP-）</div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={hpBizName} onChange={(e) => setHpBizName(e.target.value)} placeholder="店家／品牌名稱*" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="text" value={hpContact} onChange={(e) => setHpContact(e.target.value)} placeholder="聯絡人" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select value={hpArea} onChange={(e) => setHpArea(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  {HP_AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
                <select value={hpChannel} onChange={(e) => setHpChannel(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  <option value="線下">線下開發</option>
                  <option value="線上">線上開發</option>
                </select>
                <input type="number" value={hpQuote} onChange={(e) => setHpQuote(e.target.value)} placeholder="報價金額" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HP_PACKAGES.map((pkg) => (
                  <button
                    key={pkg}
                    type="button"
                    onClick={() => toggleHpPkg(pkg)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      hpSelectedPkgs.includes(pkg) ? 'bg-orange-600 text-white border-orange-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {pkg}
                  </button>
                ))}
              </div>
              <button type="submit" className="w-full py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">
                建立接案漏斗卡
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {activeHpProjects.map((prj) => {
              const cli = hpClientMap[prj.client_id] || {};
              const stageIdx = getProjectStageIndex(prj);
              const stage = HP_FUNNEL_STAGES[stageIdx];
              const nextStage = HP_FUNNEL_STAGES[stageIdx + 1];
              return (
                <div key={prj.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-orange-600" />
                        <span className="font-bold text-sm text-slate-900">{cli.business_name || prj.client_id}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{cli.area || '其他'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        方案：{prj.packages || '-'}｜報價：{formatNtd(prj.quote_amount)}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[11px] font-bold">
                      {stage.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="text-[11px] text-slate-400">
                      免費更新次數：{prj.updates_used || 0}/4{prj.due_date ? `｜預計交付：${prj.due_date}` : ''}
                    </span>
                    {nextStage && (
                      <button
                        type="button"
                        onClick={() => onAdvanceHpStage(prj, nextStage.dateField)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1"
                      >
                        推進至{nextStage.label} <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
