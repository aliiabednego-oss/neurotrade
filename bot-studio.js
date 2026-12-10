const $=id=>document.getElementById(id);
const BLOCKS=[
 {slot:'contract',type:'even',name:'Even digit',desc:'Win if last digit is even'},
 {slot:'contract',type:'odd',name:'Odd digit',desc:'Win if last digit is odd'},
 {slot:'contract',type:'over',name:'Over barrier',desc:'Win if digit > barrier'},
 {slot:'contract',type:'under',name:'Under barrier',desc:'Win if digit < barrier'},
 {slot:'contract',type:'matches',name:'Matches digit',desc:'Win if digit equals your pick'},
 {slot:'contract',type:'differs',name:'Differs digit',desc:'Win if digit differs from pick'},
 {slot:'contract',type:'custom',name:'Custom win chance',desc:'Set a win probability, payout adjusts'},
 {slot:'stake',type:'fixed',name:'Fixed stake',desc:'Same stake every trade'},
 {slot:'stake',type:'increase',name:'Increase after loss',desc:'Multiply stake after each loss'},
 {slot:'stop',type:'limits',name:'Stop rules',desc:'Trade count, stop-loss, take-profit'}
];
const SLOTS={contract:'Contract',stake:'Stake rule',stop:'Stop rules'};
const S={contract:{type:'custom',digit:5,p:85},stake:{type:'fixed',base:1,mult:2},stop:{trades:200,sl:200,tp:200}};
const PAYOUT=0.95; // expected return per 1 staked, illustrative
const prob=c=>({even:.5,odd:.5,over:(9-c.digit)/10,under:c.digit/10,matches:.1,differs:.9,custom:c.p/100}[c.type]);
const wins=(c,d)=>({even:d%2===0,odd:d%2===1,over:d>c.digit,under:d<c.digit,matches:d===c.digit,differs:d!==c.digit,custom:Math.random()<c.p/100}[c.type]);
const usesDigit=t=>['over','under','matches','differs'].includes(t);
function fixDigit(){const c=S.contract;if(c.type==='over')c.digit=Math.min(c.digit,8);if(c.type==='under')c.digit=Math.max(c.digit,1)}
const profitRatio=()=>PAYOUT/prob(S.contract)-1;

function renderPalette(){
  $('palette').innerHTML=Object.keys(SLOTS).map(s=>`<div class="bs-group"><b>${SLOTS[s]}</b>${BLOCKS.filter(b=>b.slot===s).map(b=>`<div class="bs-block" draggable="true" tabindex="0" data-slot="${b.slot}" data-type="${b.type}"><strong>${b.name}</strong><small>${b.desc}</small></div>`).join('')}</div>`).join('');
  document.querySelectorAll('.bs-block').forEach(el=>{
    el.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',el.dataset.slot+'|'+el.dataset.type));
    el.addEventListener('click',()=>place(el.dataset.slot,el.dataset.type));
    el.addEventListener('keydown',e=>{if(e.key==='Enter')place(el.dataset.slot,el.dataset.type)});
  });
}
function place(slot,type){S[slot].type=type;fixDigit();renderSlots()}
const num=(id,v,min,max,step=1)=>`<label>${id[0]}<input type="number" data-k="${id[1]}" data-s="${id[2]}" value="${v}" min="${min}" max="${max}" step="${step}"></label>`;
function renderSlots(){
  const c=S.contract,k=S.stake,p=S.stop;
  const dMin=c.type==='under'?1:0,dMax=c.type==='over'?8:9;
  $('slots').innerHTML=`
  <div class="bs-slot" data-slot="contract"><small>CONTRACT</small><b>${BLOCKS.find(b=>b.slot==='contract'&&b.type===c.type).name}</b>
    ${usesDigit(c.type)?num(['Digit','digit','contract'],c.digit,dMin,dMax):''}${c.type==='custom'?num(['Win chance %','p','contract'],c.p,1,99):''}
    <span class="bs-note">Win chance ${(prob(c)*100).toFixed(0)}% · pays ${profitRatio()>=1?profitRatio().toFixed(2):profitRatio().toFixed(3)}× stake profit</span></div>
  <div class="bs-slot" data-slot="stake"><small>STAKE RULE</small><b>${k.type==='fixed'?'Fixed stake':'Increase after loss'}</b>
    ${num(['Base stake','base','stake'],k.base,1,500)}${k.type==='increase'?num(['Multiplier','mult','stake'],k.mult,1.1,4,.1):''}</div>
  <div class="bs-slot" data-slot="stop"><small>STOP RULES</small><b>Limits</b>
    ${num(['Max trades','trades','stop'],p.trades,10,2000,10)}${num(['Stop-loss','sl','stop'],p.sl,10,5000,10)}${num(['Take-profit','tp','stop'],p.tp,10,5000,10)}</div>`;
  document.querySelectorAll('.bs-slot').forEach(el=>{
    el.addEventListener('dragover',e=>{e.preventDefault();el.classList.add('over')});
    el.addEventListener('dragleave',()=>el.classList.remove('over'));
    el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('over');const[s,t]=e.dataTransfer.getData('text/plain').split('|');if(s===el.dataset.slot)place(s,t)});
  });
  document.querySelectorAll('.bs-slot input').forEach(i=>i.addEventListener('change',()=>{S[i.dataset.s][i.dataset.k]=Number(i.value);fixDigit();renderSlots()}));
  $('evPill').textContent='EXPECTED RETURN −'+((1-PAYOUT)*100).toFixed(0)+'% OF STAKES';
}
function simulate(bal0){
  let bal=bal0,peak=bal0,maxDD=0,streak=0,maxStreak=0,w=0,n=0,stake=S.stake.base,staked=0,end='Trade limit';
  const path=[bal];
  while(n<S.stop.trades){
    if(S.stake.type==='increase'&&stake>S.stake.base) stake=Math.round(stake*100)/100;
    if(stake>bal){end='Balance exhausted';break}
    const d=Math.floor(Math.random()*10),win=wins(S.contract,d);staked+=stake;n++;
    if(win){bal+=stake*profitRatio();w++;streak=0;stake=S.stake.base}
    else{bal-=stake;streak++;maxStreak=Math.max(maxStreak,streak);if(S.stake.type==='increase')stake=stake*S.stake.mult}
    path.push(bal);peak=Math.max(peak,bal);maxDD=Math.max(maxDD,peak-bal);
    if(streak>=5){end='Safety break: 5 consecutive losses';break}
    if(bal0-bal>=S.stop.sl){end='Stop-loss hit';break}
    if(bal-bal0>=S.stop.tp){end='Take-profit hit';break}
  }
  return{path,bal,n,w,maxDD,maxStreak,staked,end,bal0};
}
function chart(path,bal0){
  const mn=Math.min(...path,bal0),mx=Math.max(...path,bal0),r=(mx-mn)||1,L=path.length-1||1;
  const y=v=>210-((v-mn)/r)*195,pts=path.map((v,i)=>`${(i/L*700).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  $('equity').innerHTML=`<line x1="0" x2="700" y1="${y(bal0)}" y2="${y(bal0)}" stroke="#2b405b" stroke-dasharray="5 5"/><polyline points="${pts}" fill="none" stroke="#39aaff" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
  $('xMid').textContent='Trade '+Math.round(L/2);$('xEnd').textContent='Trade '+L;
}
const k=(l,v,c='')=>`<div class="analytics-kpi"><small>${l}</small><b class="${c}">${v}</b></div>`;
const money=v=>(v<0?'−':'')+'$'+Math.abs(v).toFixed(2);
function runOnce(save=true){
  const b=Number($('bsBalance').value)||1000,r=simulate(b),pnl=r.bal-b;
  chart(r.path,b);$('many').innerHTML='';
  $('resSub').textContent='Ended: '+r.end+'. This is one random path, not a forecast.';
  $('kpis').innerHTML=k('Net result (virtual)',money(pnl),pnl>=0?'blue-text':'')+k('Win rate',(r.w/r.n*100).toFixed(1)+'% · expected '+(prob(S.contract)*100).toFixed(0)+'%')+k('Longest losing streak',r.maxStreak)+k('Max drawdown',money(-r.maxDD))+k('Trades · total staked',r.n+' · $'+r.staked.toFixed(0))+k('Expected loss on that staking','−$'+(r.staked*(1-PAYOUT)).toFixed(2));
  if(save)recordHistory({mode:'Single run',trades:r.n,winRate:r.n?r.w/r.n:0,result:pnl,drawdown:r.maxDD,ended:r.end});
}
function runMany(save=true){
  const b=Number($('bsBalance').value)||1000,N=200,rs=Array.from({length:N},()=>simulate(b));
  const f=rs.map(r=>r.bal-b).sort((a,c)=>a-c),prof=f.filter(v=>v>0).length,bust=rs.filter(r=>r.end==='Balance exhausted'||r.end==='Stop-loss hit'||r.end==='Safety break: 5 consecutive losses').length;
  const med=f[N/2],worst=f[0],best=f[N-1],mean=f.reduce((a,c)=>a+c,0)/N;
  chart(rs[0].path,b);
  $('resSub').textContent='200 independent simulations with the same rules. The chart shows the first run.';
  $('kpis').innerHTML=k('Runs ending in profit',(prof/N*100).toFixed(0)+'%')+k('Runs stopped by loss limit or balance',(bust/N*100).toFixed(0)+'%')+k('Median result',money(med))+k('Average result',money(mean),mean>=0?'blue-text':'')+k('Worst run',money(worst))+k('Best run',money(best));
  const lo=worst,hi=Math.max(best,1),bins=Array(10).fill(0);f.forEach(v=>bins[Math.min(9,Math.floor((v-lo)/((hi-lo)||1)*10))]++);const pk=Math.max(...bins);
  $('many').innerHTML=`<h3>Distribution of final results</h3><div class="sample-bars">${bins.map((c,i)=>`<i title="${c} runs" style="height:${Math.max(4,c/pk*100)}%"></i>`).join('')}</div><div class="chart-x"><span>${money(lo)}</span><span></span><span>${money(hi)}</span></div><p class="note">A strategy can end in profit in most runs and still have a negative average, because rare large losses outweigh many small wins. This is a simulation on random digits and does not predict real markets.</p>`;
  if(save)recordHistory({mode:'200-run batch',trades:200,winRate:prof/N,result:mean,drawdown:null,ended:'200 simulations'});
}
$('runBot').addEventListener('click',runOnce);$('runMany').addEventListener('click',runMany);
$('mobileMenu').addEventListener('click',()=>$('sidebar').classList.toggle('open'));

// ---- Local strategy library, performance history and profile preferences ----
const LIB_KEY='tradevanta.strategyLibrary.v1', HIST_KEY='tradevanta.backtestHistory.v1', PROFILE_KEY='tradevanta.profile.v1';
const LEGACY_KEYS={ [LIB_KEY]:'nexora.strategyLibrary.v1', [HIST_KEY]:'nexora.backtestHistory.v1', [PROFILE_KEY]:'nexora.profile.v1' };
for (const [key,legacy] of Object.entries(LEGACY_KEYS)) { if (localStorage.getItem(key)===null && localStorage.getItem(legacy)!==null) localStorage.setItem(key,localStorage.getItem(legacy)); }
const readStore=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const writeStore=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const cloneStrategy=()=>JSON.parse(JSON.stringify(S));
const safeText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate=v=>new Date(v).toLocaleString();
function renderLibrary(){
  const items=readStore(LIB_KEY,[]);
  $('strategyCount').textContent=items.length+' SAVED';
  $('strategyList').innerHTML=items.length?items.map(x=>`<article class="strategy-item"><div class="strategy-info"><b>${safeText(x.name)}</b><small>${safeText(x.category)} · ${safeText(x.config.contract.type)} · Saved ${safeText(fmtDate(x.updatedAt))}</small></div><div class="strategy-actions"><button class="secondary-btn" data-strategy-action="load" data-id="${safeText(x.id)}">Open</button><button class="secondary-btn" data-strategy-action="duplicate" data-id="${safeText(x.id)}">Duplicate</button><button class="secondary-btn" data-strategy-action="export" data-id="${safeText(x.id)}">Export</button><button class="danger-btn" data-strategy-action="delete" data-id="${safeText(x.id)}">Delete</button></div></article>`).join(''):'<div class="empty-state">▤<b>No saved strategies yet</b><span>Configure the blocks above and save your first strategy.</span></div>';
}
function downloadJson(filename,data){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
function recordHistory(result){
  const h=readStore(HIST_KEY,[]);
  h.unshift({id:crypto.randomUUID?.()||String(Date.now()),at:new Date().toISOString(),strategy:cloneStrategy(),...result});
  writeStore(HIST_KEY,h.slice(0,30));renderHistory();renderProgress();
}
function renderHistory(){
  const h=readStore(HIST_KEY,[]);
  $('historyCompare').innerHTML=h.length>=2?`<h3>Latest-run comparison</h3><div class="compare-grid">${h.slice(0,2).map((x,i)=>`<div class="compare-card"><small>${i===0?'MOST RECENT':'PREVIOUS RUN'} · ${safeText(x.mode)}</small><b>${safeText(x.strategy.contract.type)}</b><span>Result <strong class="${x.result>=0?'blue-text':'negative-text'}">${money(x.result)}</strong></span><span>Win rate <strong>${(x.winRate*100).toFixed(1)}%</strong></span><span>Max drawdown <strong>${x.drawdown==null?'—':money(-x.drawdown)}</strong></span></div>`).join('')}</div>`:'';
  $('historyList').innerHTML=h.length?`<div class="history-table"><div class="history-row history-head"><span>Date</span><span>Run</span><span>Contract</span><span>Result</span><span>Win rate</span><span>Drawdown</span></div>${h.map(x=>`<div class="history-row"><span>${safeText(fmtDate(x.at))}</span><span>${safeText(x.mode)}</span><span>${safeText(x.strategy.contract.type)}</span><b class="${x.result>=0?'blue-text':'negative-text'}">${money(x.result)}</b><span>${(x.winRate*100).toFixed(1)}%</span><span>${x.drawdown==null?'—':money(-x.drawdown)}</span></div>`).join('')}</div>`:'<div class="empty-state">◷<b>No backtests recorded</b><span>Run a backtest to start your local performance history.</span></div>';
}
function renderProgress(){
  const h=readStore(HIST_KEY,[]),l=readStore(LIB_KEY,[]);
  $('learningProgress').textContent=`${h.length} backtests · ${l.length} saved strategies`;
}
$('saveStrategy').addEventListener('click',()=>{
  const name=$('strategyName').value.trim();if(!name){$('strategyName').focus();return}
  const items=readStore(LIB_KEY,[]);
  items.unshift({id:crypto.randomUUID?.()||String(Date.now()),name,category:$('strategyCategory').value,config:cloneStrategy(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
  if(writeStore(LIB_KEY,items)){ $('strategyName').value='';renderLibrary();renderProgress(); }
  else alert('Could not save: browser storage may be full or disabled.');
});
$('strategyList').addEventListener('click',e=>{
  const b=e.target.closest('[data-strategy-action]');if(!b)return;
  const items=readStore(LIB_KEY,[]),i=items.findIndex(x=>x.id===b.dataset.id);if(i<0)return;
  const action=b.dataset.strategyAction;
  if(action==='load'){Object.assign(S,JSON.parse(JSON.stringify(items[i].config)));fixDigit();renderSlots();$('resSub').textContent='Strategy loaded from your local library. Run a backtest when ready.';window.scrollTo({top:0,behavior:'smooth'});}
  if(action==='duplicate'){const copy=JSON.parse(JSON.stringify(items[i]));copy.id=crypto.randomUUID?.()||String(Date.now());copy.name=(copy.name+' copy').slice(0,48);copy.createdAt=copy.updatedAt=new Date().toISOString();items.unshift(copy);writeStore(LIB_KEY,items);renderLibrary();renderProgress();}
  if(action==='delete'&&confirm(`Delete "${items[i].name}" from this browser?`)){items.splice(i,1);writeStore(LIB_KEY,items);renderLibrary();renderProgress();}
  if(action==='export')downloadJson('neurotrade-strategy.json',{format:'neurotrade-strategy',version:1,strategy:items[i]});
});
$('exportStrategies').addEventListener('click',()=>downloadJson('neurotrade-strategy-library.json',{format:'neurotrade-library',version:1,strategies:readStore(LIB_KEY,[])}));
$('importStrategies').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const data=JSON.parse(await file.text()),incoming=Array.isArray(data)?data:(data.strategies?[...data.strategies]:data.strategy?[data.strategy]:[]);
    const valid=incoming.filter(x=>x&&typeof x.name==='string'&&x.config?.contract&&x.config?.stake&&x.config?.stop&&
      ['even','odd','over','under','matches','differs','custom'].includes(x.config.contract.type)&&
      ['fixed','increase'].includes(x.config.stake.type)&&Number.isFinite(Number(x.config.stake.base))&&
      Number.isFinite(Number(x.config.stop.trades))&&Number.isFinite(Number(x.config.stop.sl))&&Number.isFinite(Number(x.config.stop.tp)));
    if(!valid.length)throw new Error('No valid NeuroTrade strategies found.');
    const current=readStore(LIB_KEY,[]),known=new Set(current.map(x=>x.id));
    valid.forEach(x=>{x.id=known.has(x.id)?(crypto.randomUUID?.()||String(Date.now())+Math.random()):x.id;known.add(x.id);});
    writeStore(LIB_KEY,[...valid,...current].slice(0,100));renderLibrary();renderProgress();alert(`Imported ${valid.length} strategy configuration(s).`);
  }catch(err){alert('Import failed: '+err.message)}finally{e.target.value=''}
});
$('clearHistory').addEventListener('click',()=>{if(confirm('Clear all locally saved backtest history?')){writeStore(HIST_KEY,[]);renderHistory();renderProgress();}});
const profile=readStore(PROFILE_KEY,{name:'',focus:'probability',compact:false});
$('profileName').value=profile.name||'';$('learningFocus').value=profile.focus||'probability';$('compactMode').checked=!!profile.compact;
function saveProfile(){
  const p={name:$('profileName').value.trim(),focus:$('learningFocus').value,compact:$('compactMode').checked};
  writeStore(PROFILE_KEY,p);document.body.classList.toggle('compact-workspace',p.compact);
  $('profileSaved').textContent='Saved on this device';const chip=document.querySelector('.user-chip b');if(chip)chip.textContent=p.name||'Guest workspace';
}
['profileName','learningFocus','compactMode'].forEach(id=>$(id).addEventListener('change',saveProfile));
saveProfile();renderLibrary();renderHistory();renderProgress();
window.NEUROTRADE_GET_STRATEGY=cloneStrategy;


// ---- Strategy templates (each shows a live 200-run simulation on random digits) ----
const TEMPLATES=[
 {id:'over2',name:'Over 2 with stake cap',blurb:'Wins on digits 3–9. Flat stake that never grows, with a hard stop-loss so one bad session stays small.',cfg:{contract:{type:'over',digit:2,p:85},stake:{type:'fixed',base:1,mult:2},stop:{trades:100,sl:30,tp:30}},warn:'Wins often but each win pays little. A few losses erase many wins.'},
 {id:'evenodd',name:'Even digits, flat stake',blurb:'The simplest contract: about a 50% chance each trade with the stake held constant.',cfg:{contract:{type:'even',digit:5,p:85},stake:{type:'fixed',base:1,mult:2},stop:{trades:100,sl:25,tp:25}},warn:'No pattern in even and odd digits is predictable. Expect a slow loss.'},
 {id:'under7',name:'Under 7, tight stop-loss',blurb:'Wins on digits 0–6. Small flat stake and an early stop-loss to limit the downside.',cfg:{contract:{type:'under',digit:7,p:85},stake:{type:'fixed',base:1,mult:2},stop:{trades:100,sl:20,tp:20}},warn:'Looks safe because it wins about 70% of the time. The margin is still against you.'},
 {id:'differs',name:'Differs, capped losses',blurb:'Wins on any digit except your pick. Very high win rate, very small payout per win.',cfg:{contract:{type:'differs',digit:5,p:85},stake:{type:'fixed',base:1,mult:2},stop:{trades:100,sl:15,tp:15}},warn:'One loss costs the profit of many wins. Win rate alone says nothing about safety.'},
 {id:'matches',name:'Matches, long shot',blurb:'Wins only when the last digit equals your pick. Rare wins with a large payout.',cfg:{contract:{type:'matches',digit:7,p:85},stake:{type:'fixed',base:1,mult:2},stop:{trades:100,sl:25,tp:60}},warn:'Loses about nine trades in ten. Long losing streaks are normal.'}
];
function evalTemplate(cfg){
  const keep=cloneStrategy();
  Object.keys(keep).forEach(k=>{S[k]=JSON.parse(JSON.stringify(cfg[k]))});fixDigit();
  const N=200,b=1000,res=Array.from({length:N},()=>simulate(b).bal-b).sort((a,c)=>a-c);
  const out={profit:res.filter(v=>v>0).length/N,median:res[N/2],worst:res[0],best:res[N-1],mean:res.reduce((a,c)=>a+c,0)/N,p:prob(S.contract),ratio:profitRatio()};
  Object.keys(keep).forEach(k=>{S[k]=keep[k]});fixDigit();
  return out;
}
function renderTemplates(){
  const grid=$('tplGrid');if(!grid)return;
  grid.innerHTML=TEMPLATES.map(t=>{
    const r=evalTemplate(t.cfg),c=t.cfg.contract,type=BLOCKS.find(x=>x.slot==='contract'&&x.type===c.type).name;
    const digit=usesDigit(c.type)?' '+c.digit:'';
    return `<article class="tpl-card"><div><h3>${safeText(t.name)}</h3><p class="tpl-sub">${safeText(t.blurb)}</p></div>
      <dl class="tpl-rules"><div><span>Contract</span><b>${safeText(type)}${digit}</b></div><div><span>Win chance</span><b>${(r.p*100).toFixed(0)}%</b></div><div><span>Stake</span><b>$${t.cfg.stake.base} flat</b></div><div><span>Stop-loss</span><b>$${t.cfg.stop.sl}</b></div></dl>
      <div class="tpl-result"><small>200-RUN BACKTEST</small><div class="tpl-bar"><i style="width:${(r.profit*100).toFixed(0)}%"></i></div><p><b>${(r.profit*100).toFixed(0)}%</b> of runs ended in profit. Average ${money(r.mean)}, worst ${money(r.worst)}, best ${money(r.best)} per run.</p></div>
      <div class="tpl-warn"><i aria-hidden="true">!</i><span>${safeText(t.warn)} Expected return is about −5% of every stake.</span></div>
      <button type="button" class="tpl-load" data-tpl="${t.id}">Load this template</button></article>`;
  }).join('');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-tpl]');if(!b)return;
  const t=TEMPLATES.find(x=>x.id===b.dataset.tpl);if(!t)return;
  Object.keys(t.cfg).forEach(k=>{S[k]=JSON.parse(JSON.stringify(t.cfg[k]))});fixDigit();renderSlots();
  $('strategyName')&&($('strategyName').value=t.name.slice(0,48));
  runOnce(false);$('resSub').textContent='Template loaded: '+t.name+'. '+$('resSub').textContent;
  document.getElementById('results')?.scrollIntoView({behavior:'smooth'});
});

renderPalette();renderSlots();runOnce(false);renderTemplates();

/* Bot template mode: bot-studio.html?bot=<id> opens that bot with its fixed entry rule and editable money rules. */
(async function(){
 const id=new URLSearchParams(location.search).get('bot');if(!id)return;
 let BOTS;try{({BOTS}=await import('./integration/bot-catalogue.js'));const C=await import('./integration/custom-bots.js');BOTS=[...BOTS,...C.load().map(C.compile)]}catch(e){return}
 const bot=BOTS.find(b=>b.id===id);if(!bot)return;
 const KEY='edt.botcfg.v1',esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const all=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return{}}};
 const cur=Object.assign({stake:1,sl:10,tp:20,trades:50},all()[id]||{});
 ['palette','runBot','resSub'].forEach(x=>{const e=$(x);const h=e&&(x==='palette'?e.closest('section,.panel')||e.parentElement:x==='runBot'?e.parentElement:e.closest('section,.panel'));if(h)h.style.display='none'});
 const field=(l,k,min,max,step)=>`<label>${l}<input type="number" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${cur[k]}"></label>`;
 function draw(){
  $('slots').innerHTML=`<div class="bs-slot"><small>ENTRY LOGIC · FIXED</small><b>${esc(bot.name)}</b><span class="bs-note">${esc(bot.rule)}</span><span class="bs-note">The bot waits and only trades when this rule is met.</span></div>
  <div class="bs-slot"><small>STAKE</small><b>Fixed stake</b>${field('Stake ($)','stake',0.35,500,0.05)}</div>
  <div class="bs-slot"><small>STOP RULES</small><b>Limits</b>${field('Take-profit ($)','tp',1,5000,1)}${field('Stop-loss ($)','sl',1,5000,1)}${field('Number of runs','trades',1,2000,1)}</div>
  <div class="bs-slot"><button class="primary-btn" id="saveBot" type="button">Save and go to Arena</button><span class="bs-note" id="saveNote">Settings apply to this bot when it runs in the Arena.</span></div>`;
  document.querySelectorAll('#slots input').forEach(i=>i.addEventListener('change',()=>{let v=Number(i.value);const mn=Number(i.min),mx=Number(i.max);if(!isFinite(v))v=mn;v=Math.min(mx,Math.max(mn,v));if(i.dataset.k==='trades')v=Math.round(v);cur[i.dataset.k]=v;i.value=v}));
  $('saveBot').onclick=()=>{const d=all();d[id]={stake:cur.stake,sl:cur.sl,tp:cur.tp,trades:cur.trades};try{localStorage.setItem(KEY,JSON.stringify(d));$('saveNote').textContent='Saved. Opening the Arena…';setTimeout(()=>{location.href='terminal.html#bots'},600)}catch(e){$('saveNote').textContent='Could not save settings in this browser.'}};
 }
 draw();const h=document.querySelector('#slots')?.closest('section,.panel')?.querySelector('h2');if(h)h.textContent=bot.name;$('evPill').textContent='BOT TEMPLATE';
})();
