import React from 'react';
import { CalendarDays, Gauge, Swords, Heart, ListChecks } from 'lucide-react';

// v2.4：前端 3 頁＋v2.4.6「感恩」＋v2.4.7「今日」任務表（預設首頁）；成長學習／情報室／主管檢視收進「系統設定 → 後台」
const TABS = [
  { id: 'today', label: '今日', icon: ListChecks },
  { id: 'calendar', label: '月曆', icon: CalendarDays },
  { id: 'action', label: '行動量表', icon: Gauge },
  { id: 'boss', label: 'BOSS 進度', icon: Swords },
  { id: 'gratitude', label: '感恩', icon: Heart }
];

export default function BottomNav({ activeTab, onSelect }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 safe-bottom" aria-label="主要導覽">
      <div className="max-w-xl mx-auto grid grid-cols-5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center py-2.5 text-[11px] font-medium transition-colors ${
                active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <div className={`p-1 rounded-xl ${active ? 'bg-slate-900 text-white' : ''}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="mt-0.5">{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
