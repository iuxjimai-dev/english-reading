/* ============================================================
 *  單字對戰、單字練習的圖示（內嵌 SVG，一般不需要修改）
 *  舊型安卓的字型沒有表情符號（會變成方塊），所以畫面上的圖示都用 SVG 畫。
 *  用法：Icons.svg('sword')；HTML 裡寫 <i data-ic="sword"></i>，Icons.fill() 會換成圖示。
 * ============================================================ */
var Icons = (function () {
  'use strict';

  var S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var GOLD = '#f2b705', GOLD_D = '#a87800';
  var P = {
    back: '<path ' + S + ' d="M15 5l-7 7 7 7M8 12h12"/>',
    sword: '<g stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3 3h3.5l9 9-3.5 3.5-9-9z" fill="currentColor" fill-opacity=".35"/><path d="M10.5 17.5l7-7M15.5 15.5l4.5 4.5"/>' +
      '<path d="M21 3h-3.5l-9 9 3.5 3.5 9-9z" fill="currentColor" fill-opacity=".35"/><path d="M13.5 17.5l-7-7M8.5 15.5L4 20"/></g>',
    shrink: '<g ' + S + '><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></g>',
    expand: '<g ' + S + '><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></g>',
    fullscreen: '<g ' + S + '><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></g>',
    exitfull: '<g ' + S + '><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></g>',
    sound: '<g ' + S + '><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11"/></g>',
    mute: '<g ' + S + '><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></g>',
    book: '<g ' + S + '><path d="M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1V19c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5V20"/></g>',
    books: '<g ' + S + '><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="9" y="6" width="5" height="14" rx="1"/><path d="M15.5 7.5l4-1 2.5 12.5-4 1z"/></g>',
    star: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="' + GOLD + '" stroke="' + GOLD_D + '" stroke-width="1.2" stroke-linejoin="round"/>',
    turtle: '<g ' + S + '><path d="M4 15c0-4.5 3.5-8 8-8s8 3.5 8 8z" fill="#7fc98f" stroke="#2f6b3d"/><path d="M8 15v2.5M16 15v2.5M20 13.5h1.5a1.5 1.5 0 000-3H20" stroke="#2f6b3d"/><path d="M9 10.5l3 2.5 3-2.5" stroke="#2f6b3d"/></g>',
    flag: '<g ' + S + '><path d="M5 21V4"/><path d="M5 4.5c3-1.5 5.5 1.5 8.5 0s4.5-.5 5.5 0v8c-1-.5-2.5-1.5-5.5 0s-5.5-1.5-8.5 0" fill="currentColor" fill-opacity=".25"/></g>',
    info: '<g ' + S + '><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r=".6" fill="currentColor"/></g>',
    bulb: '<g ' + S + '><path d="M9 17h6M10 20.5h4M8.5 14.5a6 6 0 117 0c-.8.6-1.5 1.4-1.5 2.5h-4c0-1.1-.7-1.9-1.5-2.5z" fill="#ffe27a"/></g>',
    close: '<path ' + S + ' d="M6 6l12 12M18 6L6 18"/>',
    game: '<g ' + S + '><path d="M7 7h10a4 4 0 014 4v2.5a3.5 3.5 0 01-6.2 2.2L14 15h-4l-.8.7A3.5 3.5 0 013 13.5V11a4 4 0 014-4z"/><path d="M7.5 10v3M6 11.5h3"/><circle cx="15.5" cy="11" r=".6" fill="currentColor"/><circle cx="17" cy="13" r=".6" fill="currentColor"/></g>',
    warn: '<g ' + S + '><path d="M12 3.5l9.5 16.5h-19z" fill="#ffd166" stroke="#8a5a00"/><path d="M12 10v4.5" stroke="#5c3d00"/><circle cx="12" cy="17.3" r=".7" fill="#5c3d00" stroke="#5c3d00"/></g>',
    medal: '<g ' + S + '><path d="M8 3l3 6M16 3l-3 6" stroke="#c0392b"/><circle cx="12" cy="15" r="6" fill="' + GOLD + '" stroke="' + GOLD_D + '"/><path d="M12 12.3l.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3z" fill="#fff6c9" stroke="none"/></g>',
    letters: '<g ' + S + '><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M6 15.5l2.2-7 2.3 7M6.8 13h2.9M13.5 8.5v7h2.3a1.75 1.75 0 000-3.5h-2.3M15.6 12a1.75 1.75 0 000-3.5h-2.1"/></g>',
    en: '<g ' + S + '><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 8.5H6.5v7H10M6.5 12h3M13 15.5v-7l4.5 7v-7"/></g>',
    ear: '<g ' + S + '><path d="M7 9a5 5 0 0110 0c0 3-3 4-3 6.5a3 3 0 01-5.5 1.5"/><path d="M10 10a2 2 0 014 0c0 1-1 1.5-1.5 2"/></g>',
    clock: '<g ' + S + '><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M4.5 5.5l3-2M19.5 5.5l-3-2"/></g>',
    party: '<g ' + S + '><path d="M4 20l4-11 7 7z" fill="#ffd166" stroke="#a86b00"/><path d="M14 4v2M19 9h2M17.5 5.5l-1.5 1.5M11 8c1-2 0-3 0-3M16 13c2-1 3 0 3 0" stroke="#e85d75"/></g>',
    dizzy: '<g ' + S + '><path d="M12 12a2 2 0 102-2 4 4 0 10-4 4 6 6 0 106-6"/></g>',
    trophy: '<g ' + S + '><path d="M7 4h10v5a5 5 0 01-10 0z" fill="' + GOLD + '" stroke="' + GOLD_D + '"/><path d="M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 14v3M8.5 20h7M10 17h4v3h-4z" stroke="' + GOLD_D + '"/></g>',
    up: '<g ' + S + '><circle cx="12" cy="12" r="9"/><path d="M12 16.5v-9M8 11l4-4 4 4"/></g>',
    note: '<g ' + S + '><path d="M6 3h9l3 3v15H6z"/><path d="M9 9h6M9 13h6M9 17h4"/></g>',
    pin: '<g ' + S + '><path d="M12 21s-6-5.5-6-11a6 6 0 0112 0c0 5.5-6 11-6 11z" fill="#e85d75" stroke="#9b2c3f"/><circle cx="12" cy="10" r="2.2" fill="#fff" stroke="none"/></g>',
    sparkle: '<g stroke-linejoin="round"><path d="M12 2.5l2.2 7.3 7.3 2.2-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z" fill="' + GOLD + '" stroke="' + GOLD_D + '" stroke-width="1.2"/></g>',
    target: '<g ' + S + '><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></g>',
    repeat: '<g ' + S + '><path d="M4 11V9a3 3 0 013-3h12l-3-3M20 13v2a3 3 0 01-3 3H5l3 3"/></g>',
    voice: '<g ' + S + '><circle cx="9" cy="8" r="4"/><path d="M2.5 20c.8-3.8 3.4-6 6.5-6s5.7 2.2 6.5 6M17 6.5a4 4 0 010 5M19.5 4a7.5 7.5 0 010 10"/></g>',
    // 以下是「單字練習」用的
    star0: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="none" stroke="#b5a66b" stroke-width="1.4" stroke-linejoin="round"/>',
    mic: '<g ' + S + '><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" fill-opacity=".25"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M8.5 21h7"/></g>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
    check: '<path ' + S + ' stroke-width="2.6" d="M5 12.5l4.5 4.5L19 7"/>',
    cards: '<g ' + S + '><rect x="3" y="7" width="13" height="14" rx="2" fill="currentColor" fill-opacity=".2"/><path d="M8 3.5h11a2 2 0 012 2V18"/></g>',
    match: '<g ' + S + '><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" fill="currentColor" fill-opacity=".3"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" fill="currentColor" fill-opacity=".3"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></g>',
    next: '<path ' + S + ' d="M5 12h14M13 6l6 6-6 6"/>',
    school: '<g ' + S + '><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20l2-4M16 20l-2-4M7 8.5h6M7 11.5h4"/></g>',
    calendar: '<g ' + S + '><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8.5 14.5l2 2 4-4"/></g>',
    badge: '<g stroke-linejoin="round"><path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" fill="#7b4fd6" stroke="#3a1f7a" stroke-width="1.5"/>' +
      '<path d="M12 7l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="' + GOLD + '" stroke="' + GOLD_D + '" stroke-width=".8"/></g>',
    badge0: '<path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 2" stroke-linejoin="round" opacity=".6"/>',
    mystery: '<g stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5" fill="#2a1747" stroke="#b78cff" stroke-width="1.6"/>' +
      '<path d="M9.2 9.3a2.9 2.9 0 115 2c-1 .9-2.2 1.4-2.2 3" fill="none" stroke="#f5e27a" stroke-width="2.2"/><circle cx="12" cy="17.6" r="1.2" fill="#f5e27a"/></g>',
    lock: '<g ' + S + '><rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor" fill-opacity=".2"/><path d="M8 10.5V8a4 4 0 018 0v2.5M12 14.5v2.5"/></g>',
    duo: '<g ' + S + '><circle cx="7.5" cy="8" r="3" fill="#e05a4f" stroke="#7a1c16"/><path d="M2.5 19c0-3.2 2.2-5.5 5-5.5s5 2.3 5 5.5z" fill="#e05a4f" stroke="#7a1c16"/>' +
      '<circle cx="16.5" cy="8" r="3" fill="#4a8fd9" stroke="#1f4f80"/><path d="M11.5 19c0-3.2 2.2-5.5 5-5.5s5 2.3 5 5.5z" fill="#4a8fd9" stroke="#1f4f80"/></g>',
    rotate: '<g ' + S + '><rect x="7" y="2.5" width="10" height="17" rx="2" transform="rotate(-90 12 11)"/><path d="M5 19.5a8 8 0 0 0 9 2.5M14 22l.2-2.6L11.6 19"/></g>',
    keyboard: '<g ' + S + '><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M8 14h8"/></g>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    pause: '<g fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></g>',
    eye: '<g ' + S + '><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor" fill-opacity=".3"/></g>',
    left: '<path ' + S + ' d="M15 5l-7 7 7 7"/>',
    right: '<path ' + S + ' d="M9 5l7 7-7 7"/>',
    shuffle: '<g ' + S + '><path d="M3 7h3.5c4 0 5 10 9 10H21M3 17h3.5c1.6 0 2.7-1.6 3.6-3.6M13.9 9.6C14.8 8.2 15.8 7 17.5 7H21M18 4l3 3-3 3M18 14l3 3-3 3"/></g>',
    pencil: '<g ' + S + '><path d="M4 20l1-4.5L15.5 5a2 2 0 012.8 0l.7.7a2 2 0 010 2.8L8.5 19z" fill="currentColor" fill-opacity=".15"/><path d="M13.5 7l3.5 3.5M4 20l4.5-1"/></g>',
    user: '<g ' + S + '><circle cx="12" cy="8" r="4" fill="currentColor" fill-opacity=".15"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></g>',
    gear: '<g ' + S + '><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></g>',
    chart: '<g ' + S + '><path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="7" fill="currentColor" fill-opacity=".2"/><rect x="10.5" y="7" width="3" height="11" fill="currentColor" fill-opacity=".2"/><rect x="15.5" y="4" width="3" height="14" fill="currentColor" fill-opacity=".2"/></g>',
    list: '<g ' + S + '><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></g>',
    moon: '<path ' + S + ' d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" fill="currentColor" fill-opacity=".15"/>',
    flame: '<path d="M12 2.5c1 3.5 5.5 5.5 5.5 11a5.5 5.5 0 01-11 0c0-2.6 1.3-4 2.5-5.5.3 2 1.3 3 2.3 3.3-.7-3 .1-6.2.7-8.8z" fill="#ff9f43" stroke="#c05a00" stroke-width="1.3" stroke-linejoin="round"/>',
    share: '<g ' + S + '><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></g>',
    dots: '<g fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></g>',
    users: '<g ' + S + '><circle cx="9" cy="8" r="3.5" fill="currentColor" fill-opacity=".15"/><path d="M2.5 20c0-3.8 3-6 6.5-6s6.5 2.2 6.5 6"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.2c3 .2 5 2.2 5 5.3"/></g>',
    archive: '<g ' + S + '><rect x="3" y="4" width="18" height="5" rx="1" fill="currentColor" fill-opacity=".15"/><path d="M5 9v10a1 1 0 001 1h12a1 1 0 001-1V9M10 13h4"/></g>',
    undo: '<path ' + S + ' d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/>',
    link: '<g ' + S + '><path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1-1"/></g>',
    plus:'<path ' + S + ' d="M12 5v14M5 12h14"/>',
    trash: '<g ' + S + '><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></g>',
    home: '<g ' + S + '><path d="M3 11l9-7 9 7"/><path d="M5.5 9.5V20h13V9.5" fill="currentColor" fill-opacity=".15"/></g>',
    phone: '<g ' + S + '><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></g>',
    bolt: '<path d="M13.5 2L5 13.5h6L9.5 22 19 9.5h-6z" fill="#ffd23f" stroke="#a87800" stroke-width="1.3" stroke-linejoin="round"/>'
  };

  // 回傳 SVG 字串；cls 可以加額外的 class
  function svg(name, cls) {
    var body = P[name];
    if (!body) return '';
    return '<svg class="ic ic-' + name + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  // 把 <i data-ic="名稱"></i> 換成圖示
  function fill(root) {
    var list = (root || document).querySelectorAll('[data-ic]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.getAttribute('data-ic-done')) continue;
      el.innerHTML = svg(el.getAttribute('data-ic'));
      el.setAttribute('data-ic-done', '1');
    }
  }

  return { svg: svg, fill: fill, names: Object.keys(P) };
})();
