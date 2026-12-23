// 武器資料。之後新增武器只要在這裡加一筆。
export const WEAPONS = {
  bubble: {
    id: 'bubble', name: '泡泡手槍', // 圖示用 SVG，舊手機不一定有新的表情符號
    icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="#bfeeff" stroke="#2b8fc0" stroke-width="2"><circle cx="9" cy="14" r="6"/><circle cx="18" cy="7" r="3.5"/><circle cx="19" cy="17" r="2"/></svg>',
    damage: 20, interval: 0.28, mag: 10, reload: 1.2,
    speed: 42, range: 45, radius: 0.16, spread: 0.008, color: 0x7fe0ff,
  },
};
