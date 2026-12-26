import React, { useState } from 'react';
import { X, Phone, Users, Plus, CheckCircle2, FileText } from 'lucide-react';
import { NS_SALES_STEPS, NS_RECRUIT_STEPS, computeCompositeTier, formatNtd } from '../lib/scoring.js';

/**
 * 南山客戶抽屜（面談以上動作、保單案件加權保費、家族成員列表表單）
 * 依 v2.3 規範：不提供核保一鍵入帳（未到帳不算收入，避免假金幣）
 */
export default function ClientDrawer({
  client,
  cases,
  familyMembers,
  activities,
  onClose,
  onRecordActivity,
  onAddFamilyMember,
  onAddCase
}) {
  const [tab, setTab] = useState('activity');
  const [cardType, setCardType] = useState('sales');
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [accompanyType, setAccompanyType] = useState('');
  const [actNote, setActNote] = useState('');

  const [famRelation, setFamRelation] = useState('配偶');
  const [famLabel, setFamLabel] = useState('');
  const [famBirthYear, setFamBirthYear] = useState('');
  const [famIllnessTag, setFamIllnessTag] = useState('');

  const [productLine, setProductLine] = useState('A&H');
  const [annualPrem, setAnnualPrem] = useState('');
  const [weightedPrem, setWeightedPrem] = useState('');
  const [kypNotes, setKypNotes] = useState('');

  if (!client) return null;

  const clientCases = (cases || []).filter((c) => c.client_id === client.id && !c.is_deleted);
  const clientFamily = (familyMembers || []).filter((f) => f.client_id === client.id && !f.is_deleted);
  const clientActs = (activities || []).filter((a) => a.client_id === client.id && !a.is_deleted).slice(0, 8);
  const steps = cardType === 'recruit' ? NS_RECRUIT_STEPS : NS_SALES_STEPS;
  const badge = computeCompositeTier(client);

  const handleStepClick = (step) => {
    onRecordActivity({
      client_id: client.id,
      case_id: selectedCaseId,
      card: cardType,
      step_code: step.code,
      accompany_type: accompanyType,
      note: actNote
    });
    setActNote('');
  };

  const handleSaveFamily = (e) => {
    e.preventDefault();
    if (!famLabel.trim()) return;
    onAddFamilyMember({
      client_id: client.id,
      side: '本人家庭',
      relation: famRelation,
      birth_year: famBirthYear,
      label_name: famLabel.trim(),
      illness_tag: famIllnessTag.trim() || '無特殊分類'
    });
    setFamLabel('');
    setFamBirthYear('');
    setFamIllnessTag('');
  };

  const handleSaveCase = (e) => {
    e.preventDefault();
    if (!annualPrem) return;
    onAddCase({
      client_id: client.id,
      product_line: productLine,
      annual_premium: Number(annualPrem),
      weighted_premium: Number(weightedPrem || annualPrem),
      status: '建議書中',
      kyp_notes: kypNotes
    });
    setAnnualPrem('');
    setWeightedPrem('');
    setKypNotes('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end justify-center">
      <div className="bg-white w-full max-w-xl rounded-t-3xl shadow-2xl max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-xs font-extrabold">{badge}</span>
              <h3 className="font-bold text-slate-900">{client.display_name}</h3>
            </div>
            <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-3">
              <span>{client.nickname || '-'}</span>
              {client.phone && (
                <a href={`tel:${client.phone}`} className="text-sky-600 flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {client.phone}
                </a>
              )}
              <span>下次定聯：{client.next_contact_date || '未設定'}</span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-slate-100 text-xs font-semibold">
          {[
            { id: 'activity', label: '面談／計分紀錄' },
            { id: 'cases', label: `保單案件 (${clientCases.length})` },
            { id: 'family', label: `家族成員 (${clientFamily.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2.5 px-2 border-b-2 transition-colors ${
                tab === t.id ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {client.preferences_notes && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700">
              <span className="font-bold text-slate-900">KYC／偏好備註：</span>
              {client.kyc_m ? `[${client.kyc_m}] ` : ''}
              {client.kyc_n_tag ? `需求：${client.kyc_n_tag}｜` : ''}
              {client.preferences_notes}
            </div>
          )}

          {tab === 'activity' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setCardType('sales')}
                    className={`px-3 py-1 rounded-md ${cardType === 'sales' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                  >
                    銷售百分卡
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardType('recruit')}
                    className={`px-3 py-1 rounded-md ${cardType === 'recruit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                  >
                    增員百分卡
                  </button>
                </div>
                {clientCases.length > 0 && (
                  <select
                    value={selectedCaseId}
                    onChange={(e) => setSelectedCaseId(e.target.value)}
                    className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white"
                  >
                    <option value="">不綁定保單案件</option>
                    {clientCases.map((cs) => (
                      <option key={cs.id} value={cs.id}>{cs.product_line} ({formatNtd(cs.weighted_premium)})</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={actNote}
                  onChange={(e) => setActNote(e.target.value)}
                  placeholder="本次面談重點 / 異議備註…"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={accompanyType}
                  onChange={(e) => setAccompanyType(e.target.value)}
                  placeholder="陪訪（如：張育銓主管）"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {steps.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => handleStepClick(s)}
                    className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold flex flex-col items-center transition-colors"
                  >
                    <span>{s.label}</span>
                    <span className="text-[10px] text-sky-300 mt-0.5">+{s.points} 分</span>
                  </button>
                ))}
              </div>

              {clientActs.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-xs font-bold text-slate-500">近期互動紀錄</div>
                  {clientActs.map((a) => (
                    <div key={a.id} className="text-xs flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl">
                      <div>
                        <span className="font-semibold text-slate-800">{a.date}｜{a.step_code}</span>
                        {a.is_backfill && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">連帶</span>}
                        {a.note && <div className="text-slate-500 text-[11px]">{a.note}</div>}
                      </div>
                      <span className="font-bold text-indigo-600">+{a.points}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'cases' && (
            <div className="space-y-3">
              {clientCases.map((cs) => (
                <div key={cs.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-indigo-600" />
                      {cs.product_line}｜{cs.status}
                    </div>
                    <div className="text-slate-500 mt-0.5">{cs.kyp_notes || '無備註'}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-700">加權 {formatNtd(cs.weighted_premium)}</div>
                    <div className="text-[10px] text-slate-500">年繳 {formatNtd(cs.annual_premium)}</div>
                  </div>
                </div>
              ))}
              <form onSubmit={handleSaveCase} className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> 新增保單案件</div>
                <div className="grid grid-cols-3 gap-2">
                  <select value={productLine} onChange={(e) => setProductLine(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white">
                    <option value="RP">RP</option>
                    <option value="A&H">A&H</option>
                    <option value="SP">SP</option>
                  </select>
                  <input type="number" value={annualPrem} onChange={(e) => setAnnualPrem(e.target.value)} placeholder="年繳保費" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                  <input type="number" value={weightedPrem} onChange={(e) => setWeightedPrem(e.target.value)} placeholder="加權保費" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                </div>
                <input type="text" value={kypNotes} onChange={(e) => setKypNotes(e.target.value)} placeholder="商品組合備註 (KYP)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">儲存案件</button>
              </form>
            </div>
          )}

          {tab === 'family' && (
            <div className="space-y-3">
              <div className="text-[11px] text-slate-500 bg-indigo-50/70 border border-indigo-100 rounded-xl p-2.5">
                僅記錄分類標籤（不存詳細病名），已預留完整欄位供後續啟用 SVG 家庭關係網。
              </div>
              {clientFamily.map((f) => (
                <div key={f.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-500" />
                    <div>
                      <div className="font-bold text-slate-900">{f.relation}｜{f.label_name}</div>
                      <div className="text-slate-500 text-[11px]">出生年：{f.birth_year || '-'}｜健康標籤：{f.illness_tag || '無'}</div>
                    </div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
              ))}
              <form onSubmit={handleSaveFamily} className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
                <div className="text-xs font-bold text-slate-700">新增家族成員</div>
                <div className="grid grid-cols-3 gap-2">
                  <select value={famRelation} onChange={(e) => setFamRelation(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white">
                    <option value="配偶">配偶</option>
                    <option value="子女">子女</option>
                    <option value="父親">父親</option>
                    <option value="母親">母親</option>
                    <option value="手足">手足</option>
                  </select>
                  <input type="text" value={famLabel} onChange={(e) => setFamLabel(e.target.value)} placeholder="稱謂/標籤" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                  <input type="text" value={famBirthYear} onChange={(e) => setFamBirthYear(e.target.value)} placeholder="出生年 (如1995)" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                </div>
                <input type="text" value={famIllnessTag} onChange={(e) => setFamIllnessTag(e.target.value)} placeholder="健康分類標籤（僅存分類，不填詳細病名）" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">新增成員</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
