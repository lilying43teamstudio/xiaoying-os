import React from 'react';

/**
 * 雙層達標刻度條：同一條分數條上標出「官方驗證基準線」與「個人高標突破線」（週可再加高標上緣）。
 * warn=false 時（增員 Bonus 線）未達標也不顯示警示色。
 */
export default function DualScaleBar({ label, value, official, personal, personalHigh = 0, prorated = false, color = 'bg-sky-500', warn = true, unit = '分' }) {
  const max = Math.max(1, value, official || 0, personal || 0, personalHigh || 0) * 1.08;
  const pct = (v) => `${Math.min(100, Math.max(0, (Number(v || 0) / max) * 100))}%`;
  const belowOfficial = warn && official > 0 && value < official;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="font-bold text-slate-700">{label}</span>
        <span className="text-slate-500">
          <span className={`text-sm font-black ${belowOfficial ? 'text-slate-700' : 'text-slate-900'}`}>{value}</span>
          {' '}{unit}
          {prorated && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">已依假期折算</span>}
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-slate-100 overflow-visible">
        <div className={`absolute inset-y-0 left-0 rounded-full ${color}`} style={{ width: pct(value) }} />
        {official > 0 && <div className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-slate-500" style={{ left: pct(official) }} title={`官方驗證基準線 ${official}`} />}
        {personal > 0 && <div className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-fuchsia-600" style={{ left: pct(personal) }} title={`個人高標突破線 ${personal}`} />}
        {personalHigh > personal && <div className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-fuchsia-300" style={{ left: pct(personalHigh) }} title={`個人高標上緣 ${personalHigh}`} />}
      </div>
      <div className="flex flex-wrap gap-x-3 text-[10px] text-slate-500">
        {official > 0 && <span><span className="inline-block w-2 h-0.5 bg-slate-500 align-middle mr-1" />官方驗證基準線 {official}</span>}
        {personal > 0 && <span><span className="inline-block w-2 h-0.5 bg-fuchsia-600 align-middle mr-1" />個人高標突破線 {personal}{personalHigh > personal ? `–${personalHigh}` : ''}</span>}
      </div>
    </div>
  );
}
