// 對戰中「釘住」：滑動、被捲動、網址列高度改變都會回到原位
const { chromium, devices } = require('playwright');
const fs=require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID='TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const SENT='"課次","編號","分類","英文句子","中文翻譯","小提醒"\n'+Array.from({length:12},(_,i)=>`"L5","${i+1}","reading","I spent a few hours checking out different tours number ${i+1}.","句子${i+1}",""`).join('\n');
const TABS={'111':SENT,'222':fs.readFileSync(process.env.REALDATA+'/八上單字.csv','utf8')};
const htmlview=`<html><head><title>t</title></head><body><script>items.push({name: "八上", pageUrl: "x", gid: "111"});items.push({name: "八上單字", pageUrl: "x", gid: "222"});</script></body></html>`;
let ok=0,bad=0; function check(c,m){ if(c){ok++;console.log('  ✔',m);} else {bad++;console.log('  ✘',m);} }
async function ctxFor(browser, opt){
  const ctx=await browser.newContext(opt);
  await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
  await ctx.route('https://docs.google.com/**', route=>{ const u=route.request().url(); const h={'access-control-allow-origin':'*'};
    if(u.includes('/htmlview')) return route.fulfill({status:200,contentType:'text/html',headers:h,body:htmlview});
    const gid=(u.match(/gid=(\d+)/)||[])[1]; return route.fulfill({status:200,contentType:'text/csv',headers:h,body:TABS[gid]||SENT}); });
  await ctx.addInitScript(()=>{ const ss=window.speechSynthesis; ss.speak=u=>setTimeout(()=>u.onend&&u.onend(),20); ss.cancel=()=>{};
    window.__tm=[]; window.addEventListener('touchmove',e=>window.__tm.push({p:e.defaultPrevented,card:!!e.target.closest('.info-card')}),{passive:true}); });
  return ctx;
}
async function state(page){ return page.evaluate(()=>{ const H=innerHeight,W=innerWidth; const o=[...document.querySelectorAll('.opt')].map(e=>e.getBoundingClientRect());
  const q=document.querySelector('#quitBtn').getBoundingClientRect(), hd=document.querySelector('.battle-head').getBoundingClientRect();
  return { y:Math.round(scrollY), vvTop:visualViewport?Math.round(visualViewport.offsetTop):0, top:Math.round(hd.top),
    optsIn:o.length===4&&o.every(b=>b.top>=0&&b.bottom<=H+0.5&&b.left>=0&&b.right<=W+0.5), quitIn:q.top>=0&&q.bottom<=H, H }; }); }
async function swipe(cdp,page,x,y0,dy){ const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
  await T('touchStart',[{x,y:y0}]); for(let i=1;i<=12;i++){ await T('touchMove',[{x,y:y0+dy*i/12}]); await page.waitForTimeout(16);} await T('touchEnd',[]); await page.waitForTimeout(500); }
(async()=>{
  const browser=await chromium.launch({channel:'chromium'});
  for (const [name,opt] of [['Pixel 7',{...devices['Pixel 7']}],['觸控大螢幕 1097×540',{viewport:{width:1097,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1}],['觸控大螢幕 960×470',{viewport:{width:960,height:470},hasTouch:true,isMobile:true,deviceScaleFactor:1}]]) {
    console.log('\n## '+name);
    const ctx=await ctxFor(browser,opt); const page=await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
    const cdp=await ctx.newCDPSession(page);
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    // 選課畫面可以正常捲動
    await swipe(cdp,page,200,450,-300); const sy=await page.evaluate(()=>scrollY);
    check(sy>50,'選課畫面一指往上滑可以捲動（'+sy+'px）');
    await page.evaluate(()=>scrollTo(0,0));
    await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn'); await page.waitForSelector('.opt');
    await page.waitForFunction(()=>![...document.querySelectorAll('.opt')].some(b=>b.disabled));
    const s0=await state(page);
    check(s0.optsIn && s0.quitIn,'開戰：四個選項、離開都在畫面內');
    if (opt.viewport.width<700) check(await page.isHidden('#fsHint'),'手機直拿不跳全螢幕提示（會擋住戰鬥區）');
    else { check(await page.isVisible('#fsHint'),'按「開始對戰」跳出全螢幕提示');
    await page.click('#fsHintClose'); check(await page.isHidden('#fsHint'),'✕ 可以關掉提示'); }
    // 1. 手指滑動（往上、往下、在戰鬥區和選項上）
    await page.evaluate(()=>window.__tm=[]);
    for (const [x,y,dy] of [[200,s0.H-60,-250],[200,s0.H-60,-400],[200,120,200],[300,s0.H/2,-300]]) await swipe(cdp,page,x,y,dy);
    const s1=await state(page); const tm=await page.evaluate(()=>window.__tm);
    check(tm.length>0 && tm.every(t=>t.p),'對戰中的 touchmove 都被擋下（'+tm.length+' 次）');
    check(s1.y===0 && s1.vvTop===0 && s1.top===0 && s1.optsIn,'滑動後頁面沒有移動（scrollY '+s1.y+'），選項完整');
    // 2. 程式捲動：先讓頁面變得可以捲（加一個很高的元素），再 scrollTo(0, 100)
    await page.evaluate(()=>{ const d=document.createElement('div'); d.id='spacer'; d.style.height='3000px'; document.documentElement.appendChild(d); });
    const moved=await page.evaluate(()=>{ window.scrollTo(0,100); return scrollY; });
    await page.waitForTimeout(300); const s2=await state(page);
    check(s2.y===0 && s2.top===0 && s2.optsIn,`window.scrollTo(0, 100) 後自動回到原位（捲到 ${moved} → ${s2.y}），選項完整`);
    await page.evaluate(()=>document.getElementById('spacer').remove());
    await page.evaluate(()=>window.scrollTo(0,100)); await page.waitForTimeout(200);
    check((await state(page)).y===0,'沒有東西可以捲：scrollTo(0, 100) 也動不了');
    // 3. 網址列收起／出現（視窗高度變化）
    const vp=page.viewportSize();
    for (const dh of [-56,-28,0]) { await page.setViewportSize({width:vp.width,height:vp.height+dh}); await page.waitForTimeout(300);
      const s=await state(page); check(s.optsIn && s.quitIn && s.y===0,`視窗高度變成 ${vp.height+dh}：版面重新排好，選項、離開都在畫面內`); }
    // 繼續作答幾題，畫面仍正常
    for(let k=0;k<3;k++){ const q=await page.evaluate(()=>window.BattleQuiz._q()); await page.evaluate(()=>window.__lq=window.BattleQuiz._q());
      await page.click('.opt >> nth='+q.options.indexOf(q.answer)); await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq,null,{timeout:8000});
      await page.waitForFunction(()=>![...document.querySelectorAll('.opt')].some(b=>b.disabled)); await swipe(cdp,page,200,200,-200); }
    const s3=await state(page); check(s3.optsIn && s3.y===0,'邊滑邊作答 3 題後選項仍完整');
    await page.screenshot({path:SP+'/p-'+opt.viewport.width+'.png'});
    // ⓘ 面板內部可以捲動
    await page.setViewportSize({width:vp.width,height:Math.min(vp.height,420)}); await page.waitForTimeout(200);
    await page.click('#infoBtn'); await page.waitForSelector('#infoPanel:not([hidden])');
    const card=await page.evaluate(()=>{const c=document.querySelector('.info-card'); const b=c.getBoundingClientRect(); return {x:b.left+b.width/2,y:b.top+b.height-40,can:c.scrollHeight>c.clientHeight};});
    await page.evaluate(()=>window.__tm=[]);
    await swipe(cdp,page,card.x,card.y,-200);
    const inCard=await page.evaluate(()=>({tm:window.__tm, st:document.querySelector('.info-card').scrollTop}));
    check(inCard.tm.length>0 && inCard.tm.every(t=>!t.p),'ⓘ 面板裡的滑動沒有被擋');
    check(!card.can || inCard.st>0,'ⓘ 面板內容比較長時可以捲動（捲了 '+inCard.st+'px）');
    await page.click('#infoClose'); await page.setViewportSize(vp);
    // 離開對戰後恢復可以捲動
    await page.click('#quitBtn'); await page.click('#quitBtn'); await page.waitForSelector('#setup:not([hidden])');
    check(await page.evaluate(()=>!document.documentElement.classList.contains('in-battle') && getComputedStyle(document.body).position!=='fixed'),'離開後解除釘住');
    await swipe(cdp,page,200,450,-300); check(await page.evaluate(()=>scrollY)>50,'離開後選課畫面又可以捲動');
    if(errs.length) check(false,'錯誤 '+errs.join('|'));
    await ctx.close();
  }
  console.log('\n## 全螢幕提示');
  { const ctx=await ctxFor(browser,{viewport:{width:1097,height:540},hasTouch:true}); const page=await ctx.newPage();
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    await page.click('#startBtn'); await page.waitForSelector('#fsHint:not([hidden])');
    await page.screenshot({path:SP+'/p-hint.png'});
    const t=await page.textContent('#fsHint'); check(t.includes('在大螢幕上建議先按「全螢幕」'),'提示文字：'+t.replace(/\s+/g,' ').trim());
    await page.click('#fsHintGo'); await page.waitForTimeout(300);
    check(await page.evaluate(()=>!!document.fullscreenElement) && await page.isHidden('#fsHint'),'提示裡的「全螢幕」按下就進入全螢幕，提示消失');
    await page.click('#fsBtn'); await page.waitForTimeout(200);
    await page.click('#quitBtn'); await page.click('#quitBtn'); await page.click('#startBtn'); await page.waitForTimeout(400);
    check(await page.isVisible('#fsHint'),'只按 ✕／全螢幕的話，下次開戰還會提示');
    await page.click('#fsHintNever'); await page.reload(); await page.waitForSelector('#setup:not([hidden])');
    await page.click('#startBtn'); await page.waitForTimeout(600);
    check(await page.isHidden('#fsHint'),'按「不再提示」後，重新整理再開戰也不會提示');
    await ctx.close(); }
  { const ctx=await ctxFor(browser,{...devices['iPhone 13']}); await ctx.addInitScript(()=>{ Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false}); Object.defineProperty(Document.prototype,'webkitFullscreenEnabled',{get:()=>false}); });
    const page=await ctx.newPage(); await page.goto(B+'battle.html?sheet='+SID+'&tab=八上'); await page.waitForSelector('#setup:not([hidden])');
    await page.click('#startBtn'); await page.waitForTimeout(600); check(await page.isHidden('#fsHint'),'不支援全螢幕（iPhone）不提示');
    await ctx.close(); }
  console.log('\n## 朗讀頁面不受影響');
  { const ctx=await ctxFor(browser,{...devices['Pixel 7']}); const page=await ctx.newPage(); const cdp=await ctx.newCDPSession(page);
    await page.goto(B+'index.html?sheet='+SID+'&tab=八上'); await page.waitForSelector('.sentence, .card, #list li',{timeout:10000}).catch(()=>{}); await page.waitForTimeout(800);
    const can=await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight);
    await page.evaluate(()=>window.__tm=[]);
    await swipe(cdp,page,200,700,-400); const y=await page.evaluate(()=>scrollY); const tm=await page.evaluate(()=>window.__tm);
    check(can>200 && y>100 && tm.every(t=>!t.p),`朗讀頁一指往上滑可以捲動（可捲 ${can}px，捲了 ${y}px，touchmove 沒被擋）`);
    await page.evaluate(()=>scrollTo(0,300)); await page.waitForTimeout(300);
    check(await page.evaluate(()=>scrollY)===300,'朗讀頁 scrollTo(0, 300) 不會被拉回去');
    await ctx.close(); }
  console.log(`\n通過 ${ok}，失敗 ${bad}`); await browser.close();
})();
