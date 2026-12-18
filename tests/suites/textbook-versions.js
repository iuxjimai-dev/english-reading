// 課本版本（版本設定分頁）
const { chromium, devices } = require('playwright');
const fs=require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID='TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv=rows=>rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
const SH=['課次','編號','分類','英文句子','中文翻譯','小提醒'];
const S7=toCsv([SH,['L5','1','Dialogue','Wake up, Nick.','醒來，Nick。',''],['L5','2','Dialogue','Time for school.','該上學了。','']]);
const S8=toCsv([SH,['L5','1','Reading','I went to the market.','我去了市場。',''],['L6','1','Reading','Turn left here.','在這裡左轉。','']]);
const W7=fs.readFileSync(process.env.REALDATA+'/七上單字.csv','utf8'), W8=fs.readFileSync(process.env.REALDATA+'/八上單字.csv','utf8');
const V_OK=toCsv([['冊別','版本','備註'],['七上','康軒',''],['八上','康軒版','113 學年度'],['九上','','']]);
const V_BAD=toCsv([['冊','出版社'],['七上','康軒']]);
let ok=0,bad=0; function check(c,m){ if(c){ok++;console.log('  ✔',m);} else {bad++;console.log('  ✘',m);} }
function sheet(ver, opts={}){ // ver: 'ok' | 'bad' | null
  const tabs=[['七上','1',S7],['八上','2',S8],['八上單字','3',W8],['七上單字','4',W7]]; if(ver) tabs.push(['版本設定','5',ver==='ok'?V_OK:V_BAD]);
  if(opts.wordFirst) tabs.unshift(tabs.splice(2,1)[0]);
  if(opts.firstTab) tabs.unshift(['說明','9','"這份試算表的說明"\n"請看各分頁"']);
  const html=`<html><head><title>王老師的句子 - Google 雲端硬碟</title></head><body><script>${tabs.map(t=>`items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
  return async route=>{ const u=decodeURIComponent(route.request().url()); const h={'access-control-allow-origin':'*'};
    if(u.includes('/htmlview')) return opts.noHtmlview ? route.fulfill({status:500,headers:h,body:''}) : route.fulfill({status:200,contentType:'text/html',headers:h,body:html});
    const gid=(u.match(/gid=(\d+)/)||[])[1], nm=(u.match(/sheet=([^&]+)/)||[])[1];
    const t=tabs.find(x=>x[1]===gid||x[0]===nm) || tabs[0];   // gviz：找不到就回第一個分頁
    return route.fulfill({status:200,contentType:'text/csv',headers:h,body:t[2]}); };
}
async function open(browser, ver, url, opts={}){
  const ctx=await browser.newContext({...devices['Pixel 7']});
  await ctx.route('https://fonts.googleapis.com/**', r=>r.abort());
  await ctx.route('https://docs.google.com/**', sheet(ver, opts));
  if(opts.init) await ctx.addInitScript(opts.init);
  const page=await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  await page.goto(B+url); return {ctx,page,errs};
}
const books=page=>page.$$eval('.book',b=>b.map(x=>x.textContent.trim()));
(async()=>{
  const browser=await chromium.launch();
  console.log('\n## 朗讀頁：有版本設定');
  { const {ctx,page,errs}=await open(browser,'ok','index.html?sheet='+SID+'&tab=七上&lesson=L5',{init:()=>{ localStorage.setItem('enReadingPractice.v2',JSON.stringify({best:{'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456|七上|L5_1':88}})); }});
    await page.waitForSelector('#books .book'); await page.waitForTimeout(300);
    const b=await books(page); check(b.join()==='七上・康軒版,八上・康軒版','冊別按鈕：'+b.join('、')+'（「康軒版」不會變成「康軒版版」）');
    check(!b.some(x=>x.includes('版本設定')),'「版本設定」不會變成冊別按鈕');
    const title=await page.title(); check(title.includes('七上・康軒版') && title.includes('L5'),'頁面標題：'+title);
    check((await page.textContent('#where')).includes('七上・康軒版'),'畫面標題：'+(await page.textContent('#where')));
    const prog=await page.textContent('body'); check(/已通過\s*1\s*\/\s*2/.test(prog.replace(/\s+/g,' ')) || prog.includes('88'),'原本的進度（key 用「七上」）還在');
    await page.click('.book[data-book="八上"]'); await page.waitForTimeout(400);
    check(page.url().includes('tab=%E5%85%AB%E4%B8%8A') && !decodeURIComponent(page.url()).includes('康軒'),'網址的 tab 仍是「八上」：'+decodeURIComponent(page.url()).split('?')[1]);
    check((await page.title()).includes('八上・康軒版'),'切到八上後標題：'+await page.title());
    const st=await page.evaluate(()=>JSON.parse(localStorage.getItem('enReadingPractice.settings.v1')).lastTab);
    check(Object.values(st)[0]==='八上','記住的冊別仍是「八上」');
    await page.screenshot({path:SP+'/v-read.png'});
    check(errs.length===0,'沒有錯誤 '+errs.join('|')); await ctx.close(); }
  console.log('\n## 單字對戰：有版本設定');
  { const {ctx,page,errs}=await open(browser,'ok','battle.html?sheet='+SID+'&tab=八上&lesson=L5');
    await page.waitForSelector('#setup:not([hidden])');
    const b=await books(page); check(b.join()==='七上・康軒版,八上・康軒版','冊別按鈕：'+b.join('、'));
    check((await page.title()).includes('八上・康軒版'),'頁面標題：'+await page.title());
    check(await page.getAttribute('.book[data-book="八上"]','aria-pressed')==='true','網址 tab=八上 仍然選到八上');
    await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn'); await page.waitForSelector('.opt');
    check((await page.textContent('#where')).includes('八上・康軒版'),'對戰中標題：'+(await page.textContent('#where')));
    await page.screenshot({path:SP+'/v-battle.png'});
    // 打完看紀錄的 key
    for(let k=0;k<60;k++){ if(!(await page.isHidden('#result'))) break;
      await page.waitForFunction(()=>{const o=document.querySelectorAll('.opt'); return (o.length&&![...o].some(b=>b.disabled))||!document.querySelector('#result').hidden;},null,{timeout:10000});
      if(!(await page.isHidden('#result'))) break;
      const q=await page.evaluate(()=>window.BattleQuiz._q()); await page.evaluate(()=>window.__lq=window.BattleQuiz._q());
      await page.click('.opt >> nth='+q.options.indexOf(q.answer));
      await page.waitForFunction(()=>window.BattleQuiz._q()!==window.__lq||!document.querySelector('#result').hidden,null,{timeout:10000}); }
    const keys=Object.keys(JSON.parse(await page.evaluate(()=>localStorage.getItem('enReadingPractice.battle.v1'))).best);
    check(keys.length===1 && keys[0]===SID+'|八上|L5|輕鬆','對戰紀錄的 key 沒變：'+keys[0]);
    const bs=JSON.parse(await page.evaluate(()=>localStorage.getItem('enReadingPractice.battle.settings.v1')));
    check(Object.values(bs.lastBook)[0]==='八上','記住的冊別仍是「八上」');
    check(errs.length===0,'沒有錯誤 '+errs.join('|')); await ctx.close(); }
  console.log('\n## 其他老師的試算表：沒有版本設定分頁');
  for (const [ver,name] of [[null,'沒有分頁'],['bad','欄位名稱不對']]) {
    const r=await open(browser,ver,'index.html?sheet='+SID+'&tab=七上'); await r.page.waitForSelector('#books .book'); await r.page.waitForTimeout(300);
    const b=await books(r.page); check(b.join()==='七上,八上' && r.errs.length===0,`朗讀頁（${name}）：只顯示冊別 ${b.join('、')}，標題「${await r.page.title()}」`); await r.ctx.close();
    const s=await open(browser,ver,'battle.html?sheet='+SID); await s.page.waitForSelector('#setup:not([hidden])');
    const b2=await books(s.page); check(b2.join()==='七上,八上' && s.errs.length===0 && await s.page.isHidden('#battleNotice'),`單字對戰（${name}）：只顯示冊別 ${b2.join('、')}，沒有錯誤提示`); await s.ctx.close();
  }
  console.log('\n## 讀不到分頁清單（改用分頁名稱讀取）');
  { const r=await open(browser,'ok','index.html?sheet='+SID+'&tab=八上',{noHtmlview:true,firstTab:true}); await r.page.waitForSelector('#books .book'); await r.page.waitForTimeout(300);
    check((await books(r.page)).join()==='七上・康軒版,八上・康軒版','朗讀頁仍讀得到版本：'+(await books(r.page)).join('、')); await r.ctx.close();
    const s=await open(browser,'ok','battle.html?sheet='+SID,{noHtmlview:true,firstTab:true}); await s.page.waitForSelector('#setup:not([hidden])');
    check((await books(s.page)).join()==='七上・康軒版,八上・康軒版','單字對戰仍讀得到版本：'+(await books(s.page)).join('、')); await s.ctx.close();
    const n=await open(browser,null,'index.html?sheet='+SID,{noHtmlview:true,firstTab:true}); await n.page.waitForSelector('#books .book'); await n.page.waitForTimeout(300);
    check((await books(n.page)).join()==='七上,八上','沒有版本設定分頁時，不會把第一個分頁誤當成版本設定：'+(await books(n.page)).join('、')); await n.ctx.close(); 
    const f=await open(browser,'ok','index.html?sheet='+SID+'&tab=七上',{noHtmlview:true}); await f.page.waitForSelector('#books .book'); await f.page.waitForTimeout(300);
    check((await books(f.page)).join()==='七上・康軒版,八上・康軒版' && await f.page.isHidden('#tabNotice').catch(()=>true),'第一個分頁是「七上」時不會被丟掉：'+(await books(f.page)).join('、'));
    check((await f.page.textContent('body')).includes('Wake up'),'七上的句子讀得到'); await f.ctx.close();
    const g=await open(browser,'ok','battle.html?sheet='+SID,{noHtmlview:true,wordFirst:true}); await g.page.waitForSelector('#setup:not([hidden])');
    check((await books(g.page)).join()==='七上・康軒版,八上・康軒版','第一個分頁是「八上單字」時，單字對戰仍有八上：'+(await books(g.page)).join('、'));
    const gr=await open(browser,'ok','index.html?sheet='+SID,{noHtmlview:true,wordFirst:true}); await gr.page.waitForSelector('#books .book'); await gr.page.waitForTimeout(300);
    check((await books(gr.page)).join()==='七上・康軒版,八上・康軒版','第一個分頁是單字分頁時，朗讀頁的冊別正常：'+(await books(gr.page)).join('、')); await gr.ctx.close(); await g.ctx.close(); }
  console.log('\n## 老師專區');
  for (const ver of ['ok','bad',null]) {
    const r=await open(browser,ver,'teacher.html'); await r.page.fill('#sheetInput','https://docs.google.com/spreadsheets/d/'+SID+'/edit'); await r.page.click('#checkBtn');
    await r.page.waitForSelector('#checkResult .result-box, #checkResult .big',{timeout:15000}); await r.page.waitForTimeout(300);
    const res=(await r.page.textContent('#checkResult')).replace(/\s+/g,' ');
    if(ver==='ok'){
      check(res.includes('共 2 冊') && /七上\s*康軒版/.test(res) && /八上\s*康軒版/.test(res),'檢查結果表格有版本欄：'+res.slice(res.indexOf('冊別'),res.indexOf('冊別')+60));
      check(res.includes('填了「九上」')===false,'九上沒填版本，不提醒');
      const opts=await r.page.$$eval('#tabSelect option',o=>o.map(x=>x.textContent+'='+x.value)); check(opts.join()==='七上・康軒版=七上,八上・康軒版=八上','學生網址的冊別選單：'+opts.join('、'));
      check((await r.page.inputValue('#studentUrl')).includes('tab=%E4%B8%83%E4%B8%8A') || (await r.page.inputValue('#studentUrl')).includes('tab=七上'),'學生網址的 tab 仍是冊別名稱');
      await r.page.screenshot({path:SP+'/v-teacher.png',fullPage:true});
    } else if(ver==='bad') check(res.includes('找不到「冊別」「版本」'),'版本設定欄位不對時提醒老師');
    else check(!res.includes('版本設定') && res.includes('共 2 冊'),'沒有版本設定分頁：照常檢查，不提醒');
    check(!res.includes('「版本設定」不是標準的冊別名稱') && r.errs.length===0,'「版本設定」不被當成句子分頁');
    await r.ctx.close();
  }
  { const r=await open(browser,null,'teacher.html'); const t=(await r.page.textContent('body')).replace(/\s+/g,' ');
    check(t.includes('可以在「版本設定」分頁填寫每一冊的課本版本'),'老師專區說明有「版本設定」分頁的寫法'); await r.ctx.close(); }
  console.log(`\n通過 ${ok}，失敗 ${bad}`); await browser.close();
})();
