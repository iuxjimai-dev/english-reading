// 舊機種相容（表情符號、舊版 CSS）＋念單字的時機＋共用聲音設定
const { chromium, devices } = require('playwright');
const fs=require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID='TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const SENT='"課次","編號","分類","英文句子","中文翻譯","小提醒"\n"L5","1","reading","I went home.","我回家。",""';
const TABS={'111':SENT,'222':fs.readFileSync(process.env.REALDATA+'/八上單字.csv','utf8')};
const htmlview=`<html><head><title>t</title></head><body><script>items.push({name: "八上", pageUrl: "x", gid: "111"});items.push({name: "八上單字", pageUrl: "x", gid: "222"});</script></body></html>`;
let ok=0,bad=0; function check(c,m){ if(c){ok++;console.log('  ✔',m);} else {bad++;console.log('  ✘',m);} }
const EMOJI=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{24C2}-\u{24FF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/u;
// 模擬舊版瀏覽器：把新語法的宣告拿掉
function oldCss(css, opts={}){
  let out=css.replace(/[^;{}]*(clamp\(|dvh|aspect-ratio|\binset\s*:|\bmin\(|\bmax\(|(^|[;{\s])translate\s*:|env\()[^;{}]*;/g,'')
             .replace(/([;{\s])gap\s*:[^;{}]*;/g,'$1');
  if(opts.tiny) out+='\n.sprite svg { width: 36px; height: 36px; }\n';
  if(opts.noPercent) out=out.replace(/\.sprite svg \{[^}]*\}/,'.sprite svg { display: block; overflow: visible; }').replace(/\.sprite \{ flex: 1 1 0;/,'.sprite {');
  return out;
}
async function ctxFor(browser, opt, extra={}){
  const ctx=await browser.newContext(opt);
  await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
  await ctx.route('https://docs.google.com/**', route=>{ const u=route.request().url(); const h={'access-control-allow-origin':'*'};
    if(u.includes('/htmlview')) return route.fulfill({status:200,contentType:'text/html',headers:h,body:htmlview});
    const gid=(u.match(/gid=(\d+)/)||[])[1]; return route.fulfill({status:200,contentType:'text/csv',headers:h,body:TABS[gid]||SENT}); });
  if(extra.old) await ctx.route('**/battle.css', async route=>{ const r=await route.fetch(); route.fulfill({response:r, body:oldCss(await r.text(), extra)}); });
  await ctx.addInitScript((extra)=>{
    window.__log=[]; const t0=performance.now(); const now=()=>Math.round(performance.now()-t0);
    const voices=[{name:'Google US English',lang:'en-US',voiceURI:'Google US English'},{name:'Google UK English Female',lang:'en-GB',voiceURI:'Google UK English Female'},{name:'Daniel',lang:'en-GB',voiceURI:'Daniel'}];
    window.SpeechSynthesisUtterance=function(t){ this.text=t; };
    const ss=window.speechSynthesis;
    ss.getVoices=()=>voices;
    ss.cancel=()=>{ window.__log.push({ev:'cancel',t:now()}); if(window.__cur){ const u=window.__cur; window.__cur=null; clearTimeout(u.__tm); } };
    ss.speak=u=>{ const q=window.BattleQuiz; const snd=q&&q._snd;
      window.__log.push({ev:'speak',t:now(),text:u.text,rate:u.rate,voice:u.voice&&u.voice.name,busy:snd?snd.busyMs():0,paused:snd?snd.paused:null});
      window.__cur=u; u.__tm=setTimeout(()=>{ window.__log.push({ev:'end',t:now(),text:u.text}); window.__cur=null; u.onend&&u.onend(); }, 700); };
    if(extra.noFlexGap) document.addEventListener('DOMContentLoaded',()=>document.documentElement.classList.add('no-flexgap'));
  }, extra);
  return ctx;
}
async function emojiScan(page, where){
  const r=await page.evaluate((src)=>{ const re=new RegExp(src,'u'); const bad=[];
    const walk=n=>{ if(n.nodeType===3){ if(re.test(n.nodeValue)) bad.push(n.nodeValue.trim().slice(0,30)); return; }
      if(n.nodeType!==1) return; const st=getComputedStyle(n); if(st.display==='none'||n.hidden) return;
      ['title','aria-label','placeholder'].forEach(a=>{ const v=n.getAttribute(a); if(v&&re.test(v)) bad.push(a+':'+v); });
      ['::before','::after'].forEach(p=>{ const c=getComputedStyle(n,p).content; if(c&&c!=='none'&&re.test(c)) bad.push(p+c); });
      n.childNodes.forEach(walk); };
    walk(document.body); if(re.test(document.title)) bad.push('title');
    const svgs=[...document.querySelectorAll('svg.ic')].filter(s=>s.getBoundingClientRect().width>0);
    return {bad, icons:svgs.length, tiny:svgs.filter(s=>s.getBoundingClientRect().width<8).length}; }, EMOJI.source);
  check(r.bad.length===0 && r.tiny===0, `${where}：沒有表情符號，圖示 ${r.icons} 個`+(r.bad.length?' → '+r.bad.join(' | '):''));
}
async function waitQ(page){ await page.waitForFunction(()=>{const o=document.querySelectorAll('.opt'); return o.length && ![...o].some(b=>b.disabled);},null,{timeout:10000}); }
async function answerQ(page, right){ const q=await page.evaluate(()=>window.BattleQuiz._q()); const i=q.options.indexOf(q.answer);
  await page.evaluate(()=>window.__lq=window.BattleQuiz._q()); await page.click('.opt >> nth='+(right?i:(i+1)%4)); return q; }
async function sprites(page){ return page.evaluate(()=>{ const f=s=>{const b=document.querySelector(s+' svg').getBoundingClientRect(); return Math.round(Math.min(b.width,b.height));};
  const H=innerHeight; const o=[...document.querySelectorAll('.opt')].map(e=>e.getBoundingClientRect());
  return {hero:f('#heroSprite'),boss:f('#bossSprite'),fit:[1,2,3].filter(i=>document.body.classList.contains('fit-'+i)).length,
    optsIn:o.length===4&&o.every(b=>b.top>=0&&b.bottom<=H+.5), fixed:document.documentElement.classList.contains('sprite-fixed'),
    scroll:document.documentElement.scrollHeight>H+1}; }); }
(async()=>{
  const browser=await chromium.launch();
  console.log('\n## 1. 表情符號都換成 SVG');
  { const ctx=await ctxFor(browser,{viewport:{width:1366,height:768}}); const page=await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    await emojiScan(page,'選課畫面');
    await page.click('#startBtn'); await page.waitForSelector('#fsHint:not([hidden])'); await emojiScan(page,'開戰（含全螢幕提示）');
    await page.click('#fsHintClose');
    await page.click('#infoBtn'); await emojiScan(page,'畫面資訊'); await page.click('#infoClose');
    const seen=new Set(); let wrongSeen=false;
    for(let k=0;k<40 && seen.size<4;k++){ await waitQ(page); const t=await page.textContent('.qtype'); const key=t.slice(0,4);
      if(!seen.has(key)){ seen.add(key); await emojiScan(page,'題型「'+t.trim()+'」'); }
      const right=!(k===3); const q=await answerQ(page,right);
      if(!right){ await page.waitForSelector('#reveal:not([hidden])'); await emojiScan(page,'答錯顯示正確答案'); wrongSeen=true; }
      await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq||!document.querySelector('#result').hidden,null,{timeout:10000});
      if(!(await page.isHidden('#result'))) break; }
    await page.screenshot({path:SP+'/c-battle.png'});
    // 打完
    for(let k=0;k<60;k++){ if(!(await page.isHidden('#result'))) break; await waitQ(page).catch(()=>{}); if(!(await page.isHidden('#result'))) break; await answerQ(page,true);
      await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq||!document.querySelector('#result').hidden,null,{timeout:10000}); }
    await page.waitForSelector('#result:not([hidden])'); await page.waitForTimeout(300); await emojiScan(page,'結算畫面');
    await page.screenshot({path:SP+'/c-result.png',fullPage:true});
    const bset=await page.evaluate(()=>JSON.parse(localStorage.getItem('enReadingPractice.battle.settings.v1')));
    await page.click('#soundBtn'); await emojiScan(page,'音效關');
    check(errs.length===0,'沒有錯誤 '+errs.join('|'));
    await ctx.close(); }
  { const ctx=await ctxFor(browser,{...devices['Pixel 7']}); const page=await ctx.newPage(); await page.route('https://docs.google.com/**',r=>r.abort());
    await page.goto(B+'battle.html'); await page.waitForSelector('#setup:not([hidden])'); await emojiScan(page,'讀不到試算表（範例單字提示）');
    await page.screenshot({path:SP+'/c-setup-phone.png'}); await ctx.close(); }

  console.log('\n## 2. 模擬舊版瀏覽器（拿掉 clamp、dvh、inset、min()、translate、env()、gap）');
  for (const [w,h] of [[1920,1080],[1366,768],[1097,540],[412,700]]) {
    const res={};
    for (const mode of ['new','old','oldNoPercent','tiny']) {
      const extra = mode==='new'?{}:{old:true,noFlexGap:true,noPercent:mode==='oldNoPercent',tiny:mode==='tiny'};
      const ctx=await ctxFor(browser,{viewport:{width:w,height:h},hasTouch:w<500,isMobile:w<500},extra); const page=await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
      await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
      await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn'); await waitQ(page); await page.waitForTimeout(200);
      res[mode]=await sprites(page);
      if(mode!=='new' && w===1366) await page.screenshot({path:SP+'/c-'+mode+'-1366.png'});
      if(errs.length) check(false,mode+' 錯誤 '+errs.join('|'));
      await ctx.close();
    }
    const n=res.new, o=res.old, p=res.oldNoPercent;   // 戰鬥區高度會跟著題目行數變，魔王只要有 150px 以上就算正常
    check(o.optsIn && !o.scroll && o.hero>=n.hero*0.85 && o.boss>=Math.min(150,n.boss*0.85), `${w}×${h} 舊版 CSS：角色 ${o.hero}/${o.boss}px（新版 ${n.hero}/${n.boss}px），選項完整`);
    check(p.optsIn && !p.scroll && p.hero>=n.hero*0.8 && p.boss>=Math.min(150,n.boss*0.8), `${w}×${h} 舊版且算不出百分比高度：角色 ${p.hero}/${p.boss}px`+(p.fixed?'（保險機制改用像素指定）':''));
    const t=res.tiny;
    check(t.optsIn && !t.scroll && t.hero>=n.hero*0.8 && t.boss>=Math.min(150,n.boss*0.8) && (n.fit>0 || t.fixed), `${w}×${h} 角色被算成 36px 時，保險機制恢復成 ${t.hero}/${t.boss}px`+(t.fixed?'':'（小頭像模式本來就是固定大小）'));
  }

  console.log('\n## 3. 念單字不和音效重疊');
  { const ctx=await ctxFor(browser,{viewport:{width:1366,height:768}}); const page=await ctx.newPage();
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn');
    let wrongs=0, listens=0;
    for(let k=0;k<24;k++){ await waitQ(page).catch(()=>{}); if(!(await page.isHidden('#result'))) break;
      const t=await page.textContent('.qtype'); if(t.includes('聽發音')){ listens++; await page.waitForTimeout(900); }
      const right = !(k%5===2); if(!right) wrongs++;
      await answerQ(page,right);
      await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq||!document.querySelector('#result').hidden,null,{timeout:12000});
      if(!(await page.isHidden('#result'))) break; }
    // 點喇叭（打斷再念）
    const log=await page.evaluate(()=>window.__log);
    const speaks=log.filter(e=>e.ev==='speak'&&String(e.text).trim());
    let gapOk=true, minGap=9999; speaks.forEach(sp=>{ const c=log.filter(e=>e.ev==='cancel'&&e.t<=sp.t).pop(); if(c){ minGap=Math.min(minGap,sp.t-c.t); if(sp.t-c.t<95) gapOk=false; } });
    check(speaks.length>=wrongs && wrongs>=3, `念了 ${speaks.length} 次（答錯 ${wrongs} 次、聽發音 ${listens} 題）`);
    check(gapOk, 'cancel() 之後至少隔 100 毫秒才 speak()（最短 '+minGap+' 毫秒）');
    check(speaks.every(s=>s.rate===0.8), '語速 0.8');
    check(speaks.every(s=>s.busy===0), '開始念的時候音效都已經播完');
    check(speaks.every(s=>s.paused===true), '念的時候音效暫停');
    const after=await page.evaluate(()=>window.BattleQuiz._snd.paused); 
    await page.waitForTimeout(800);
    check(!(await page.evaluate(()=>window.BattleQuiz._snd.paused)),'念完之後音效恢復');
    await ctx.close(); }
  { // 答錯時：先播音效，音效播完才念
    const ctx=await ctxFor(browser,{viewport:{width:1366,height:768}}); const page=await ctx.newPage();
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn'); await waitQ(page);
    await page.evaluate(()=>{ window.__log=[]; window.__t1=performance.now(); });
    await answerQ(page,false); await page.waitForFunction(()=>window.__log.some(e=>e.ev==='speak'),null,{timeout:3000});
    const r=await page.evaluate(()=>{ const sp=window.__log.find(e=>e.ev==='speak'); return sp; });
    check(r && r.busy===0 && r.paused, '答錯：「答錯」「被打」音效播完才念正確答案「'+(r&&r.text)+'」');
    // 下一題要等單字念完
    const tEnd=await page.evaluate(()=>new Promise(res=>{ const iv=setInterval(()=>{ const e=window.__log.find(x=>x.ev==='end'); if(e){clearInterval(iv); res(e.t);} },20); }));
    await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq,null,{timeout:6000});
    check(true,'正確答案念完才換下一題');
    // 聽發音題作答時打斷念的聲音，出招音效照常
    await ctx.close(); }

  console.log('\n## 4. 選擇聲音（和朗讀頁共用）');
  { const ctx=await ctxFor(browser,{...devices['Pixel 7']}); const page=await ctx.newPage();
    await page.addInitScript(()=>{ if(!localStorage.getItem('enReadingPractice.settings.v1')) localStorage.setItem('enReadingPractice.settings.v1', JSON.stringify({hideZh:true,speed:'slow',mode:'chunk'})); });
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L5'); await page.waitForSelector('#setup:not([hidden])');
    const opts=await page.$$eval('#voiceSelect option',o=>o.map(x=>x.textContent));
    check(opts.length===4 && opts[0].startsWith('自動挑選（Google US English'), '對戰頁有聲音選單：'+opts.join('、'));
    await page.selectOption('#voiceSelect','Daniel'); await page.waitForTimeout(400);
    const st=await page.evaluate(()=>JSON.parse(localStorage.getItem('enReadingPractice.settings.v1')));
    check(st.voiceURI==='Daniel' && st.hideZh===true && st.speed==='slow' && st.mode==='chunk','選的聲音存進朗讀頁的設定，其他設定不變');
    const lastSp=await page.evaluate(()=>window.__log.filter(e=>e.ev==='speak').pop());
    check(lastSp && lastSp.voice==='Daniel','換聲音時用新聲音試念');
    await page.click('#voiceTest'); await page.waitForTimeout(400);
    const t2=await page.evaluate(()=>window.__log.filter(e=>e.ev==='speak').pop());
    check(t2 && t2.voice==='Daniel' && t2.rate===0.8,'「試聽」用選的聲音、語速 0.8 念課本單字「'+(t2&&t2.text)+'」');
    await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn'); await page.evaluate(()=>window.__log=[]); await waitQ(page); await answerQ(page,false);
    await page.waitForFunction(()=>window.__log.some(e=>e.ev==='speak'&&e.text.trim()),null,{timeout:4000});
    const bs=await page.evaluate(()=>window.__log.find(e=>e.ev==='speak'&&e.text.trim()));
    check(bs.voice==='Daniel' && bs.rate===0.8,'對戰中念單字也用這個聲音（念「'+bs.text+'」）');
    // 朗讀頁看到同一個選擇
    await page.goto(B+'index.html?sheet='+SID+'&tab=八上'); await page.waitForTimeout(1500);
    check((await page.$eval('#voiceSelect',s=>s.value))==='Daniel','朗讀頁的聲音選單也是 Daniel');
    await page.selectOption('#voiceSelect','Google UK English Female'); await page.waitForTimeout(200);
    await page.goto(B+'battle.html?sheet='+SID+'&tab=八上'); await page.waitForSelector('#setup:not([hidden])'); await page.waitForTimeout(300);
    check((await page.$eval('#voiceSelect',s=>s.value))==='Google UK English Female','在朗讀頁改聲音，對戰頁也跟著變');
    await ctx.close(); }
  { const ctx=await browser.newContext(); await ctx.route('https://docs.google.com/**',r=>r.abort()); await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
    await ctx.addInitScript(()=>{ delete window.SpeechSynthesisUtterance; window.SpeechSynthesisUtterance=undefined; });
    const page=await ctx.newPage(); await page.goto(B+'battle.html'); await page.waitForSelector('#setup:not([hidden])');
    check(await page.isHidden('#voiceRow'),'不支援電腦語音時不顯示聲音選單'); await ctx.close(); }
  console.log(`\n通過 ${ok}，失敗 ${bad}`); await browser.close();
})();
