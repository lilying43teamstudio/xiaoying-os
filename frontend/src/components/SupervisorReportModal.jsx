import React, { useState } from 'react';
import { X, Copy, Check, FileSpreadsheet } from 'lucide-react';
import { formatNtd, NS_SALES_STEPS } from '../lib/scoring.js';

/**
 * 張育銓主管一鍵檢視／匯出視圖（週／月獨立計算，活動量、面談數、轉換率、加權保費、卡關環節）
 */
export default function SupervisorReportModal({ open, onClose, nsMetrics, supervisorName = '張育銓' }) {
  const [period, setPeriod] = useState('weekly');
  const [copied, setCopied] = useState(false);

  if (!open || !nsMetrics) return null;

  const current = period === 'weekly' ? nsMetrics.weekSales : nsMetrics.monthSales;
  const premium = period === 'weekly' ? nsMetrics.weekPremium : nsMetrics.monthPremium;
  const recruitPts = period === 'weekly' ? nsMetrics.weekRecruit.points : nsMetrics.monthRecruit.points;
  const titleRange = period === 'weekly'
    ? `本週（${nsMetrics.week.start} ~ ${nsMetrics.week.end}）`
    : `本月（${nsMetrics.monthKey}，依日期獨立歸月）`;

  const buildPlainReport = () => {
    const stepLines = NS_SALES_STEPS.map((s) => `- ${s.label}：${current.counts[s.code] || 0} 次`).join('\n');
    const logLines = (nsMetrics.keyMeetingLogs || [])
      .map((l) => `  • ${l.date}｜${l.clientName} (${l.clientTier})｜${l.step_code}${l.accompany_type ? ` [${l.accompany_type}]` : ''}｜${l.note || ''}`)
      .join('\n');

    return [
      `【南山人壽｜${period === 'weekly' ? '週' : '月'}活動安排與執行紀錄表】`,
      `報告對象：${supervisorName} 主管｜區間：${titleRange}`,
      `一、活動量總分`,
      `- 銷售百分卡：${current.points} 分（目標：${period === 'weekly' ? '100' : '400–600'} 分）`,
      `- 增員百分卡：${recruitPts} 分`,
      `二、各步驟執行明細`,
      stepLines,
      `三、轉換率與卡關診斷`,
      `- 約訪 → 面談：${current.conversion.apptToMeet}%`,
      `- 面談 → 送建議書：${current.conversion.meetToProp}%`,
      `- 送建議書 → 要保受理：${current.conversion.propToApp}%`,
      `- 目前卡關環節：${current.bottleneck}`,
      `四、業績與加權保費（已扣除契撤）`,
      `- 有效件數：${premium.activeCases} 件`,
      `- 淨加權保費：${formatNtd(premium.net)}${premium.cancelled > 0 ? `（已沖回契撤 ${formatNtd(premium.cancelled)}）` : ''}`,
      `- 本季累計淨加權保費：${formatNtd(nsMetrics.seasonPremium.net)}`,
      logLines ? `五、本週重點面談以上紀錄\n${logLines}` : ''
    ].filter(Boolean).join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainReport());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-bold text-sm">主管檢視視圖｜{supervisorName} 主管</h2>
              <p className="text-[11px] text-slate-400">{titleRange}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-800 text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPeriod('weekly')}
              className={`py-2 rounded-lg transition-colors ${period === 'weekly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              週報（獨立週統計）
            </button>
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`py-2 rounded-lg transition-colors ${period === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              月報（依日期歸月）
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
              <div className="text-[11px] text-slate-500">銷售百分卡</div>
              <div className="text-xl font-black text-slate-900 mt-0.5">{current.points}</div>
              <div className="text-[10px] text-slate-400">目標 {period === 'weekly' ? '100' : '400+'}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
              <div className="text-[11px] text-slate-500">面談數</div>
              <div className="text-xl font-black text-indigo-600 mt-0.5">{current.counts.meeting || 0}</div>
              <div className="text-[10px] text-slate-400">建議書 {current.counts.proposal || 0}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
              <div className="text-[11px] text-slate-500">淨加權保費</div>
              <div className="text-sm font-black text-emerald-700 mt-1.5">{formatNtd(premium.net)}</div>
              <div className="text-[10px] text-slate-400">{premium.activeCases} 件有效</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-700 mb-2">六階段活動量與轉換率</div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {NS_SALES_STEPS.map((s) => (
                <div key={s.code} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                  <span className="text-slate-600">{s.label}</span>
                  <span className="font-bold text-slate-900">{current.counts[s.code] || 0}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div>
                <span className="text-slate-400 block">約訪→面談</span>
                <span className="font-bold text-slate-800">{current.conversion.apptToMeet}%</span>
              </div>
              <div>
                <span className="text-slate-400 block">面談→建議書</span>
                <span className="font-bold text-slate-800">{current.conversion.meetToProp}%</span>
              </div>
              <div>
                <span className="text-slate-400 block">建議書→受理</span>
                <span className="font-bold text-slate-800">{current.conversion.propToApp}%</span>
              </div>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-950">
            <span className="font-bold">卡關環節診斷：</span>
            {current.bottleneck}
          </div>

          {nsMetrics.keyMeetingLogs.length > 0 && (
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1.5">本週重點面談以上紀錄</div>
              <div className="space-y-1.5">
                {nsMetrics.keyMeetingLogs.map((log) => (
                  <div key={log.id} className="text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                    <div className="flex items-center justify-between font-semibold text-slate-800">
                      <span>{log.date}｜{log.clientName} ({log.clientTier})</span>
                      <span className="text-indigo-600">+{log.points} 分</span>
                    </div>
                    {log.note && <div className="text-slate-500 mt-0.5">{log.note}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? '已複製文字報表（可直接貼 LINE）' : '一鍵複製給張育銓主管'}
          </button>
        </div>
      </div>
    </div>
  );
}
