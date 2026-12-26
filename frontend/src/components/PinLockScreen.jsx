import React, { useState } from 'react';
import { Lock, Delete, ShieldAlert } from 'lucide-react';
import { loginWithPin } from '../lib/api.js';

/**
 * 6 位數 PIN 解鎖頁（透過 /api/auth 驗證 scrypt 雜湊＋全域鎖定＋30 天 HttpOnly Cookie）
 * 401 重登時絕不清本機離線佇列，解鎖成功即自動重送
 */
export default function PinLockScreen({ onUnlocked, pendingQueueCount = 0, reasonMessage = '' }) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(reasonMessage || '');

  const submitPin = async (code) => {
    setLoading(true);
    setErrorMsg('');
    try {
      await loginWithPin(code);
      setPin('');
      onUnlocked();
    } catch (err) {
      setPin('');
      setErrorMsg(err.message || 'PIN 碼錯誤');
    } finally {
      setLoading(false);
    }
  };

  const handleDigit = (d) => {
    if (loading || pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 6) {
      submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (loading) return;
    setPin((p) => p.slice(0, -1));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center px-6 py-10 safe-top safe-bottom">
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center mb-3">
            <Lock className="w-6 h-6 text-sky-400" />
          </div>
          <h1 className="text-lg font-black tracking-tight">小穎 OS v2.3.3</h1>
          <p className="text-xs text-slate-400 mt-1">輸入 6 位數個人 PIN 解鎖雲端同步</p>
        </div>

        {pendingQueueCount > 0 && (
          <div className="bg-amber-500/15 border border-amber-400/30 rounded-2xl px-3.5 py-2.5 text-[11px] text-amber-200">
            本機保留 {pendingQueueCount} 筆待同步紀錄，解鎖後將自動補送，資料不會遺失。
          </div>
        )}

        {/* 6 格圓點顯示 */}
        <div className="flex justify-center gap-3 py-2">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border transition-all ${
                idx < pin.length
                  ? 'bg-sky-400 border-sky-400 scale-110'
                  : 'bg-transparent border-slate-600'
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <div className="bg-rose-500/15 border border-rose-500/40 rounded-xl px-3 py-2 text-xs text-rose-200 flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 數字鍵盤 */}
        <div className="grid grid-cols-3 gap-3 pt-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              disabled={loading}
              onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xl font-bold transition-all disabled:opacity-50"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            disabled={loading}
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xl font-bold transition-all disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={loading || pin.length === 0}
            onClick={handleBackspace}
            className="h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 border border-slate-800 flex items-center justify-center text-slate-300 disabled:opacity-30"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[11px] text-slate-500 pt-2">
          登入後維持 30 天滑動續期・連錯 5 次將觸發全域鎖定
        </p>
      </div>
    </div>
  );
}
