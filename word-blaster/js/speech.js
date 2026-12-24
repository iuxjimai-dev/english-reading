// 瀏覽器語音合成，固定用英文聲音。
import { quiet } from './sound.js?v=10';
const S = window.speechSynthesis;
let voice = null, keep = null, timer = 0;
export const canSpeak = !!S && 'SpeechSynthesisUtterance' in window;
function choose() {
  const v = S.getVoices().filter((x) => /^en([-_]|$)/i.test(x.lang));
  const rank = (x) => (/^en[-_]US/i.test(x.lang) ? 4 : 0) + (/natural|google|samantha|aria|jenny|premium|enhanced/i.test(x.name) ? 2 : 0) + (x.localService ? 1 : 0) - (/eloquence|novelty|albert|bad news|bells|boing|bubbles|cellos|jester|organ|trinoids|whisper|wobble|zarvox|good news|superstar|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy/i.test(x.name) ? 5 : 0);
  voice = v.sort((a, b) => rank(b) - rank(a))[0] || null;
}
if (canSpeak) { choose(); S.addEventListener?.('voiceschanged', choose); }

// iPhone 要在手指點擊時先出聲一次，之後才能自動發音
export function unlock() { if (!canSpeak || unlock.done) return; unlock.done = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; S.speak(u); }
// onFail：2.5 秒內沒有開始發音時呼叫
export function speak(text, onFail) {
  if (!canSpeak) { onFail?.(); return; }
  clearTimeout(timer); S.cancel(); quiet(1.6 + text.length * 0.06);
  const u = keep = new SpeechSynthesisUtterance(text);   // 留著參照，避免瀏覽器提早回收
  u.lang = 'en-US'; u.rate = 0.85; if (voice) u.voice = voice;
  let started = false; u.onstart = () => { started = true; };
  u.onerror = (e) => { if (!/interrupted|cancel/i.test(e.error || '') && keep === u) onFail?.(); };
  timer = setTimeout(() => { S.resume(); S.speak(u); timer = setTimeout(() => { if (!started && keep === u) onFail?.(); }, 2500); }, 60);
}
export function hush() { clearTimeout(timer); keep = null; if (canSpeak) S.cancel(); }
