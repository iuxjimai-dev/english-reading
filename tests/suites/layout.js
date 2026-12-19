// 主要頁面的響應式排版掃描（階段 2c）：320～1920、直放和橫放，找出文字被擠成直排、元件超出畫面右邊、按鈕互相重疊、程式錯誤。
// 另外確認單字對戰、單字練習的頁首：標題一行、按鈕都在畫面內、至少 44px。
const { chromium } = require('playwright');
const H = require('../lib/site.js');
const EX = H.toCsv([['課次','編號','單字','詞性','中文','必背','備註','例句','例句翻譯']].concat(['apple','bread','milk','rice','egg','cake'].map((w,i)=>['食物',String(i+1),w,'n.','食物'+i,'✓','','I like '+w+'.','我喜歡。'])));
const TABS=[['七上','1',H.read('七上.csv')],['七上單字','2',H.read('七上單字.csv')],['八上','3',H.read('八上.csv')],['八上單字','4',H.read('八上單字.csv')],['會考單字','9',EX],['八上附錄','7',H.toCsv([['課次','編號','單字','詞性','中文','念法'],['L5','1','apple','n.','蘋果',''],['L5','2','bread','n.','麵包','']])]];
async function route(r){const u=decodeURIComponent(r.request().url());const h={'access-control-allow-origin':'*'};
 if(u.includes('/htmlview'))return r.fulfill({status:200,contentType:'text/html',headers:h,body:`<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${TABS.map(t=>`items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`});
 const gid=(u.match(/gid=(\d+)/)||[])[1];const t=TABS.find(x=>x[1]===gid)||TABS[0];return r.fulfill({status:200,contentType:'text/csv',headers:h,body:t[2]});}
const S='sheet='+H.SID;
const PAGES=[['home','index.html?'+S],['lesson','index.html?'+S+'&tab=八上&lesson=L5'],['dailyread','index.html?'+S+'&tab=八上&lesson=L5&daily=1&step=read'],
 ['vocab','vocab.html?'+S+'&tab=八上'],['battle','battle.html?'+S+'&tab=會考'],['exam','exam.html?'+S],['exam-set','exam.html?'+S+'#settings'],['record','record.html?'+S],
 ['quiz','quiz.html?'+S],['quizrun','quiz.html?'+S+'&class=801&book=八上'],['tzone','teacher-zone.html?'+S],['teacher','teacher.html'],['panel','index.html?'+S+'#panel']];
const VPS=[[320,568],[360,640],[412,800],[640,360],[740,360],[1024,768],[1366,768],[1920,1080]];
function scan(){
  const out=[];const W=innerWidth;
  const vis=e=>{const s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none')return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const fixedAnc=e=>{for(let x=e;x;x=x.parentElement){const p=getComputedStyle(x).position;if(p==='fixed'||p==='sticky')return true;}return false;};
  const clipAnc=e=>{for(let x=e.parentElement;x&&x!==document.body;x=x.parentElement){const s=getComputedStyle(x);if(/(auto|scroll|hidden)/.test(s.overflowX))return true;}return false;};
  const name=e=>(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/)[0]:''))+'「'+(e.innerText||e.value||'').trim().slice(0,12).replace(/\s+/g,' ')+'」';
  if(document.documentElement.scrollWidth>W+1)out.push('整頁橫向超出 '+document.documentElement.scrollWidth);
  document.querySelectorAll('body *').forEach(e=>{
    if(!vis(e)||e.closest('[hidden],#pvBadge,._pv')||(e.closest('details')&&!e.closest('details').open&&!e.closest('summary')))return;
    const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');
    const r=e.getBoundingClientRect(),fs=parseFloat(getComputedStyle(e).fontSize);
    if(own.length>=3){const rg=document.createRange();const tn=[...e.childNodes].find(n=>n.nodeType===3&&n.textContent.trim().length>=3);rg.selectNodeContents(tn);const lines=new Set([...rg.getClientRects()].map(x=>Math.round(x.top))).size;const tr=rg.getBoundingClientRect();
      if(lines>=3&&tr.width<fs*2.6)out.push('直排 '+name(e)+' '+Math.round(tr.width)+'×'+Math.round(tr.height));}
    if(r.right>W+1&&!clipAnc(e)&&!fixedAnc(e)&&/^(BUTTON|A|INPUT|SELECT|H1|H2|P|LABEL)$/.test(e.tagName))out.push('超出右邊 '+name(e)+' right='+Math.round(r.right));
  });
  const ctl=[...document.querySelectorAll('button,a[href],input,select')].filter(e=>vis(e)&&!e.closest('[hidden]')&&!fixedAnc(e)&&!(e.closest('details')&&!e.closest('details').open&&!e.closest('summary')));
  for(let i=0;i<ctl.length;i++)for(let j=i+1;j<ctl.length;j++){const a=ctl[i],b=ctl[j];if(a.contains(b)||b.contains(a))continue;const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();const w=Math.min(x.right,y.right)-Math.max(x.left,y.left),h=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);if(w>3&&h>3)out.push('重疊 '+name(a)+' ↔ '+name(b));}
  return [...new Set(out)].slice(0,8);
}
(async()=>{
  const b=await chromium.launch();H.setBrowser(b);const B=H.base();
  for(const vp of VPS){
    const ctx=await b.newContext({viewport:{width:vp[0],height:vp[1]},isMobile:vp[0]<800,hasTouch:vp[0]<800});
    await ctx.route('https://fonts.googleapis.com/**',x=>x.abort());await ctx.route(/\.mp3$/,x=>x.fulfill({status:404,body:''}));await ctx.route('https://docs.google.com/**',route);
    await ctx.addInitScript(H.mocks,{noSR:false,today:'2026-12-01',failSave:false,seed:null});
    const s=await ctx.newPage();await s.goto(B+'seed.txt');
    // 兩位學習者、名字 12 個字（最長），會考單字本看過加入主畫面教學
    await s.evaluate(()=>{localStorage.setItem('enReadingPractice.exam.device.v1','{"a2hs":1}');localStorage.setItem('enReadingPractice.learners.v1',JSON.stringify({v:1,last:'labcdef',ask:false,order:['me','labcdef'],list:{me:{name:'我的學習',created:'2026-12-01',exam:null},labcdef:{name:'一二三四五六七八九十一二',created:'2026-12-01',exam:null}}}));});
    const bad=[];
    for(const [n,u] of PAGES){
      const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
      await p.goto(B+u.replace(/#.*/,''));await p.waitForTimeout(1500);
      if(u.endsWith('#settings'))await p.evaluate(()=>ExamApp._go('settings')).catch(()=>{});
      if(u.endsWith('#panel'))await p.click('#learnerBar button').catch(()=>{});
      await p.waitForTimeout(300);
      const r=await p.evaluate(scan);if(errs.length)r.push('程式錯誤 '+errs[0]);
      if(n==='battle'||n==='vocab'){const h=await p.evaluate(()=>{const t=document.querySelector('.battle-head h1 span');const lh=parseFloat(getComputedStyle(t).fontSize)*1.8;const btn=[...document.querySelectorAll('.battle-head .head-btn')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect());return{one:t.getBoundingClientRect().height<=lh,inside:btn.every(x=>x.left>=0&&x.right<=innerWidth),min:Math.min(...btn.map(x=>Math.min(x.width,x.height)))};});
        if(!h.one||!h.inside||h.min<44)r.push('頁首 '+JSON.stringify(h));}
      if(r.length)bad.push(n+'：'+r.join('；'));
      await p.close();
    }
    H.check(bad.length===0,vp.join('×')+'：'+PAGES.length+' 個畫面沒有直排、超出、重疊、程式錯誤'+(bad.length?'\n      '+bad.join('\n      '):''));
    await ctx.close();
  }
  await b.close();process.exit(H.done()?1:0);
})().catch(e=>{console.log('✘ 例外：'+e.stack);process.exit(1);});
