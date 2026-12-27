import React, { useState } from 'react';
import { X, Cloud, RefreshCw, ShieldCheck, LogOut, Smartphone, AlertTriangle, Trash2, Sprout, Radio, ClipboardList, CalendarCheck } from 'lucide-react';

/**
 * v2.4 設定彈窗（含後台抽屜：成長學習／情報室／主管檢視模式）：
 * - 顯示雲端連線／離線暫存狀態
 * - 顯示 4xx 永久失敗之「待處理清單」（MF-4），避免靜默遺失或卡死佇列
 * - 支援「登出此裝置」與「登出所有裝置 (SESSION_EPOCH + 1)」
 */
export default function SettingsModal({
  open,
  onClose,
  isDemo,
  offlineMode,
  configMap,
  failedQueue = [],
  onClearFailedQueue,
  onUpdateConfig,
  onSyncNow,
  onLogout,
  onLogoutAll,
  syncing,
  unreadAiCount = 0,
  onOpenPanel
}) {
  const [confirmingAll, setConfirmingAll] = useState(false);
  const [calendarDraft, setCalendarDraft] = useState(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-indigo-600" />
            <h2 className="font-bold text-slate-900">系統設定與跨裝置安全</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <div className={`p-3.5 rounded-2xl text-xs flex items-center justify-between ${
            isDemo
              ? 'bg-amber-50 text-amber-900 border border-amber-200'
              : offlineMode
                ? 'bg-rose-50 text-rose-900 border border-rose-200'
                : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
          }`}>
            <div>
              <div className="font-bold">
                {isDemo
                  ? '🧪 目前位於 /demo 離線預覽路徑'
                  : offlineMode
                    ? '⚠️ 後端暫時無法連線（離線暫存模式）'
                    : '✅ 已透過 Vercel 安全代理連線雲端'}
              </div>
              <div className="mt-0.5 opacity-80">
                {isDemo
                  ? '本路徑不呼叫真實 /api，資料僅供介面展示'
                  : offlineMode
                    ? '所有操作安全寫入本機佇列，恢復連線後將自動補送'
                    : 'GAS 網址與 Token 存放於伺服器環境變數，跨手機／電腦自動同步'}
              </div>
            </div>
            {!isDemo && (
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

          {/* MF-4：4xx 永久錯誤待處理清單 */}
          {failedQueue.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  待處理同步異常 ({failedQueue.length} 筆)
                </div>
                <button
                  type="button"
                  onClick={onClearFailedQueue}
                  className="text-[11px] font-semibold text-amber-800 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> 清除紀錄
                </button>
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {failedQueue.map((item, i) => (
                  <div key={item.mutation_id || i} className="text-[11px] bg-white rounded-xl p-2 border border-amber-100 text-slate-700">
                    <div className="font-bold text-slate-900">{item.action}</div>
                    <div className="text-rose-700">{item.error?.message || item.error?.code || '格式驗證失敗'}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* v2.4 後台抽屜：前端只留 3 頁，其他功能收在這裡 */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">後台</h3>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => onOpenPanel?.('growth')} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 flex flex-col items-center gap-1">
                <Sprout className="w-4 h-4 text-emerald-600" />成長學習
              </button>
              <button type="button" onClick={() => onOpenPanel?.('intel')} className="relative p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 flex flex-col items-center gap-1">
                <Radio className="w-4 h-4 text-indigo-600" />情報室
                {unreadAiCount > 0 && <span className="absolute top-1.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{unreadAiCount}</span>}
              </button>
              <button type="button" onClick={() => onOpenPanel?.('report')} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 flex flex-col items-center gap-1">
                <ClipboardList className="w-4 h-4 text-amber-600" />主管檢視模式
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">營運規則開關 (system_config)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">作息／營運模式</label>
                <select
                  value={configMap.mode || '衝刺'}
                  onChange={(e) => onUpdateConfig('mode', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="衝刺">衝刺（日 30／週 150–200／月 600）</option>
                  <option value="一般">平常（日 20／週 100／月 400）</option>
                  <option value="軍旅">低電量（日 10／週 50／月 200）</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1" htmlFor="cfg-calendar-id">Aiteam 日曆 ID</label>
                <div className="flex gap-1">
                  <input
                    id="cfg-calendar-id"
                    value={calendarDraft ?? (configMap.calendar_id || '')}
                    onChange={(e) => setCalendarDraft(e.target.value)}
                    placeholder="xxx@group.calendar.google.com"
                    className="min-w-0 flex-1 px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  />
                  <button
                    type="button"
                    aria-label="儲存日曆 ID"
                    onClick={() => { if (calendarDraft !== null) { onUpdateConfig('calendar_id', calendarDraft.trim()); setCalendarDraft(null); } }}
                    className="px-2 rounded-xl bg-slate-900 text-white"
                  >
                    <CalendarCheck className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">南山連帶補記模式</label>
                <select
                  value={configMap.backfill_mode || 'per_event'}
                  onChange={(e) => onUpdateConfig('backfill_mode', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="per_event">per_event（每次連帶補記）</option>
                  <option value="per_case">per_case（同案不重複補）</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>底層分庫隔離：XY_NS 與 XY_HP 各自獨立試算表，換日點固定為每日 04:00 (Asia/Taipei)。日曆只寫入 Aiteam 日曆，未設定前不會動到主日曆。</span>
            </div>
          </div>

          {!isDemo && (
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">裝置與會話管理</h3>
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                登出目前這台裝置
              </button>

              {!confirmingAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmingAll(true)}
                  className="w-full py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  登出所有裝置（立即作廢全部 Cookie）
                </button>
              ) : (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
                  <p className="text-xs text-rose-900 font-semibold">
                    確定要將手機與電腦全部強制登出嗎？（SESSION_EPOCH 將遞增 +1）
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingAll(false)}
                      className="py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingAll(false);
                        onLogoutAll();
                      }}
                      className="py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                    >
                      確認全部登出
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
