// 破寂者 HUSHBREAKERS：所有遊戲數值都在這裡。
// 這個檔案同時給瀏覽器（單人）和伺服器（多人）使用，兩邊規則一定相同。

export const VERSION = '1.0.0';
export const STEP = 1 / 30;           // 模擬固定步長（秒）
export const SNAP_EVERY = 2;          // 每幾步送一次畫面快照（30/2 = 每秒 15 次）

export const BODY = { r: 0.45, h: 1.75, eye: 1.55, step: 0.5, speed: 7.2, jump: 7.6, gravity: 21, dashV: 23, dashT: 0.17, dashCd: 3 };

// ── 英文引擎：聲量（Voice）──
export const VOICE = {
  start: 72, max: 100,
  drain: 1.9,            // 每秒流失
  idleAfter: 14,         // 超過幾秒沒答對，流失加速
  idleMul: 1.7,
  correct: 24, fast: 6,  // 答對、快速答對補充
  wrong: [4, 9, 14],     // 連續答錯的扣量
  fade: 50, fail: 25,    // 低於 fade：護盾消散、火力下降；低於 fail：變慢、字彈流失、位置曝光
  silentTime: 8,         // 聲量歸零後，幾秒內沒答對就被寂靜吞噬
  revive: 42,            // 從失聲中答對，聲量至少回到這裡
  respawn: 46,           // 重組後的聲量
};

// ── 字彈：你答對的單字就是彈藥 ──
export const AMMO = { min: 5, max: 10, belt: 3, interval: 0.2, dmg: 9.5, speed: 46, life: 1.5, hitR: 0.78 };
export const TIERS = [        // 共鳴階級（連續答對）
  { at: 0,  name: '低語', en: 'WHISPER', dmg: 1.0,  rate: 1.0,  turn: 1.5, splash: 0 },
  { at: 3,  name: '吟唱', en: 'CHANT',   dmg: 1.2,  rate: 1.12, turn: 1.9, splash: 0 },
  { at: 6,  name: '合唱', en: 'CHORUS',  dmg: 1.42, rate: 1.22, turn: 2.4, splash: 0 },
  { at: 10, name: '頌歌', en: 'ANTHEM',  dmg: 1.65, rate: 1.3,  turn: 3.0, splash: 3.2 },
];
export const tierOf = streak => { let t = 0; for (let i = 0; i < TIERS.length; i++) if (streak >= TIERS[i].at) t = i; return t; };

export const LIFE = { hp: 100, shield: 60, shieldCorrect: 10, shieldFast: 5, regenVoice: 60, regenDelay: 5, regen: 4, protect: 1.6, respawnMin: 2.4, respawnMax: 9, puzzleShield: 25 };

export const QUIZ = {
  minTime: 0.45,                    // 太快的作答不收（擋連點）
  fast: 3,                          // 幾秒內答對算快速
  lock: [1.7, 3, 4.8, 7],         // 答錯後的鎖定（同時顯示正解、念發音）
  hintAt: 11,                       // 想太久：自動拿掉一個錯的選項
  hint2At: 18,
  window: 10,                       // 同時在練的單字數
};

export const ULT = { need: 100, correct: 8, streakBonus: 4, radius: 13, dmg: 66, dmgEdge: 34, voice: 15, shield: 40, wind: 0.55 };
export const STORM = { first: 32, every: 44, time: 17, after: 4.5, r: 1.7, wrongVoice: 12, spoke: 25 };   // spoke：最近幾秒內要答對過題目，光柱才有反應（不能靠亂走撞到）
export const SCORE = { elim: 100, assist: 40, correct: 5, storm: 100, stormLate: 40, hush: -50 };

// 勝利資格：平均每分鐘至少答對幾題（沒達到就算分數最高也不能獲勝）
export const SEAL = { perMin: 3, min: 3, acc: 0.4, accFrom: 8 };   // acc：正確率門檻（作答滿 accFrom 題才看），擋亂猜
export const sealNeed = (sec) => Math.max(SEAL.min, Math.ceil(sec / 60 * SEAL.perMin));
export const OUT = { hushes: 2, mute: 62, comeback: 2, soloWait: 15 };   // 連續被寂靜吞噬幾次（或超過 mute 秒完全沒答對時倒下）就出局；答對 comeback 題可重返

export const DIFFICULTY = {
  easy:   { name: '簡單', note: '對手反應慢、瞄不太準，適合第一次玩',
            answer: [7.4, 2.0], acc: 0.66, react: 1.2, aimErr: 0.15, turn: 2.2, burst: [2, 4], rest: [1.3, 2.3], strafe: 0.35, dash: 0.0, jump: 0.05, sight: 20, retreat: 0.0, storm: 0.25, ultWait: 0.25, focus: 0 },
  normal: { name: '普通', note: '會閃躲、會搶字風暴，實力相當',
            answer: [4.3, 1.2], acc: 0.82, react: 0.6, aimErr: 0.068, turn: 4.2, burst: [3, 6], rest: [0.6, 1.2], strafe: 0.75, dash: 0.25, jump: 0.18, sight: 28, retreat: 0.4, storm: 0.6, ultWait: 0.7, focus: 0.35 },
  hard:   { name: '困難', note: '反應快、會找掩護、會集火，要一直答對才追得上',
            answer: [2.8, 0.7], acc: 0.93, react: 0.3, aimErr: 0.044, turn: 7.5, burst: [5, 10], rest: [0.25, 0.6], strafe: 1.0, dash: 0.6, jump: 0.3, sight: 40, retreat: 0.8, storm: 0.9, ultWait: 1.0, focus: 0.8 },
};

export const MODES = {
  ffa:  { name: '群聲亂舞', note: '每個人都是對手' },
  team: { name: '雙聲部對決', note: '焰部對潮部，個人也要答題才算贏' },
};
export const TEAMS = [ { name: '焰部', en: 'EMBER', color: 0xff6b4a }, { name: '潮部', en: 'TIDE', color: 0x35c3c1 } ];

export const WIN = {
  score: { name: '先到目標分數', def: 1500, min: 300, max: 5000, step: 100 },
  time:  { name: '時間到比分數' },
  elims: { name: '先擊散指定次數', def: 10, min: 3, max: 50, step: 1 },
  words: { name: '先答對指定題數', def: 40, min: 10, max: 200, step: 5 },
};

export const COMBAT_TYPES = {
  en2zh:  { name: '英文選中文' },
  zh2en:  { name: '中文選英文' },
  listen: { name: '聽音選中文', audio: true },
  listenEn: { name: '聽音選單字', audio: true },
  pic:    { name: '看圖選單字' },
  cloze:  { name: '例句填空' },
  choice: { name: '句型判斷（自訂題）' },
};
export const SAFE_TYPES = {
  miss:  { name: '補缺字母' },
  build: { name: '字母排列' },
  order: { name: '句子重組' },
};

export const DEFAULT_SETTINGS = {
  mode: 'ffa', difficulty: 'normal', bots: 5, minutes: 4, win: 'score', target: 1500,
  types: ['en2zh', 'zh2en', 'listen', 'listenEn', 'pic', 'cloze', 'choice'],
  safe: ['miss', 'build', 'order'],
  wrongBoost: 3,          // 答錯的字出現機率加重倍數（1～5）
  arenaMax: 10,           // 多人：一個場地最多幾人，超過自動分場
  fill: 6,                // 多人：不足幾人時用 AI 補滿（0＝不補）
  names: 'auto',          // auto 系統暱稱／seat 座號／free 自由輸入
};
export function cleanSettings(s = {}) {
  const d = DEFAULT_SETTINGS, n = (v, lo, hi, def) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
  const pick = (v, set, def) => Object.hasOwn(set, v) ? v : def;
  const list = (v, set, def) => { const a = Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && Object.hasOwn(set, x)))] : def; return a.length ? a : def; };
  const win = pick(s.win, WIN, d.win), W = WIN[win];
  return {
    mode: pick(s.mode, MODES, d.mode), difficulty: pick(s.difficulty, DIFFICULTY, d.difficulty), bots: n(s.bots, 1, 11, d.bots),
    minutes: n(s.minutes, 1, 10, d.minutes), win, target: W.def ? n(s.target, W.min, W.max, W.def) : 0,
    types: list(s.types, COMBAT_TYPES, d.types), safe: list(s.safe, SAFE_TYPES, d.safe),
    wrongBoost: n(s.wrongBoost, 1, 5, d.wrongBoost), arenaMax: n(s.arenaMax, 4, 16, d.arenaMax), fill: n(s.fill, 0, 12, d.fill),
    names: ['auto', 'seat', 'free'].includes(s.names) ? s.names : d.names,
  };
}

export const FORMS = [   // 角色造型（只影響外觀）
  { id: 'bell',  name: '鐘' }, { id: 'horn', name: '號角' }, { id: 'lyre', name: '豎琴' },
  { id: 'pipe',  name: '管風琴' }, { id: 'fork', name: '音叉' }, { id: 'reed', name: '蘆笛' },
];
export const HUES = [0xff6b4a, 0x35c3c1, 0xf2b632, 0x8bd450, 0xf06fa7, 0x6aa9ff, 0xffa24c, 0x9fe3c1, 0xd98cff, 0xffe08a, 0x5fd0ff, 0xff8f8f];
export const BOT_NAMES = ['Mosaic', 'Tundra', 'Pebble', 'Comet', 'Saffron', 'Juniper', 'Biscuit', 'Orbit', 'Marble', 'Cobalt', 'Willow', 'Pixel', 'Ginger', 'Maple', 'Echo', 'Dune'];
export const NAME_A = ['Brave', 'Quiet', 'Lucky', 'Swift', 'Sunny', 'Misty', 'Clever', 'Jolly', 'Noble', 'Rapid', 'Cosmic', 'Golden', 'Silver', 'Velvet', 'Wild', 'Mighty'];
export const NAME_B = ['Otter', 'Falcon', 'Panda', 'Tiger', 'Koala', 'Whale', 'Fox', 'Owl', 'Lynx', 'Gecko', 'Heron', 'Bison', 'Raven', 'Moose', 'Seal', 'Crane'];
