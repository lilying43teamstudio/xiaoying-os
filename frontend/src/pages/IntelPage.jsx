import React, { useState } from 'react';
import { Radio, CheckCheck, ExternalLink, ShieldAlert, Inbox, FileText } from 'lucide-react';
import { safeJson } from '../lib/scoring.js';

const SLOTS = ['全部', '早', '午', '晚', '夜'];

/**
 * 情報室分頁：
 * - 四班時間軸（早 06:00 / 午 12:30 / 晚 18:30 / 夜 01:00）顯示 AI 工單回覆與已讀確認
 * - 週／月自動結算簡報 (briefs)
 * - 萬用交辦箱原始紀錄 (inbox_raw)
 */
export default function IntelPage({ aiTickets, briefs, inboxRaw, onAckTicket }) {
  const [slotFilter, setSlotFilter] = useState('全部');

  const tickets = (aiTickets || [])
    .filter((t) => !t.is_deleted && (slotFilter === '全部' || t.slot === slotFilter))
    .slice()
    .reverse();

  const recentInbox = (inboxRaw || []).filter((i) => !i.is_deleted).slice().reverse().slice(0, 15);
  const recentBriefs = (briefs || []).filter((b) => !b.is_deleted).slice().reverse();

  return (
    <div className="space-y-4">
      {/* 去識別化安全提示 */}
      <div className="bg-slate-900 text-slate-200 rounded-2xl p-3.5 text-xs flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-white">XY_AI_Board 脫敏白板防線：</span>
          四班排程（06:00／12:30／18:30／01:00）僅讀取去識別化資料，不含客戶真實姓名、電話、地址、身分證或詳細病史。
        </div>
      </div>

      {/* 四班時間軸篩選 */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {SLOTS.map((sl) => (
          <button
            key={sl}
            type="button"
            onClick={() => setSlotFilter(sl)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors ${
              slotFilter === sl ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {sl === '全部' ? '全部班次' : `${sl}班`}
          </button>
        ))}
      </div>

      {/* AI 回覆時間軸 */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
          <Radio className="w-3.5 h-3.5 text-indigo-600" /> AI 戰隊回報與工單
        </div>
        {tickets.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center text-xs text-slate-400">
            此班次尚無 AI 工單紀錄。可在下方萬用交辦箱切換「派 AI」發送脫敏指令。
          </div>
        ) : (
          tickets.map((t) => {
            const isUnread = t.status === 'answered';
            return (
              <div
                key={t.id}
                className={`rounded-2xl p-4 border shadow-sm space-y-2 ${
                  isUnread ? 'bg-indigo-50/70 border-indigo-300' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-bold text-[10px]">{t.slot || '早'}班</span>
                    <span className="font-bold text-slate-800">{t.target_ai || 'grok'}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{t.status}</span>
                  </div>
                  {isUnread && (
                    <button
                      type="button"
                      onClick={() => onAckTicket(t.id)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> 標記已讀
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-600 bg-white/80 rounded-xl p-2.5 border border-slate-100">
                  <span className="font-semibold text-slate-800">指令：</span>{t.payload}
                </div>

                {t.answer && (
                  <div className="text-xs text-slate-800 whitespace-pre-line leading-relaxed bg-white rounded-xl p-3 border border-indigo-100">
                    {t.answer}
                  </div>
                )}

                {t.doc_link && (
                  <a
                    href={t.doc_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> 開啟完整 Google 文件（超過 5 萬字元自動轉存）
                  </a>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* 週／月報簡報 (briefs) */}
      {recentBriefs.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
            <FileText className="w-3.5 h-3.5 text-emerald-600" /> 週／月復盤簡報 (GAS 計算數值)
          </div>
          {recentBriefs.map((b) => {
            const prescriptions = safeJson(b.prescriptions_json, []);
            return (
              <div key={b.id} className="bg-white border border-slate-200 rounded-2xl p-4 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold text-slate-900">
                  <span>{b.period === 'monthly' ? '月報' : '週報'}｜{b.period_key}</span>
                </div>
                <p className="text-slate-600 leading-relaxed">{b.narrative}</p>
                {prescriptions.length > 0 && (
                  <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                    {prescriptions.map((p, i) => <li key={i}>{p}</li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 萬用交辦箱紀錄 */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Inbox className="w-4 h-4 text-slate-500" /> 萬用交辦箱紀錄（近 15 筆）
        </div>
        {recentInbox.length === 0 ? (
          <div className="text-xs text-slate-400 py-2">尚無交辦紀錄。</div>
        ) : (
          <div className="space-y-1.5">
            {recentInbox.map((item) => (
              <div key={item.id} className="text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 flex items-start justify-between gap-2">
                <div className="text-slate-800">{item.text}</div>
                <span className="text-[10px] text-slate-400 shrink-0">{item.logical_date?.slice(5)} {item.slot}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
