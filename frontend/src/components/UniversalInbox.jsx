import React, { useMemo, useState } from 'react';
import { Send, Bot } from 'lucide-react';

/**
 * 螢幕底部拇指區常駐「萬用交辦箱」輸入框（支援 @ 標記客戶代號與選擇是否派單給 AI）
 */
export default function UniversalInbox({ nsClients, hpClients, onSubmit }) {
  const [text, setText] = useState('');
  const [dispatchToAi, setDispatchToAi] = useState(false);

  const mentionQuery = useMemo(() => {
    const match = text.match(/@([^\s@]*)$/);
    return match ? match[1].toLowerCase() : null;
  }, [text]);

  const candidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const nsList = (nsClients || []).map((c) => ({
      tag: c.nickname || c.display_name,
      sub: `南山 ${c.tier || ''}`,
      code: c.id
    }));
    const hpList = (hpClients || []).map((c) => ({
      tag: c.business_name,
      sub: `HY.Pingu ${c.area || ''}`,
      code: c.id
    }));
    return [...nsList, ...hpList]
      .filter((item) => !mentionQuery || item.tag.toLowerCase().includes(mentionQuery))
      .slice(0, 6);
  }, [mentionQuery, nsClients, hpClients]);

  const insertMention = (tag) => {
    setText((prev) => prev.replace(/@([^\s@]*)$/, `@${tag} `));
  };

  const handleSend = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmit({ text: trimmed, dispatchToAi });
    setText('');
    setDispatchToAi(false);
  };

  return (
    <div className="fixed bottom-[64px] inset-x-0 z-20 px-3 pb-1.5 pointer-events-none">
      <div className="max-w-xl mx-auto pointer-events-auto">
        {candidates.length > 0 && (
          <div className="mb-1.5 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 flex flex-wrap gap-1.5">
            {candidates.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => insertMention(c.tag)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-xs text-slate-800 flex items-center gap-1"
              >
                <span className="font-semibold">@{c.tag}</span>
                <span className="text-[10px] text-slate-500">{c.sub}</span>
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-1.5 bg-slate-900 text-white rounded-2xl px-2.5 py-1.5 shadow-lg shadow-slate-900/20"
        >
          <button
            type="button"
            onClick={() => setDispatchToAi((v) => !v)}
            title="切換是否同時脫敏派單給 AI 情報室"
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
            placeholder="萬用交辦箱… 輸入 @ 標記客戶"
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
