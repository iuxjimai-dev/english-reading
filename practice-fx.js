/* ============================================================
 *  練習頁的小動畫（單字練習 vocab.html、會考單字本 exam.html 共用，一般不需要修改）
 *  只管畫面，不碰題目和紀錄。樣式在 vocab.css。
 * ============================================================ */
var PracticeFX = (function () {
  'use strict';
  function calm() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function rand(n) { return Math.floor(Math.random() * n); }

  // 答對：打勾；star＝熟練度有增加，飄出一顆星星
  function yay(card, star) {
    if (!card || calm()) return;
    var d = document.createElement('div');
    d.className = 'yay'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<span class="yay-ok">' + Icons.svg('check') + '</span>' + (star ? '<span class="yay-star">' + Icons.svg('star') + ' +1</span>' : '');
    card.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1100);
  }

  // 完成：撒一點彩色紙片（手機設定「減少動態效果」時不出現）
  function celebrate(host) {
    if (!host || calm()) return;
    var box = document.createElement('div'), html = '', colors = ['#f5e27a', '#7fd1ae', '#ffb3ad', '#9cc6f0', '#ffffff'];
    box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 26; i++) html += '<i style="left:' + rand(100) + '%;background:' + colors[i % 5] + ';animation-delay:' + rand(500) + 'ms;animation-duration:' + (1500 + rand(1100)) + 'ms;width:' + (6 + rand(6)) + 'px"></i>';
    box.innerHTML = html;
    host.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 3400);
  }

  // 左右滑卡片：往右 done(true)＝會、往左 done(false)＝還不會；上下滑照常捲動
  function bindSwipe(f, done) {
    var x0 = null, y0 = 0, dx = 0;
    f.addEventListener('touchstart', function (e) { x0 = null; dx = 0; if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    f.addEventListener('touchmove', function (e) {
      if (x0 === null) return;
      var x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0;
      if (!dx && Math.abs(y) > Math.abs(x)) { x0 = null; return; }
      if (!dx && Math.abs(x) < 8) return;
      if (e.cancelable) e.preventDefault();
      dx = x || 1;
      f.style.transition = 'none';
      f.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 28 + 'deg)';
      f.classList.toggle('to-yes', dx > 60); f.classList.toggle('to-no', dx < -60);
    }, { passive: false });
    function end(e) {
      if (x0 === null) return;
      x0 = null;
      if (!dx) return;                            // 只是點一下：照常翻面
      if (e.cancelable) e.preventDefault();       // 滑過就不要再翻面
      if (Math.abs(dx) > 60 && e.type === 'touchend') return done(dx > 0);
      f.style.transition = ''; f.style.transform = ''; f.classList.remove('to-yes', 'to-no');
    }
    f.addEventListener('touchend', end); f.addEventListener('touchcancel', end);
  }
  return { yay: yay, celebrate: celebrate, bindSwipe: bindSwipe };
})();
