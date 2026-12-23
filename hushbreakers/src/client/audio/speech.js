// 英文發音：用裝置內建的語音（不需要付費服務）
const list = () => { try { return speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang)); } catch { return []; } };
const score = v => (/en[-_]US/i.test(v.lang) ? 4 : /en[-_](GB|AU|CA)/i.test(v.lang) ? 2 : 0) + (/natural|premium|enhanced|neural/i.test(v.name) ? 4 : 0) + (/google|samantha|aria|jenny|ava|allison/i.test(v.name) ? 2 : 0) - (/novelty|albert|bad news|bells|boing|bubbles|cellos|wobble|zarvox|trinoids|whisper|jester|organ|superstar|fred|junior|ralph|kathy/i.test(v.name) ? 9 : 0);
export const speech = {
  uri: '', rate: .9, on: true, ready: false, duck: null,
  voices: () => list().sort((a, b) => score(b) - score(a)),
  init() { if (!('speechSynthesis' in window)) return; const f = () => { this.ready = list().length > 0; this.onready && this.onready(this.ready); }; f(); try { speechSynthesis.addEventListener('voiceschanged', f); } catch { speechSynthesis.onvoiceschanged = f; } },
  unlock() { if (!('speechSynthesis' in window) || this.un) return; this.un = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { } },
  say(text, { rate } = {}) { if (!this.on || !text || !('speechSynthesis' in window)) return; const t = String(text).replace(/\bsb\b\.?/g, 'somebody').replace(/\bsth\b\.?/g, 'something').replace(/_+/g, ' '); try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t), vs = this.voices(), v = vs.find(x => x.voiceURI === this.uri) || vs[0]; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US'; u.rate = rate ?? this.rate; u.volume = 1; this.duck && this.duck(Math.min(4, .5 + t.length * .07)); clearTimeout(this.tm); this.tm = setTimeout(() => { try { speechSynthesis.resume(); speechSynthesis.speak(u); this.last = t; } catch { } }, 60); } catch { } },
  stop() { try { speechSynthesis.cancel(); } catch { } },
};
