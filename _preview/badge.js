/* 測試站專用：右下角的「測試站 PREVIEW」標籤（只在 preview 分支，不會進 main）。
   pointer-events: none，點擊會直接穿過去，不影響任何按鈕；字很小、半透明。 */
(function () {
  var V = {"stage": "文法練習＋會考填空題", "sha": "83e1f8e", "commit": "83e1f8ec02579a35abace9b37ef4af910f29a0a9", "branch": "claude/preview-grammar-cloze", "built": "2026-12-27 01:30（台灣時間）"};
  window.__PREVIEW__ = V;
  function add() {
    if (!document.body || document.getElementById('previewBadge')) return;
    var b = document.createElement('div');
    b.id = 'previewBadge';
    b.setAttribute('aria-hidden', 'true');
    b.textContent = '測試站 PREVIEW｜' + V.stage + '｜' + V.sha;
    b.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:2147483647;pointer-events:none;' +
      'font:bold 10px/1.3 sans-serif;color:#fff;background:#b3202d;background:rgba(179,32,45,.72);' +
      'padding:2px 6px;border-radius:6px;white-space:nowrap;letter-spacing:.02em;' +
      '-webkit-user-select:none;user-select:none;';
    b.style.bottom = 'calc(4px + env(safe-area-inset-bottom))';
    document.body.appendChild(b);
  }
  if (document.body) add();
  else document.addEventListener('DOMContentLoaded', add);
})();
