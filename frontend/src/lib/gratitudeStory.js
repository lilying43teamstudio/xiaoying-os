/**
 * v2.4.6「整理成限時動態」
 * 1) buildStoryText：溫暖簡潔的文字版（帶日期與編號），一鍵複製
 * 2) renderStoryCard：瀏覽器 Canvas 畫 1080×1920（9:16）圖卡
 *    照片一律用 data: URL（試算表縮圖、或經 /api/gas 取回的原圖 base64），
 *    絕不直接載入 Google Drive 網址 → Canvas 不會被跨網域污染，toBlob／toDataURL 不會失敗
 */
export const STORY_W = 1080;
export const STORY_H = 1920;
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export function storyDateLabel(dateStr) {
  const d = String(dateStr || '');
  const wk = WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()] || '';
  return `${d.slice(0, 4)}/${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}（${wk}）`;
}

function entryText(e) {
  const t = String(e.text || '').trim();
  return t || '（一張照片的感謝）';
}

export function sortedEntries(entries) {
  return [...(entries || [])].filter((e) => e && !e.is_deleted).sort((a, b) => (Number(a.slot_index) || 0) - (Number(b.slot_index) || 0)).slice(0, 5);
}

export function buildStoryText(entries, dateStr) {
  const list = sortedEntries(entries);
  const lines = [`🙏 每日感恩｜${storyDateLabel(dateStr)}`, ''];
  list.forEach((e, i) => lines.push(`${i + 1}. ${entryText(e)}`));
  lines.push('', `今天記下 ${list.length} 件值得感謝的事 ✨`, '#每日感恩');
  return lines.join('\n');
}

/** 中文逐字斷行（英文單字盡量不拆）；measure(text) 回傳寬度 */
export function wrapText(text, measure, maxWidth) {
  const out = [];
  String(text || '').split('\n').forEach((para) => {
    const tokens = para.match(/[A-Za-z0-9'’.,!?-]+|\s+|./gu) || [''];
    let line = '';
    tokens.forEach((tok) => {
      const next = line + tok;
      if (measure(next) <= maxWidth || !line) {
        line = next;
        while (measure(line) > maxWidth && line.length > 1) {
          // 單一 token 比整行還寬：硬切
          let cut = line.length - 1;
          while (cut > 1 && measure(line.slice(0, cut)) > maxWidth) cut -= 1;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      } else {
        out.push(line.trimEnd());
        line = tok.trimStart();
      }
    });
    out.push(line.trimEnd());
  });
  return out;
}

/** 拼圖格子：回傳每張照片的 {x,y,w,h} */
export function collageRects(n, x, y, w, h, gap = 16) {
  const r = (rx, ry, rw, rh) => ({ x: Math.round(rx), y: Math.round(ry), w: Math.round(rw), h: Math.round(rh) });
  const hw = (w - gap) / 2;
  const hh = (h - gap) / 2;
  if (n <= 0) return [];
  if (n === 1) return [r(x, y, w, h)];
  if (n === 2) return [r(x, y, hw, h), r(x + hw + gap, y, hw, h)];
  if (n === 3) return [r(x, y, hw, h), r(x + hw + gap, y, hw, hh), r(x + hw + gap, y + hh + gap, hw, hh)];
  if (n === 4) return [r(x, y, hw, hh), r(x + hw + gap, y, hw, hh), r(x, y + hh + gap, hw, hh), r(x + hw + gap, y + hh + gap, hw, hh)];
  const tw = (w - gap * 2) / 3;
  return [r(x, y, hw, hh), r(x + hw + gap, y, hw, hh), r(x, y + hh + gap, tw, hh), r(x + tw + gap, y + hh + gap, tw, hh), r(x + (tw + gap) * 2, y + hh + gap, tw, hh)];
}

function roundRectPath(ctx, x, y, w, h, rad) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCover(ctx, img, rect) {
  const iw = img.width || img.naturalWidth || 1;
  const ih = img.height || img.naturalHeight || 1;
  const scale = Math.max(rect.w / iw, rect.h / ih);
  const sw = rect.w / scale;
  const sh = rect.h / scale;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, rect.x, rect.y, rect.w, rect.h);
}

export function defaultLoadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('照片載入失敗'));
    img.src = src;
  });
}

const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';

/**
 * 畫限時動態圖卡。deps 可注入（測試用）：createCanvas(w,h)、loadImage(src)。
 * photos：每筆 entry 對應一個 data URL（原圖優先、沒有就用縮圖）。非 data: URL 一律略過。
 */
export async function renderStoryCard({ entries, dateStr, photoFor, createCanvas, loadImage = defaultLoadImage }) {
  const list = sortedEntries(entries);
  const canvas = createCanvas ? createCanvas(STORY_W, STORY_H) : Object.assign(document.createElement('canvas'), { width: STORY_W, height: STORY_H });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('這個瀏覽器不支援匯出圖片');

  // 背景：暖色漸層＋白色卡片
  const g = ctx.createLinearGradient(0, 0, 0, STORY_H);
  g.addColorStop(0, '#fff7ed');
  g.addColorStop(1, '#fde7d4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  ctx.fillStyle = '#9a3412';
  ctx.font = `700 40px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText('每日感恩', 80, 110);
  ctx.fillStyle = '#1c1917';
  ctx.font = `800 72px ${FONT}`;
  ctx.fillText(storyDateLabel(dateStr), 80, 168);

  // 照片拼圖（只收 data: URL，避免 Canvas 被污染）
  const srcs = list.map((e) => (photoFor ? photoFor(e) : '') || '').filter((s) => /^data:image\//.test(s));
  const imgs = [];
  for (const src of srcs) {
    try { imgs.push(await loadImage(src)); } catch { /* 單張失敗就略過，不破圖 */ }
  }
  let y = 300;
  if (imgs.length) {
    const area = { x: 80, y, w: STORY_W - 160, h: imgs.length === 1 ? 760 : 700 };
    collageRects(imgs.length, area.x, area.y, area.w, area.h).forEach((rect, i) => {
      ctx.save();
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 28);
      ctx.clip();
      drawCover(ctx, imgs[i], rect);
      ctx.restore();
    });
    y = area.y + area.h + 64;
  }

  // 文字清單
  const maxY = STORY_H - 200;
  const fontSize = list.length > 3 || imgs.length ? 44 : 52;
  const lineH = Math.round(fontSize * 1.45);
  ctx.font = `500 ${fontSize}px ${FONT}`;
  const measure = (t) => ctx.measureText(t).width;
  let truncated = false;
  for (let i = 0; i < list.length && !truncated; i++) {
    const numLabel = `${i + 1}`;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(100, y + fontSize / 2 + 4, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(numLabel, 100 - measure(numLabel) / 2, y + fontSize / 2 - 13);
    ctx.font = `500 ${fontSize}px ${FONT}`;
    ctx.fillStyle = '#292524';
    const lines = wrapText(entryText(list[i]), measure, STORY_W - 160 - 70);
    for (let j = 0; j < lines.length; j++) {
      if (y + lineH > maxY) {
        truncated = true;
        break;
      }
      let ln = lines[j];
      if (y + lineH * 2 > maxY && j < lines.length - 1) { ln = `${ln.slice(0, Math.max(0, ln.length - 1))}…`; truncated = true; }
      ctx.fillText(ln, 150, y);
      y += lineH;
      if (truncated) break;
    }
    y += 26;
  }

  ctx.fillStyle = '#a8a29e';
  ctx.font = `500 32px ${FONT}`;
  ctx.fillText(`今天記下 ${list.length} 件值得感謝的事`, 80, STORY_H - 130);
  return { canvas, photos: imgs.length, truncated };
}

export function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('匯出圖片失敗'))), 'image/png');
    else reject(new Error('這個瀏覽器不支援匯出圖片'));
  });
}
