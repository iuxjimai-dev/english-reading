/* ============================================================
 *  單字對戰的美術（battle.html）：角色、魔王、隱藏魔王、場景、投射物、魔王的台詞
 *  全部是原創的內嵌 SVG（不用圖檔、不用漸層 id），請不要畫成任何現有遊戲或卡通的角色。
 *
 *  動作靠 CSS（battle.css）：
 *    .h-cape 披風、.h-body 身體、.h-head 頭、.h-arm 拿武器的手
 *    .b-l／.b-r 魔王左右會動的部位（翅膀、手、觸手）、.b-float 飄在旁邊的東西
 *    表情三種：.f-n 平常、.f-h 被打（> <）、.f-w 開心（角色）
 * ============================================================ */
var BattleArt = (function () {
  'use strict';

  var O = '#2a2140';   // 外框線（深紫黑），所有角色統一

  /* ---------- 小工具 ---------- */
  function hex(c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
  function mix(a, b, t) {
    var A = hex(a), B = hex(b);
    return '#' + A.map(function (x, i) { var v = Math.round(x + (B[i] - x) * t); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function lt(c, t) { return mix(c, '#ffffff', t); }
  function dk(c, t) { return mix(c, '#1a1030', t); }
  // 一塊形狀：底色 → 陰影（畫在裡面）→ 外框線
  function part(d, fill, shade, shadeFill, w) {
    return '<path d="' + d + '" fill="' + fill + '"/>' + (shade ? '<path d="' + shade + '" fill="' + shadeFill + '"/>' : '') +
      '<path d="' + d + '" fill="none" stroke="' + O + '" stroke-width="' + (w || 3) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  function line(d, c, w, extra) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '/>'; }
  function fillp(d, c, extra) { return '<path d="' + d + '" fill="' + c + '"' + (extra || '') + '/>'; }
  function circ(x, y, r, c, extra) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"' + (extra || '') + '/>'; }
  function ell(x, y, rx, ry, c, extra) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + c + '"' + (extra || '') + '/>'; }
  function g(cls, s) { return '<g class="' + cls + '">' + s + '</g>'; }
  function star5(x, y, r, c, stroke, sw) {
    var p = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.46 : r; p.push((x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1)); }
    return '<path d="M' + p.join('L') + 'z" fill="' + c + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 2) + '" stroke-linejoin="round"' : '') + '/>';
  }

  /* ================= 角色（120 × 150，面向右邊） ================= */
  var HSH = '<ellipse cx="60" cy="144" rx="36" ry="6" fill="rgba(0,0,0,.28)"/>';
  // 人臉表情：x、y 是兩眼中間；gap 兩眼距離的一半
  function face(x, y, gap, o) {
    o = o || {};
    var a = x - gap, b = x + gap, ink = o.ink || O, m = y + (o.mouth || 13);
    function eye(cx) { return ell(cx, y, 4.6, 6.2, ink) + circ(cx + 1.4, y - 2.3, 2, '#ffffff') + circ(cx - 1.3, y + 2.4, 1, '#ffffff'); }
    var cheeks = o.noCheek ? '' : ell(a - 5, y + 8.5, 4, 2.6, '#ff9a8d', ' opacity=".75"') + ell(b + 5, y + 8.5, 4, 2.6, '#ff9a8d', ' opacity=".75"');
    return cheeks +
      g('f-n', g('h-eyes', eye(a) + eye(b)) + line('M' + (a - 5) + ' ' + (y - 10) + 'q4-3 8 0M' + (b - 3) + ' ' + (y - 10) + 'q4-3 8 0', ink, 2.4) + (o.noMouth ? '' : line('M' + (x - 5) + ' ' + m + 'q5 5 10 0', ink, 2.6))) +
      g('f-h', line('M' + (a - 4) + ' ' + (y - 4) + 'l7 4-7 4M' + (b + 4) + ' ' + (y - 4) + 'l-7 4 7 4', ink, 3) + (o.noMouth ? '' : line('M' + (x - 6) + ' ' + (m + 2) + 'q3-5 6 0t6 0', ink, 2.6))) +
      g('f-w', line('M' + (a - 5) + ' ' + (y + 2) + 'q5-8 10 0M' + (b - 5) + ' ' + (y + 2) + 'q5-8 10 0', ink, 3) + (o.noMouth ? '' : '<path d="M' + (x - 6) + ' ' + (m - 2) + 'h12q-1 9-6 9t-6-9z" fill="#b3352c" stroke="' + ink + '" stroke-width="2" stroke-linejoin="round"/>'));
  }
  function hsvg(s) { return '<svg viewBox="0 0 120 150" aria-hidden="true">' + HSH + s + '</svg>'; }

  var HEROES = {
    knight: {
      name: '粉筆騎士', desc: '揮出粉筆劍氣', proj: 'chalk', skill: '粉筆光劍・一筆勾銷', color: '#fff6c9',
      svg: hsvg(
        g('h-cape', part('M46 78Q16 92 8 132q12-5 18 4 10-9 20-2 10-8 22-4L70 82z', '#e0483c', 'M46 78Q16 92 8 132q9-4 14 0 2-30 24-54z', '#b32b2b')) +
        g('h-body',
          part('M43 118h14v20q0 5-5 5h-9q-5 0-4-6z', '#5d6f8c') + part('M64 118h14l2 19q1 6-5 6h-7q-5 0-5-5z', '#5d6f8c') +
          part('M37 92q1-17 23-17t23 17l3 32q-26 9-52 0z', '#f7df6b', 'M37 92q1-9 8-13-1 24 4 47-9 0-15-2z', '#dcb63f') +
          line('M61 82v24M50 92h22', '#fffdf0', 6) +
          part('M35 112q26 8 50 0l1 9q-26 9-52 0z', '#8a5a2b') + '<rect x="54" y="113" width="13" height="10" rx="2" fill="#ffd84d" stroke="' + O + '" stroke-width="2"/>' +
          part('M30 88q2-12 14-12 8 2 7 12-10 8-21 0z', '#dfe7f0', 'M30 88q1-7 6-10 0 8 6 13-7 1-12-3z', '#aebbcb') + part('M71 88q-1-11 8-12 11 1 12 12-11 7-20 0z', '#dfe7f0')) +
        g('h-shield', part('M6 88q17-3 34 0 2 22-3 33-8 10-14 12-7-2-14-12-5-11-3-33z', '#a8703a') + fillp('M11 92q12-2 24 0 1 18-3 26-5 7-9 9-5-2-9-9-4-8-3-26z', '#2f6b54') + '<text x="23" y="115" text-anchor="middle" font-size="19" font-weight="900" font-family="Arial, sans-serif" fill="#fffdf0">A</text>') +
        g('h-head',
          part('M31 54Q28 18 61 17t32 36q0 25-32 25T31 54z', '#ffe2c2', 'M31 54q0-8 2-14 6 24 32 32 12 3 20-1-8 7-24 7Q32 78 31 54z', '#f5c79a') +
          face(65, 53, 10) +
          part('M28 56Q22 14 61 13t36 40l-8-3Q84 33 70 32q-20-2-30 12l-3 14z', '#dfe7f0', 'M28 56Q22 14 58 13 34 24 37 58z', '#aebbcb') +
          line('M44 24q10-6 22-5', '#ffffff', 4) + circ(37, 46, 3, '#8796aa') +
          part('M58 15Q50-4 28 4q8 1 9 6-9 0-12 7 16-6 24 3 5 2 10-1z', '#e0483c', 'M58 15Q48 6 34 10q-6 1-9 7 16-6 24 3 5 2 10-1z', '#b32b2b')) +
        g('h-arm', '<g transform="rotate(24 90 104)">' + part('M85 24q6-9 12 0l2 72H83z', '#ffffff', 'M85 24q3-5 6-5v77h-8z', '#d5e2ee') + line('M94 34v50', '#ffffff', 2) +
          part('M74 95h34v8H74z', '#ffd84d') + part('M87 103h8v17h-8z', '#8a5a2b') + '</g>' + circ(88, 107, 8, '#dfe7f0', ' stroke="' + O + '" stroke-width="3"')))
    },
    mage: {
      name: '書本法師', desc: '施放星星魔法', proj: 'star', skill: '翻頁風暴', color: '#ffe27a',
      svg: hsvg(
        g('h-cape', part('M44 82Q26 104 18 140q14 4 24-3l10-46z', '#4b2f96')) +
        g('h-body',
          part('M42 84q18-9 36 0 12 26 18 56-36 9-72 0 6-32 18-56z', '#7d57d1', 'M42 84q5-3 9-4-8 30-7 63-11-1-20-3 6-32 18-56z', '#5b3aa8') +
          fillp('M56 82h10l5 60q-10 1-20 0z', '#f4ecff') + line('M56 82l-5 60M66 82l5 60', O, 2) + star5(61, 100, 7, '#ffd84d', '#a87a00', 1.5) + star5(61, 122, 4.5, '#ffd84d') +
          line('M30 128q30 10 60 0', '#ffd84d', 3.5)) +
        g('h-head',
          part('M33 54q0-26 28-26t28 26q0 25-28 25T33 54z', '#ffe2c2', 'M33 54q0-6 2-11 6 22 28 29 12 3 20-1-7 8-22 8-28 0-28-25z', '#f5c79a') +
          part('M33 58Q30 30 60 29q28 1 29 24-9-1-14-11-6 8-20 8 2-3 1-7-10 5-14 15-4 4-9 0z', '#5a3a2a') +
          face(64, 56, 10) +
          part('M18 42q42-20 86 0-2 8-10 7-33-12-66 0-9 1-10-7z', '#5b3aa8') +
          part('M32 38Q40 14 72 2q12-4 20 4-10 0-12 8 6 10 8 24-28-9-56 0z', '#7d57d1', 'M32 38Q40 14 68 3 52 18 48 35q-9 1-16 3z', '#5b3aa8') +
          line('M35 33q26-8 51-1', '#ffd84d', 4) + star5(66, 19, 6.5, '#ffd84d', '#a87a00', 1.5) + star5(92, 6, 5, '#ffd84d', '#a87a00', 1.2)) +
        g('h-arm', line('M80 100L104 62', '#8a5a2b', 5) + line('M80 100L104 62', '#c08a4a', 2) + circ(105, 58, 11, '#ffe27a', ' opacity=".35"') + star5(105, 58, 9, '#fff3b0', '#a87a00', 2) + circ(82, 99, 7, '#ffe2c2', ' stroke="' + O + '" stroke-width="3"')) +
        g('h-shield', '<g transform="rotate(-10 26 108)">' + part('M4 96q12-6 22 1 10-7 22-1v24q-12-5-22 1-10-6-22-1z', '#fffdf4') + line('M26 97v24', O, 2.5) + line('M9 104q6-2 11 0M9 110q6-2 11 0M31 104q6-2 11 0M31 110q6-2 11 0', '#b7a7dd', 2) + '</g>'))
    },
    ninja: {
      name: '鉛筆忍者', desc: '射出鉛筆飛鏢', proj: 'shuriken', skill: '千本鉛筆', color: '#ffd84d',
      svg: hsvg(
        g('h-cape', part('M48 78Q28 74 6 86q9 2 10 9-8 1-12 8 22-4 34-14l16-6z', '#e0483c', 'M48 78Q28 82 16 95q-8 1-12 8 22-4 34-14l12-6z', '#b32b2b')) +
        g('h-body',
          part('M42 116h15l-2 22q-1 5-6 5h-9q-5-1-3-7z', '#243250') + part('M64 116h15l5 20q1 7-5 7h-8q-5 0-5-5z', '#243250') +
          part('M39 88q2-13 22-13t22 13l1 32q-22 7-46 0z', '#3d5288', 'M39 88q1-7 7-10-1 24 2 44-6 0-10-2z', '#2a3963') +
          line('M50 78l22 26M72 78L56 98', '#24325c', 4) + part('M37 104q24 6 48 0v9q-24 6-48 0z', '#e0483c') + part('M50 107l-8 18 9-3 3-14z', '#e0483c') +
          line('M44 126h10M67 126h10', '#e9edf7', 4)) +
        g('h-shield', line('M42 92Q28 98 32 112', O, 14) + line('M42 92Q28 98 32 112', '#3d5288', 9) + circ(33, 113, 6.5, '#ffe2c2', ' stroke="' + O + '" stroke-width="3"')) +
        g('h-head',
          part('M32 52Q30 18 61 18t31 34q0 26-31 26T32 52z', '#3d5288', 'M32 52q-1-14 6-23-2 34 28 47-34 6-34-24z', '#2a3963') +
          part('M42 47q22-9 46 1 1 12-6 17-20 6-37-1-5-7-3-17z', '#ffe2c2', 'M42 47q3-1 5-2-1 12 6 21-5 0-8-2-5-7-3-17z', '#f5c79a') +
          face(67, 55, 9.5, { noMouth: true, noCheek: true }) + line('M52 44l9 4M83 45l-9 3', O, 3) +
          part('M32 38q30-12 60 1l-1 8Q61 35 33 46z', '#e0483c') + part('M35 38L12 28l6 9-12 5 16 3-6 8 20-7z', '#e0483c', 'M35 42L6 42l16 3-6 8 20-7z', '#b32b2b') +
          '<rect x="58" y="33" width="19" height="10" rx="3" fill="#e9edf7" stroke="' + O + '" stroke-width="2"/>' + line('M63 38h9', '#8796aa', 2)) +
        g('h-arm', '<g transform="rotate(32 92 98)">' + part('M85 34h14v62H85z', '#ffc93d', 'M85 34h5v62h-5z', '#e09a1a') + line('M95 38v54', '#fff0b8', 2) + part('M85 22q7-6 14 0v13H85z', '#ff9db5') + '<rect x="84" y="31" width="16" height="6" fill="#cfd8e3" stroke="' + O + '" stroke-width="2"/>' +
          part('M85 96h14l-7 18z', '#ffe2c2') + fillp('M89 106h6l-3 8z', O) + '</g>' + circ(90, 97, 8, '#ffe2c2', ' stroke="' + O + '" stroke-width="3"')))
    },
    robot: {
      name: '橡皮擦機器人', desc: '發射擦擦光線', proj: 'beam', skill: '全面擦除光線', color: '#ff9db5',
      svg: hsvg(
        g('h-cape', fillp('M44 132q-6 10 0 16 6-6 6-16zM70 132q6 10 0 16-6-6-6-16z', '#7ce7ff', ' opacity=".9"') + fillp('M46 132q-3 6 0 10 3-4 3-10zM68 132q3 6 0 10-3-4-3-10z', '#ffffff')) +
        g('h-body',
          part('M42 118h14v14q-7 5-14 0zM64 118h14v14q-7 5-14 0z', '#64748b') +
          part('M30 84q0-9 9-9h43q9 0 9 9v29H30z', '#ff9db5', 'M30 84q0-9 9-9h6v38H30z', '#e8708f') +
          part('M30 103h61v15q0 8-9 8H39q-9 0-9-8z', '#4a9be8', 'M30 103h15v23h-6q-9 0-9-8z', '#2f74bd') +
          line('M52 80h30', '#ffd3de', 4) + '<rect x="50" y="86" width="24" height="12" rx="4" fill="#fff" stroke="' + O + '" stroke-width="2"/>' + line('M55 92h14', '#e8708f', 3)) +
        g('h-shield', line('M32 94Q14 96 16 112', O, 13) + line('M32 94Q14 96 16 112', '#aebbcb', 8) + part('M8 110q8-6 16 0l-1 11h-4l-3-6-3 6H9z', '#64748b')) +
        g('h-head',
          part('M56 70h12v8H56z', '#64748b') + part('M30 34q0-12 12-12h40q12 0 12 12v24q0 12-12 12H42q-12 0-12-12z', '#eef3f8', 'M30 34q0-12 12-12h4q-8 24 0 48h-4q-12 0-12-12z', '#b9c6d6') +
          part('M22 40h8v16h-8zM94 40h8v16h-8z', '#64748b') +
          '<rect x="41" y="31" width="46" height="30" rx="10" fill="#1c2a44" stroke="' + O + '" stroke-width="2.5"/>' +
          g('f-n', g('h-eyes', '<rect x="51" y="39" width="8" height="12" rx="4" fill="#7dffcf"/><rect x="70" y="39" width="8" height="12" rx="4" fill="#7dffcf"/>') + line('M60 55q5 3 9 0', '#7dffcf', 2.5)) +
          g('f-h', line('M50 40l8 5-8 5M79 40l-8 5 8 5', '#ff8f8f', 3.5)) + g('f-w', line('M50 48q5-9 10 0M69 48q5-9 10 0', '#7dffcf', 3.5) + line('M58 54q7 5 13 0', '#7dffcf', 2.5)) +
          line('M48 27h24', '#ffffff', 4) + line('M62 22V10', O, 6) + line('M62 22V10', '#aebbcb', 2.5) + circ(62, 8, 6, '#ffd84d', ' stroke="' + O + '" stroke-width="2.5"') + circ(60, 6, 1.8, '#ffffff')) +
        g('h-arm', part('M84 92q10-6 18-4v18q-9 3-18-3z', '#aebbcb') + part('M98 82h14q6 14 0 30H98z', '#64748b', 'M98 104h15q-1 5-1 8H98z', '#475569') + ell(113, 97, 5, 12, '#ffd3de', ' stroke="' + O + '" stroke-width="2.5"') + ell(113, 97, 2, 7, '#ffffff')))
    },
    // 收集一冊全部的徽章（打倒每一課的隱藏魔王）才會加入的角色
    guardian: {
      name: '星光守護者', desc: '擲出星光盾牌', proj: 'badge', locked: true, skill: '星光大結局', color: '#ffe27a',
      svg: hsvg(
        g('h-cape', part('M44 76Q18 92 10 138q14-5 20 4 12-9 24-2 14-7 26 0 12-8 26 0-2-40-26-64z', '#5a35b0', 'M44 76Q18 92 10 138q9-3 14 0 4-34 26-60z', '#3a1f7a') + star5(27, 122, 4, '#ffe27a') + star5(92, 118, 3.5, '#ffe27a') + star5(20, 134, 2.5, '#ffe27a')) +
        g('h-body',
          part('M44 116h13v21q0 6-5 6h-8q-5 0-4-6z', '#c9d3ea') + part('M64 116h13l2 20q1 7-5 7h-6q-5 0-5-5z', '#c9d3ea') +
          part('M38 90q2-15 22-15t23 15l2 31q-24 9-49 0z', '#ffffff', 'M38 90q1-8 8-12-1 24 3 46-8 0-13-3z', '#c9d3ea') +
          line('M44 82q16 10 34 0', '#ffcf3d', 4) + star5(61, 99, 10, '#ffcf3d', '#a87a00', 2) + part('M36 111q24 7 49 0v7q-25 8-50 0z', '#8c62e6') +
          part('M29 88q3-13 15-12 7 3 6 12-10 7-21 0z', '#ffcf3d', 'M29 88q2-8 7-11 0 8 6 14-8 0-13-3z', '#d99a12') + part('M72 87q-1-10 8-11 11 0 13 11-11 7-21 0z', '#ffcf3d')) +
        g('h-head',
          part('M32 54Q30 22 61 22t31 32q0 25-31 25T32 54z', '#ffe2c2', 'M32 54q0-7 2-12 6 22 30 30 11 3 20-1-8 8-23 8-29 0-29-25z', '#f5c79a') +
          face(65, 55, 10) +
          part('M30 60Q22 20 60 18q34 1 34 32-8-3-11-12-10 8-26 7l3-7Q46 44 40 60q-4 6-10 0z', '#fff0a8', 'M30 60Q22 20 56 18 36 30 38 62q-4 2-8-2z', '#f0c94a') +
          part('M36 24l6-16 9 9L62 1l10 16 9-9 5 17q-25-11-50-1z', '#ffcf3d') + circ(62, 13, 3.5, '#ff7aa8') + circ(44, 17, 2.4, '#7ce7ff') + circ(79, 17, 2.4, '#7ce7ff')) +
        g('h-arm', '<g transform="rotate(20 94 96)">' + line('M94 118V44', O, 8) + line('M94 118V44', '#ffcf3d', 4) + circ(94, 34, 15, '#fff3b0', ' opacity=".45"') + star5(94, 34, 13, '#ffffff', '#a87a00', 2.5) + circ(94, 34, 3.5, '#8c62e6') + '</g>' + circ(91, 100, 7.5, '#ffffff', ' stroke="' + O + '" stroke-width="3"')) +
        g('h-shield', part('M4 86q10 0 19-7 9 7 19 7 2 30-19 42Q2 116 4 86z', '#8c62e6', 'M4 86q10 0 19-7v49Q2 116 4 86z', '#6a43c4') + star5(23, 103, 10, '#ffcf3d', '#a87a00', 2)))
    }
  };
  var HERO_ORDER = ['knight', 'mage', 'ninja', 'robot'];

  // 還沒解鎖時只顯示剪影（不透露長相）
  function silhouette(svg, col) {
    return svg.replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="' + col + '"').replace(/stroke="#[0-9a-fA-F]{3,6}"/g, 'stroke="' + col + '"').replace(/<text[\s\S]*?<\/text>/g, '');
  }

  /* ================= 魔王（160 × 160，面向左邊） ================= */
  var BOSS_COLORS = [['#8fa6d8', '#3c4a6b'], ['#ef6a62', '#7a1c16'], ['#a57be0', '#3f2766'], ['#5fbf84', '#1f5233'],
    ['#f2a043', '#7a4300'], ['#4fc0d3', '#17525c'], ['#cf8b70', '#5a2f22'], ['#e077b8', '#5e1f48']];
  // 魔王的眼睛：兩眼中心、大小；iris 眼珠顏色。平常是生氣的眼睛，被打時變成 > <
  function beyes(x1, y1, x2, y2, r, iris) {
    function eye(x, y, dir) {
      return ell(x, y, r, r * 0.95, '#ffffff', ' stroke="' + O + '" stroke-width="3"') + circ(x - r * 0.25, y + r * 0.12, r * 0.55, iris) + circ(x - r * 0.25, y + r * 0.12, r * 0.28, O) + circ(x - r * 0.45, y - r * 0.15, r * 0.17, '#ffffff') +
        line('M' + (x - dir * r * 1.35) + ' ' + (y - r * 1.35) + 'L' + (x + dir * r * 1.05) + ' ' + (y - r * 0.55), O, Math.max(4, r * 0.55));
    }
    var k = r * 0.75;
    return g('f-n', g('b-eyes', eye(x1, y1, 1) + eye(x2, y2, -1))) +
      g('f-h', line('M' + (x1 - k) + ' ' + (y1 - k) + 'L' + (x1 + k) + ' ' + y1 + 'L' + (x1 - k) + ' ' + (y1 + k) + 'M' + (x2 + k) + ' ' + (y2 - k) + 'L' + (x2 - k) + ' ' + y2 + 'L' + (x2 + k) + ' ' + (y2 + k), O, 5));
  }
  function txt(x, y, s, c, t, rot) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + s + '" font-weight="900" font-family="Arial, sans-serif" fill="' + c + '" stroke="' + O + '" stroke-width="1.2"' + (rot ? ' transform="rotate(' + rot + ' ' + x + ' ' + y + ')"' : '') + '>' + t + '</text>';
  }

  var BOSS_TYPES = [
    { name: '遺忘雲', scene: 'sky', orb: 'bolt', crown: 9,
      lines: { start: '背過的字，我通通幫你吹走～', taunt: ['嘿嘿，這個字飛走囉！', '再不看我就忘給你看！'], mid: '咦？你怎麼都還記得！', rage: '不行，我要下大雨了！', lose: '好吧……你真的記住了……' },
      draw: function (c) {
        var l = lt(c, 0.55), s = dk(c, 0.3);
        return g('b-float', txt(16, 40, 24, '#ffe27a', '?', -14) + txt(130, 34, 20, '#ffe27a', '?', 16) + txt(78, 16, 15, '#ffffff', 'abc')) +
          g('b-tail', part('M52 112l-13 22h11l-7 20 24-28H56l8-14z', '#ffd84d', 'M52 112l-13 22h5l12-22z', '#f2a91d') + part('M100 112l-9 17h10l-5 17 20-24h-10l6-10z', '#ffd84d')) +
          g('b-l', part('M6 98q-6-14 8-18 14 0 14 14-6 14-22 4z', c, 'M6 98q8 2 21-7-1 16-21 7z', s)) + g('b-r', part('M154 96q6-14-8-18-14 0-14 14 6 14 22 4z', c, 'M154 96q-8 2-21-7 1 16 21 7z', s)) +
          part('M36 118q-26-2-22-26 3-18 22-18-2-24 24-30 22-4 32 12 10-8 22-3 13 6 11 20 22 2 22 22-1 22-26 23z', c,
            'M14 98q12 10 28 4 14 12 34 5 20 9 38 0 16 5 33-10 0 20-26 21H36q-24-2-22-20z', s) +
          fillp('M46 66q2-14 18-16 8-1 14 4-18 0-26 14-6 6-6-2zM22 88q2-8 10-9-5 5-6 11-4 3-4-2z', l) + fillp('M98 62q6-6 13-3 4 3 3 7-6-5-13-2-5 2-3-2z', l) +
          beyes(60, 88, 100, 88, 10, '#ffb52e') +
          g('b-mouth', g('f-n', part('M66 106q14 7 30-1-4 12-15 12t-15-11z', '#5a1f3c') + fillp('M72 108l3 6 3-4zM88 108l-2 6-3-5z', '#ffffff')) + g('f-h', line('M70 112q5-7 10 0t10 0', O, 4)));
      } },
    { name: '錯字章魚', scene: 'sea', orb: 'ink', crown: -2,
      lines: { start: '八隻手一起寫錯字，厲害吧！', taunt: ['少一個字母也沒關係嘛～', '我最喜歡你寫錯了！'], mid: '我的紅筆快沒水了……', rage: '塗掉！全部塗掉！', lose: '我、我回去訂正……' },
      draw: function (c) {
        var l = lt(c, 0.5), s = dk(c, 0.3);
        function leg(d) { return line(d, O, 19) + line(d, c, 13) + line(d, l, 3, ' stroke-dasharray="1 9" opacity=".9"'); }
        return g('b-float', '<g opacity=".95">' + txt(12, 34, 17, '#ffffff', 'aple', -12) + line('M10 30l40-8', '#ff4d4d', 3.5) + '</g>' + circ(142, 24, 5, '#cfefff', ' opacity=".8"') + circ(150, 40, 3, '#cfefff', ' opacity=".8"')) +
          g('b-l', leg('M54 112Q30 120 24 100Q20 84 10 88') + '<g transform="rotate(-28 12 82)">' + part('M8 52h9v30H8z', '#ff5a4d') + part('M8 82h9l-4.5 10z', '#ffe2c2') + part('M8 46h9v7H8z', '#ffffff') + '</g>') +
          g('b-r', leg('M106 112Q132 120 138 102Q141 88 150 94') + part('M140 78h17v13h-17z', '#ffffff') + fillp('M140 78h17v5h-17z', '#4a9be8')) +
          leg('M62 116Q52 140 34 142') + leg('M98 116Q108 140 126 142') + leg('M74 118Q72 140 62 148') + leg('M88 118Q90 140 100 148') +
          part('M36 112Q24 26 80 26t44 86q-10 14-22 6-10 10-22 0-12 10-22 0-12 8-22-6z', c, 'M36 112Q24 26 72 26 42 50 56 118q-12 6-20-6z', s) +
          fillp('M66 38q12-6 26 0-8 2-14 7-10 0-12-7z', l) + circ(108, 52, 5, s) + circ(100, 42, 3, s) + circ(114, 64, 3, s) +
          beyes(62, 78, 98, 78, 13, '#7a4dff') + ell(80, 100, 8, 6, '#5a1f3c', ' stroke="' + O + '" stroke-width="3"') + line('M106 58l14 8M118 56l-10 12', '#ffffff', 4);
      } },
    { name: '瞌睡石像', scene: 'ruin', orb: 'rock', crown: -14,
      lines: { start: 'ZZZ……再睡五分鐘……', taunt: ['你也想睡了吧～', '看吧，眼皮好重喔～'], mid: '誰把鬧鐘打開的！', rage: '我的枕頭！還給我！', lose: '讓我……睡到下課……' },
      draw: function (c) {
        c = mix(c, '#a9b4c4', 0.72);           // 石頭：不管配什麼顏色都偏灰
        var l = lt(c, 0.5), s = dk(c, 0.26), k = dk(c, 0.42), moss = '#7fc96b';
        return g('b-float', txt(122, 34, 22, '#ffffff', 'Z', 8) + txt(140, 18, 15, '#ffffff', 'z', 12)) +
          part('M46 130h26v18H46zM88 130h26v18H88z', s) +
          g('b-l', part('M34 90H10v22h22zM30 114H6v18h22z', c, 'M10 104h22v8H10zM6 126h22v6H6z', s) + part('M0 116q10-7 28-3 12 4 10 15-15 8-33 1-8-6-5-13z', '#fffdf4', 'M0 122q18 9 38 1-3 8-11 8-12 3-22-2-5-3-5-7z', '#d8dcef') + line('M6 119q8 5 24 1', '#b7bfe0', 2)) +
          g('b-r', part('M126 90h24v22h-22zM130 114h24v18h-22z', c, 'M128 104h22v8h-22zM131 126h23v6h-22z', s)) +
          part('M34 84h92v46H34z', c, 'M34 118h92v12H34z', s) + line('M34 107h92M64 84v23M100 84v23M50 107v23M82 107v23M112 107v23', k, 2.5) + fillp('M38 88h20v4H38z', l) + fillp('M34 84h30q-2 9-10 7-5 8-12 3-6 4-8-2zM104 84h22v14q-7 3-8-5-10 1-14-9z', moss) +
          part('M44 44h72v40H44z', c, 'M44 72h72v12H44z', s) + fillp('M49 49h16v4H49z', l) + line('M100 74l7 5-3 5M50 70l5 4', k, 2.5) +
          g('f-n', g('b-eyes', ell(63, 62, 9, 7, '#ffffff', ' stroke="' + O + '" stroke-width="3"') + ell(97, 62, 9, 7, '#ffffff', ' stroke="' + O + '" stroke-width="3"') + circ(61, 65, 4, O) + circ(95, 65, 4, O) + fillp('M52 62q0-9 11-9t11 9zM86 62q0-9 11-9t11 9z', s) + line('M53 62h20M87 62h20', O, 3.5))) +
          g('f-h', line('M56 56l12 6-12 6M104 56l-12 6 12 6', O, 5)) +
          ell(80, 77, 7, 4, '#5a1f3c', ' stroke="' + O + '" stroke-width="3"') + fillp('M85 80q5 6 1 9-5-2-1-9z', '#9fe4ff') +
          part('M44 48Q46 20 84 16q34 0 46 26-16-8-24-6l10 12q-36-14-72 0z', '#5f7de0', 'M44 48Q46 20 76 17 62 30 62 43q-10 1-18 5z', '#3f5abf') + line('M62 27q18-9 36-5M84 17q6 8 8 22', '#ffffff', 4) + circ(132, 45, 7, '#ffffff', ' stroke="' + O + '" stroke-width="3"') + part('M40 45q40-15 80 0v8q-40-13-80 0z', '#ffffff');
      } },
    { name: '拖延蝙蝠', scene: 'night', orb: 'clock', crown: 19,
      lines: { start: '明天再背就好啦～', taunt: ['看吧，就說晚點再說～', '別急別急，先休息！'], mid: '等一下、等一下嘛！', rage: '絕招我本來昨天就要出的！', lose: '早知道……就早點準備……' },
      draw: function (c) {
        var l = lt(c, 0.5), s = dk(c, 0.42), w = dk(c, 0.2);
        return g('b-l', part('M56 82Q34 30 4 38q8 10 4 20-6 8-4 20 12-4 18 6 4 8 16 6 10 4 20 6z', w, 'M56 86Q38 60 8 58q-6 8-4 20 12-4 18 6 4 8 16 6 10 4 20 6z', s) + line('M52 82Q36 50 6 40M50 86Q32 68 8 74M50 90Q38 84 24 86', O, 2)) +
          g('b-r', part('M104 82q22-52 52-44-8 10-4 20 6 8 4 20-12-4-18 6-4 8-16 6-10 4-20 6z', w, 'M104 86q18-26 48-28 6 8 4 20-12-4-18 6-4 8-16 6-10 4-20 6z', s) + line('M108 82q16-32 46-42M110 86q18-18 42-12M110 90q12-6 26-4', O, 2)) +
          part('M50 62L40 26q18 6 28 22zM110 62l10-36q-18 6-28 22z', c) + fillp('M52 54l-6-18q8 5 13 14zM108 54l6-18q-8 5-13 14z', '#ffb3c7') +
          g('b-tail', line('M66 126v12M94 126v12', O, 6) + circ(80, 142, 15, '#ffd84d', ' stroke="' + O + '" stroke-width="3"') + circ(80, 142, 10, '#ffffff') + line('M80 135v7l5 4', O, 3) + line('M68 130l5 4M92 130l-5 4', O, 4)) +
          part('M40 90q0-42 40-42t40 42q0 40-40 40T40 90z', c, 'M40 90q0-12 4-20 6 40 44 58-4 2-8 2-40 0-40-40z', s) + fillp('M60 108q0-16 20-16t20 16q-2 18-20 18t-20-18z', l) + fillp('M58 60q8-7 20-7-4 5-12 8-10 6-8-1z', l) +
          g('f-n', g('b-eyes', circ(64, 82, 13, '#ffffff', ' stroke="' + O + '" stroke-width="3"') + circ(96, 82, 13, '#ffffff', ' stroke="' + O + '" stroke-width="3"') + circ(61, 86, 6, O) + circ(93, 86, 6, O) + circ(59, 84, 2, '#ffffff') + circ(91, 84, 2, '#ffffff') + fillp('M50 82q0-14 14-14t14 14zM82 82q0-14 14-14t14 14z', w) + line('M51 82h26M83 82h26', O, 3.5))) +
          g('f-h', line('M55 74l16 8-16 8M105 74l-16 8 16 8', O, 5)) +
          part('M68 104q12 8 25-1-2 14-12 14t-13-13z', '#5a1f3c') + fillp('M71 105l3 7 4-5zM89 105l-2 6-4-5z', '#ffffff');
      } },
    { name: '亂碼機器', scene: 'cyber', orb: 'glitch', crown: 2,
      lines: { start: '#%&@！單字・無法・讀取！', taunt: ['系統・偵測到・手滑～', '嗶！這題・歸我！'], mid: '警告：對方・背得・很熟！', rage: '過熱！過熱！風扇・壞了！', lose: '請・重新・開機……' },
      draw: function (c) {
        var l = lt(c, 0.5), s = dk(c, 0.34);
        return g('b-float', '<rect x="6" y="24" width="18" height="18" rx="4" fill="#ffffff" stroke="' + O + '" stroke-width="2.5"/>' + txt(10, 38, 13, '#e0483c', 'X') + '<rect x="136" y="14" width="18" height="18" rx="4" fill="#ffffff" stroke="' + O + '" stroke-width="2.5"/>' + txt(141, 28, 13, '#4a9be8', '#')) +
          g('b-tail', line('M60 126v14M100 126v14', O, 13) + line('M60 126v14M100 126v14', '#8796aa', 7) + part('M44 138h28q4 10-3 11H46q-6-3-2-11zM88 138h28q4 8-2 11H91q-7-1-3-11z', s)) +
          g('b-l', line('M34 86Q10 84 12 108', O, 13) + line('M34 86Q10 84 12 108', '#8796aa', 7) + part('M2 106h20l2 14-6 8v-9H8v9l-8-8z', s)) +
          g('b-r', line('M126 86q24-2 22 22', O, 13) + line('M126 86q24-2 22 22', '#8796aa', 7) + part('M138 106h20l2 14-8 8v-9h-10v9l-6-8z', s)) +
          line('M66 32L52 10M94 32l14-22', O, 7) + line('M66 32L52 10M94 32l14-22', '#aebbcb', 3) + circ(51, 9, 6, '#ff5a4d', ' stroke="' + O + '" stroke-width="3"') + circ(109, 9, 6, '#ffd84d', ' stroke="' + O + '" stroke-width="3"') +
          part('M28 42q0-12 12-12h80q12 0 12 12v76q0 12-12 12H40q-12 0-12-12z', c, 'M28 104h104v14q0 12-12 12H40q-12 0-12-12z', s) + line('M42 37h30', l, 5) +
          '<rect x="38" y="43" width="84" height="54" rx="10" fill="#101a33" stroke="' + O + '" stroke-width="3"/>' + fillp('M42 48h20l-14 30h-6z', '#ffffff', ' opacity=".12"') +
          g('f-n', g('b-eyes', fillp('M50 56l22 8v8H50zM110 56l-22 8v8h22z', '#ff5a6e') + fillp('M56 64h8v8h-8zM96 64h8v8h-8z', '#ffffff')) + line('M56 86l8-6 8 6 8-6 8 6 8-6 8 6', '#ff5a6e', 4)) +
          g('f-h', line('M52 58l14 8-14 8M108 58l-14 8 14 8', '#7dffcf', 5) + line('M60 86h40', '#7dffcf', 4)) +
          g('b-glitch', '<rect x="38" y="62" width="84" height="4" fill="#7dffcf" opacity=".7"/><rect x="46" y="80" width="52" height="3" fill="#4fd8ff" opacity=".7"/>') +
          circ(48, 114, 6, '#ffd84d', ' stroke="' + O + '" stroke-width="2.5"') + circ(66, 114, 6, '#ff5a4d', ' stroke="' + O + '" stroke-width="2.5"') + line('M86 110h34M86 118h34', O, 3);
      } },
    { name: '粗心怪獸', scene: 'class', orb: 'sock', crown: 26,
      lines: { start: '名字寫了沒？我常常忘記寫！', taunt: ['哎呀，我也常常看錯～', '差一點點而已啦～'], mid: '咦？我的襪子怎麼不一樣？', rage: '不管了，亂寫一通！', lose: '下次……我會檢查三遍……' },
      draw: function (c) {
        var l = lt(c, 0.45), s = dk(c, 0.32);
        return part('M54 40Q34 34 34 10q14 14 32 16zM104 38q10-4 14-14l8 4q0 16-14 22z', '#fff3d6') + line('M118 24l4 6 4-2', O, 2.5) +
          part('M50 128h22v14q0 6-8 6H48q-8-2-4-9 6-2 6-11z', '#4a9be8') + line('M50 135h21', '#ffffff', 4) + part('M90 128h22q0 8 6 11 4 7-4 9H98q-8 0-8-6z', '#ff7a59') + circ(98, 137, 2.5, '#ffe27a') + circ(106, 141, 2.5, '#ffe27a') +
          g('b-l', part('M34 88Q10 84 6 108q0 10 10 8 2 8 10 4 4 4 10-2z', c, 'M6 108q0 10 10 8 2 8 10 4 4 4 10-2v-8q-18 6-30-2z', s)) +
          g('b-r', part('M126 88q24-6 30 16 0 10-10 9-2 8-10 4-4 4-10-1z', c, 'M156 104q0 10-10 9-2 8-10 4-4 4-10-1v-8q18 4 30-4z', s) + '<g transform="rotate(28 146 88)">' + part('M142 58h9v34h-9z', '#ffc93d') + part('M142 92h9l-4.5 10z', '#ffe2c2') + part('M142 52h9v7h-9z', '#ff9db5') + '</g>') +
          part('M30 118l-8-4 8-8-6-8 9-5-3-10 9-2 1-11 10 2 5-10 9 5 8-9 8 7 9-6 6 9 10-3 3 11 10 1-1 11 9 4-5 9 7 8-8 6 4 10-9 3q-44 20-85 0z', c, 'M30 118l-8-4 8-8-6-8 9-5q4 28 30 42-14-2-24-9z', s) + fillp('M56 62q8-5 16-5l-6 7q-8 6-10-2z', l) +
          beyes(62, 80, 98, 78, 11, '#3fbf6a') +
          part('M50 98q30 10 60-2-2 28-30 28T50 98z', '#7a1f3c') + fillp('M62 118q10-10 26-4 4 2 6 4-6 6-14 6-10 0-18-6z', '#ff7a8f') + fillp('M56 101l5 9 6-7zM72 104l5 9 6-9zM90 103l5 8 6-10z', '#ffffff') +
          '<g transform="rotate(-24 112 58)"><rect x="98" y="52" width="26" height="11" rx="5" fill="#ffe2c2" stroke="' + O + '" stroke-width="2.5"/>' + circ(108, 57.5, 1.2, '#c98f5a') + circ(113, 57.5, 1.2, '#c98f5a') + '</g>';
      } }
  ];
  // 魔王生氣時的記號（血剩不多時出現）
  var ANGER = g('b-anger', '<g transform="translate(118 30)">' + line('M-4-10q0 7-7 7M4-10q0 7 7 7M-4 10q0-7-7-7M4 10q0-7 7-7', '#ff4d4d', 4.5) + '</g>' + g('b-steam', circ(26, 44, 6, '#ffffff', ' opacity=".7"') + circ(18, 34, 4, '#ffffff', ' opacity=".55"') + circ(136, 58, 5, '#ffffff', ' opacity=".6"')));
  var CROWN = g('b-crown', part('M50 32l-4-24 18 12L80 2l16 18 18-12-4 24q-30-9-60 0z', '#ffcf3d', 'M50 32l-4-24 12 8-1 14z', '#d99a12') + circ(80, 20, 4.5, '#ff5a6e', ' stroke="' + O + '" stroke-width="2"') + circ(60, 24, 3, '#7ce7ff') + circ(100, 24, 3, '#7ce7ff'));

  /**
   * 每一課有自己的魔王；選多課或「全部」時是戴皇冠的「單字大魔王」
   * i：這一課在冊別裡的順序；big：大魔王
   */
  function boss(i, big) {
    var type = BOSS_TYPES[i % BOSS_TYPES.length], col = BOSS_COLORS[(i * 3 + (big ? 1 : 0)) % BOSS_COLORS.length];
    return {
      name: big ? '單字大魔王・' + type.name : type.name, big: big, lines: type.lines, orb: type.orb, color: col[0], scene: big ? 'field' : type.scene,
      svg: '<svg viewBox="0 0 160 160" aria-hidden="true"><ellipse cx="80" cy="150" rx="54" ry="7" fill="rgba(0,0,0,.28)"/>' + type.draw(col[0], col[1]) + (big ? '<g transform="translate(0 ' + (type.crown || 0) + ')">' + CROWN + '</g>' : '') + ANGER + '</svg>'
    };
  }

  /* ---------- 隱藏魔王（每一課一隻，6 種造型 × 深色配色） ---------- */
  // 顏色：[身體, 深色邊框, 發光]
  var HIDDEN_COLORS = [['#4b378a', '#140a30', '#ff6fe0'], ['#2a5080', '#071526', '#4fe3ff'], ['#7d2940', '#22040c', '#ffb13b'],
    ['#277055', '#05190f', '#7dff9a'], ['#6b541f', '#1c1404', '#ffe14f'], ['#43435c', '#09090f', '#ff6a6a'], ['#553073', '#12061c', '#b4ff5f']];
  function aura(e) {
    var pts = [];
    for (var i = 0; i < 24; i++) {
      var a = Math.PI * 2 * i / 24, r = i % 2 ? 54 : 76;
      pts.push((80 + r * Math.cos(a)).toFixed(1) + ',' + (80 + r * Math.sin(a)).toFixed(1));
    }
    return g('b-aura', '<polygon points="' + pts.join(' ') + '" fill="' + e + '" opacity=".22"/>') + '<circle cx="80" cy="80" r="50" fill="' + e + '" opacity=".16"/>';
  }
  function heyes(d, e, x1, y1, x2, y2) {
    return g('f-n', g('b-eyes', fillp(d, e))) + g('f-h', line('M' + (x1 - 6) + ' ' + (y1 - 5) + 'l10 5-10 5M' + (x2 + 6) + ' ' + (y2 - 5) + 'l-10 5 10 5', e, 4));
  }
  var HIDDEN_TYPES = [
    { name: '暗影字典龍', orb: 'fire', lines: { start: '翻開第一頁，你就逃不掉了。', taunt: ['這一頁，歸我了。', '查不到吧？'], mid: '竟然翻到了我的索引……', rage: '字典全開！', lose: '你比我……還會查字典……' },
      draw: function (c, d, e) {
        var l = lt(c, 0.3), s = dk(c, 0.45);
        return g('b-l', fillp('M66 74L14 26l8 26-14 8 18 12-14 16 54 6z', c) + fillp('M66 78L8 60l18 12-14 16 54 6z', s) + line('M22 40l40 36M20 62l42 18', e, 1.8, ' opacity=".8"') + line('M66 74L14 26l8 26-14 8 18 12-14 16 54 6z', d, 3)) +
          g('b-r', fillp('M94 74l52-48-8 26 14 8-18 12 14 16-54 6z', c) + fillp('M94 78l58-18-18 12 14 16-54 6z', s) + line('M138 40L98 76M140 62L98 80', e, 1.8, ' opacity=".8"') + line('M94 74l52-48-8 26 14 8-18 12 14 16-54 6z', d, 3)) +
          '<path d="M44 98q36-16 72 0v42q-36-14-72 0z" fill="' + d + '" stroke="' + d + '" stroke-width="4"/>' +
          '<path d="M48 100q32-12 32 0v36q-16-10-32 0zM112 100q-32-12-32 0v36q16-10 32 0z" fill="#f6eedd" stroke="' + d + '" stroke-width="2"/>' +
          line('M54 110h20M54 118h20M54 126h16M86 110h20M86 118h20M90 126h16', '#a99c80', 2) +
          fillp('M56 74q24-36 48 0 4 20-24 26-28-6-24-26z', c) + fillp('M56 74q2-4 6-9 4 24 22 33-2 1-4 2-28-6-24-26z', s) + fillp('M74 60q6-4 12 0l-4 8z', l) + line('M56 74q24-36 48 0 4 20-24 26-28-6-24-26z', d, 3) +
          '<path d="M62 60L48 30l22 18zM98 60l14-30-22 18z" fill="#e4dcff" stroke="' + d + '" stroke-width="2.5" stroke-linejoin="round"/>' +
          heyes('M60 68l18 7-17 5zM100 68l-18 7 17 5z', e, 68, 74, 92, 74) + line('M66 88q14 9 28 0', d, 3) + fillp('M71 90l3 7 4-5M83 91l3 6 3-7', '#ffffff');
      } },
    { name: '黑洞墨水魔', orb: 'ink', lines: { start: '你的單字，都會被我吸進去。', taunt: ['吸——進去了。', '黑漆漆的，看不見吧？'], mid: '墨水……不夠了？', rage: '把整本課本都吸進來！', lose: '噗……被你寫乾了……' },
      draw: function (c, d, e) {
        var s = dk(c, 0.45), l = lt(c, 0.3);
        return g('b-l', '<path d="M38 92q-26-4-26-30 10 14 26 12" fill="' + c + '" stroke="' + d + '" stroke-width="3"/>') + g('b-r', '<path d="M122 92q26-4 26-30-10 14-26 12" fill="' + c + '" stroke="' + d + '" stroke-width="3"/>') +
          fillp('M30 140q-6-40 14-66 10-40 36-44 26 4 36 44 20 26 14 66-10-10-20 0-10-12-20 0-10-12-20 0-10-12-20 0-10-10-20 0z', c) + fillp('M30 140q-6-40 14-66 6-26 22-37-18 50-8 97-4 2-8 6-10-10-20 0z', s) + fillp('M78 36q14 4 20 20-10-8-22-8z', l) +
          line('M30 140q-6-40 14-66 10-40 36-44 26 4 36 44 20 26 14 66-10-10-20 0-10-12-20 0-10-12-20 0-10-12-20 0-10-10-20 0z', d, 4) +
          g('b-float', '<path d="M80 6q8 12 0 17-8-5 0-17zM60 18q7 9 1 14-7-3-1-14zM100 18q-7 9-1 14 7-3 1-14z" fill="' + c + '" stroke="' + e + '" stroke-width="2"/>') +
          circ(80, 106, 22, d) + g('b-spin', circ(80, 106, 22, d) + line('M66 106a14 14 0 1 1 14 14 9 9 0 1 1-9-9 4 4 0 1 1 4 4', e, 3.5)) +
          heyes('M54 60l20 5-19 8zM106 60l-20 5 19 8z', e, 64, 66, 96, 66) + circ(80, 50, 5, e) + line('M64 82q16 8 32 0', d, 3);
      } },
    { name: '雷霆鬧鐘騎士', orb: 'bolt', lines: { start: '時間到！全部起立！', taunt: ['叮鈴鈴鈴——太慢了！', '三、二、一，時間到！'], mid: '你起得……比我還早？', rage: '鬧鐘音量，開到最大！', lose: '按到……貪睡鈕了……' },
      draw: function (c, d, e) {
        var s = dk(c, 0.4), l = lt(c, 0.35);
        return g('b-float', '<path d="M20 52l14-8-4 14 12-4-14 24 2-14-12 4zM140 52l-14-8 4 14-12-4 14 24-2-14 12 4z" fill="' + e + '" stroke="' + d + '" stroke-width="1.5" stroke-linejoin="round"/>') +
          '<rect x="56" y="124" width="16" height="18" rx="3" fill="' + d + '"/><rect x="88" y="124" width="16" height="18" rx="3" fill="' + d + '"/>' +
          '<path d="M48 94h64l-8 34H56z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' + fillp('M51 97h12l-3 28h-3z', s) + line('M80 98v26M60 108h40', e, 2.5) +
          g('b-r', line('M112 100l28-40', d, 11) + line('M112 100l28-40', '#dfe7f5', 7) + '<path d="M132 58l18-16-6 22z" fill="#dfe7f5" stroke="' + d + '" stroke-width="2.5" stroke-linejoin="round"/>') +
          g('b-l', '<path d="M46 34a16 16 0 0 1 24-12z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/><path d="M114 34a16 16 0 0 0-24-12z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>') +
          '<circle cx="80" cy="62" r="34" fill="' + d + '"/><circle cx="80" cy="62" r="32" fill="' + dk(d, 0.2) + '" stroke="' + c + '" stroke-width="8"/>' + line('M56 44q8-11 20-13', l, 4) +
          line('M80 34v6M80 84v6M52 62h6M102 62h6', e, 3) + line('M60 50l16 7M100 50l-16 7', e, 5) + heyes('M62 61l15 3-15 5zM98 61l-15 3 15 5z', e, 68, 64, 92, 64) + line('M68 79l6-4 6 4 6-4 6 4', e, 3);
      } },
    { name: '碎憶水晶巨像', orb: 'shard', lines: { start: '你的記憶，碎成一片一片。', taunt: ['喀啦——又碎了一片。', '拼不回來了吧？'], mid: '你把碎片……拼回去了？', rage: '水晶，全部亮起來！', lose: '原來……記憶可以這麼亮……' },
      draw: function (c, d, e) {
        var s = dk(c, 0.42), l = lt(c, 0.4);
        return g('b-float', '<path d="M18 40l8-14 6 14zM142 40l-8-14-6 14zM12 100l6-10 6 10-6 8zM148 100l-6-10-6 10 6 8z" fill="' + e + '" opacity=".9"/>') +
          '<rect x="52" y="120" width="20" height="22" fill="' + d + '"/><rect x="88" y="120" width="20" height="22" fill="' + d + '"/>' +
          g('b-l', '<path d="M44 66L22 76l-6 34 22 6 10-30z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' + fillp('M24 78l-6 31 9 2z', l) + '<path d="M40 70l-6-30 16 22z" fill="' + e + '" stroke="' + d + '" stroke-width="2"/>') +
          g('b-r', '<path d="M116 66l22 10 6 34-22 6-10-30z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' + fillp('M136 78l6 31-9 2z', s) + '<path d="M120 70l6-30-16 22z" fill="' + e + '" stroke="' + d + '" stroke-width="2"/>') +
          fillp('M80 58l32 14v38l-32 22-32-22V72z', c) + fillp('M80 58L48 72l32 18z', l) + fillp('M80 90l32-18v38l-32 22z', s) + line('M80 58l32 14v38l-32 22-32-22V72z', d, 4) + line('M80 58v74M48 72l32 18 32-18', e, 1.5, ' opacity=".6"') +
          fillp('M80 78l10 12-10 14-10-14z', e) + fillp('M80 82l5 8-5 8z', '#ffffff', ' opacity=".7"') +
          '<path d="M80 14l18 15-4 24H66l-4-24z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' + fillp('M80 17L65 30l2 6z', l) + heyes('M66 33l12 4-12 4zM94 33l-12 4 12 4z', e, 70, 37, 90, 37) + line('M72 47h16', e, 2.5);
      } },
    { name: '夜梟魔導士', orb: 'fire', lines: { start: '呼——這麼晚了，還在背單字？', taunt: ['呼呼，答案在夜裡。', '貓頭鷹可不會看錯。'], mid: '你的眼睛……比我還亮。', rage: '夜晚，降臨吧！', lose: '天亮了……我該睡了……' },
      draw: function (c, d, e) {
        var s = dk(c, 0.4), l = lt(c, 0.35);
        return g('b-l', '<path d="M40 82Q10 96 12 132l30-14z" fill="' + s + '" stroke="' + d + '" stroke-width="3"/>' + line('M18 120l20-10M20 108l20-10', c, 3)) + g('b-r', '<path d="M120 82q30 14 28 50l-30-14z" fill="' + s + '" stroke="' + d + '" stroke-width="3"/>' + line('M142 120l-20-10M140 108l-20-10', c, 3)) +
          '<path d="M40 140q4-52 40-72 36 20 40 72z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' + fillp('M44 138q4-42 28-62-10 30-6 62z', s) + line('M70 104l6 8-6 8M98 104l-6 8 6 8M84 100v26', e, 2.5) +
          g('b-float', '<path d="M130 140V40" stroke="#a9824a" stroke-width="5" stroke-linecap="round"/>' + circ(130, 34, 16, e, ' opacity=".35"') + '<circle cx="130" cy="34" r="10" fill="' + e + '" stroke="' + d + '" stroke-width="2"/>' + line('M130 18v32M114 34h32', '#ffffff', 1.8, ' opacity=".9"')) +
          fillp('M50 74q-6-36 6-52l12 16q12-6 24 0l12-16q12 16 6 52-14 12-30 12t-30-12z', c) + fillp('M50 74q-6-36 6-52l4 5q-4 30 4 54-8-2-14-7z', s) + line('M50 74q-6-36 6-52l12 16q12-6 24 0l12-16q12 16 6 52-14 12-30 12t-30-12z', d, 3) + fillp('M72 44q8-3 16 0l-8 8z', l) +
          '<ellipse cx="80" cy="60" rx="25" ry="19" fill="' + d + '"/>' +
          g('f-n', g('b-eyes', circ(68, 58, 10, e) + circ(92, 58, 10, e) + circ(68, 58, 5, d) + circ(92, 58, 5, d) + circ(66, 56, 2, '#ffffff') + circ(90, 56, 2, '#ffffff'))) + g('f-h', line('M62 52l10 6-10 6M98 52l-10 6 10 6', e, 4)) +
          '<path d="M75 67h10l-5 9z" fill="#f5c400" stroke="' + d + '" stroke-width="1.5"/>';
      } },
    { name: '鎖鏈幽靈王', orb: 'shard', lines: { start: '單字都鎖起來了，鑰匙在我這。', taunt: ['喀嚓，又鎖上一個。', '密碼錯誤～'], mid: '鎖……鬆開了？', rage: '再加十道鎖！', lose: '鑰匙……給你吧……' },
      draw: function (c, d, e) {
        var s = dk(c, 0.42), l = lt(c, 0.3);
        return fillp('M40 140q-6-20 0-60 8-50 40-54 32 4 40 54 6 40 0 60l-10-12-10 12-10-12-10 12-10-12-10 12-10-12z', c) + fillp('M40 140q-6-20 0-60 6-36 24-49-14 44-6 103l-8-6z', s) + fillp('M82 34q16 4 24 24-12-12-26-14z', l) +
          line('M40 140q-6-20 0-60 8-50 40-54 32 4 40 54 6 40 0 60l-10-12-10 12-10-12-10 12-10-12-10 12-10-12z', d, 4) +
          '<path d="M56 32l-4-22 13 10 7-18 8 14 8-14 7 18 13-10-4 22q-24-9-48 0z" fill="#ffcf3d" stroke="' + d + '" stroke-width="2.5" stroke-linejoin="round"/>' + circ(80, 23, 3.5, '#ff5a6e') +
          heyes('M54 54q10-6 20 4-10 8-20-4zM106 54q-10-6-20 4 10 8 20-4z', e, 64, 57, 96, 57) + line('M62 76l7 7 6-7 6 7 6-7 6 7 6-7', e, 3) +
          g('b-tail', '<g fill="none" stroke="' + d + '" stroke-width="7"><ellipse cx="44" cy="92" rx="7" ry="4" transform="rotate(25 44 92)"/><ellipse cx="56" cy="99" rx="7" ry="4" transform="rotate(25 56 99)"/><ellipse cx="104" cy="99" rx="7" ry="4" transform="rotate(-25 104 99)"/><ellipse cx="116" cy="92" rx="7" ry="4" transform="rotate(-25 116 92)"/></g>' +
          '<g fill="none" stroke="#c3cbe0" stroke-width="4"><ellipse cx="44" cy="92" rx="7" ry="4" transform="rotate(25 44 92)"/><ellipse cx="56" cy="99" rx="7" ry="4" transform="rotate(25 56 99)"/><ellipse cx="104" cy="99" rx="7" ry="4" transform="rotate(-25 104 99)"/><ellipse cx="116" cy="92" rx="7" ry="4" transform="rotate(-25 116 92)"/></g>' +
          line('M72 98v-6a8 8 0 0 1 16 0v6', '#c3cbe0', 4.5) + '<rect x="65" y="98" width="30" height="24" rx="4" fill="#ffcf3d" stroke="' + d + '" stroke-width="2.5"/>' + '<circle cx="80" cy="107" r="3.5" fill="' + d + '"/><path d="M80 108v7" stroke="' + d + '" stroke-width="3"/>');
      } }
  ];
  function hidden(i) {
    var type = HIDDEN_TYPES[i % HIDDEN_TYPES.length], col = HIDDEN_COLORS[(i + Math.floor(i / HIDDEN_TYPES.length) * 2) % HIDDEN_COLORS.length];
    var body = '<ellipse cx="80" cy="148" rx="56" ry="8" fill="rgba(0,0,0,.4)"/>' + type.draw(col[0], col[1], col[2]);
    return {
      name: type.name, big: false, hidden: true, lines: type.lines, orb: type.orb, color: col[2], scene: 'void',
      svg: '<svg viewBox="0 0 160 160" aria-hidden="true">' + aura(col[2]) + body + '</svg>',
      shadow: '<svg viewBox="0 0 160 160" aria-hidden="true">' + silhouette(body, '#1d1230') + '</svg>'
    };
  }

  /* ================= 投射物 ================= */
  var PROJ = {
    chalk: '<svg viewBox="0 0 60 24">' + part('M4 7h46q8 5 0 10H4z', '#ffffff', 'M4 13h48q0 2-2 4H4z', '#d5e2ee', 2) + '</svg>',
    star: '<svg viewBox="0 0 40 40">' + star5(20, 21, 18, '#ffe27a', '#6c4bb6', 2.5) + star5(18, 19, 7, '#fffbe0') + '</svg>',
    shuriken: '<svg viewBox="0 0 40 40"><path d="M20 1l5 14 14 5-14 5-5 14-5-14L1 20l14-5z" fill="#ffc93d" stroke="' + O + '" stroke-width="2" stroke-linejoin="round"/><path d="M20 6l3 11-3 3-3-3z" fill="#fff0b8"/><circle cx="20" cy="20" r="4" fill="#fff" stroke="' + O + '" stroke-width="2"/></svg>',
    beam: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#ff9db5" opacity=".45"/><circle cx="20" cy="20" r="13" fill="#ff9db5" stroke="#fff" stroke-width="4"/><circle cx="20" cy="20" r="6" fill="#fff"/></svg>',
    badge: '<svg viewBox="0 0 40 40"><path d="M20 2l15 6v11c0 9-6 16-15 19C11 35 5 28 5 19V8z" fill="#8c62e6" stroke="#fff" stroke-width="2.5"/>' + star5(20, 19, 9, '#ffcf3d') + '</svg>'
  };
  // 魔王丟過來的東西
  var ORB = {
    bolt: '<svg viewBox="0 0 40 40">' + part('M24 2L8 22h9l-4 16 18-22H21z', '#ffd84d', '', '', 2) + '</svg>',
    ink: '<svg viewBox="0 0 40 40">' + part('M20 3q14 16 13 24-2 10-13 10T7 27Q6 19 20 3z', '#3a2a6b', '', '', 2) + ell(15, 25, 3, 5, '#8f7bd6') + '</svg>',
    rock: '<svg viewBox="0 0 40 40">' + part('M8 12l12-8 13 7 4 13-10 12H12L3 24z', '#9aa58f', 'M3 24l12 1 12 11H12z', '#6d7765', 2) + '</svg>',
    clock: '<svg viewBox="0 0 40 40">' + circ(20, 21, 15, '#ffd84d', ' stroke="' + O + '" stroke-width="2.5"') + circ(20, 21, 10, '#ffffff') + line('M20 14v7l5 4', O, 3) + line('M8 8l5 4M32 8l-5 4', O, 4) + '</svg>',
    glitch: '<svg viewBox="0 0 40 40"><rect x="6" y="6" width="28" height="28" rx="5" fill="#101a33" stroke="#7dffcf" stroke-width="3"/>' + line('M12 14h9M18 20h10M12 26h14', '#ff5a6e', 3.5) + '</svg>',
    sock: '<svg viewBox="0 0 40 40">' + part('M12 3h14v18l8 7q4 7-4 9H16q-6-1-4-9z', '#4a9be8', '', '', 2) + line('M13 9h12M13 15h12', '#ffffff', 3) + '</svg>',
    fire: '<svg viewBox="0 0 40 40">' + part('M21 2q2 9 9 14 5 6 3 13-3 9-13 9T7 29q-2-8 5-14 1 5 4 6 0-12 5-19z', '#c04dff', '', '', 2) + fillp('M20 18q6 6 5 12-2 5-6 5t-5-6q1-4 3-5 2 1 3-6z', '#ffe0ff') + '</svg>',
    shard: '<svg viewBox="0 0 40 40">' + part('M20 2l10 15-10 21-10-21z', '#9ff5ff', 'M20 2v36L10 17z', '#5fc7e0', 2) + '</svg>'
  };

  /* ================= 場景（600 × 400，左右會裁掉；重點放在中間 360、下面 240） ================= */
  function cloud(x, y, k, c, op) { return '<path d="M' + x + ' ' + y + 'q' + (-26 * k) + ' 0 ' + (-24 * k) + ' ' + (-16 * k) + 'q' + (2 * k) + ' ' + (-14 * k) + ' ' + (20 * k) + ' ' + (-12 * k) + 'q' + (8 * k) + ' ' + (-22 * k) + ' ' + (32 * k) + ' ' + (-14 * k) + 'q' + (22 * k) + ' ' + (-8 * k) + ' ' + (30 * k) + ' ' + (12 * k) + 'q' + (22 * k) + ' 0 ' + (20 * k) + ' ' + (16 * k) + 'q' + (-2 * k) + ' ' + (14 * k) + ' ' + (-20 * k) + ' ' + (14 * k) + 'z" fill="' + c + '" opacity="' + (op || 1) + '"/>'; }
  function dots(n, seed, y0, y1, r, c) {   // 固定位置的小點（星星、灰塵），不用每次亂數
    var s = '', x = seed;
    for (var i = 0; i < n; i++) { x = (x * 73 + 41) % 997; var px = 90 + x % 420, py = y0 + (x * 7) % (y1 - y0); s += circ(px, py, r * (0.6 + (x % 10) / 12), c); }
    return s;
  }
  function rect(x, y, w, h, c, extra) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"' + (extra || '') + '/>'; }
  var SCENES = {
    // 雲上的天空：夕陽、浮島、紙飛機
    sky: { bg: ['#3d63b8', '#7f9be6', '#ffcf9e'], art: function () {
      return circ(210, 120, 46, '#fff1c4') + circ(210, 120, 70, '#fff1c4', ' opacity=".25"') + g('sc-drift', cloud(170, 70, 1.3, '#ffffff', 0.85) + cloud(430, 110, 1.6, '#ffffff', 0.75)) +
        g('sc-float', fillp('M396 214q50-14 104 0-18 40-52 52-36-12-52-52z', '#8a6a4f') + fillp('M392 214q54-26 112 0-54 14-112 0z', '#7fc96b') + rect(442, 176, 6, 28, '#7a4a2a') + circ(445, 168, 18, '#4fa36d')) +
        g('sc-fly', fillp('M120 170l44-16-26 34-4-14z', '#ffffff') + fillp('M134 174l30-20-26 34z', '#d5def2')) + cloud(210, 262, 2.2, '#ffffff', 0.55) + cloud(460, 280, 2.4, '#ffffff', 0.55); },
      ground: '#f3ecff', ground2: '#cfd3f5', edge: 'M0 306q40-26 90-8 30-26 80-6 40-26 90-2 40-24 90 0 44-24 90 0 46-24 90 4 34-14 70 6v100H0z' },
    // 海底：光線、珊瑚、泡泡
    sea: { bg: ['#0d3b6e', '#1c6ea4', '#4fc0d3'], art: function () {
      return '<g opacity=".18">' + fillp('M170 0h50l-70 320H60zM300 0h40l10 320h-90zM430 0h50l90 320h-90z', '#ffffff') + '</g>' + g('sc-fly', fillp('M150 140q20-16 40 0-20 16-40 0l-14-10v20z', '#ffb35c') + circ(180, 138, 2.5, '#1a1030')) +
        g('sc-drift', fillp('M420 90q14-12 28 0-14 12-28 0l-10-8v16zM460 110q12-10 24 0-12 10-24 0l-8-6v12z', '#ffe27a', ' opacity=".9"')) +
        fillp('M96 320q-6-60 10-90 4 40 16 50 0-50 14-74 6 60 4 114z', '#1f8a78') + fillp('M470 320q10-70-4-100-6 40-20 56-2-40-12-56-10 60-6 100z', '#1f8a78') +
        line('M160 320v-40M160 296l-18-20M160 300l18-24', '#ff7a8f', 11) + line('M410 320v-30M410 304l-14-18M410 306l16-20', '#ff9ec4', 9) +
        g('sc-rise', circ(220, 220, 6, '#ffffff', ' opacity=".5"') + circ(236, 260, 4, '#ffffff', ' opacity=".5"') + circ(380, 200, 7, '#ffffff', ' opacity=".45"') + circ(364, 250, 4, '#ffffff', ' opacity=".5"') + circ(300, 180, 5, '#ffffff', ' opacity=".4"')); },
      ground: '#e8cf9a', ground2: '#c9a868', edge: 'M0 312q60-18 130-6 70-16 150 0 70-14 140 0 80-16 180 0v100H0z' },
    // 森林裡的遺跡：黃昏、石柱、螢火蟲
    ruin: { bg: ['#2b3a67', '#8a6fa8', '#ffb38a'], art: function () {
      return circ(390, 170, 40, '#ffe0b0', ' opacity=".9"') + fillp('M60 300q40-90 100-70 40-70 110-20 60-60 120 0 70-30 150 90z', '#4a3f6b', ' opacity=".7"') +
        [130, 210, 400, 470].map(function (x, i) { var h = [150, 96, 126, 170][i]; return rect(x, 306 - h, 30, h, '#a79cb8') + rect(x, 306 - h, 9, h, '#857a99') + rect(x - 6, 300 - h, 42, 11, '#c2b8d1') + rect(x - 6, 296, 42, 12, '#c2b8d1') + (i % 2 ? '' : fillp('M' + (x - 6) + ' ' + (300 - h) + 'q14 26 22 4 6 34 16 0h10v-6h-48z', '#5fa86b')); }).join('') +
        fillp('M120 150q160-46 370-6l-4 14q-190-34-360 6z', '#8f84a3') + g('sc-tw', dots(16, 17, 160, 290, 3, '#ffef9e')); },
      ground: '#6f8f5a', ground2: '#4d6b42', edge: 'M0 308q100-10 200-2t200 0 200-2v100H0z' },
    // 月夜的城鎮：大月亮、鐘樓
    night: { bg: ['#141a45', '#2f2f73', '#6a55a8'], art: function () {
      return circ(300, 110, 62, '#fff3c4') + circ(300, 110, 88, '#fff3c4', ' opacity=".16"') + circ(280, 96, 11, '#f0dca0') + circ(320, 130, 15, '#f0dca0') + circ(316, 86, 6, '#f0dca0') + g('sc-tw', dots(26, 5, 14, 200, 2.2, '#ffffff')) + g('sc-drift', cloud(180, 150, 1.3, '#4a4590', 0.9) + cloud(440, 90, 1.2, '#4a4590', 0.9)) +
        fillp('M60 310v-70h50v-30l30-24 30 24v100zM430 310v-90l26-60 26 60v90zM492 310v-60h60v60z', '#1c1f4d') + fillp('M190 310v-50h60v50zM350 310v-40h70v40z', '#23275c') + circ(456, 206, 13, '#ffe27a') + line('M456 198v8l6 3', '#1c1f4d', 3) +
        [[78, 256], [94, 256], [132, 226], [146, 250], [206, 274], [228, 274], [368, 284], [394, 284], [508, 268], [528, 268]].map(function (p) { return rect(p[0], p[1], 9, 11, '#ffd37a'); }).join(''); },
      ground: '#4b4585', ground2: '#332f66', edge: 'M0 306h600v100H0z' },
    // 電腦世界：霓虹大樓、網格地板、掉落的字母
    cyber: { bg: ['#0a0f2e', '#1d1f5c', '#7a2f8f'], art: function () {
      function b(x, y, w, c) { var s = rect(x, y, w, 310 - y, '#12163f') + line('M' + x + ' 310V' + y + 'h' + w + 'v' + (310 - y), c, 2.5); for (var i = 0; i < 4; i++) s += rect(x + 8, y + 14 + i * 20, w - 16, 5, c, ' opacity="' + (i % 2 ? 0.35 : 0.7) + '"'); return s; }
      return '<g opacity=".5" font-family="monospace" font-weight="700" fill="#7dffcf" font-size="16" class="sc-rain">' + ['a', 'k', 'e', 'w', 't', 'o', 'n', 's', 'r', 'i'].map(function (c, i) { return '<text x="' + (130 + i * 38) + '" y="' + (40 + (i * 53) % 130) + '">' + c + '</text>'; }).join('') + '</g>' +
        b(110, 170, 52, '#ff5aa8') + b(170, 210, 44, '#4fd8ff') + b(396, 190, 50, '#7dffcf') + b(452, 150, 56, '#ff5aa8') + circ(300, 296, 60, '#ff7ab8', ' opacity=".9"') + rect(230, 270, 140, 5, '#1d1f5c') + rect(230, 284, 140, 6, '#1d1f5c'); },
      ground: '#1b1d57', ground2: '#ff5aa8', edge: 'M0 306h600v100H0z', extra: line('M0 306h600M0 324h600M0 350h600M0 384h600M300 306v100M250 306l-60 100M350 306l60 100M200 306L70 406M400 306l130 100M150 306L-50 406M450 306l200 100', '#ff5aa8', 2, ' opacity=".6"') },
    // 亂糟糟的教室：黑板、窗戶、亂飛的考卷
    'class': { bg: ['#f4d9a8', '#f7e3bd', '#f0cf9a'], art: function () {
      return rect(70, 60, 460, 250, '#f7e6c4') + rect(180, 90, 240, 130, '#8a5a2b') + rect(188, 98, 224, 114, '#2f6b54') + line('M206 126q30-16 60 0t50-4M210 150h70M210 170h46', '#f4fff8', 4, ' opacity=".85"') + '<text x="320" y="190" font-size="40" font-weight="900" font-family="Arial, sans-serif" fill="#ffe27a" opacity=".9">ABC</text>' + rect(200, 216, 40, 7, '#ffffff') + rect(250, 216, 18, 7, '#ff9db5') +
        rect(92, 100, 66, 96, '#bfe6ff') + line('M92 100h66v96H92zM125 100v96M92 148h66', '#ffffff', 6) + rect(446, 100, 66, 96, '#bfe6ff') + line('M446 100h66v96h-66zM479 100v96M446 148h66', '#ffffff', 6) +
        g('sc-fly', '<g transform="rotate(-14 150 230)">' + rect(132, 214, 30, 38, '#ffffff') + line('M138 224h18M138 232h18M138 240h10', '#b9c6d6', 2.5) + '</g>') + g('sc-float', '<g transform="rotate(16 440 236)">' + rect(424, 220, 30, 38, '#ffffff') + line('M430 230h18M430 238h18', '#b9c6d6', 2.5) + line('M430 246l6 5 10-12', '#ff5a4d', 3) + '</g>') +
        circ(300, 74, 14, '#ffffff', ' stroke="#8a5a2b" stroke-width="4"') + line('M300 66v8l6 3', '#5a3a1a', 2.5); },
      ground: '#d29a5c', ground2: '#a8703a', edge: 'M0 306h600v100H0z', extra: line('M0 330h600M0 362h600M120 306l-40 100M260 306l-14 100M400 306l24 100M520 306l70 100', '#a8703a', 2.5, ' opacity=".55"') },
    // 大魔王：黃昏的操場、司令台、彩旗
    field: { bg: ['#5a2f7a', '#d9546a', '#ffc46b'], art: function () {
      return circ(300, 250, 90, '#ffe9a8') + circ(300, 250, 130, '#ffe9a8', ' opacity=".25"') + g('sc-drift', cloud(170, 90, 1.4, '#ff9a8a', 0.7) + cloud(430, 130, 1.7, '#ff9a8a', 0.6)) +
        fillp('M80 310V200h120v-26h200v26h120v110z', '#5a2747') + fillp('M280 174v-40l20-16 20 16v40z', '#5a2747') + circ(300, 148, 10, '#ffe9a8') + line('M300 142v6l4 2', '#5a2747', 2) +
        [100, 128, 156, 220, 250, 340, 370, 430, 458, 486].map(function (x) { return rect(x, 218, 14, 20, '#ffd37a') + rect(x, 254, 14, 20, '#ffd37a'); }).join('') +
        line('M70 60q110 50 230 14 120 36 230-14', '#ffffff', 2.5) + [100, 150, 200, 250, 350, 400, 450, 500].map(function (x, i) { var y = 72 + (i < 4 ? [2, 14, 17, 10][i] : [10, 17, 14, 2][i - 4]); return fillp('M' + (x - 11) + ' ' + y + 'h22l-11 22z', ['#ffe27a', '#7ce7ff', '#ff9db5', '#9be08a'][i % 4]); }).join(''); },
      ground: '#c9694f', ground2: '#99432f', edge: 'M0 306h600v100H0z', extra: line('M-20 340q320-40 640 0M-20 372q320-44 640 0', '#ffffff', 4, ' opacity=".55"') },
    // 隱藏魔王：暗影空間
    'void': { bg: ['#0c0620', '#2a1258', '#6b2a8f'], art: function () {
      return g('sc-spin', '<g opacity=".55">' + line('M300 60a110 110 0 0 1 110 110M300 280a110 110 0 0 1-110-110M300 90a80 80 0 0 0-80 80M300 250a80 80 0 0 0 80-80', '#b78cff', 6) + '</g>') + circ(300, 170, 34, '#f0d8ff', ' opacity=".28"') + circ(300, 170, 16, '#ffffff', ' opacity=".5"') + g('sc-tw', dots(34, 11, 10, 290, 2.4, '#e9d6ff')) +
        g('sc-float', fillp('M100 220l46-14 30 18-26 28-34-6z', '#3b2468') + fillp('M100 220l46-14 30 18-40 6z', '#5b3a94') + fillp('M420 170l40-10 34 16-28 26-34-6z', '#3b2468') + fillp('M420 170l40-10 34 16-42 6z', '#5b3a94')); },
      ground: '#3b2468', ground2: '#241245', edge: 'M0 312l70-12 60 10 80-14 90 12 90-12 80 14 60-10 70 12v100H0z', extra: line('M150 340l30 8-10 14M420 346l-26 10 14 12M280 360l40-6', '#d58cff', 3, ' opacity=".8"') }
  };
  function scene(name) {
    var s = SCENES[name] || SCENES.sky;
    return '<div class="sc-sky" style="background:' + s.bg[1] + ';background:linear-gradient(180deg,' + s.bg[0] + ' 0%,' + s.bg[1] + ' 45%,' + s.bg[2] + ' 78%)"></div>' +
      '<svg class="sc-art" viewBox="0 0 600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + s.art() + fillp(s.edge, s.ground) + '<g transform="translate(0 34)">' + fillp(s.edge, s.ground2, ' opacity="' + (name === 'cyber' ? 0 : 0.45) + '"') + '</g>' + (s.extra || '') + '</svg>';
  }

  return {
    HEROES: HEROES, HERO_ORDER: HERO_ORDER, PROJ: PROJ, ORB: ORB, BOSS_TYPES: BOSS_TYPES, HIDDEN_TYPES: HIDDEN_TYPES, SCENES: SCENES,
    silhouette: silhouette, boss: boss, hidden: hidden, scene: scene, mix: mix
  };
})();
