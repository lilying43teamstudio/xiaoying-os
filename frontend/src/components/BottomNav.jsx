import React from 'react';
import { Sun, Briefcase, Sprout, Trophy, Radio } from 'lucide-react';

const TABS = [
  { id: 'today', label: '今日', icon: Sun },
  { id: 'business', label: '業務', icon: Briefcase },
  { id: 'growth', label: '成長', icon: Sprout },
  { id: 'stats', label: '戰績', icon: Trophy },
  { id: 'intel', label: '情報室', icon: Radio }
];

export default function BottomNav({ activeTab, onSelect, unreadAiCount }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 safe-bottom">
      <div className="max-w-xl mx-auto grid grid-cols-5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={`relative flex flex-col items-center justify-center py-2.5 text-[11px] font-medium transition-colors ${
                active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <div className={`p-1 rounded-xl ${active ? 'bg-slate-900 text-white' : ''}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="mt-0.5">{t.label}</span>
              {t.id === 'intel' && unreadAiCount > 0 && (
                <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadAiCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
