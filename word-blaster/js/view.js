// 大螢幕可以把整個遊戲縮小：畫面、按鈕、視窗一起等比例縮，放在中間偏下。
export const SIZES = { full: ['大', 1], mid: ['中', 0.72], small: ['小', 0.55] };
export const view = { s: 1, x: 0, y: 0 };
// 手指在螢幕上的位置換成框框裡的位置
export const local = (e) => [(e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s];
export const bigScreen = () => Math.min(screen.width, screen.height) >= 480;   // 手機不需要
export function applyView(size) {
  view.s = bigScreen() ? (SIZES[size] || SIZES.full)[1] : 1;
  view.x = innerWidth * (1 - view.s) / 2; view.y = innerHeight * (1 - view.s) * 0.7;
  document.body.style.transform = view.s < 1 ? `translate(${view.x}px,${view.y}px) scale(${view.s})` : '';
  document.documentElement.classList.toggle('boxed', view.s < 1);
}
