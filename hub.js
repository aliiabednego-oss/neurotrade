if(/[?&]embed\b/.test(location.search))document.documentElement.classList.add('embed');
/* Animated backdrop (decorative) + live candlesticks from Deriv's public tick feed */
(function(){
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const bg=document.createElement('canvas');bg.id='hubBg';document.body.prepend(bg);
if(!reduce&&!document.documentElement.classList.contains('embed')){const c=bg.getContext('2d');let W,H,coins=[],cs=[],tick=0;
const rs=()=>{W=bg.width=innerWidth;H=bg.height=innerHeight};rs();addEventListener('resize',rs);
let p=.75;for(let i=0;i<70;i++){const o=p,cl=o+(Math.random()-.42)*.04;p=cl;cs.push({o,c:cl,h:Math.max(o,cl)+Math.random()*.02,l:Math.min(o,cl)-Math.random()*.02})}
for(let i=0;i<12;i++)coins.push({x:Math.random(),y:Math.random(),r:18+Math.random()*30,s:.00005+Math.random()*.00012,p:Math.random()*6});
const pairs=[['USD/JPY',149.32],['AUD/USD',.6643],['USD/CHF',.8869],['NZD/USD',.6127]];
(function f(t){c.fillStyle='#fff';c.fillRect(0,0,W,H);
let g=c.createRadialGradient(W*.25,H*.2,0,W*.25,H*.2,W*.6);g.addColorStop(0,'#e4f5ec');g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,W,H);
c.strokeStyle='#e3eee8';c.lineWidth=1;for(let i=0;i<8;i++){const y=H*(.1+i*.12);c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke()}
if(Math.floor(t/900)!==tick){tick=Math.floor(t/900);const l=cs[cs.length-1],o=l.c,cl=o+(Math.random()-.46)*.04;cs.push({o,c:Math.min(1.05,Math.max(.25,cl)),h:Math.max(o,cl)+Math.random()*.02,l:Math.min(o,cl)-Math.random()*.02});cs.shift()}
const bw=W/cs.length,Y=v=>H*(1.05-v);
c.strokeStyle='#0e9f6e88';c.lineWidth=2;c.beginPath();cs.forEach((k,i)=>{const x=i*bw+bw/2;i?c.lineTo(x,Y(k.c)-30):c.moveTo(x,Y(k.c)-30)});c.stroke();
cs.forEach((k,i)=>{const x=i*bw+bw/2,col=k.c>=k.o?'#0e9f6e':'#d6334a';c.globalAlpha=.4;c.strokeStyle=c.fillStyle=col;
c.beginPath();c.moveTo(x,Y(k.h));c.lineTo(x,Y(k.l));c.stroke();c.fillRect(x-bw*.3,Y(Math.max(k.o,k.c)),bw*.6,Math.max(2,Math.abs(Y(k.o)-Y(k.c))))});c.globalAlpha=1;
coins.forEach(o=>{o.y-=o.s*16;if(o.y<-.1)o.y=1.1;const x=o.x*W+Math.sin(t/2000+o.p)*24,y=o.y*H,a=Math.abs(Math.cos(t/1800+o.p))*.7+.3;
const gr=c.createRadialGradient(x-o.r*.3,y-o.r*.3,1,x,y,o.r);gr.addColorStop(0,'#ffe9a0');gr.addColorStop(.6,'#e0a526');gr.addColorStop(1,'#7a5410');
c.save();c.globalAlpha=.92;c.translate(x,y);c.scale(a,1);c.beginPath();c.arc(0,0,o.r,0,7);c.fillStyle=gr;c.fill();c.strokeStyle='#c98f12';c.lineWidth=2;c.stroke();c.fillStyle='#6b4708';c.font='800 '+Math.round(o.r*1.15)+'px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('$',0,o.r*.06);c.restore()});
c.font='600 13px sans-serif';c.textAlign='left';pairs.forEach((q,i)=>{const v=q[1]*(1+Math.sin(t/3000+i)*.0008),y=26+i*24;c.fillStyle='#10231c';c.fillText(q[0],18,y);c.fillText(v.toFixed(q[1]>10?2:4),110,y);c.fillStyle='#0e9f6e';c.fillText('▲',180,y)});
requestAnimationFrame(f)})(0)}
/* live candles */
const cv=document.getElementById('candleCv');if(!cv)return;
const st=document.getElementById('candleStatus'),sel=document.getElementById('candleSym'),tf=document.getElementById('candleTf');
const ctx=cv.getContext('2d');let ws,candles=[],hover=-1;
function connect(){if(ws)ws.close();candles=[];st.textContent='Connecting to Deriv public feed…';
const url=(window.TRADEVANTA_CONFIG||{}).publicWs;try{ws=new WebSocket(url)}catch(e){st.textContent='Feed unavailable: '+e.message;return}
ws.onopen=()=>ws.send(JSON.stringify({ticks_history:sel.value,end:'latest',count:600,style:'ticks',subscribe:1}));
ws.onerror=()=>st.textContent='Could not reach the Deriv public feed. No data is being shown.';
ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.error){st.textContent='Feed error: '+d.error.message;return}
if(d.history)d.history.times.forEach((t,i)=>add(t,+d.history.prices[i]));
if(d.tick)add(d.tick.epoch,+d.tick.quote);st.textContent='Live · '+sel.options[sel.selectedIndex].text+' · '+candles.length+' candles · real ticks, not simulated';draw()}}
function add(t,p){const s=+tf.value,b=Math.floor(t/s)*s,l=candles[candles.length-1];
if(l&&l.t===b){l.h=Math.max(l.h,p);l.l=Math.min(l.l,p);l.c=p}else{candles.push({t:b,o:p,h:p,l:p,c:p});if(candles.length>80)candles.shift()}}
function draw(){const w=cv.width=cv.clientWidth*devicePixelRatio,h=cv.height=cv.clientHeight*devicePixelRatio;ctx.clearRect(0,0,w,h);
if(!candles.length)return;const pad=40*devicePixelRatio,hi=Math.max(...candles.map(c=>c.h)),lo=Math.min(...candles.map(c=>c.l)),rg=(hi-lo)||1;
const Y=v=>h-pad/2-(v-lo)/rg*(h-pad),bw=(w-pad*1.5)/candles.length;ctx.font=11*devicePixelRatio+'px sans-serif';
ctx.strokeStyle='#e3eaf2';ctx.fillStyle='#4a5f78';for(let i=0;i<=4;i++){const v=lo+rg*i/4,y=Y(v);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w-pad*1.2,y);ctx.stroke();ctx.fillText(v.toFixed(2),w-pad*1.15,y+4)}
candles.forEach((c,i)=>{const x=i*bw+bw/2,up=c.c>=c.o,col=up?'#0e9f6e':'#d6334a';ctx.strokeStyle=ctx.fillStyle=col;
ctx.beginPath();ctx.moveTo(x,Y(c.h));ctx.lineTo(x,Y(c.l));ctx.stroke();const top=Y(Math.max(c.o,c.c));ctx.fillRect(x-bw*.35,top,bw*.7,Math.max(1,Math.abs(Y(c.o)-Y(c.c))));
if(i===hover){ctx.strokeStyle='#0f5fd7';ctx.strokeRect(x-bw/2,0,bw,h)}});
if(hover>=0&&candles[hover]){const c=candles[hover];ctx.fillStyle='#10233a';ctx.fillText(new Date(c.t*1e3).toLocaleTimeString()+'  O '+c.o+'  H '+c.h+'  L '+c.l+'  C '+c.c,8*devicePixelRatio,16*devicePixelRatio)}}
cv.onmousemove=e=>{const r=cv.getBoundingClientRect();hover=Math.floor((e.clientX-r.left)/((r.width-60)/candles.length));draw()};cv.onmouseleave=()=>{hover=-1;draw()};
sel.onchange=tf.onchange=connect;addEventListener('resize',draw);connect();
})();

