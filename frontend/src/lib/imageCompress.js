/**
 * v2.4.6 瀏覽器端照片壓縮（感恩照片用）
 * - 主圖：長邊最大 1280px、JPEG 0.8 → 通常 150–400 KB，遠低於 Vercel／GAS 上限
 * - 縮圖：長邊 240px、JPEG 0.7（存在試算表 photo_thumb，畫面與限時動態圖卡直接用，不跨網域）
 * - createImageBitmap 會照 EXIF 轉正；不支援時退回 <img> + objectURL
 */
export const PHOTO_MAX_EDGE = 1280;
export const PHOTO_QUALITY = 0.8;
export const THUMB_MAX_EDGE = 240;
export const THUMB_QUALITY = 0.7;
export const THUMB_MAX_CHARS = 45000;

export function fitWithin(width, height, maxEdge) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return { width: 0, height: 0 };
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export function dataUrlBytes(dataUrl) {
  const b64 = String(dataUrl || '').split(',')[1] || '';
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall through */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('讀不到這張照片，請換一張試試')); };
    img.src = url;
  });
}

function draw(source, maxEdge, quality) {
  const sw = source.width || source.naturalWidth;
  const sh = source.height || source.naturalHeight;
  const { width, height } = fitWithin(sw, sh, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('這個瀏覽器不支援照片壓縮');
  ctx.fillStyle = '#ffffff'; // PNG 透明底轉 JPEG 時不要變黑
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width, height, bytes: dataUrlBytes(dataUrl) };
}

/** 回傳 { photo: {dataUrl,width,height,bytes}, thumb: {...}, original: {width,height,bytes} } */
export async function compressPhoto(file) {
  if (!file || !/^image\//.test(file.type || '')) throw new Error('請選擇照片檔');
  const source = await decode(file);
  try {
    const photo = draw(source, PHOTO_MAX_EDGE, PHOTO_QUALITY);
    let thumb = draw(source, THUMB_MAX_EDGE, THUMB_QUALITY);
    if (thumb.dataUrl.length > THUMB_MAX_CHARS) thumb = draw(source, 180, 0.5);
    return { photo, thumb, original: { width: source.width || source.naturalWidth, height: source.height || source.naturalHeight, bytes: file.size || 0 } };
  } finally {
    if (source && typeof source.close === 'function') source.close();
  }
}

export function formatKB(bytes) {
  return `${Math.max(1, Math.round((Number(bytes) || 0) / 1024))} KB`;
}
