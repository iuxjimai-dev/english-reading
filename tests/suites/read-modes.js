const { chromium, devices } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/';
const SID='TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const csv=[
 ['課次','編號','分類','英文句子','中文翻譯','小提醒','分段'],
 ['L1','1','reading','I spent a few hours checking out different tours on the Internet.','我花了幾個小時在網路上看不同的旅遊行程。','check out 查看','I spent a few hours / checking out different tours / on the Internet.'],
 ['L1','2','dialogue','I like apples.','我喜歡蘋果。','',''],
 ['L1','3','reading','Finally, in the evening, we will spend around an hour watching the fireflies.','最後，晚上我們會花大約一小時看螢火蟲。','','Finally / in the evening'],
 ['L2','1','reading','Tom is my friend.','湯姆是我的朋友。','',''],
].map(r=>r.map(c=>'"'+c.replace(/"/g,'""')+'"').join(',')).join('\n');
const htmlview=`<html><head><title>王老師的句子 - Google 雲端硬碟</title></head><body><script>items.push({name: "七上", pageUrl: "x", gid: "111"});</script></body></html>`;
let ok=0, bad=0;
function check(c,msg){ if(c){ok++;console.log('  ✔',msg);} else {bad++;console.log('  ✘',msg);} }
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.route('https://docs.google.com/**', route=>{
    const u=route.request().url();
    if(u.includes('/htmlview')) return route.fulfill({status:200,contentType:'text/html',headers:{'access-control-allow-origin':'*'},body:htmlview});
    if(u.includes('gviz')) return route.fulfill({status:200,contentType:'text/csv',headers:{'access-control-allow-origin':'*'},body:csv});
    route.abort();
  });
  await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
  await ctx.addInitScript(()=>{
    window.__say=[]; window.__spoken=[]; window.__srStarts=0;
    class FakeSR { constructor(){ this.onresult=null; this.onend=null; this.onerror=null; }
      start(){ window.__srStarts++; const t=window.__say.shift(); setTimeout(()=>{
        if(t){ const alt=[{transcript:t}]; alt.isFinal=true; const res=[alt]; res[0]=alt; const e={results:[Object.assign([{transcript:t}],{isFinal:true})]}; this.onresult&&this.onresult(e); }
        else this.onerror&&this.onerror({error:'no-speech'});
        setTimeout(()=>this.onend&&this.onend(),20);
      },40); }
      stop(){} abort(){ } }
    window.SpeechRecognition=FakeSR; window.webkitSpeechRecognition=FakeSR;
    const ss=window.speechSynthesis;
    ss.speak=function(u){ window.__spoken.push(u.text); setTimeout(()=>{u.onend&&u.onend();},120); };
    ss.cancel=function(){};
    if(!localStorage.getItem('seeded')){
      localStorage.setItem('seeded','1');
      localStorage.setItem('enReadingPractice.v2', JSON.stringify({best:{['TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456|七上|L1_2']:80}}));
    }
  });
  const page = await ctx.newPage();
  const errs=[]; page.on('pageerror', e=>errs.push(e.message)); page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
  const say=t=>page.evaluate(t=>window.__say.push(t),t);
  const txt=s=>page.$eval(s,e=>e.innerText).catch(()=>null);
  const go=async()=>{ await page.goto(B+'?sheet='+SID+'&tab=七上&lesson=L1'); await page.waitForSelector('.card'); };

  console.log('\n## 朗讀（原本的模式）');
  await go();
  check(await page.$eval('.mode[data-mode="read"]',e=>e.getAttribute('aria-pressed'))==='true','預設是朗讀模式');
  check((await page.$$('.card .btn-rec')).length===3,'3 張朗讀卡片，含錄音按鈕');
  check((await txt('#progressText'))==='已通過 1 / 3','原有進度保留：已通過 1 / 3 → '+await txt('#progressText'));
  await say('I spent a few hours checking out different tours on the Internet');
  await page.click('.card >> nth=0 >> .btn-speak'); await page.waitForSelector('.card >> nth=0 >> .score');
  check((await txt('.card >> nth=0 >> .pct'))==='100%','朗讀第 1 句 100%');
  check((await txt('#progressText'))==='已通過 2 / 3','朗讀進度 2 / 3');
  await page.screenshot({path:process.env.OUT+'/m-read.png'});

  console.log('\n## 分段跟讀');
  await page.click('.mode[data-mode="chunk"]');
  check((await txt('#progressText'))==='⭐ 已完成 0 / 3','分段跟讀進度 0 / 3 → '+await txt('#progressText'));
  const segs=await page.$$eval('.card >> nth=0 >> .chunk',e=>e.map(x=>x.textContent));
  check(JSON.stringify(segs)===JSON.stringify(['I spent a few hours','checking out different tours','on the Internet.']),'第 1 句照「分段」欄切：'+segs.join(' / '));
  const segs3=await page.$$eval('.card >> nth=2 >> .chunk',e=>e.map(x=>x.textContent));
  check(segs3.join(' ')==='Finally, in the evening, we will spend around an hour watching the fireflies.' && segs3.length>1,'第 3 句分段欄不對 → 自動切：'+segs3.join(' / '));
  const segs2=await page.$$eval('.card >> nth=1 >> .chunk',e=>e.map(x=>x.textContent));
  check(segs2.length===1,'短句只有一段：'+segs2.join(' / '));
  const c1='.card >> nth=0';
  check(await page.$eval(c1+' >> .chunks',e=>e.classList.contains('focus')) && await page.$eval(c1+' >> .chunk >> nth=0',e=>e.classList.contains('now')),'一開始只亮第 1 段');
  const op=await page.$$eval('.card >> nth=0 >> .chunk',e=>e.map(x=>getComputedStyle(x).opacity));
  check(op[0]==='1' && +op[1]<0.5,'其他段落變淡 '+op.join(','));
  await page.click(c1+' >> .btn-listen'); await page.waitForTimeout(60);
  check(await page.evaluate(()=>window.__spoken.slice(-1)[0])==='I spent a few hours','「聽一次」只念第 1 段');
  await page.waitForTimeout(200);
  await say('hello there');
  await page.click(c1+' >> .btn-speak'); await page.waitForSelector(c1+' >> .fb:not([hidden])');
  check((await txt(c1+' >> .fb'))==='🙂 再試一次','念錯只顯示「再試一次」');
  check(!(await page.$(c1+' >> .score')) && !(await page.$(c1+' >> .pct')),'沒有分數');
  const fbColor=await page.$eval(c1+' >> .fb',e=>getComputedStyle(e).color); check(fbColor!=='rgb(208, 52, 44)','回饋不是紅字 '+fbColor);
  await page.screenshot({path:process.env.OUT+'/m-chunk-retry.png'});
  await say('I spent a few hours');
  await page.click(c1+' >> .btn-speak'); await page.waitForTimeout(150);
  check(/很好|好棒|不錯/.test(await txt(c1+' >> .fb')),'第 1 段通過：'+await txt(c1+' >> .fb'));
  await page.waitForTimeout(1000);
  check(await page.$eval(c1+' >> .chunk >> nth=1',e=>e.classList.contains('now')),'自動進到第 2 段');
  await say('checking out different tours'); await page.click(c1+' >> .btn-speak'); await page.waitForTimeout(1200);
  await say('on the internet'); await page.click(c1+' >> .btn-speak'); await page.waitForTimeout(1200);
  check(/整句/.test(await txt(c1+' >> .step-label')),'全部段落過了 → 念整句：'+await txt(c1+' >> .step-label'));
  check(await page.evaluate(()=>!JSON.parse(localStorage.getItem('enReadingPractice.stars.v1')||'{}').chunk||!Object.keys(JSON.parse(localStorage.getItem('enReadingPractice.stars.v1')).chunk).length),'整句還沒念 → 還沒有星星');
  // 聽示範標出正在念的段落
  const seen=[]; await page.click(c1+' >> .btn-demo');
  for(let i=0;i<20;i++){ const k=await page.$$eval('.card >> nth=0 >> .chunk',e=>e.findIndex(x=>x.classList.contains('playing'))); if(k>=0&&!seen.includes(k)) seen.push(k); await page.waitForTimeout(30); }
  check(seen.join()==='0,1,2','聽整句示範時依序標出 '+seen.join());
  await page.waitForTimeout(300);
  check(!(await page.$('.card >> nth=0 >> .chunk.playing')),'念完取消標示');
  await say('I spent a few hours checking out different tours on the Internet');
  await page.click(c1+' >> .btn-speak'); await page.waitForTimeout(200);
  check(/星/.test(await txt(c1+' >> .fb')) && (await txt(c1+' >> .badge')).includes('⭐'),'整句通過 → 點亮星星');
  check((await txt('#progressText'))==='⭐ 已完成 1 / 3','分段跟讀進度 1 / 3');
  await page.screenshot({path:process.env.OUT+'/m-chunk-done.png'});
  // 第 2 句：一段 → 整句
  const c2='.card >> nth=1';
  await say('I like apples'); await page.click(c2+' >> .btn-speak'); await page.waitForTimeout(1200);
  await say('I like apples'); await page.click(c2+' >> .btn-speak'); await page.waitForTimeout(200);
  check((await txt(c2+' >> .badge')).includes('⭐'),'短句：一段＋整句完成');
  // 沒聲音
  await page.click('.card >> nth=2 >> .btn-speak'); await page.waitForTimeout(200);
  check(/再試一次/.test(await txt('.card >> nth=2 >> .fb')),'沒聽到聲音：'+await txt('.card >> nth=2 >> .fb'));

  console.log('\n## 重新整理：記住模式、進度分開');
  await go();
  check(await page.$eval('.mode[data-mode="chunk"]',e=>e.getAttribute('aria-pressed'))==='true','記住上次的模式（分段跟讀）');
  check((await txt('#progressText'))==='⭐ 已完成 2 / 3','分段跟讀星星保留 2 / 3');
  await page.click('.mode[data-mode="read"]');
  check((await txt('#progressText'))==='已通過 2 / 3','切回朗讀：進度仍是 2 / 3');
  check((await page.$$('.card .btn-rec')).length===3 && (await txt('.card >> nth=0 >> .badge')).includes('100'),'朗讀卡片正常、最佳 100%');

  console.log('\n## 句子重組');
  await page.click('.mode[data-mode="puzzle"]');
  check((await txt('#progressText'))==='⭐ 已完成 0 / 3','重組進度獨立 0 / 3');
  const p2='.card >> nth=1';
  const pool=await page.$$eval(p2+' >> .pool .piece',e=>e.map(x=>x.textContent));
  check(pool.length===3 && pool.join(' ')!=='I like apples.','短句以單字為單位、打亂：'+pool.join(' | '));
  check(!(await page.isVisible(p2+' >> .zh-reveal')),'還沒排好不顯示中文');
  const wrong=pool.find(w=>w!=='I');
  await page.click(p2+` >> .pool .piece:text-is("${wrong}")`);
  check(await page.$eval(p2+` >> .pool .piece:text-is("${wrong}")`,e=>e.classList.contains('shake')),'點錯 → 字卡抖一下');
  check((await txt(p2+' >> .fb'))==='🙂 再試一次','點錯顯示「再試一次」');
  await page.click(p2+' >> .pool .piece:text-is("I")');
  check((await page.$$eval(p2+' >> .answer .piece',e=>e.map(x=>x.textContent))).join()==='I','I 放到答案列');
  await page.click(p2+' >> .answer .piece:text-is("I")');
  check((await page.$$(p2+' >> .answer .piece')).length===0,'點答案列字卡 → 退回');
  const before=await page.evaluate(()=>window.__spoken.length);
  for(const w of ['I','like','apples.']) await page.click(p2+` >> .pool .piece:text-is("${w}")`);
  await page.waitForTimeout(100);
  check(await page.isVisible(p2+' >> .zh-reveal') && (await txt(p2+' >> .zh-reveal'))==='我喜歡蘋果。','排對 → 顯示中文');
  check(await page.evaluate(b=>window.__spoken.slice(b).includes('I like apples.'),before),'排對 → 自動播放整句');
  check((await txt(p2+' >> .badge')).includes('⭐') && (await txt('#progressText'))==='⭐ 已完成 1 / 3','排對 → 星星、進度 1 / 3');
  const p1='.card >> nth=0';
  const pool1=await page.$$eval(p1+' >> .pool .piece',e=>e.map(x=>x.textContent));
  check(pool1.length===3 && pool1.includes('checking out different tours'),'長句以段落為單位：'+pool1.join(' | '));
  await page.screenshot({path:process.env.OUT+'/m-puzzle.png'});
  const b2=await page.evaluate(()=>window.__spoken.length);
  await page.click(p1+' >> .btn-hint'); await page.waitForTimeout(50);
  check(await page.evaluate(b=>window.__spoken.slice(b).join(' '),b2)==='I spent a few hours checking out different tours on the Internet.','提示 → 播放整句');
  const p3='.card >> nth=2';
  const pool3=await page.$$eval(p3+' >> .pool .piece',e=>e.map(x=>x.textContent));
  // 用正確順序完成
  const order3=await page.$$eval('.card >> nth=2 >> .chunk',e=>e.map(x=>x.textContent)).catch(()=>[]);
  console.log('   第 3 句字卡：', pool3.join(' | '));
  const st=await page.evaluate(()=>localStorage.getItem('enReadingPractice.stars.v1'));
  console.log('   stars:', st);
  check(st.includes('"puzzle":{"TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456|七上|L1_2":1}'),'星星 key 含試算表和冊別');
  check(JSON.parse(await page.evaluate(()=>localStorage.getItem('enReadingPractice.v2'))).best['TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456|七上|L1_1']===100,'朗讀 v2 進度沒變');
  // 課次分頁星星
  await page.click('.tab[data-lesson="L2"]'); await page.waitForTimeout(100);
  for(const w of ['Tom','is','my','friend.']) await page.click(`.card >> nth=0 >> .pool .piece:text-is("${w}")`);
  await page.waitForTimeout(100);
  check((await txt('.tab[data-lesson="L2"]')).includes('⭐'),'L2 全部完成 → 課次分頁有星星');
  await page.click('.mode[data-mode="read"]');
  check(!(await txt('.tab[data-lesson="L2"]')).includes('⭐'),'朗讀模式的 L2 沒有星星（分開計算）');

  console.log('\nERRORS', errs);
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  await browser.close();
})();
