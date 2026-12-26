import React, { useState } from 'react';
import { X, Cloud, RefreshCw, ShieldCheck, RotateCcw } from 'lucide-react';
import { isCloudConfigured } from '../lib/api.js';

export default function SettingsModal({
  open,
  onClose,
  settings,
  onSaveSettings,
  configMap,
  onUpdateConfig,
  onSyncNow,
  onResetDemo,
  syncing
}) {
  const [gasUrl, setGasUrl] = useState(settings.gasUrl || '');
  const [apiToken, setApiToken] = useState(settings.apiToken || '');
  const cloudOn = isCloudConfigured(settings);

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    onSaveSettings({ gasUrl: gasUrl.trim(), apiToken: apiToken.trim() });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-indigo-600" />
            <h2 className="font-bold text-slate-900">系統設定與雲端同步</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <div className={`p-3.5 rounded-2xl text-xs flex items-center justify-between ${
            cloudOn ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'
          }`}>
            <div>
              <div className="font-bold">{cloudOn ? '✅ 已連線至 GAS 正式雲端試算表' : '🧪 目前為「本機試用模式」'}</div>
              <div className="mt-0.5 opacity-80">
                {cloudOn
                  ? '所有變更會透過樂觀更新＋text/plain POST 同步至 hongyingaiteam@gmail.com'
                  : '尚未填入 GAS Web App URL 與 Token，所有操作暫存於瀏覽器本機'}
              </div>
            </div>
            {cloudOn && (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncing}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold flex items-center gap-1 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                同步
              </button>
            )}
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GAS Web App URL</label>
              <input
                type="url"
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">專屬 API Token（執行 setupAllSpreadsheets 取得）</label>
              <input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="xyos_..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-colors"
            >
              儲存並切換連線狀態
            </button>
          </form>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">營運規則開關 (system_config)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">作息／營運模式</label>
                <select
                  value={configMap.mode || '衝刺'}
                  onChange={(e) => onUpdateConfig('mode', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="衝刺">衝刺（日 20 / 週 100）</option>
                  <option value="一般">一般（日 15 / 週 75）</option>
                  <option value="軍旅">軍旅（維持作息）</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">南山連帶計分模式</label>
                <select
                  value={configMap.backfill_mode || 'per_event'}
                  onChange={(e) => onUpdateConfig('backfill_mode', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="per_event">per_event（每次連帶記）</option>
                  <option value="per_case">per_case（同案不重複補）</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>底層分庫隔離：XY_NS 與 XY_HP 各自獨立試算表，換日點固定為每日 04:00 (Asia/Taipei)。</span>
            </div>
          </div>

          {!cloudOn && (
            <button
              type="button"
              onClick={() => {
                onResetDemo();
                onClose();
              }}
              className="w-full py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重設本機試用範例資料
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
