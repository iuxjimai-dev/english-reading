// 大螢幕的「直立」畫面：外層只放一個手機形狀的框，遊戲在框裡照手機版排版，不用縮小。
const chosen = () => { try { return JSON.parse(localStorage.getItem('deskbattle.settings'))?.screen; } catch { return null; } };
const big = Math.min(screen.width, screen.height) >= 480;   // 手機本來就是直立的

function frame() {
  const f = document.createElement('iframe'), info = document.createElement('small'), u = new URL(location.href);
  f.id = 'wbFrame'; f.title = '桌上大對戰'; f.allow = 'fullscreen; screen-wake-lock; autoplay; clipboard-write';
  info.id = 'wbInfo';
  document.getElementById('menu').hidden = true;
  document.documentElement.classList.add('framed');
  // 只排在「實際看得到」的範圍，網頁被放大或邊緣被切掉時按鈕才不會跑出去
  const fit = () => {
    const v = window.visualViewport, W = v ? v.width : innerWidth, H = v ? v.height : innerHeight, x = v ? v.offsetLeft : 0, y = v ? v.offsetTop : 0;
    const w = Math.round(Math.min(W, H * 0.66, 600));
    Object.assign(f.style, { left: `${x + (W - w) / 2}px`, top: `${y}px`, width: `${w}px`, height: `${H}px` });
    Object.assign(info.style, { left: `${x + 6}px`, top: `${y + H / 2}px` });
    info.textContent = `${innerWidth}×${innerHeight}／${Math.round(W)}×${Math.round(H)}`;   // 版面有問題時，拍照就看得出原因
  };
  u.searchParams.set('frame', '1'); f.src = u;
  u.searchParams.delete('frame'); u.searchParams.delete('l'); history.replaceState(null, '', u);
  document.body.append(f, info); fit(); f.onload = () => f.focus();
  addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);
}

if (window.top === window.self && big && chosen() === 'tall') frame(); else import('./main.js?v=15');
