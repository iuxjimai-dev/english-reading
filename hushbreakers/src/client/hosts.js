// 遊戲主持人：LocalHost 在這台裝置上跑模擬（單人）；RemoteHost 連到伺服器（多人）。
// 兩者介面相同，遊戲畫面不需要知道自己是單人還是多人。
import { Match, SNAP_EVERY } from '../shared/sim.js';
export class LocalHost {
  constructor({ settings, items, me, seed = (Math.random() * 1e9) | 0, tutorial, countdown, attract }) {
    this.local = true; this.delay = 70; this.M = new Match({ settings, items, seed, tutorial, countdown }); this.on = () => { }; this.meId = attract ? null : 'me'; this.sett = settings; this.lat = 0;
    if (!attract) this.M.add({ id: 'me', ...me }); if (settings.bots) this.M.addBots(settings.bots, settings.difficulty);
  }
  start() { this.on({ t: 'start', seed: this.M.seed, words: this.M.items.filter(i => i.kind !== 'choice').map(i => i.en), settings: this.sett, me: this.meId }); this.pump(); }
  input(batch) { if (this.meId) this.M.input(this.meId, batch.map(b => [b.seq, b.mx, b.mz, b.yaw, b.pitch, b.btn])); }
  answer(id, c) { this.M.answer(this.meId, id, c); this.pump(); }
  view(id, on) { this.M.view(this.meId, id, on); }
  slow(v) { this.M.slow = v; }
  tick() { this.M.step(); if (this.M.tick % SNAP_EVERY === 0) this.pump(true); }
  pump(snap) { const ev = this.M.flush().filter(e => e.to === undefined || e.to === this.meId), p = this.meId && this.M.byId.get(this.meId); this.on({ t: 's', ev, s: snap ? this.M.snap(this.M.snapPlayers(), p) : null }); }
  leave() { this.dead = true; }
}
const wsUrl = p => (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + p;
export class RemoteHost {
  constructor({ code, name, form, touch, speak, token, spectate }) { this.local = false; this.delay = 130; this.on = () => { }; this.info = { code, name, form, touch, speak, token, spectate }; this.out = []; this.lastSend = 0; this.rtt = 0; this.tries = 0; }
  start() { this.connect(); }
  connect() {
    const i = this.info, ws = this.ws = new WebSocket(wsUrl(`/api/rooms/${encodeURIComponent(i.code)}/ws`));
    ws.onopen = () => { this.tries = 0; this.send({ t: 'hello', name: i.name, form: i.form, touch: !!i.touch, speak: !!i.speak, token: i.token || '', spec: i.spectate ? 1 : 0 }); this.ping = setInterval(() => { this.pt = performance.now(); this.send({ t: 'p' }); }, 4000); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'p') { this.rtt = performance.now() - this.pt; this.delay = Math.min(220, 105 + this.rtt * .25); return; } if (m.t === 'welcome') { this.meId = m.id; i.token = m.token; if (!i.spectate) try { sessionStorage.setItem('hb.join.' + i.code, m.token); } catch { } } if (m.t === 'bye') this.closed = true; this.on(m); };
    ws.onclose = e => { clearInterval(this.ping); if (this.closed || this.dead) return; if (e.code === 4004 || e.code === 4003 || this.tries++ > 8) { this.on({ t: 'bye', why: e.reason || '連線中斷，請重新加入。' }); return; } this.on({ t: 'lost' }); setTimeout(() => !this.dead && this.connect(), Math.min(4000, 400 * this.tries)); };
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  // 相同的操作合併成一筆，降低流量：[起始序號, 幾步, mx, mz, yaw, pitch, btn]
  input(batch) {
    for (const b of batch) { const v = [r2(b.mx), r2(b.mz), r3(b.yaw), r3(b.pitch), b.btn], l = this.out[this.out.length - 1]; if (l && l[0] + l[1] === b.seq && v.every((x, k) => x === l[k + 2])) l[1]++; else this.out.push([b.seq, 1, ...v]); }
    const now = performance.now(), idle = this.out.length === 1 && !this.out[0][2] && !this.out[0][3] && !this.out[0][6]; if (now - this.lastSend > (idle ? 160 : 70)) { this.lastSend = now; this.send({ t: 'i', l: this.out }); this.out = []; }
  }
  answer(id, c) { this.send({ t: 'a', q: id, c }); }
  view(id, on) { this.send({ t: 'v', q: id, on: on ? 1 : 0 }); }
  slow() { }   // 多人不放慢：大家共用同一段時間
  tick() { }
  arena(i) { this.send({ t: 'w', a: i }); }
  leave() { this.dead = true; this.closed = true; this.send({ t: 'leave' }); clearInterval(this.ping); try { this.ws.close(1000); } catch { } }
}
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
