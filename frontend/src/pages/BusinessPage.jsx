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
  X
} from 'lucide-react';
import {
  NS_TRUST_GRID,
  NS_CUSTOMER_GRADES,
  NS_REPURCHASE_OPTIONS,
  NS_RECRUIT_STATUS_OPTIONS,
  HP_AREAS,
  HP_PACKAGES,
  HP_FUNNEL_STAGES,
  computeCompositeTier,
  computeNanShanMetrics,
  formatNtd
} from '../lib/scoring.js';

function getCurrentHpStageIndex(proj) {
  let idx = 0;
  HP_FUNNEL_STAGES.forEach((st, i) => {
    if (proj[st.dateField]) idx = i;
  });
  return idx;
}

export default function BusinessPage({
  tables,
  todayStr,
  onSelectClient,
  onUpsertClient,
  onCreateHpDeal,
  onUpsertHpProject,
  onOpenSupervisorReport
}) {
  const [subTab, setSubTab] = useState('ns');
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

  const nsMetrics = useMemo(() => computeNanShanMetrics(tables, todayStr), [tables, todayStr]);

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
      quote_amount: Number(hpQuote || 0),
      inquiry_date: todayStr
    });
    setHpName('');
    setHpQuote('');
    setShowHpForm(false);
  };

  const handleAdvanceHpStage = async (proj, targetStage) => {
    // 僅送 hp_projects 合法欄位，階段由日期欄位推導
    await onUpsertHpProject({
      ...proj,
      [targetStage.dateField]: proj[targetStage.dateField] || todayStr
    });
  };

  return (
    <div className="space-y-4">
      {/* 分庫切換（XY_NS vs XY_HP） */}
      <div className="bg-slate-200/80 p-1 rounded-2xl grid grid-cols-2 gap-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => setSubTab('ns')}
          className={`py-2 rounded-xl transition-all ${
            subTab === 'ns' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
          }`}
        >
          南山人壽 (XY_NS)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('hp')}
          className={`py-2 rounded-xl transition-all ${
            subTab === 'hp' ? 'bg-white text-orange-700 shadow-sm' : 'text-slate-500'
          }`}
        >
          HY.Pingu 接案 (XY_HP)
        </button>
      </div>

      {subTab === 'ns' ? (
        <div className="space-y-4">
          {/* 週／月活動量概覽 + 主管檢視模式入口 */}
          <section className="bg-slate-900 text-white rounded-3xl p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">本週銷售百分卡</div>
                <div className="text-2xl font-black text-sky-400">
                  {nsMetrics.weekSales.points} <span className="text-xs font-normal text-slate-400">/ 100 分</span>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSupervisorReport}
                className="px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <FileBarChart2 className="w-4 h-4" />
                主管檢視模式
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-800/80 rounded-xl p-2">
                <div className="text-[10px] text-slate-400">本週約訪</div>
                <div className="text-sm font-bold">{nsMetrics.weekSales.counts.appt} 通</div>
              </div>
              <div className="bg-slate-800/80 rounded-xl p-2">
                <div className="text-[10px] text-slate-400">本週面談</div>
                <div className="text-sm font-bold">{nsMetrics.weekSales.counts.meeting} 場</div>
              </div>
              <div className="bg-slate-800/80 rounded-xl p-2">
                <div className="text-[10px] text-slate-400">本週增員</div>
                <div className="text-sm font-bold text-purple-300">{nsMetrics.weekRecruit.points} 分</div>
              </div>
            </div>

            <div className="text-[11px] bg-slate-800/70 border border-slate-700 rounded-xl px-3 py-2 text-amber-200 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span>瓶頸診斷：{nsMetrics.weekSales.bottleneck}</span>
            </div>
          </section>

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
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                        <span>下次定聯：{c.next_contact_date || '未排'}</span>
                        {overdue && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                            已逾期
                          </span>
                        )}
                      </div>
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
                HY.Pingu 7 階段案件漏斗
              </h2>
              <p className="text-[11px] text-slate-500">
                詢問 → 診斷 → 提案 → 報價 → 成交（收到訂金或簽約）→ 製作中 → 交付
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
                  placeholder="報價金額"
                  className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold"
              >
                新增至詢問階段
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
                          {p.packages || '未指定方案'}・報價 {formatNtd(p.quote_amount)}
                          {p.won_date ? `・成交日 ${p.won_date}` : ''}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold shrink-0">
                        {HP_FUNNEL_STAGES[curIdx]?.label || '詢問'}
                      </span>
                    </div>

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
                        {nextStage.key === 'won' ? '（收到訂金或簽約記 won_date）' : ''}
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
