/* ============================================================
 *  電腦語音的聲音清單（朗讀頁面和單字對戰共用，一般不需要修改）
 *  學生選的聲音存在 enReadingPractice.settings.v1 的 voiceURI
 * ============================================================ */
var EnVoices = (function () {
  'use strict';

  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
  // 蘋果的搞笑聲音、音質較差的聲音，不列入選擇
  var BAD_VOICES = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Princess|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley)\b/i;
  var GOOD_NAMES = /\b(Samantha|Ava|Allison|Susan|Zoe|Evan|Nathan|Tom|Karen|Daniel|Serena|Kate|Oliver|Moira|Tessa|Aria|Jenny|Guy|Sonia|Libby|Ryan|Emma|Andrew|Brian)\b/i;
  var LANG_LABEL = { 'en-us': '美式', 'en-gb': '英式', 'en-au': '澳洲', 'en-ca': '加拿大', 'en-in': '印度', 'en-ie': '愛爾蘭', 'en-za': '南非', 'en-nz': '紐西蘭', 'en-sg': '新加坡' };

  function score(v) {
    var s = 0, name = v.name || '', lang = String(v.lang || '').replace('_', '-').toLowerCase();
    if (/natural|neural/i.test(name)) s += 60;
    if (/enhanced|premium|高品質|增強|優化/i.test(name)) s += 50;
    if (/online/i.test(name)) s += 40;
    if (/google/i.test(name)) s += 30;
    if (/siri/i.test(name)) s += 25;
    if (GOOD_NAMES.test(name)) s += 10;
    if (lang === 'en-us') s += 20;
    else if (lang === 'en-gb') s += 12;
    else if (lang === 'en-au' || lang === 'en-ca') s += 6;
    return s;
  }

  // 英文聲音，好的排前面
  function list() {
    if (!HAS_TTS) return [];
    var seen = {};
    return speechSynthesis.getVoices()
      .filter(function (v) {
        var lang = String(v.lang || '').replace('_', '-');
        if (!/^en(-|$)/i.test(lang) || BAD_VOICES.test(v.name)) return false;
        var id = v.voiceURI || v.name;
        if (seen[id]) return false;
        seen[id] = 1;
        return true;
      })
      .sort(function (a, b) { return score(b) - score(a) || a.name.localeCompare(b.name); });
  }

  // 學生選的聲音；沒選或找不到就用排第一的
  function pick(voiceURI, voices) {
    voices = voices || list();
    if (voiceURI) {
      for (var i = 0; i < voices.length; i++) if (voices[i].voiceURI === voiceURI) return voices[i];
    }
    return voices[0] || null;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  // <select> 的選項；autoMark 是「自動挑選」前面的符號
  function optionsHtml(voices, autoMark) {
    var best = voices[0];
    var html = '<option value="">' + (autoMark || '') + '自動挑選' + (best ? '（' + esc(best.name) + '）' : '') + '</option>';
    voices.forEach(function (v) {
      var lang = String(v.lang).replace('_', '-').toLowerCase();
      html += '<option value="' + esc(v.voiceURI) + '">' + esc(v.name) + '（' + esc(LANG_LABEL[lang] || v.lang) + '）</option>';
    });
    return html;
  }

  return { HAS_TTS: HAS_TTS, list: list, pick: pick, optionsHtml: optionsHtml };
})();
