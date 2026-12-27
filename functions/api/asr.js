// 念給 AI 聽：Cloudflare Pages Function（網址 /api/asr）
//
// 學生念一句英文 → 網頁把錄音轉成 16 kHz 單聲道 WAV 傳到這裡 → 這裡交給 Workers AI 的 Whisper 轉成文字 → 回傳文字。
// - 金鑰不在網頁裡：Workers AI 用 Pages 專案設定裡的「綁定」（變數名稱 AI），不用 API 權杖。
// - 不儲存任何東西：錄音只在這次請求裡，用完就丟；不寫資料庫、不記學生是誰。
// - 省額度：只收 WAV、最長 MAX_SECONDS 秒、檔案最大 MAX_BYTES；同一個網路每分鐘最多 PER_MINUTE 次。
// - 免費額度用完（Workers AI 回 4006）時回 429 { error: 'quota' }，網頁會顯示「今天的 AI 額度用完了」。
//
// GET /api/asr  → { ok: true, service: 'en-asr', ai: 有沒有接上 Workers AI, maxSeconds }（不花額度，網頁用來決定要不要顯示按鈕）
// POST /api/asr → { ok: true, text: 'AI 聽到的英文' } 或 { ok: false, error: 代碼 }

export const MODEL = '@cf/openai/whisper-large-v3-turbo';
export const MAX_SECONDS = 15;
export const MIN_SECONDS = 0.3;
export const MAX_BYTES = 48000 * 2 * MAX_SECONDS + 4096;   // 最高 48 kHz、16 位元、單聲道
export const PER_MINUTE = 40;                              // 同一個 IP（一個班通常共用一個）每分鐘最多幾次

// 允許從哪些網站呼叫（同一個網域一定可以；正式網站 GitHub Pages、本機測試另外列出）
const ALLOW = [
  /^https:\/\/iuxjimai-dev\.github\.io$/,
  /^https:\/\/([a-z0-9-]+\.)?english-hub-preview\.pages\.dev$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/
];

function allowedOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  let self = '';
  try { self = new URL(request.url).origin; } catch (e) { /* 忽略 */ }
  if (origin === self) return origin;
  return ALLOW.some((re) => re.test(origin)) ? origin : null;
}

function json(body, status, origin) {
  const h = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex'
  };
  if (origin) { h['Access-Control-Allow-Origin'] = origin; h['Vary'] = 'Origin'; }
  return new Response(JSON.stringify(body), { status: status || 200, headers: h });
}

// 讀 WAV 的格式：只收 PCM 16 位元單聲道
export function readWav(buf) {
  const u8 = new Uint8Array(buf);
  if (u8.length < 44) return { error: 'bad-audio' };
  const dv = new DataView(buf);
  const tag = (o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return { error: 'bad-audio' };
  let o = 12, fmt = null, dataSize = -1;
  while (o + 8 <= u8.length) {
    const id = tag(o), size = dv.getUint32(o + 4, true);
    if (id === 'fmt ' && o + 24 <= u8.length) {
      fmt = { format: dv.getUint16(o + 8, true), channels: dv.getUint16(o + 10, true), rate: dv.getUint32(o + 12, true), bits: dv.getUint16(o + 22, true) };
    } else if (id === 'data') {
      dataSize = Math.min(size, u8.length - o - 8);
      break;
    }
    o += 8 + size + (size % 2);
  }
  if (!fmt || dataSize < 0) return { error: 'bad-audio' };
  if (fmt.format !== 1 || fmt.channels !== 1 || fmt.bits !== 16 || fmt.rate < 8000 || fmt.rate > 48000) return { error: 'bad-audio' };
  return { rate: fmt.rate, seconds: dataSize / (fmt.rate * 2) };
}

export function toBase64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

// Workers AI 的錯誤 → 給網頁的代碼
export function aiErrorCode(err) {
  const m = String((err && (err.message || err)) || '');
  if (/4006|daily free allocation|neurons/i.test(m)) return 'quota';
  if (/3036|3040|capacity|rate limit|too many/i.test(m)) return 'busy';
  return 'ai-failed';
}

// 簡單的每分鐘次數限制（只放在這台伺服器的記憶體，不寫到任何地方；不同機器各算各的，只是防止程式出錯時一直送）
const hits = new Map();
export function tooMany(ip, now) {
  if (!ip) return false;
  now = now || Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (list.length >= PER_MINUTE) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

// 整理 Whisper 的文字：去掉 [Music] 這類標記和多餘空白
export function cleanText(t) {
  return String(t || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
}

export async function onRequestOptions({ request }) {
  const origin = allowedOrigin(request);
  if (!origin) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    }
  });
}

export async function onRequestGet({ request, env }) {
  return json({ ok: true, service: 'en-asr', ai: !!(env && env.AI), maxSeconds: MAX_SECONDS }, 200, allowedOrigin(request));
}

export async function onRequestPost({ request, env }) {
  const origin = allowedOrigin(request);
  if (!origin) return json({ ok: false, error: 'forbidden' }, 403);
  if (!env || !env.AI) return json({ ok: false, error: 'off' }, 503, origin);

  const len = +(request.headers.get('Content-Length') || 0);
  if (len > MAX_BYTES) return json({ ok: false, error: 'too-long' }, 413, origin);
  const type = (request.headers.get('Content-Type') || '').toLowerCase();
  if (type && !/^audio\/(wav|x-wav|wave)/.test(type)) return json({ ok: false, error: 'bad-audio' }, 415, origin);

  if (tooMany(request.headers.get('CF-Connecting-IP'))) return json({ ok: false, error: 'busy' }, 429, origin);

  let buf;
  try { buf = await request.arrayBuffer(); } catch (e) { return json({ ok: false, error: 'bad-audio' }, 400, origin); }
  if (buf.byteLength > MAX_BYTES) return json({ ok: false, error: 'too-long' }, 413, origin);
  const info = readWav(buf);
  if (info.error) return json({ ok: false, error: info.error }, 400, origin);
  if (info.seconds > MAX_SECONDS + 0.5) return json({ ok: false, error: 'too-long' }, 413, origin);
  if (info.seconds < MIN_SECONDS) return json({ ok: true, text: '' }, 200, origin);

  try {
    const out = await env.AI.run(MODEL, {
      audio: toBase64(new Uint8Array(buf)),
      task: 'transcribe',
      language: 'en',
      condition_on_previous_text: false
    });
    return json({ ok: true, text: cleanText(out && out.text) }, 200, origin);
  } catch (err) {
    const code = aiErrorCode(err);
    return json({ ok: false, error: code }, code === 'ai-failed' ? 502 : 429, origin);
  }
}
