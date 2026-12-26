import React, { useState } from 'react';
import { Send, Bot } from 'lucide-react';

/**
 * 螢幕底部拇指區常駐「萬用交辦箱」輸入框（已含 iPhone 安全區 .above-bottom-nav）
 * 依 v2.3 安全拍板：移除「派 AI 時帶入客戶姓名」機制，避免真實姓名外洩給外部 AI
 */
export default function UniversalInbox({ onSubmit }) {
  const [text, setText] = useState('');
  const [dispatchToAi, setDispatchToAi] = useState(false);

  const handleSend = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmit({ text: trimmed, dispatchToAi });
    setText('');
    setDispatchToAi(false);
  };

  return (
    <div className="fixed above-bottom-nav inset-x-0 z-20 px-3 pb-1.5 pointer-events-none">
      <div className="max-w-xl mx-auto pointer-events-auto">
        <form
          onSubmit={handleSend}
          className="flex items-center gap-1.5 bg-slate-900 text-white rounded-2xl px-2.5 py-1.5 shadow-lg shadow-slate-900/20"
        >
          <button
            type="button"
            onClick={() => setDispatchToAi((v) => !v)}
            title="切換是否同時脫敏派單給 AI 情報室（請勿含真實客戶姓名與電話）"
            className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-semibold transition-colors shrink-0 ${
              dispatchToAi ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>{dispatchToAi ? '派 AI' : '記箱'}</span>
          </button>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={dispatchToAi ? '脫敏派單給 AI（勿含真實姓名/電話）…' : '萬用交辦箱… 快速記下待辦'}
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none px-1"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="p-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
