// 矮螢幕、縮小畫面、全螢幕、畫面資訊、禁止縮放
const { chromium, devices } = require('playwright');
const fs=require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID='TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const SENT='"課次","編號","分類","英文句子","中文翻譯","小提醒"\n"L5","1","reading","I went home.","我回家。",""';
const TABS={'111':SENT,'222':fs.readFileSync(process.env.REALDATA+'/八上單字.csv','utf8')};
const htmlview=`<html><head><title>t</title></head><body><script>items.push({name: "八上", pageUrl: "x", gid: "111"});items.push({name: "八上單字", pageUrl: "x", gid: "222"});</script></body></html>`;
let ok=0,bad=0; function check(c,m){ if(c){ok++;console.log('  ✔',m);} else {bad++;console.log('  ✘',m);} }
async function ctxFor(browser, opt){
  const ctx=await browser.newContext(opt);
  await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
  await ctx.route('https://docs.google.com/**', route=>{ const u=route.request().url(); const h={'access-control-allow-origin':'*'};
    if(u.includes('/htmlview')) return route.fulfill({status:200,contentType:'text/html',headers:h,body:htmlview});
    const gid=(u.match(/gid=(\d+)/)||[])[1]; return route.fulfill({status:200,contentType:'text/csv',headers:h,body:TABS[gid]||SENT}); });
  await ctx.addInitScript(()=>{ const ss=window.speechSynthesis; ss.speak=u=>setTimeout(()=>u.onend&&u.onend(),20); ss.cancel=()=>{}; });
  return ctx;
}
// 量版面：選項、題目、計時列、離開、ⓘ 都在畫面內，而且不用捲動
async function measure(page){
  return page.evaluate(()=>{
    const H=innerHeight, W=innerWidth, r=s=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {t:b.top,b:b.bottom,l:b.left,r:b.right,h:b.height};};
    const opts=[...document.querySelectorAll('.opt')].map(e=>e.getBoundingClientRect());
    const inside=x=>x && x.t>=-0.5 && x.b<=H+0.5 && x.l>=-0.5 && x.r<=W+0.5;
    const parts=['#question .prompt','#quitBtn','#infoBtn','#qCount','#heroHp','#bossHp','.battle-head'].map(s=>[s,inside(r(s))]);
    return { H, W, fit:[1,2,3].filter(i=>document.body.classList.contains('fit-'+i)).length,
      optsIn: opts.length===4 && opts.every(b=>b.top>=0 && b.bottom<=H+0.5 && b.left>=0 && b.right<=W+0.5),
      optMinH: Math.min(...opts.map(b=>b.height)), partsOut: parts.filter(p=>!p[1]).map(p=>p[0]),
      scroll: document.documentElement.scrollHeight>H+1 || document.body.scrollHeight>H+1,
      sprite: Math.round(document.querySelector('#heroSprite').getBoundingClientRect().height),
      type: (document.querySelector('.qtype')||{}).textContent };
  });
}
async function waitQ(page){ await page.waitForFunction(()=>{const o=document.querySelectorAll('.opt'); return o.length && ![...o].some(b=>b.disabled);},null,{timeout:8000}); }
async function play(page, tag, n){
  const types={}; let worst=null;
  for(let k=0;k<n;k++){
    await waitQ(page); const m=await measure(page); types[m.type]=(types[m.type]||0)+1;
    if(!worst || (!m.optsIn||m.scroll||m.partsOut.length) ) worst = (!m.optsIn||m.scroll||m.partsOut.length)? m : (worst||m);
    if(!m.optsIn||m.scroll||m.partsOut.length||m.optMinH<44){ console.log('   問題',tag,JSON.stringify(m)); return {fail:m,types}; }
    if(k===2) await page.screenshot({path:SP+'/z-'+tag+'.png'});
    // 偶數題故意答錯，看正確答案顯示時也放得下
    const q=await page.evaluate(()=>window.BattleQuiz._q()); const idx=q.options.indexOf(q.answer);
    const pick = k%4===1 ? (idx+1)%4 : idx;
    await page.evaluate(()=>window.__lq=window.BattleQuiz._q());
    await page.click('.opt >> nth='+pick);
    if(pick!==idx){ await page.waitForSelector('#reveal:not([hidden])'); const m2=await measure(page);
      if(!m2.optsIn||m2.scroll){ console.log('   問題(答錯)',tag,JSON.stringify(m2)); return {fail:m2,types}; }
      if(k===1) await page.screenshot({path:SP+'/z-'+tag+'-wrong.png'}); }
    await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq||!document.querySelector('#result').hidden,null,{timeout:8000});
    if(!(await page.isHidden('#result'))) break;
  }
  return {types, last: await measure(page).catch(()=>null)};
}
(async()=>{
  const browser=await chromium.launch();
  const sizes=[[960,470,1],[1097,540,1],[800,420,1],[360,640,0],[412,700,0],[390,664,0],[1366,768,0],[1920,1080,0]];
  for(const [w,h,touch] of sizes){
    const ctx=await ctxFor(browser,{viewport:{width:w,height:h},hasTouch:!!touch,isMobile:w<500,deviceScaleFactor:1});
    const page=await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn');
    // 拼字題要連擊 3 次：先答對幾題
    const r=await play(page, w+'x'+h, 14);
    const lm=r.last||{};
    check(!r.fail, `${w}×${h}：題目、四個選項、第幾題、離開、ⓘ 都在畫面內，不用捲動（精簡等級 ${lm.fit}，角色高 ${lm.sprite}px，選項最矮 ${Math.round(lm.optMinH)}px，題型 ${Object.keys(r.types).length} 種）`);
    if(errs.length) check(false,'錯誤 '+errs.join('|'));
    await ctx.close();
  }
  // 縮小畫面按鈕：大螢幕
  { const ctx=await ctxFor(browser,{viewport:{width:1920,height:1080}}); const page=await ctx.newPage();
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    await page.click('#startBtn'); await waitQ(page);
    const a=await measure(page);
    await page.click('#compactBtn'); await page.waitForTimeout(100); const b=await measure(page);
    check(a.fit===0 && b.fit>=2 && b.sprite<a.sprite && b.optsIn, `按「縮小畫面」：精簡等級 ${a.fit}→${b.fit}，角色 ${a.sprite}→${b.sprite}px`);
    check((await page.getAttribute('#compactBtn','aria-pressed'))==='true' && (await page.textContent('#compactBtn')).includes('恢復大小'),'按鈕變成「恢復大小」');
    await page.screenshot({path:SP+'/z-1920-compact.png'});
    await page.reload(); await page.waitForSelector('#setup:not([hidden])');
    check(await page.evaluate(()=>document.body.classList.contains('compact')),'重新整理後記住「縮小畫面」');
    await page.click('#startBtn'); await waitQ(page);
    check((await measure(page)).fit>=2,'重新整理後開戰仍是精簡版');
    await page.click('#compactBtn'); await page.waitForTimeout(100); const c=await measure(page);
    check(c.fit===0 && c.sprite>300,'再按一次恢復原本大小（角色 '+c.sprite+'px）');
    // 全螢幕
    check(await page.isVisible('#fsBtn'),'支援全螢幕的瀏覽器顯示「全螢幕」按鈕');
    await page.click('#fsBtn'); await page.waitForTimeout(300);
    const fsOn=await page.evaluate(()=>!!document.fullscreenElement);
    check(fsOn && (await page.textContent('#fsBtn')).includes('結束'),'按下進入全螢幕，按鈕變「結束全螢幕」');
    await page.click('#fsBtn'); await page.waitForTimeout(300);
    check(!(await page.evaluate(()=>!!document.fullscreenElement)),'再按一次離開全螢幕');
    // 畫面資訊
    const before=await page.evaluate(()=>{const f=document.querySelector('#timerFill'); return f.style.width;});
    await page.click('#infoBtn'); await page.waitForSelector('#infoPanel:not([hidden])');
    const info=await page.textContent('#infoList');
    check(['視窗1920 × 1080','visualViewport','scale 1','devicePixelRatio','userAgent','HeadlessChrome'].every(s=>info.replace(/\s+/g,' ').includes(s.replace('視窗1920','視窗 1920').replace('視窗 1920','1920'))),'ⓘ 顯示視窗、visualViewport、scale、devicePixelRatio、userAgent');
    await page.screenshot({path:SP+'/z-info.png'});
    await page.waitForTimeout(1500);
    const w1=await page.evaluate(()=>document.querySelector('#timerFill').style.width);
    await page.waitForTimeout(800);
    const w2=await page.evaluate(()=>document.querySelector('#timerFill').style.width);
    check(w1===w2,'看畫面資訊時計時暫停（'+w1+'）');
    await page.keyboard.press('Escape'); check(await page.isHidden('#infoPanel'),'按 Esc 或「關閉」關掉');
    await ctx.close(); }
  // 沒有全螢幕：隱藏按鈕
  { const ctx=await ctxFor(browser,{...devices['iPhone 13']}); await ctx.addInitScript(()=>{ Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false}); Object.defineProperty(Document.prototype,'webkitFullscreenEnabled',{get:()=>false}); });
    const page=await ctx.newPage(); await page.goto(B+'battle.html?sheet='+SID+'&tab=八上'); await page.waitForSelector('#setup:not([hidden])');
    check(await page.isHidden('#fsBtn'),'不支援全螢幕（iPhone）時隱藏按鈕');
    const hb=await page.evaluate(()=>{const h=document.querySelector('.battle-head'); return h.scrollWidth<=h.clientWidth+1 && [...h.querySelectorAll('.head-btn')].filter(b=>!b.hidden).every(b=>b.getBoundingClientRect().right<=innerWidth);});
    check(hb,'手機標題列按鈕都放得下');
    await page.screenshot({path:SP+'/z-iphone-setup.png'});
    await ctx.close(); }
  // 禁止縮放：用完整版 Chromium 送真正的觸控事件，和「沒有這條規則」比較
  const full=await chromium.launch({channel:'chromium'});
  for (const pg of ['battle.html?sheet='+SID+'&tab=八上','index.html?sheet='+SID+'&tab=八上']) for (const on of [false,true]) {
    const name=pg.split('?')[0]+(on?'':'（拿掉規則對照）');
    const ctx=await ctxFor(full,{...devices['Pixel 7']}); const page=await ctx.newPage(); await page.goto(B+pg); await page.waitForTimeout(2000);
    if(!on) await page.evaluate(()=>document.documentElement.classList.remove('no-zoom'));
    if(on){ const ta=await page.evaluate(()=>({html:getComputedStyle(document.documentElement).touchAction, body:getComputedStyle(document.body).touchAction, btn:getComputedStyle(document.querySelector('button')).touchAction}));
      check(ta.html==='pan-x pan-y' && ta.body==='pan-x pan-y' && ta.btn==='manipulation', name+'：html、body 是 pan-x pan-y，按鈕是 manipulation'); }
    const cdp=await ctx.newCDPSession(page); const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    await T('touchStart',[{x:200,y:700}]); for(let i=1;i<=15;i++){ await T('touchMove',[{x:200,y:700-i*25}]); await page.waitForTimeout(16);} await T('touchEnd',[]);
    await page.waitForTimeout(600); const y=await page.evaluate(()=>scrollY); await page.evaluate(()=>scrollTo(0,0)); await page.waitForTimeout(200);
    await T('touchStart',[{x:180,y:400,id:1},{x:220,y:400,id:2}]); for(let i=1;i<=15;i++){ await T('touchMove',[{x:180-i*8,y:400,id:1},{x:220+i*8,y:400,id:2}]); await page.waitForTimeout(16);} await T('touchEnd',[]);
    await page.waitForTimeout(600); const sc=await page.evaluate(()=>visualViewport.scale);
    if(on){ check(sc===1, name+'：兩指張開後仍是 100%（scale '+sc+'）'); check(y>100, name+'：一指往上滑仍可捲動（捲了 '+y+'px）'); }
    else console.log('   對照：'+name+' 兩指張開 scale '+sc+'，捲動 '+y+'px');
    await ctx.close();
  }
  await full.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`); await browser.close();
})();
