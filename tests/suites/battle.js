const { chromium, devices } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/';
const SID='TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv=rows=>rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
const W8=[['L5','1','trip','n.','旅行','V',''],['L5','2','vacation','n.','假期','V',''],['L5','3','group','n.','團體','',''],['L5','4','decide','v.','決定','V',''],['L5','5','cost','v.','花費','V',''],['L5','6','market','n.','市場','',''],['L5','7','railway','n.','鐵路','',''],['L5','8','vendor','n.','小販','V',''],['L5','9','cash','n.','現金','',''],['L5','10','wonderful','adj.','極好的','',''],['L5','11','check out','phr.','查看','V',''],['L5','12','firefly','n.','螢火蟲','',''],
 ['L6','1','convenient','adj.','方便的','V',''],['L6','2','corner','n.','轉角','',''],['L6','3','straight','adv.','直直地','V',''],['L6','4','block','n.','街區','',''],['L6','5','mistake','n.','錯誤','V',''],['L6','6','visitor','n.','訪客','','']];
const W7=[['L5','1','watch','n.','手錶','V',''],['L5','2','meeting','n.','會議','V',''],['L5','3','evening','n.','傍晚','',''],['L6','1','gym','n.','體育館','V',''],['L6','2','shelf','n.','架子','','']];
const HEAD=['課次','編號','單字','詞性','中文','必背','備註'];
const SENT=toCsv([['課次','編號','分類','英文句子','中文翻譯','小提醒'],['L5','1','reading','I spent a few hours on the Internet.','我花了幾小時上網。','']]);
const TABS={'111':SENT,'222':toCsv([HEAD,...W8]),'333':toCsv([HEAD,...W7])};
const htmlview=`<html><head><title>王老師的句子 - Google 雲端硬碟</title></head><body><script>items.push({name: "八上", pageUrl: "x", gid: "111"});items.push({name: "八上單字", pageUrl: "x", gid: "222"});items.push({name: "七上單字", pageUrl: "x", gid: "333"});</script></body></html>`;
const ALLW=[...W8,...W7]; const byEn={}, byZh={}; ALLW.forEach(r=>{byEn[r[2]]=r[4]; byZh[r[4]]=r[2];});
let ok=0,bad=0; function check(c,m){ if(c){ok++;console.log('  ✔',m);} else {bad++;console.log('  ✘',m);} }
async function mkCtx(browser, opts={}){
  const ctx=await browser.newContext(opts.dev||{...devices['Pixel 7']});
  await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
  await ctx.route('https://docs.google.com/**', route=>{ if(opts.fail) return route.abort();
    const u=route.request().url(); const h={'access-control-allow-origin':'*'};
    if(u.includes('/htmlview')) return route.fulfill({status:200,contentType:'text/html',headers:h,body:htmlview});
    const gid=(u.match(/gid=(\d+)/)||[])[1]; return route.fulfill({status:200,contentType:'text/csv',headers:h,body:TABS[gid]||SENT}); });
  await ctx.addInitScript(()=>{ window.__spoken=[]; const ss=window.speechSynthesis; ss.speak=u=>{ window.__spoken.push(u.text); setTimeout(()=>u.onend&&u.onend(),50); }; ss.cancel=()=>{};
    window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){} stop(){} abort(){}}; });
  return ctx;
}
// 依畫面算出正確答案
async function solve(page){
  return page.evaluate(([byEn,byZh])=>{
    const qt=document.querySelector('.qtype').textContent; const opts=[...document.querySelectorAll('.opt')].map(b=>b.textContent);
    const word=(document.querySelector('.prompt .word')||{}).textContent||''; let ans, type;
    if(qt.includes('缺少的字母')){ type='spell'; const zh=document.querySelector('.prompt .hint').childNodes[0].textContent.trim(); const en=byZh[zh];
      const shown=word; const i=shown.indexOf('?'); ans=en[i].toLowerCase(); }
    else if(qt.includes('哪一個')){ type='zh2en'; ans=byZh[word]; }
    else if(qt.includes('聽發音')){ type='listen'; ans=byEn[window.BattleQuiz._q().w.en]; }
    else { type='en2zh'; ans=byEn[word]; }
    return {type, idx:opts.indexOf(ans), wrongIdx:opts.findIndex(o=>o!==ans), opts};
  },[byEn,byZh]);
}
async function waitQ(page){ await page.waitForFunction(()=>{const o=document.querySelectorAll('.opt'); return o.length && ![...o].some(b=>b.disabled||b.classList.contains('right')) && document.querySelector('#battle:not([hidden])');},null,{timeout:8000}); }
(async()=>{
  const browser=await chromium.launch();
  const ctx=await mkCtx(browser); const page=await ctx.newPage();
  const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  console.log('\n## 選課畫面');
  await page.goto(B+'battle.html?sheet='+SID); await page.waitForSelector('#setup:not([hidden])');
  const books=await page.$$eval('#bookPick .book',e=>e.map(x=>x.textContent+(x.getAttribute('aria-pressed')==='true'?'*':'')));
  check(books.join()==='七上*,八上','冊別：'+books.join());
  await page.click('#bookPick .book[data-book="八上"]');
  check((await page.$$eval('.chip-l',e=>e.map(x=>x.textContent))).join()==='全部,第 5 課,第 6 課','課次可選：全部、第 5 課、第 6 課');
  check((await page.textContent('#wordCount')).includes('18'),'全部 18 個單字');
  await page.click('.chip-l[data-lesson="L6"]'); check((await page.textContent('#wordCount')).includes('6 個'),'只選 L6 → 6 個');
  const b6=await page.textContent('#bossPreview .boss-preview b, #bossPreview b');
  await page.click('.chip-l[data-lesson="L5"]'); check((await page.textContent('#wordCount')).includes('18'),'複選 L5+L6 → 18 個');
  check((await page.textContent('#bossPreview b')).includes('大魔王'),'複選 → 大魔王');
  await page.click('.chip-l[data-lesson="L6"]'); const b5=await page.textContent('#bossPreview b');
  check(b5!==b6,'每一課的魔王不同：L5「'+b5+'」、L6「'+b6+'」');
  await page.check('#mustOnly'); check((await page.textContent('#wordCount')).includes('6 個'),'L5 只練必背 → 6 個');
  await page.uncheck('#mustOnly');
  check((await page.$$('.hero-card:not(.locked)')).length===4 && (await page.$$('.hero-card.locked[disabled]')).length===1,'4 個角色可選（第 5 個要收集徽章）');
  await page.click('.hero-card[data-hero="ninja"]');
  await page.screenshot({path:process.env.OUT+'/b-setup.png'});

  console.log('\n## 對戰：全部答對');
  await page.click('#startBtn'); await waitQ(page);
  check(await page.isVisible('#timerBar'),'有倒數計時條');
  const t0=await page.$eval('#timerFill',e=>parseFloat(e.style.width)); await page.waitForTimeout(600); const t1=await page.$eval('#timerFill',e=>parseFloat(e.style.width));
  check(t1<t0,'計時條會縮短 '+t0.toFixed(0)+'→'+t1.toFixed(0));
  const types=[]; const known={}; let spellCold=false, combo=0, n=0, sawBig=false, sawCombo=false, wrongDone=false;
  const hpBefore=await page.textContent('#heroHpNum');
  while(n<40){
    if(!(await page.isVisible('#battle'))) break;
    await waitQ(page).catch(()=>{}); if(!(await page.isVisible('#battle'))||await page.$('.sprite.defeated')) break;
    const s=await solve(page); types.push(s.type); const wd=await page.evaluate(()=>BattleQuiz._q().w.en); if(s.type==='spell'&&!known[wd]) spellCold=true;
    if(s.idx<0){ console.log('   找不到答案',s); break; }
    if(n===6 && !wrongDone){ // 故意答錯一次
      wrongDone=true; const sp=(await page.evaluate(()=>window.__spoken.length));
      await page.click(`.opt >> nth=${s.wrongIdx}`); await page.waitForSelector('#reveal:not([hidden])');
      check((await page.textContent('#reveal')).includes('正確答案'),'答錯顯示正確答案：'+(await page.textContent('#reveal')).replace(/\s+/g,' '));
      check(await page.waitForFunction(n=>window.__spoken.length>n,sp,{timeout:3000}).then(()=>true,()=>false),'答錯念出發音');
      await page.waitForTimeout(500); check((await page.textContent('#heroHpNum'))!==hpBefore,'答錯 → 學生扣血 '+hpBefore+' → '+await page.textContent('#heroHpNum'));
      check(!(await page.textContent('#combo')),'答錯 → 連擊歸零');
      combo=0; await page.waitForTimeout(1300); n++; continue;
    }
    await page.click(`.opt >> nth=${s.idx}`); combo++; known[wd]=1;
    await page.waitForTimeout(380);
    if(await page.$('.pop.big')) sawBig=true;
    if(((await page.textContent('#combo'))||'').includes('連擊')) sawCombo=true;
    await page.waitForTimeout(450); n++;
  }
  await page.waitForSelector('#result:not([hidden])',{timeout:5000});
  console.log('   題型順序：',types.join(','));
  check(types.slice(0,2).every(t=>t==='en2zh'),'前兩題是最簡單的「看英文選中文」');
  check(new Set(types).size>=2,'題型混著出：'+[...new Set(types)].join(','));
  check(!spellCold,'拼字題只出「這一場已經答對過」的字（由簡單到難）');
  const lwN=(await page.$$('.lw')).length; check(lwN>=3&&lwN<=7,'一場只練一小批字，結果列出練過的 '+lwN+' 個');
  check((await page.textContent('.cover')).includes('共 12 個單字'),'結果顯示這一課練過幾個：'+(await page.textContent('.cover')).trim());
  check(sawCombo && sawBig,'有連擊字樣和放大的傷害數字');
  console.log('   答題數',n);
  const res=await page.textContent('#result');
  check(res.includes('勝利') && res.includes('最高連擊') && res.includes('用時'),'結算：勝利、答對、最高連擊、用時');
  check((await page.$$('.say-word')).length===1,'要再練的單字 1 個');
  const sp2=await page.evaluate(()=>window.__spoken.length); await page.click('.say-word'); check(await page.waitForFunction(n=>window.__spoken.length>n,sp2,{timeout:3000}).then(()=>true,()=>false),'點要再練的單字會念');
  check(res.includes('新紀錄'),'第一次打贏 → 新紀錄');
  const st=JSON.parse(await page.evaluate(()=>localStorage.getItem('enReadingPractice.battle.v1')));
  console.log('   紀錄：',JSON.stringify(st));
  check(Object.keys(st.best)[0]===SID+'|八上|L5','紀錄 key 含試算表、冊別、課次');
  await page.screenshot({path:process.env.OUT+'/b-result.png', fullPage:true});

  console.log('\n## 只練錯的字');
  await page.click('#retryWrong'); await waitQ(page);
  const nums=await page.textContent('#bossHpNum'); check(nums.startsWith('50'),'複習模式魔王血量較少：'+nums);
  for(let k=0;k<12;k++){ if(await page.isVisible('#result')) break; await waitQ(page).catch(()=>{}); if(await page.isVisible('#result')||await page.$('.sprite.defeated')) break; const s=await solve(page); await page.click(`.opt >> nth=${s.idx}`); await page.waitForTimeout(850); }
  await page.waitForSelector('#result:not([hidden])',{timeout:5000});
  check((await page.textContent('#result')).includes('不記錄'),'複習模式不記錄最快紀錄');
  await page.click('#toSetup'); check((await page.textContent('#bestInfo')).includes('你的最快紀錄'),'選課畫面顯示「你的最快紀錄」');

  console.log('\n## 時間到、全部答錯會輸');
  await page.click('#startBtn'); await waitQ(page);
  await page.waitForSelector('#reveal:not([hidden])',{timeout:13000});
  check((await page.textContent('#reveal')).includes('時間到'),'時間到 → 顯示正確答案');
  let losses=0; for(let k=0;k<30;k++){ if(await page.isVisible("#result")) break; await waitQ(page).catch(()=>{}); if(await page.isVisible('#result')) break; const s=await solve(page); await page.click(`.opt >> nth=${s.wrongIdx}`).catch(()=>{}); losses++; await page.waitForTimeout(1600); }
  await page.waitForSelector('#result:not([hidden])',{timeout:6000});
  check((await page.textContent('#result')).includes('再接再厲'),'學生血量歸零 → 再接再厲（答錯 '+(losses+1)+' 次才輸）');

  console.log('\n## 輕鬆模式、音效開關、記住設定');
  await page.click('#toSetup'); await page.click('.diff-btn[data-diff="easy"]'); await page.click('#soundBtn');
  await page.reload(); await page.waitForSelector('#setup:not([hidden])');
  check((await page.getAttribute('.diff-btn[data-diff="easy"]', 'aria-pressed')) === 'true' && (await page.textContent('#soundBtn')).includes('關') && (await page.getAttribute('.hero-card[data-hero="ninja"]','aria-pressed'))==='true' && (await page.getAttribute('#bookPick .book[data-book="八上"]','aria-pressed'))==='true','重新整理後記住：輕鬆模式、音效關、角色、冊別');
  await page.click('#startBtn'); await waitQ(page);
  check(!(await page.isVisible('#timerBar')),'輕鬆模式沒有計時條'); await page.waitForTimeout(11500);
  check(!(await page.isVisible('#reveal')),'輕鬆模式等 11 秒也不會時間到');
  await page.screenshot({path:process.env.OUT+'/b-battle.png'});
  await page.click('#quitBtn'); check(await page.isVisible('#battle'),'按一次離開不會馬上離開'); await page.click('#quitBtn'); check(await page.isVisible('#setup'),'再按一次回選課');

  console.log('\n## 讀不到試算表 → 範例單字');
  const ctx2=await mkCtx(browser,{fail:true}); const p2=await ctx2.newPage(); p2.on('pageerror',e=>errs.push(e.message));
  await p2.goto(B+'battle.html'); await p2.waitForSelector('#setup:not([hidden])');
  check((await p2.textContent('#battleNotice')).includes('範例單字') && (await p2.textContent('#wordCount')).includes('10 個'),'顯示提示，10 個範例單字可試玩');
  await p2.click('#startBtn'); await p2.waitForSelector('.opt'); check(true,'範例可以開始對戰');

  console.log('\n## 投影（1920×1080）');
  const ctx3=await mkCtx(browser,{dev:{viewport:{width:1920,height:1080}}}); const p3=await ctx3.newPage();
  await p3.goto(B+'battle.html?sheet='+SID+'&tab=八上&lesson=L6'); await p3.waitForSelector('#setup:not([hidden])');
  check((await p3.getAttribute('.chip-l[data-lesson="L6"]','aria-pressed'))==='true','網址 tab=八上&lesson=L6 會預先選好');
  await p3.screenshot({path:process.env.OUT+'/b-proj-setup.png'});
  await p3.click('#startBtn'); await p3.waitForSelector('.opt'); await p3.waitForTimeout(1000);
  const s3=await solve(p3); await p3.click(`.opt >> nth=${s3.idx}`); await p3.waitForTimeout(350);
  await p3.screenshot({path:process.env.OUT+'/b-proj-battle.png'});
  const ov=await p3.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5); check(ov,'投影時對戰畫面一頁放得下');

  console.log('\n## 朗讀頁面入口');
  await page.goto(B+'?sheet='+SID+'&tab=八上'); await page.waitForSelector('.card');
  const href=await page.getAttribute('#battleLink','href'); check(href==='battle.html?sheet='+SID+'&tab=%E5%85%AB%E4%B8%8A&lesson=L5&from=home','入口網址（從首頁出發，帶 from=home）：'+decodeURIComponent(href));
  console.log('\nERRORS',errs); console.log(`\n通過 ${ok}，失敗 ${bad}`); await browser.close();
})();
