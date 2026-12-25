// 805 虛擬教室：每一種任務都真的做得到、句子都完整
const { run, check, phase, txt, OUT } = require('../lib/classroom');

/* ---- 2. 每一種任務都真的做得到 ---- */
async function kinds(open) {
  const p = await open(844, 390);
  await p.click('.s-go'); await p.click('#talk .main');
  const run = (name, fn) => p.evaluate(async ([f]) => { rested(); const D = A8.debug, S = D.step, tick = n => new Promise(r => setTimeout(r, n)); return await (0, eval)('(async (D,S,tick)=>{' + f + '})')(D, S, tick); }, [fn]).then(r => check(r === true, name + (r === true ? '' : '：' + JSON.stringify(r))));
  const DONE = "return D.phase==='done'?true:[D.phase,D.cur&&D.text(D.cur)];";
  for (const [k, en] of [['lightSwitch', 'the lights'], ['fanSwitch', 'the fans'], ['screen', 'the display']])
    await run('開關 ' + en, `const on=!({lightSwitch:lit,fanSwitch:spinning,screen:powered})['${k}'];D.give([S.dev('${k}',on)]);stand4(D.active().at());const r=press((on?'Turn on ':'Turn off ')+'${en}');if(r!=='ok')return r;${DONE}`);
  for (const k of [-1, 1]) await run('門 ' + (k < 0 ? '前門' : '後門'), `const d=doors.find(a=>a.k===${k});D.give([S.door(${k},!d.open)]);stand4([4-.9,${k}*4.15]);const r=press('Open '+(${k}<0?'the front door':'the back door'));if(r!=='ok')return r;if(inDoorSwing(d,x,z))return 'still in swing';for(let i=0;i<60&&d.raf;i++)await tick(100);if(d.angle<d.max-.01)return 'angle '+d.angle;${DONE}`);
  for (const k of ['curtain', 'window']) await run(k === 'curtain' ? '窗簾' : '窗戶', `const on=windowBays.some(b=>!(${k === 'curtain' ? 'b.curtainOpen' : 'b.open'}));D.give([S.bay('${k}',on)]);const at=D.active().at();if(at.x<0){x=-3.5;z=at.z;}else{x=3.4;z=at.z;}const n=A7.nearest([x,z],1.4);[x,z]=A7.point(n);const r=press((on?'Open ':'Close ')+(${k === 'curtain'}?'the curtains':'the window'));if(r!=='ok')return r;${DONE}`);
  await run('坐下', `D.give([S.sit()]);stand4([.6,.9]);const s=D.active();const q=s.at();const n=A7.nearest([q.x,q.z],1.4);[x,z]=A7.point(n);const r=press('Sit down');if(r!=='ok')return r;return D.phase==='done'&&!!seated||[D.phase,!!seated];`);
  await run('站起來', `D.give([S.up()]);const r=press('Stand up');if(r!=='ok')return r;${DONE}`);
  await run('洗手再關水', `D.give([S.tap(true,true),S.tap(false)]);x=5.05;z=-4.3;stand4(D.active().at());let r=press('Turn on the faucet');if(r!=='ok')return r;if(D.phase!=='mission'||!D.cur.steps[0].done)return 'step1';rested();await tick(60);r=press('Turn off the faucet');if(r!=='ok')return r;${DONE}`);
  await run('裝水（按住）', `D.give([S.fill()]);stand4(D.active().at());if(!acts().includes('Hold to fill the bottle'))return acts();startFill(7);if(fillId===null)return 'not pumping';D.skip(1.4);releaseFill();${DONE}`);
  await run('按電梯', `D.give([S.lift()]);stand4(D.active().at());const r=press('Press the elevator button');if(r!=='ok')return r;${DONE}`);
  for (const id of await p.evaluate(() => Object.keys(PLACES))) await run('走到 ' + id, `x=2.38;z=-2.81;const s=S.go('${id}');D.give([s]);if('${id}'==='board'){x=0;z=0;D.skip(.2)}D.skip(.4);if(D.phase!=='mission')return 'too early';stand4(PLACES['${id}'].p);D.skip(.4);${DONE}`);
  await run('轉身', `D.give([S.turn()]);yaw+=3;D.skip(.2);${DONE}`);
  await run('看著布告欄', `x=0;z=1.2;D.give([S.look('bulletin')]);const a=D.closest('bulletin').at;yaw=Math.atan2(x-a.x,z-a.z);pitch=0;third=false;perspective(false);D.skip(.2);for(let i=0;i<4;i++)camera(.1);D.skip(2);third=true;perspective(false);${DONE}`);
  await run('找東西拿給老師', `x=1.5;z=-2;const t=things805(),s=spots805();for(const q of s){D.give([S.pick(t[0],q),S.bring(t[0])]);stand4([q.at[0],q.at[2]]);const o=D.nearby().find(o=>/^Pick/.test(o.en));if(!o)return q.where+' '+acts();o.fn();if(!D.held)return 'not held '+q.where;stand4(A7.pos(D.round.who));D.skip(.4);if(D.phase!=='done')return q.where+D.phase;}return true;`);
  await run('跟著老師走', `x=1.9;z=-2.2;D.give([S.follow('lockers')]);if(A7.state(D.round.who)!=='walk')return 'not walking';for(let i=0;i<260&&D.phase==='mission';i++){A7.tick(performance.now()+i*60,.06);const q=A7.pos(D.round.who);if(Math.hypot(q[0]-x,q[1]-z)>1.4){const n=A7.nearest([q[0]+.9,q[1]],2);[x,z]=A7.point(n);}D.skip(.2);}${DONE}`);
  await run('猜猜看（只說描述）', `D.give([S.clue('trash')]);if(!/It's|You/.test(D.text(D.cur))||/trash can/.test(D.text(D.cur)))return D.text(D.cur);A8.tap(items.find(a=>a.id==='trash'));if(D.S.w.trash!==3)return D.S.w.trash;${DONE}`);
  // 句子格式：抽很多次，每一句都要像樣
  const bads = await p.evaluate(() => { const out = new Set(), seen = new Set(), D = A8.debug, S = D.S; for (const lv of [1, 2, 3, 4, 5]) for (const area of ['room', 'hall', 'far']) for (const ty of ['act', 'word', 'fun']) for (let i = 0; i < 60; i++) { S.lv = lv; const m = D.mission(area, ty), t = D.text(m); seen.add(t); if (!/^[A-Z].*[.]$/.test(t) || /\s{2}|\.\.|undefined|null| \./.test(t) || !/。$/.test(D.zhOf(m)) || /undefined/.test(D.zhOf(m)) || m.steps.some(s => !s.past || !s.pastZh)) out.add(lv + area + ty + ' ' + t); } S.lv = 1; return [[...out].slice(0, 5), seen.size, [...seen]]; });
  check(!bads[0].length, '抽 2700 次任務，句子都完整（' + bads[1] + ' 種）' + bads[0].join(' / '));
  require('fs').writeFileSync(OUT + '/805-sentences.txt', bads[2].sort().join('\n'));
  await p.ctx.close();
}

// 真的用走的：跟著地上的箭頭，從前門走到每一個地點，門關著就按「Open the … door」
async function walking(open) {
  const p = await open(390, 780); await p.click('.s-go'); await p.click('#talk .main');
  const r = await p.evaluate(async () => {
    const out = [], D = A8.debug; A7.clear();
    for (const id in PLACES) {
      for (const d of doors) { d.open = false; setDoor(d, 0); } locks.clear(); if (seated) stand();
      x = 2.38; z = -2.81; yaw = 2.35; D.rest(); D.give([D.step.go(id)]); A7.clear(); const to = PLACES[id].p; let t = 0, opened = 0, path = null, stuck = 0, last = [x, z];
      while (t < 60 && D.phase === 'mission') {
        if (!path || t % 1 < .05) path = A7.route([x, z], A7.point(A7.nearest(to, 1.2)));
        if (!path) { out.push(id + ' 沒有路'); break; }
        while (path.length > 1 && Math.hypot(path[0][0] - x, path[0][1] - z) < .16) path.shift();
        const g = path[0], a = Math.atan2(x - g[0], z - g[1]); let dy = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); yaw += Math.max(-.15, Math.min(.15, dy)); dx = 0; dz = -1;
        move(.05); t += .05; D.skip(.2 * (Math.round(t * 20) % 4 === 0));
        if (Math.hypot(x - last[0], z - last[1]) < .01) stuck += .05; else stuck = 0; last = [x, z];
        if (stuck > .5) { const b = D.nearby().find(o => /^Open the (front|back) door/.test(o.en)); if (b) { b.fn(); opened++; for (let i = 0; i < 40 && doors.some(d => d.raf); i++) await new Promise(r => setTimeout(r, 50)); stuck = 0; path = null; } else if (stuck > 3) { out.push(id + ' 卡在 ' + x.toFixed(2) + ',' + z.toFixed(2)); break; } }
      }
      dx = dz = 0; out.push(D.phase === 'done' ? true : id + ' 沒走到 ' + x.toFixed(2) + ',' + z.toFixed(2)); out.time = Math.max(out.time || 0, t);
    }
    return [out.filter(v => v !== true), out.length, out.time];
  });
  check(!r[0].length, '用走的走到 ' + r[1] + ' 個地點都沒有卡住，最遠走 ' + Math.round(r[2]) + ' 秒 ' + r[0].join('；'));
  await p.ctx.close();
}
run([kinds, walking]);
