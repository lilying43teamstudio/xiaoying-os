import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, ImagePlus, Pencil, Trash2, X, Flame, Check, Copy, Download, Share2, Sparkles, ExternalLink, Heart } from 'lucide-react';
import XYRules from '../lib/rules.js';
import { compressPhoto, formatKB } from '../lib/imageCompress.js';
import { buildStoryText, renderStoryCard, canvasToBlob, sortedEntries } from '../lib/gratitudeStory.js';

/**
 * v2.4.6 每日感恩五件事
 * - 純記錄、不計分（不碰分數、獎勵、模式）
 * - 每天最多 5 件；3 件以上 = 今日睡前感恩儀式完成；上方顯示連續天數
 * - 每件可只寫字、只放照片、或兩者都有（照片先在瀏覽器壓縮）
 * - 「整理成限時動態」：文字一鍵複製＋9:16 PNG 圖卡
 * api：{ list(params), upsert(payload), remove(id), photo(id) }，由 App 決定走後端或 /demo 本地資料
 */
const MAX = 5;
const RITUAL_MIN = 3;
const TEXT_MAX = 200;
const RECENT_DAYS = 14;
const md = (d) => `${Number(String(d).slice(5, 7))}/${Number(String(d).slice(8, 10))}`;
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const wk = (d) => WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()] || '';
const safeHttps = (u) => (/^https:\/\/(drive|docs)\.google\.com\//.test(String(u || '')) ? u : '');

export default function GratitudePage({ todayStr, api, isDemo = false, showToast }) {
  const [selected, setSelected] = useState(todayStr);
  const [items, setItems] = useState([]); // 近期＋選定日的所有紀錄
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | { id?, text, thumb, photo, info, removePhoto }
  const [saving, setSaving] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [confirmDel, setConfirmDel] = useState('');
  const [lightbox, setLightbox] = useState(null); // { item, src, loadingFull }
  const [story, setStory] = useState(null); // { text, png, blob, busy }
  const fileRef = useRef(null);
  const fullCache = useRef({});
  const toast = (m) => (showToast ? showToast(m) : undefined);

  const mergeItems = (prev, incoming, start, end) => {
    const keep = prev.filter((x) => String(x.date) < start || String(x.date) > end);
    return [...keep, ...incoming];
  };

  const load = useCallback(async (dateForce) => {
    setError('');
    try {
      const recent = await api.list({ days: RECENT_DAYS, end: todayStr });
      let next = recent.items || [];
      let start = recent.start;
      let end = recent.end;
      setItems((prev) => {
        let merged = mergeItems(prev, next, start, end);
        return merged;
      });
      setCounts(recent.counts_by_date || {});
      const d = dateForce || selected;
      if (d < recent.start || d > recent.end) {
        const one = await api.list({ date: d });
        setItems((prev) => mergeItems(prev, one.items || [], d, d));
        setCounts(one.counts_by_date || recent.counts_by_date || {});
      }
    } catch (e) {
      setError(e?.message || '讀取失敗');
    } finally {
      setLoading(false);
    }
  }, [api, todayStr, selected]);

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const dayItems = useMemo(
    () => sortedEntries(items.filter((x) => String(x.date) === selected)),
    [items, selected]
  );
  const dayCount = dayItems.length;
  const streak = useMemo(() => XYRules.gratitudeStreak(counts, todayStr, RITUAL_MIN), [counts, todayStr]);
  const recentDates = useMemo(() => {
    const set = new Set(items.map((x) => String(x.date)));
    return [...set].filter((d) => d <= todayStr).sort().reverse().slice(0, RECENT_DAYS);
  }, [items, todayStr]);

  const goDay = (n) => {
    const d = XYRules.addDays(selected, n);
    if (d > todayStr) return;
    setSelected(d);
    setEditing(null);
    if (!items.some((x) => String(x.date) === d) && d < XYRules.addDays(todayStr, -(RECENT_DAYS - 1))) load(d);
  };
  const pickDate = (d) => {
    if (!XYRules.isDateStr(d) || d > todayStr) return;
    setSelected(d);
    setEditing(null);
    if (d < XYRules.addDays(todayStr, -(RECENT_DAYS - 1))) load(d);
  };

  // ---------- 新增／編輯 ----------
  const startNew = () => setEditing({ id: '', text: '', thumb: '', photo: '', info: '', removePhoto: false });
  const startEdit = (it) => setEditing({ id: it.id, text: it.text || '', thumb: it.photo_thumb || '', photo: '', info: '', removePhoto: false, hadPhoto: Boolean(it.photo_file_id) });

  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setCompressing(true);
    try {
      const r = await compressPhoto(f);
      setEditing((cur) => ({ ...(cur || {}), photo: r.photo.dataUrl, thumb: r.thumb.dataUrl, removePhoto: false, info: `已壓縮 ${r.photo.width}×${r.photo.height}・${formatKB(r.photo.bytes)}${r.original.bytes ? `（原檔 ${formatKB(r.original.bytes)}）` : ''}` }));
    } catch (err) {
      toast(err?.message || '照片處理失敗');
    } finally {
      setCompressing(false);
    }
  };

  const save = async () => {
    if (!editing || saving) return;
    const text = editing.text.trim();
    const hasPhoto = Boolean(editing.photo) || (editing.hadPhoto && !editing.removePhoto);
    if (!text && !hasPhoto) { toast('寫一句話或放一張照片都可以'); return; }
    setSaving(true);
    try {
      const payload = { date: selected, text };
      if (editing.id) payload.id = editing.id;
      if (editing.photo) { payload.photo_base64 = editing.photo; payload.photo_thumb = editing.thumb; }
      if (editing.removePhoto && !editing.photo) payload.remove_photo = true;
      const res = await api.upsert(payload);
      if (res?.item) {
        setItems((prev) => [...prev.filter((x) => x.id !== res.item.id), res.item]);
        if (res.item.photo_file_id) delete fullCache.current[res.item.id];
      }
      if (res?.streak || res?.date_count !== undefined) {
        setCounts((prev) => ({ ...prev, [selected]: res.date_count ?? (prev[selected] || 0) }));
      }
      setEditing(null);
      toast(editing.id ? '已更新' : `已記下第 ${res?.item?.slot_index || dayCount + 1} 件感恩`);
    } catch (err) {
      toast(err?.message || '儲存失敗，內容還在，可以再按一次');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (it) => {
    setConfirmDel('');
    try {
      await api.remove(it.id);
      setItems((prev) => prev.filter((x) => x.id !== it.id));
      setCounts((prev) => ({ ...prev, [it.date]: Math.max(0, (prev[it.date] || 1) - 1) }));
      toast('已刪除（照片移到 Drive 垃圾桶）');
    } catch (err) {
      toast(err?.message || '刪除失敗');
    }
  };

  // ---------- 看大圖 ----------
  const fullPhoto = async (it) => {
    if (fullCache.current[it.id]) return fullCache.current[it.id];
    if (!it.photo_file_id) return it.photo_thumb || '';
    try {
      const r = await api.photo(it.id);
      if (r?.data_url && /^data:image\//.test(r.data_url)) {
        fullCache.current[it.id] = r.data_url;
        return r.data_url;
      }
    } catch { /* 用縮圖 */ }
    return it.photo_thumb || '';
  };
  const openLightbox = async (it) => {
    setLightbox({ item: it, src: it.photo_thumb || '', loadingFull: true });
    const src = await fullPhoto(it);
    setLightbox((cur) => (cur && cur.item.id === it.id ? { ...cur, src: src || cur.src, loadingFull: false } : cur));
  };

  // ---------- 限時動態 ----------
  const openStory = async () => {
    if (!dayItems.length) return;
    const text = buildStoryText(dayItems, selected);
    setStory({ text, png: '', blob: null, busy: true });
    try {
      const photos = {};
      for (const it of dayItems) {
        if (it.photo_file_id || it.photo_thumb) photos[it.id] = await fullPhoto(it);
      }
      const { canvas } = await renderStoryCard({ entries: dayItems, dateStr: selected, photoFor: (e) => photos[e.id] || '' });
      const blob = await canvasToBlob(canvas).catch(() => null);
      const png = canvas.toDataURL('image/png');
      setStory((cur) => (cur ? { ...cur, png, blob, busy: false } : cur));
    } catch (err) {
      setStory((cur) => (cur ? { ...cur, busy: false, err: err?.message || '圖卡產生失敗' } : cur));
    }
  };
  const copyStory = async () => {
    try {
      await navigator.clipboard.writeText(story.text);
      toast('已複製限時動態文字');
    } catch {
      toast('複製失敗，請長按文字手動複製');
    }
  };
  const fileName = `gratitude_${selected}.png`;
  const downloadStory = () => {
    if (!story?.png) return;
    const a = document.createElement('a');
    a.href = story.blob ? URL.createObjectURL(story.blob) : story.png;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const canShareFile = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof File === 'function';
  const shareStory = async () => {
    if (!story?.blob) return downloadStory();
    try {
      const file = new File([story.blob], fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: story.text });
      else downloadStory();
    } catch { /* 使用者取消分享 */ }
  };

  const ritualDone = dayCount >= RITUAL_MIN;
  const demoTag = isDemo ? <span className="ml-1 px-1 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">範例</span> : null;

  return (
    <div className="space-y-3" aria-label="每日感恩">
      {/* 頂部：日期、進度、儀式、連續天數 */}
      <section className="bg-white rounded-3xl border border-rose-200 shadow-sm p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-sm font-black text-slate-900 flex items-center gap-1.5"><Heart className="w-4 h-4 text-rose-500" />每日感恩{demoTag}</div>
          <div className="flex items-center gap-1 text-[11px] font-bold text-orange-700 bg-orange-50 rounded-full px-2 py-0.5" aria-label="連續記錄天數">
            <Flame className="w-3.5 h-3.5" />連續 {streak.days} 天
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="前一天" onClick={() => goDay(-1)} className="p-2 rounded-full bg-slate-100"><ChevronLeft className="w-4 h-4" /></button>
          <div className="flex-1 text-center">
            <input type="date" aria-label="感恩日期" value={selected} max={todayStr} onChange={(e) => pickDate(e.target.value)} className="text-xs font-bold text-slate-800 bg-transparent text-center" />
            <div className="text-[10px] text-slate-400">{selected === todayStr ? '今天' : `週${wk(selected)}`}</div>
          </div>
          <button type="button" aria-label="後一天" disabled={selected >= todayStr} onClick={() => goDay(1)} className="p-2 rounded-full bg-slate-100 disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1" aria-hidden="true">
            {Array.from({ length: MAX }, (_, i) => (
              <span key={i} className={`w-6 h-1.5 rounded-full ${i < dayCount ? 'bg-rose-500' : i < RITUAL_MIN ? 'bg-rose-100' : 'bg-slate-100'}`} />
            ))}
          </div>
          <span className="text-xs font-black text-slate-900" data-testid="gratitude-progress">{dayCount} / {MAX}</span>
          {ritualDone ? (
            <span className="ml-auto text-[11px] font-bold text-emerald-700 flex items-center gap-1" data-testid="ritual-done"><Check className="w-3.5 h-3.5" />睡前感恩儀式完成</span>
          ) : (
            <span className="ml-auto text-[11px] text-slate-400">記滿 {RITUAL_MIN} 件就完成今晚的儀式</span>
          )}
        </div>
        <p className="text-[10px] text-slate-400">純記錄、不計分，只是好好謝謝今天。</p>
      </section>

      {error && <div className="text-[11px] text-rose-600 bg-rose-50 rounded-2xl p-2">{error}</div>}

      {/* 當日清單 */}
      <section className="space-y-2" aria-label="當日感恩清單">
        {loading && !dayItems.length ? <div className="text-[11px] text-slate-400 text-center py-4">讀取中…</div> : null}
        {!loading && dayItems.length === 0 && !editing && (
          <div className="bg-white rounded-3xl border border-dashed border-rose-200 p-5 text-center text-[11px] text-slate-500">
            {selected === todayStr ? '今天還沒有記錄。睡前想想 3 件值得感謝的小事吧。' : '這天沒有記錄。'}
          </div>
        )}
        {dayItems.map((it) => (
          <div key={it.id} className="bg-white rounded-3xl border border-slate-200 p-3 flex gap-3" data-gratitude-item={it.id}>
            <div className="w-7 h-7 shrink-0 rounded-full bg-rose-500 text-white text-xs font-black flex items-center justify-center">{it.slot_index}</div>
            {it.photo_thumb ? (
              <button type="button" aria-label={`看大圖-${it.slot_index}`} onClick={() => openLightbox(it)} className="shrink-0">
                <img src={it.photo_thumb} alt={`第 ${it.slot_index} 件感恩的照片`} className="w-16 h-16 rounded-2xl object-cover bg-slate-100" />
              </button>
            ) : null}
            <div className="flex-1 min-w-0">
              <div className="text-xs text-slate-800 whitespace-pre-wrap break-words">{it.text || <span className="text-slate-400">（一張照片的感謝）</span>}</div>
              <div className="mt-1.5 flex gap-1.5 text-[11px]">
                <button type="button" aria-label={`編輯感恩-${it.slot_index}`} onClick={() => startEdit(it)} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center gap-1"><Pencil className="w-3 h-3" />編輯</button>
                {confirmDel === it.id ? (
                  <>
                    <button type="button" aria-label={`確定刪除感恩-${it.slot_index}`} onClick={() => remove(it)} className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold">確定刪除</button>
                    <button type="button" onClick={() => setConfirmDel('')} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600">不刪</button>
                  </>
                ) : (
                  <button type="button" aria-label={`刪除感恩-${it.slot_index}`} onClick={() => setConfirmDel(it.id)} className="px-2 py-1 rounded-lg bg-slate-100 text-rose-600 font-bold flex items-center gap-1"><Trash2 className="w-3 h-3" />刪除</button>
                )}
              </div>
            </div>
          </div>
        ))}

        {editing ? (
          <div className="bg-white rounded-3xl border border-rose-300 p-3 space-y-2" aria-label="感恩輸入">
            <textarea
              aria-label="感恩內容"
              value={editing.text}
              maxLength={TEXT_MAX}
              onChange={(e) => setEditing((c) => ({ ...c, text: e.target.value }))}
              rows={3}
              placeholder="今天想謝謝的人、事或一個小瞬間…"
              className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
            />
            <div className="text-[10px] text-slate-400 text-right">{editing.text.length} / {TEXT_MAX}</div>
            {editing.thumb && !editing.removePhoto ? (
              <div className="flex items-center gap-2">
                <img src={editing.thumb} alt="照片預覽" className="w-20 h-20 rounded-2xl object-cover" />
                <div className="text-[11px] text-slate-500 flex-1" data-testid="compress-info">{editing.info || '目前的照片'}</div>
                <button type="button" aria-label="移除照片" onClick={() => setEditing((c) => ({ ...c, photo: '', thumb: '', removePhoto: Boolean(c.hadPhoto), info: '' }))} className="p-1.5 rounded-full bg-slate-100"><X className="w-4 h-4" /></button>
              </div>
            ) : null}
            <div className="flex gap-2">
              <label className={`flex-1 py-2.5 rounded-2xl border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${compressing ? 'opacity-60' : ''}`}>
                <ImagePlus className="w-4 h-4" />{compressing ? '壓縮中…' : editing.thumb && !editing.removePhoto ? '換一張照片' : '加照片（拍照或相簿）'}
                <input ref={fileRef} type="file" accept="image/*" aria-label="選擇照片" onChange={onFile} className="hidden" />
              </label>
              <button type="button" onClick={() => setEditing(null)} className="px-3 rounded-2xl bg-slate-100 text-slate-600 text-xs font-bold">取消</button>
              <button type="button" onClick={save} disabled={saving || compressing} className="px-4 rounded-2xl bg-rose-600 text-white text-xs font-bold disabled:opacity-60">{saving ? '儲存中…' : '儲存'}</button>
            </div>
          </div>
        ) : dayCount < MAX ? (
          <button type="button" onClick={startNew} className="w-full py-3.5 rounded-3xl bg-rose-600 text-white text-sm font-black flex items-center justify-center gap-1.5 shadow-sm">
            <Plus className="w-5 h-5" />記一件感恩的事
          </button>
        ) : (
          <div className="text-center text-[11px] text-emerald-700 font-bold">今天的 5 件都記好了</div>
        )}

        {dayItems.length > 0 && (
          <button type="button" onClick={openStory} className="w-full py-2.5 rounded-3xl bg-white border border-orange-300 text-orange-700 text-xs font-bold flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4" />整理成限時動態
          </button>
        )}
      </section>

      {/* 近期回顧 */}
      {recentDates.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200 p-3 space-y-2" aria-label="近期感恩回顧">
          <div className="text-xs font-black text-slate-900">近期回顧</div>
          {recentDates.map((d) => {
            const list = sortedEntries(items.filter((x) => String(x.date) === d));
            return (
              <button key={d} type="button" aria-label={`回顧 ${d}`} onClick={() => pickDate(d)} className={`w-full text-left rounded-2xl p-2 ${d === selected ? 'bg-rose-50' : 'hover:bg-slate-50'}`}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-800">{md(d)}（{wk(d)}）</span>
                  <span className={list.length >= RITUAL_MIN ? 'text-emerald-700 font-bold' : 'text-slate-400'}>{list.length} / {MAX}{list.length >= RITUAL_MIN ? ' ✓' : ''}</span>
                </div>
                <div className="flex gap-1 mt-1 items-center">
                  {list.filter((x) => x.photo_thumb).slice(0, 5).map((x) => <img key={x.id} src={x.photo_thumb} alt="" className="w-8 h-8 rounded-lg object-cover" />)}
                  <span className="text-[11px] text-slate-500 truncate">{list.map((x) => x.text).filter(Boolean).join('・')}</span>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* 看大圖 */}
      {lightbox && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4" role="dialog" aria-label="照片大圖" onClick={() => setLightbox(null)}>
          <img src={lightbox.src} alt="感恩照片大圖" className="max-w-full max-h-[78vh] rounded-2xl object-contain" />
          <div className="mt-3 flex gap-2 text-xs" onClick={(e) => e.stopPropagation()}>
            {lightbox.loadingFull && <span className="text-slate-300">載入原圖中…</span>}
            {safeHttps(lightbox.item.photo_url) && (
              <a href={safeHttps(lightbox.item.photo_url)} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-full bg-white/10 text-white flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" />在 Google Drive 開啟</a>
            )}
            <button type="button" aria-label="關閉大圖" onClick={() => setLightbox(null)} className="px-3 py-1.5 rounded-full bg-white text-slate-900 font-bold">關閉</button>
          </div>
        </div>
      )}

      {/* 限時動態 */}
      {story && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-3" role="dialog" aria-label="限時動態">
          <div className="bg-white w-full max-w-md rounded-3xl p-4 space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-slate-900">整理成限時動態</div>
              <button type="button" aria-label="關閉限時動態" onClick={() => setStory(null)} className="p-1.5 rounded-full bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <textarea readOnly aria-label="限時動態文字" value={story.text} rows={Math.min(10, story.text.split('\n').length + 1)} className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-xs bg-slate-50" />
            <button type="button" onClick={copyStory} className="w-full py-2 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5"><Copy className="w-4 h-4" />複製文字</button>
            <div className="rounded-2xl bg-slate-100 flex items-center justify-center min-h-[200px]">
              {story.busy ? <span className="text-[11px] text-slate-500">圖卡製作中…</span>
                : story.png ? <img src={story.png} alt="限時動態圖卡預覽" className="w-1/2 rounded-xl shadow" data-testid="story-preview" />
                  : <span className="text-[11px] text-rose-600">{story.err || '圖卡產生失敗'}</span>}
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={!story.png} onClick={downloadStory} className="flex-1 py-2 rounded-2xl bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"><Download className="w-4 h-4" />存成圖片</button>
              {canShareFile && <button type="button" disabled={!story.png} onClick={shareStory} className="flex-1 py-2 rounded-2xl bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"><Share2 className="w-4 h-4" />分享</button>}
            </div>
            <p className="text-[10px] text-slate-400">1080×1920（9:16）PNG。手機按「分享」可直接選 Instagram；或「存成圖片」再從相簿發。</p>
          </div>
        </div>
      )}
    </div>
  );
}
