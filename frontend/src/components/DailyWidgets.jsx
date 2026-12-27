import React from 'react';
import { Sparkles, CloudSun, Umbrella } from 'lucide-react';

/**
 * v2.4.5 每日小卡（放在首頁月曆最上方）：
 * - 八字鵝每日提醒：一句重點＋最多 3 條留意事項
 * - 負責生活鵝 7–8 天氣象週報：總提醒＋橫向每日小格（過去的日子自動不顯示）
 * 沒資料就顯示空狀態，絕不放假資料；/demo 的範例資料會標示「範例」。
 * 全部用 React 文字節點渲染（不使用 innerHTML）。
 */
const md = (d) => `${Number(String(d).slice(5, 7))}/${Number(String(d).slice(8, 10))}`;
const hhmm = (iso) => {
  const m = String(iso || '').match(/T(\d{2}:\d{2})/);
  return m ? m[1] : '';
};

export function parseWidgetJson(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return Array.isArray(raw) ? null : raw;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export default function DailyWidgets({ fortune, weather, todayStr, isDemo = false }) {
  const days = (Array.isArray(weather?.days) ? weather.days : [])
    .filter((d) => d && d.date && d.date >= todayStr)
    .slice(0, 8);
  const cautions = (Array.isArray(fortune?.cautions) ? fortune.cautions : []).filter(Boolean).slice(0, 3);
  const demoTag = isDemo ? <span className="ml-1 px-1 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">範例</span> : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-label="每日小卡">
      <section className="bg-white rounded-2xl border border-violet-200 px-3 py-2.5 space-y-1" aria-label="算命鵝鵝每日提醒">
        <div className="flex items-center justify-between text-[10px] text-violet-700 font-bold">
          <span className="flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />今日提醒{demoTag}</span>
          {fortune && <span className="text-slate-400 font-normal">{fortune.source || '八字鵝'}・{fortune.date === todayStr ? '今天' : `${md(fortune.date)} 的提醒`}</span>}
        </div>
        {fortune?.summary ? (
          <>
            <div className="text-xs font-bold text-slate-900 leading-snug">{fortune.summary}</div>
            {cautions.length > 0 && (
              <ul className="text-[11px] text-slate-600 leading-snug">
                {cautions.map((c, i) => <li key={i}>・{c}</li>)}
              </ul>
            )}
          </>
        ) : (
          <div className="text-[11px] text-slate-400">待八字鵝每日早上更新</div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-sky-200 px-3 py-2.5 space-y-1.5" aria-label="未來一週氣象">
        <div className="flex items-center justify-between text-[10px] text-sky-700 font-bold">
          <span className="flex items-center gap-1"><CloudSun className="w-3.5 h-3.5" />{weather?.location || '台北北投'}{demoTag}</span>
          {weather?.updated_at && <span className="text-slate-400 font-normal">更新 {md(String(weather.updated_at).slice(0, 10))} {hhmm(weather.updated_at)}</span>}
        </div>
        {weather && days.length > 0 ? (
          <>
            {weather.headline_tip && <div className="text-xs font-bold text-slate-900 leading-snug">{weather.headline_tip}</div>}
            <div className="flex gap-1 overflow-x-auto pb-0.5 -mx-0.5 px-0.5" role="list" aria-label="每日預報">
              {days.map((d) => (
                <div key={d.date} role="listitem" data-weather-day={d.date} className={`shrink-0 w-[58px] rounded-xl px-1 py-1 text-center ${d.date === todayStr ? 'bg-sky-50 ring-1 ring-sky-300' : 'bg-slate-50'}`}>
                  <div className="text-[10px] text-slate-500">{md(d.date)} {d.weekday || ''}</div>
                  <div className="text-[10px] font-bold text-slate-800 truncate">{d.condition}</div>
                  <div className="text-[10px] text-slate-700">{d.temp_low}–{d.temp_high}°</div>
                  {d.rain_prob !== null && d.rain_prob !== undefined && d.rain_prob !== '' && (
                    <div className="text-[9px] text-sky-700 flex items-center justify-center gap-0.5"><Umbrella className="w-2.5 h-2.5" />{d.rain_prob}%</div>
                  )}
                  {d.alert && <div className="mt-0.5 text-[9px] font-bold text-rose-600 bg-rose-50 rounded">{d.alert}</div>}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="text-[11px] text-slate-400">待負責生活鵝更新未來一週預報</div>
        )}
      </section>
    </div>
  );
}
