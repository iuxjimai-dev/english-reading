// 武器資料。數值都在這裡，要調整強弱只改這個檔案。
// damage 威力、interval 每發間隔秒數、mag 彈匣、reload 補充秒數、speed 飛行速度、range 射程
// words 解鎖要考幾個單字（0 是一開始就有）
// pref 電腦角色喜歡的距離、burst 電腦角色一次連發的倍率
const W = (o) => ({ radius: 0.16, spread: 0.008, pellets: 1, gravity: 0, move: 1, burst: 1, pref: 9, ...o });

export const WEAPONS = {
  bubble: W({ id: 'bubble', name: '泡泡手槍', words: 0, trait: '各項平均，好上手',
    damage: 20, interval: 0.28, mag: 10, reload: 1.2, speed: 42, range: 45, color: 0x7fe0ff }),
  banana: W({ id: 'banana', name: '香蕉手槍', words: 5, trait: '打中會滑倒 1 秒',
    damage: 20, interval: 0.4, mag: 6, reload: 1.4, speed: 32, range: 36, color: 0xffd93b, radius: 0.24, slip: 1, pref: 8 }),
  sword: W({ id: 'sword', name: '玩具劍', words: 7, trait: '近身很強，跑得快',
    damage: 50, interval: 0.5, mag: 0, reload: 0, speed: 99, range: 5, color: 0x9fe86b, melee: 3, move: 1.3, pref: 1.4 }),
  dog: W({ id: 'dog', name: '狗狗能量手槍', words: 9, trait: '骨頭會追著對手跑',
    damage: 21, interval: 0.38, mag: 8, reload: 1.4, speed: 24, range: 34, color: 0xffb26b, radius: 0.26, homing: 2.6, pref: 10 }),
  scatter: W({ id: 'scatter', name: '彩球散彈槍', words: 12, trait: '一次 7 顆，越近越強',
    damage: 10, interval: 0.85, mag: 5, reload: 1.7, speed: 38, range: 17, color: 0xff7bac, pellets: 7, spread: 0.075, radius: 0.12, pref: 4.5, burst: 0.4 }),
  water: W({ id: 'water', name: '水柱連發槍', words: 15, trait: '射速最快，連續噴水',
    damage: 10, interval: 0.09, mag: 36, reload: 1.8, speed: 36, range: 26, color: 0x4aa8ff, spread: 0.016, radius: 0.12, pref: 7.5, burst: 3 }),
  sniper: W({ id: 'sniper', name: '瞄準鏡步槍', words: 18, trait: '有瞄準鏡，又遠又強',
    damage: 65, interval: 1.2, mag: 4, reload: 2, speed: 110, range: 70, color: 0xffffff, spread: 0.022, zoom: 20, radius: 0.1, pref: 17, burst: 0.3 }),
  pie: W({ id: 'pie', name: '派餅發射器', words: 20, trait: '落地爆開，打中一整片',
    damage: 58, interval: 1.1, mag: 2, reload: 2, speed: 23, range: 40, color: 0xfff3d0, gravity: 13, splash: 3.2, radius: 0.32, pref: 10, burst: 0.3 }),
};
export const WEAPON_LIST = Object.values(WEAPONS);
export const passMark = (n) => Math.ceil(n * 4 / 5);   // 答對 8 成
