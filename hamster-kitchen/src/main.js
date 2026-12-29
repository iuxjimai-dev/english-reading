// 進入點
import { Game } from './game/game.js';
import { openPortal } from './portal.js';
const $ = (id) => document.getElementById(id), boot = $('boot');
const bad = (msg) => { boot.classList.add('err'); $('bootMsg').textContent = msg; $('bootBar').parentNode.style.display = 'none'; };
const gl = (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } })();
if (!gl) bad('這個瀏覽器不能顯示 3D 畫面。請更新瀏覽器，或改用 Chrome、Safari 最新版。');
else {
  const G = new Game($('gl'), $('ui')); window.__HK = G;
  const t = setTimeout(() => { $('bootMsg').textContent += '（第一次會久一點）'; }, 9000);
  G.boot((p, m) => { $('bootBar').style.width = p * 100 + '%'; $('bootMsg').textContent = m; }).then(() => { clearTimeout(t); openPortal(G); boot.classList.add('bye'); setTimeout(() => boot.remove(), 600); }).catch((e) => { console.error(e); bad('打開的時候出了點問題，重新整理試試看。'); });
  $('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); G.save.write(); G.paused = true; });
  $('gl').addEventListener('webglcontextrestored', () => location.reload());
}
