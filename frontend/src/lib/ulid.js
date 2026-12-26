const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * 產生符合時間排序之 26 字元 ULID（純前端無外部依賴）
 */
export function ulid(now = Date.now()) {
  let timeStr = '';
  let t = now;
  for (let i = 9; i >= 0; i--) {
    const mod = t % 32;
    timeStr = ENCODING[mod] + timeStr;
    t = Math.floor(t / 32);
  }
  let randStr = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 16; i++) {
      randStr += ENCODING[bytes[i] % 32];
    }
  } else {
    for (let i = 0; i < 16; i++) {
      randStr += ENCODING[Math.floor(Math.random() * 32)];
    }
  }
  return timeStr + randStr;
}
