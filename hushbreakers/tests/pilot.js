// 頁內自動玩家（測試用）：用真正的輸入（按鍵集合、滑鼠角度、選答案）。fast(秒) 可以快轉。
window.mkPilot=({acc=1,delay=1.2,move=true,aim=true,answer=true}={})=>{let q=null,at=0;const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));return ()=>{const G=HB.game;if(!G||!G.me||G.ended||G.paused)return;const I=HB.input;if(!I)return;
if(G.q&&G.q.id!==q){q=G.q.id;at=G.rt+delay}
if(answer&&G.open&&!G.nextQ&&G.q&&G.rt>at&&!HB.hud.sent){const M=G.host.M,p=M&&M.byId.get('me'),Q=p&&p.q;if(Q&&Q.id===G.q.id){if(Q.o){const a=Math.random()<acc?Q.a:(Q.a+1)%Q.o.length;HB.hud.cb.pick(a)}else{const parts=Q.words?Q.sol.split(' '):Q.sol.split('');const used=new Set();Q.slots.forEach((s,i)=>{if(s===null){const j=Q.tiles.findIndex((t,k)=>!used.has(k)&&t===parts[i]);used.add(j);HB.hud.tile(j)}})}at=G.rt+1.5}}
if(G.dead||!aim){I.fireHeld=false;return}
let best=null,bd=1e9;for(const a of G.av.values())if(a.vis&&!(G.team>=0&&a.r.team===G.team)){const d=Math.hypot(a.p.x-G.b.x,a.p.z-G.b.z);if(d<bd){bd=d;best=a}}
if(best){const dx=best.p.x-G.b.x,dz=best.p.z-G.b.z;I.yaw+=wrap(Math.atan2(-dx,-dz)-I.yaw)*.35;I.pitch=Math.atan2(best.p.y+1-G.b.y-1.55,bd);I.fireHeld=true;if(move){I.k.clear();if(bd>10)I.k.add('KeyW');else I.k.add(Math.floor(G.t/.9)%2?'KeyA':'KeyD')}if(G.me.u>=100&&bd<10)I.tap|=8}}};
window.pilot=o=>{const f=mkPilot(o),iv=setInterval(f,50);return ()=>clearInterval(iv)};
window.fast=(sec,o,until)=>{const f=o?mkPilot(o):()=>{},E=HB.engine,r=E.render;E.render=()=>{};const g=HB.game,t0=g.t;let k=0;while(g.t-t0<sec&&HB.game===g&&!g.gone&&!g.ended){if(k++%2===0)f();if(HB.tut)HB.tut.frame(1/30);if(HB.game!==g)break;g.frame(1/30);if(until&&until(g))break}E.render=r;return g.t-t0};
