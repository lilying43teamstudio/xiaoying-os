import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  Plus,
  Search,
  FileBarChart2,
  AlertTriangle,
  Pencil,
  CheckCircle2,
  ChevronRight,
  X,
  Undo2,
  Ban,
  Trash2,
  CalendarClock,
  Check,
  Gift
} from 'lucide-react';
import {
  NS_TRUST_GRID,
  NS_CUSTOMER_GRADES,
  NS_REPURCHASE_OPTIONS,
  NS_RECRUIT_STATUS_OPTIONS,
  HP_AREAS,
  HP_PACKAGES,
  HP_FUNNEL_STAGES,
  HP_SOURCES,
  NS_SALES_STEPS,
  computeCompositeTier,
  formatQuote,
  addDays
} from '../lib/scoring.js';

function getCurrentHpStageIndex(proj) {
  let idx = 0;
  HP_FUNNEL_STAGES.forEach((st, i) => {
    if (proj[st.dateField]) idx = i;
  });
  return idx;
}

/**
 * v2.4 名單與案件（嵌在行動量表裡）：section = 'ns' 南山名單、'hp' HY.Pingu 案件
 * - 南山下次定聯：可點日期，附 +3／+7／+14 天與清除，同步 Aiteam 日曆
 * - 南山階段回退：撤回該客戶最近一次（非補記）計分，補記一起撤回
 * - HY.Pingu：報價選填（未填顯示「尚未報價」）、來源含「親友轉介紹」、階段可回退、案件可編輯／取消／軟刪除
 */
export default function BusinessPage({
  section = 'ns',
  tables,
  todayStr,
  onSelectClient,
  onUpsertClient,
  onUpdateNextContact,
  onRevertNsStage,
  onCreateHpDeal,
  onAdvanceHpStage,
  onUpdateHpProject,
  onAskHpReferral
}) {
  const subTab = section;
  const [askingId, setAskingId] = useState('');

  // 已要求轉介紹的案件：從 hp_activities 認（重整後仍在；Undo 後自動恢復可按）
  const askedProjectIds = useMemo(() => {
    const set = new Set();
    (tables?.hp_activities || []).forEach((a) => {
      if (!a.is_deleted && a.type === 'hp_ask_referral' && a.project_code) set.add(a.project_code);
    });
    return set;
  }, [tables]);

  const askReferral = async (p) => {
    if (!onAskHpReferral || askingId || askedProjectIds.has(p.id) || p.status === 'cancelled') return;
    setAskingId(p.id);
    try {
      await onAskHpReferral(p);
    } finally {
      setTimeout(() => setAskingId(''), 400);
    }
  };
  const [editingProjectId, setEditingProjectId] = useState('');
  const [editQuote, setEditQuote] = useState('');
  const [editPkg, setEditPkg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // 南山新增／編輯名單表單（嚴格拆成 4 欄，A1/A2/B1/B2 絕不出現於手選下拉）
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClientId, setEditingClientId] = useState('');
  const [cliName, setCliName] = useState('');
  const [cliNickname, setCliNickname] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [trustCode, setTrustCode] = useState('a');
  const [customerGrade, setCustomerGrade] = useState('');
  const [repurchase1y, setRepurchase1y] = useState('under_1y');
  const [recruitStatus, setRecruitStatus] = useState('');
  const [cliNotes, setCliNotes] = useState('');

  // HY.Pingu 新增案件表單（MF-2：先寫 hp_clients 再寫 hp_projects）
  const [showHpForm, setShowHpForm] = useState(false);
  const [hpName, setHpName] = useState('');
  const [hpArea, setHpArea] = useState('北投');
  const [hpPkg, setHpPkg] = useState('品牌官網');
  const [hpQuote, setHpQuote] = useState('');
  const [hpSource, setHpSource] = useState(HP_SOURCES[0]);

  // 每位客戶最近一次「非補記」的南山推銷計分（供階段回退）
  const latestNsAct = useMemo(() => {
    const map = {};
    (tables.ns_activities || []).forEach((a) => {
      if (a.is_deleted || a.card === 'recruit' || a.is_backfill === true || a.is_backfill === 'TRUE' || !a.client_id) return;
      const prev = map[a.client_id];
      if (!prev || String(a.date) >= String(prev.date)) map[a.client_id] = a;
    });
    return map;
  }, [tables.ns_activities]);
  const stepLabel = (code) => (NS_SALES_STEPS.find((x) => x.code === code) || {}).label || code;

  const nsClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (tables.ns_clients || [])
      .filter((c) => !c.is_deleted)
      .filter((c) => {
        if (!q) return true;
        return (
          String(c.display_name || '').toLowerCase().includes(q) ||
          String(c.nickname || '').toLowerCase().includes(q) ||
          computeCompositeTier(c).toLowerCase().includes(q)
        );
      });
  }, [tables.ns_clients, searchQuery]);

  const hpClientMap = useMemo(
    () => Object.fromEntries((tables.hp_clients || []).filter((c) => !c.is_deleted).map((c) => [c.id, c])),
    [tables.hp_clients]
  );

  const hpProjects = useMemo(
    () => (tables.hp_projects || []).filter((p) => !p.is_deleted),
    [tables.hp_projects]
  );

  const openNewClientModal = () => {
    setEditingClientId('');
    setCliName('');
    setCliNickname('');
    setCliPhone('');
    setTrustCode('a');
    setCustomerGrade('');
    setRepurchase1y('under_1y');
    setRecruitStatus('');
    setCliNotes('');
    setShowClientModal(true);
  };

  const openEditClientModal = (c, e) => {
    e.stopPropagation();
    setEditingClientId(c.id);
    setCliName(c.display_name || '');
    setCliNickname(c.nickname || '');
    setCliPhone(c.phone || '');
    setTrustCode(c.trust_code || 'a');
    setCustomerGrade(c.customer_grade || '');
    setRepurchase1y(c.repurchase_1y || 'under_1y');
    setRecruitStatus(c.recruit_status || '');
    setCliNotes(c.preferences_notes || '');
    setShowClientModal(true);
  };

  const previewTier = computeCompositeTier({
    trust_code: trustCode,
    customer_grade: customerGrade,
    repurchase_1y: customerGrade === 'A' || customerGrade === 'B' ? repurchase1y : '',
    recruit_status: recruitStatus
  });

  const handleSaveClient = async (e) => {
    e.preventDefault();
    if (!cliName.trim() || !trustCode) return;
    await onUpsertClient({
      id: editingClientId || undefined,
      display_name: cliName.trim(),
      nickname: cliNickname.trim(),
      phone: cliPhone.trim(),
      trust_code: trustCode,
      customer_grade: customerGrade,
      repurchase_1y: customerGrade === 'A' || customerGrade === 'B' ? repurchase1y : '',
      recruit_status: recruitStatus,
      tier: previewTier,
      preferences_notes: cliNotes.trim()
    });
    setShowClientModal(false);
  };

  const handleCreateHpProject = async (e) => {
    e.preventDefault();
    if (!hpName.trim()) return;
    await onCreateHpDeal({
      business_name: hpName.trim(),
      area: hpArea,
      packages: hpPkg,
      source: hpSource,
      // 報價選填：沒填就存空字串（顯示「尚未報價」），不存 0
      quote_amount: String(hpQuote).trim() === '' ? '' : Number(hpQuote),
      inquiry_date: todayStr
    });
    setHpName('');
    setHpQuote('');
    setShowHpForm(false);
  };

  const handleAdvanceHpStage = async (proj, targetStage) => {
    if (proj[targetStage.dateField]) return;
    await onAdvanceHpStage(proj, targetStage);
  };

  const startEditProject = (p) => {
    setEditingProjectId(p.id);
    setEditQuote(p.quote_amount === '' || p.quote_amount === null || p.quote_amount === undefined || Number(p.quote_amount) === 0 ? '' : String(p.quote_amount));
    setEditPkg(p.packages || HP_PACKAGES[0]);
  };
  const saveEditProject = async (p) => {
    await onUpdateHpProject(p, 'edit', { quote_amount: editQuote.trim(), packages: editPkg });
    setEditingProjectId('');
  };

  return (
    <div className="space-y-4">
      {subTab === 'ns' ? (
        <div className="space-y-4">
          {/* 搜尋與新增南山名單 */}
          <div className="flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋姓名、暱稱或分級（如 B1・p）…"
                className="w-full pl-9 pr-3 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <button
              type="button"
              onClick={openNewClientModal}
              className="px-3.5 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-4 h-4" />
              新增名單
            </button>
          </div>

          {/* 客戶清單 */}
          <div className="space-y-2">
            {nsClients.length === 0 ? (
              <div className="bg-white rounded-3xl p-6 text-center text-xs text-slate-400 border border-slate-200">
                尚未建立南山名單，點擊右上角「新增名單」開始。
              </div>
            ) : (
              nsClients.map((c) => {
                const badge = computeCompositeTier(c);
                const overdue = !c.dnc_flag && c.next_contact_date && c.next_contact_date < todayStr;
                return (
                  <div
                    key={c.id}
                    onClick={() => onSelectClient(c)}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm hover:border-indigo-300 cursor-pointer flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-xs font-extrabold shrink-0">
                          {badge}
                        </span>
                        <span className="font-bold text-sm text-slate-900 truncate">{c.display_name}</span>
                        {c.nickname && (
                          <span className="text-xs text-slate-400 truncate">({c.nickname})</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
                        <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                        <span>下次定聯</span>
                        <input
                          type="date"
                          aria-label={`下次定聯日期-${c.id}`}
                          value={c.next_contact_date || ''}
                          onChange={(e) => onUpdateNextContact(c, e.target.value)}
                          className="px-1.5 py-0.5 rounded-lg border border-slate-200 text-[11px] bg-white"
                        />
                        {[3, 7, 14].map((n) => (
                          <button
                            key={n}
                            type="button"
                            aria-label={`定聯 +${n} 天-${c.id}`}
                            onClick={() => onUpdateNextContact(c, addDays(todayStr, n))}
                            className="px-1.5 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 font-bold text-[10px]"
                          >
                            +{n}
                          </button>
                        ))}
                        {c.next_contact_date && (
                          <button
                            type="button"
                            aria-label={`清除定聯-${c.id}`}
                            onClick={() => onUpdateNextContact(c, '')}
                            className="px-1.5 py-0.5 rounded-lg bg-slate-100 text-slate-500 text-[10px]"
                          >
                            清除
                          </button>
                        )}
                        {overdue && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                            已逾期
                          </span>
                        )}
                      </div>
                      {latestNsAct[c.id] && (
                        <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <span>目前階段：{stepLabel(latestNsAct[c.id].step_code)}（{latestNsAct[c.id].date}）</span>
                          <button
                            type="button"
                            aria-label={`南山階段回退-${c.id}`}
                            onClick={() => onRevertNsStage(latestNsAct[c.id])}
                            className="px-1.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold flex items-center gap-0.5"
                          >
                            <Undo2 className="w-3 h-3" />回退
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => openEditClientModal(c, e)}
                        title="編輯分級與基本資料"
                        className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-slate-300" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* HY.Pingu 7 階段獨立漏斗（MF-2：hp_clients + hp_projects） */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-orange-600" />
                HY.Pingu 案件
              </h2>
              <p className="text-[11px] text-slate-500">
                新增準客戶 → 實機 DEMO → 正式報價 → 收訂開工 → 製作中 → 交機收尾款（報價確認、製作中不計分）
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHpForm((v) => !v)}
              className="px-3 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-4 h-4" />
              新案件
            </button>
          </div>

          {showHpForm && (
            <form
              onSubmit={handleCreateHpProject}
              className="bg-white rounded-3xl p-4 border border-orange-200 shadow-sm space-y-2.5"
            >
              <div className="text-xs font-bold text-slate-800">建立 HY.Pingu 新商機</div>
              <input
                type="text"
                value={hpName}
                onChange={(e) => setHpName(e.target.value)}
                placeholder="店家／品牌名稱（如：北投老字號咖啡）"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={hpArea}
                  onChange={(e) => setHpArea(e.target.value)}
                  className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {HP_AREAS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
                <select
                  value={hpPkg}
                  onChange={(e) => setHpPkg(e.target.value)}
                  className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {HP_PACKAGES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="number"
                  value={hpQuote}
                  onChange={(e) => setHpQuote(e.target.value)}
                  placeholder="報價（選填）"
                  aria-label="報價（選填）"
                  className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <select
                aria-label="客戶來源"
                value={hpSource}
                onChange={(e) => setHpSource(e.target.value)}
                className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {HP_SOURCES.map((x) => (
                  <option key={x} value={x}>來源：{x}</option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold"
              >
                新增為準客戶
              </button>
            </form>
          )}

          <div className="space-y-3">
            {hpProjects.length === 0 ? (
              <div className="bg-white rounded-3xl p-6 text-center text-xs text-slate-400 border border-slate-200">
                目前無 HY.Pingu 案件，點擊右上角「新案件」建立。
              </div>
            ) : (
              hpProjects.map((p) => {
                const curIdx = getCurrentHpStageIndex(p);
                const nextStage = HP_FUNNEL_STAGES[curIdx + 1] || null;
                const cli = hpClientMap[p.client_id] || {};
                const displayName = cli.business_name || p.client_id || '未命名客戶';
                const displayArea = cli.area || '北投';
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-800 text-[10px] font-bold">
                            {displayArea}
                          </span>
                          <span className="font-bold text-sm text-slate-900">{displayName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {p.packages || '未指定方案'}・{formatQuote(p.quote_amount) === '尚未報價' ? '尚未報價' : `報價 ${formatQuote(p.quote_amount)}`}
                          {cli.source ? `・${cli.source}` : ''}
                          {p.won_date ? `・成交日 ${p.won_date}` : ''}
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${p.status === 'cancelled' ? 'bg-slate-200 text-slate-500' : 'bg-slate-900 text-white'}`}>
                        {p.status === 'cancelled' ? '已取消' : (HP_FUNNEL_STAGES[curIdx]?.label || '新增準客戶')}
                      </span>
                    </div>

                    {/* 回退／編輯／取消／刪除 */}
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <button type="button" aria-label={`HY 階段回退-${p.id}`} disabled={curIdx === 0} onClick={() => onUpdateHpProject(p, 'revert')} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold disabled:opacity-40 flex items-center gap-1"><Undo2 className="w-3 h-3" />回退一階</button>
                      <button type="button" aria-label={`HY 編輯-${p.id}`} onClick={() => startEditProject(p)} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center gap-1"><Pencil className="w-3 h-3" />編輯</button>
                      <button type="button" aria-label={`HY ${p.status === 'cancelled' ? '恢復' : '取消'}-${p.id}`} onClick={() => onUpdateHpProject(p, p.status === 'cancelled' ? 'reactivate' : 'cancel')} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center gap-1"><Ban className="w-3 h-3" />{p.status === 'cancelled' ? '恢復案件' : '取消案件'}</button>
                      {confirmDeleteId === p.id ? (
                        <span className="flex items-center gap-1">
                          <button type="button" onClick={() => { setConfirmDeleteId(''); onUpdateHpProject(p, 'delete'); }} className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold">確定刪除</button>
                          <button type="button" onClick={() => setConfirmDeleteId('')} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600">不刪</button>
                        </span>
                      ) : (
                        <button type="button" aria-label={`HY 刪除-${p.id}`} onClick={() => setConfirmDeleteId(p.id)} className="px-2 py-1 rounded-lg bg-slate-100 text-rose-600 font-bold flex items-center gap-1"><Trash2 className="w-3 h-3" />刪除</button>
                      )}
                    </div>
                    {/* 要求轉介紹：獨立功能格（+1、不動 6 階段主進度、5 秒可復原） */}
                    {(() => {
                      const asked = askedProjectIds.has(p.id);
                      const cancelled = p.status === 'cancelled';
                      const wonIdx = HP_FUNNEL_STAGES.findIndex((st) => st.key === 'won');
                      const highlight = !asked && !cancelled && curIdx >= wonIdx;
                      return (
                        <button
                          type="button"
                          aria-label={`HY 要求轉介紹-${p.id}`}
                          aria-pressed={asked}
                          disabled={asked || cancelled || askingId === p.id}
                          onClick={() => askReferral(p)}
                          className={`w-full py-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            asked
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : cancelled
                                ? 'bg-slate-100 text-slate-400'
                                : highlight
                                  ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300'
                                  : 'bg-white text-emerald-700 border border-emerald-300'
                          }`}
                        >
                          {asked ? (
                            <><Check className="w-4 h-4" />已要求轉介紹</>
                          ) : (
                            <><Gift className="w-4 h-4" />要求轉介紹 +1</>
                          )}
                        </button>
                      );
                    })()}

                    {editingProjectId === p.id && (
                      <div className="grid grid-cols-3 gap-2 bg-orange-50 border border-orange-200 rounded-2xl p-2.5">
                        <select value={editPkg} onChange={(e) => setEditPkg(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">
                          {HP_PACKAGES.map((x) => <option key={x} value={x}>{x}</option>)}
                        </select>
                        <input type="number" aria-label="編輯報價" value={editQuote} onChange={(e) => setEditQuote(e.target.value)} placeholder="報價（可留空）" className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs" />
                        <button type="button" onClick={() => saveEditProject(p)} className="rounded-xl bg-orange-600 text-white text-xs font-bold">儲存</button>
                      </div>
                    )}

                    {/* 7 階段進度條 */}
                    <div className="grid grid-cols-7 gap-1">
                      {HP_FUNNEL_STAGES.map((st, idx) => {
                        const done = idx <= curIdx;
                        return (
                          <button
                            key={st.key}
                            type="button"
                            onClick={() => handleAdvanceHpStage(p, st)}
                            title={`標記為「${st.label}」`}
                            className={`py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                              done
                                ? 'bg-orange-500 text-white'
                                : 'bg-slate-100 text-slate-400 hover:bg-orange-100 hover:text-orange-700'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>

                    {nextStage ? (
                      <button
                        type="button"
                        onClick={() => handleAdvanceHpStage(p, nextStage)}
                        className="w-full py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-xs font-bold"
                      >
                        推進至下一階段：{nextStage.label}
                        {nextStage.key === 'won' ? '（收到訂金或簽約）' : ''}
                      </button>
                    ) : (
                      <div className="text-xs text-emerald-700 font-bold flex items-center justify-center gap-1 py-1">
                        <CheckCircle2 className="w-4 h-4" />
                        已完成交付
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 南山 4 欄分級新增／編輯彈窗 */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900">
                  {editingClientId ? '編輯南山客戶分級' : '新增南山準客戶名單'}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-xs font-extrabold">
                  預覽：{previewTier}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">姓名 *</label>
                  <input
                    type="text"
                    required
                    value={cliName}
                    onChange={(e) => setCliName(e.target.value)}
                    placeholder="真實姓名"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">暱稱／稱呼</label>
                  <input
                    type="text"
                    value={cliNickname}
                    onChange={(e) => setCliNickname(e.target.value)}
                    placeholder="如：大學室友"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">聯絡電話</label>
                <input
                  type="tel"
                  value={cliPhone}
                  onChange={(e) => setCliPhone(e.target.value)}
                  placeholder="09xx-xxx-xxx"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {/* 欄位 1：準客戶 2×2 信任四格（新增必選） */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  1. 準客戶關係四格 (trust_code) *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {NS_TRUST_GRID.map((g) => (
                    <button
                      key={g.code}
                      type="button"
                      onClick={() => setTrustCode(g.code)}
                      className={`p-2.5 rounded-2xl border text-left transition-all ${
                        trustCode === g.code
                          ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{g.title}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{g.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 欄位 2：已成交客戶等級（核保發單後選，無 A1/A2/B1/B2） */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  2. 已成交客戶等級 (customer_grade，第一件核保發單後選)
                </label>
                <select
                  value={customerGrade}
                  onChange={(e) => setCustomerGrade(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {NS_CUSTOMER_GRADES.map((g) => (
                    <option key={g.code} value={g.code}>{g.label}</option>
                  ))}
                </select>
              </div>

              {/* 欄位 3：一年內再購開關（僅 A / B 顯示，自動組合為 A1/A2/B1/B2） */}
              {(customerGrade === 'A' || customerGrade === 'B') && (
                <div className="space-y-1.5 bg-sky-50/70 border border-sky-200 rounded-2xl p-3">
                  <label className="block text-xs font-bold text-sky-900">
                    3. {customerGrade} 級客戶一年內再購狀態 (repurchase_1y)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {NS_REPURCHASE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setRepurchase1y(opt.code)}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                          repurchase1y === opt.code
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {opt.code === 'yes' ? '是 (→1)' : opt.code === 'no' ? '否 (→2)' : '未滿一年'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 欄位 4：增員評估開關（獨立與等級並存） */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  4. 增員評估狀態 (recruit_status，可與客戶等級並存)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {NS_RECRUIT_STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setRecruitStatus(opt.code)}
                      className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                        recruitStatus === opt.code
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">KYC／偏好備註</label>
                <textarea
                  rows={2}
                  value={cliNotes}
                  onChange={(e) => setCliNotes(e.target.value)}
                  placeholder="家庭狀況、保障缺口或約訪切入點…"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-indigo-600 text-white text-sm font-bold transition-colors"
              >
                儲存名單（組合代號：{previewTier}）
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
