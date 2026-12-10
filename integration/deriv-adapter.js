// NeuroTrade Deriv adapter. Public market data is read-only; authenticated trading is demo-gated.
const CFG = window.TRADEVANTA_CONFIG;

export class DerivSocket {
  constructor(url) { this.url=url; this.id=0; this.pending=new Map(); this.subs=new Map(); this.closed=false; }
  open() {
    return new Promise((resolve,reject)=>{
      const ws=this.ws=new WebSocket(this.url);
      const timer=setTimeout(()=>{ws.close();reject(new Error('Deriv WebSocket connection timed out'));},12000);
      ws.onopen=()=>{clearTimeout(timer);resolve(this);};
      ws.onerror=()=>{clearTimeout(timer);reject(new Error('Deriv WebSocket connection failed'));};
      ws.onclose=()=>{this.closed=true;for(const p of this.pending.values())p.reject(new Error('Deriv connection closed'));this.pending.clear();this.subs.clear();};
      ws.onmessage=event=>{
        let data;try{data=JSON.parse(event.data);}catch{return;}
        const p=this.pending.get(data.req_id);
        if(p){if(data.error){p.reject(new Error(data.error.message||data.error.code||'Deriv API error'));this.pending.delete(data.req_id);}else{p.resolve(data);this.pending.delete(data.req_id);}}
        const handler=this.subs.get(data.req_id);if(handler&&!data.error)handler(data);
      };
    });
  }
  send(payload,onUpdate) {
    if(this.closed||this.ws?.readyState!==WebSocket.OPEN)return Promise.reject(new Error('Deriv socket is not connected'));
    const req_id=++this.id;
    if(onUpdate)this.subs.set(req_id,onUpdate);
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(req_id);if(onUpdate)this.subs.delete(req_id);reject(new Error('Deriv request timed out'));},15000);
      this.pending.set(req_id,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
      try{this.ws.send(JSON.stringify({...payload,req_id}));}catch(e){clearTimeout(timer);this.pending.delete(req_id);this.subs.delete(req_id);reject(e);}
    });
  }
  async unsubscribe(subscriptionId){if(subscriptionId)await this.send({forget:subscriptionId}).catch(()=>{});}
  close(){this.closed=true;this.ws?.close();this.pending.clear();this.subs.clear();}
}

export const session=()=>fetch(CFG.apiBase+'/api/session',{credentials:'same-origin'}).then(r=>r.json());
export const accounts=()=>fetch(CFG.apiBase+'/api/accounts',{credentials:'same-origin'}).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.message||j.error||'Could not load Deriv accounts');return j;});

export async function streamTicks(symbol,onTick){
  const socket=await new DerivSocket(CFG.publicWs).open();
  const ack=await socket.send({ticks:symbol,subscribe:1},d=>{if(d.msg_type==='tick')onTick(d.tick);});
  return {socket,subscriptionId:ack.subscription?.id,stop:()=>socket.close()};
}
export async function loadCandles(symbol,granularity=60,count=120){
  const socket=await new DerivSocket(CFG.publicWs).open();
  try{
    const d=await socket.send({ticks_history:symbol,end:'latest',count,style:'candles',granularity});
    return (d.candles||[]).map(c=>({epoch:Number(c.epoch),open:Number(c.open),high:Number(c.high),low:Number(c.low),close:Number(c.close)}));
  }finally{socket.close();}
}
export async function openDemo(accountId){
  if(!accountId)throw new Error('Select a Deriv demo account first.');
  const r=await fetch(CFG.apiBase+'/api/otp',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountId})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.message||j.error||'Could not authorise demo WebSocket');
  if(!String(j.url||'').startsWith('wss://api.derivws.com/trading/v1/options/ws/demo?'))throw new Error('The server did not return a verified demo WebSocket URL.');
  return new DerivSocket(j.url).open();
}
const CONTRACTS={even:'DIGITEVEN',odd:'DIGITODD',over:'DIGITOVER',under:'DIGITUNDER',matches:'DIGITMATCH',differs:'DIGITDIFF'};
export async function tradeDigit(socket,{type,digit,stake,symbol='1HZ100V',currency='USD',limits={}}){
  if(!CONTRACTS[type])throw new Error('Unsupported Deriv digit contract.');
  if(!Number.isFinite(stake)||stake<=0||stake>Number(limits.maxStake??CFG.demoLimits.maxStake))throw new Error('Stake exceeds the configured demo risk limit.');
  const proposal={proposal:1,amount:stake,basis:'stake',contract_type:CONTRACTS[type],currency,duration:1,duration_unit:'t',underlying_symbol:symbol};
  if(['over','under','matches','differs'].includes(type))proposal.barrier=String(digit);
  const quote=await socket.send(proposal);if(!quote.proposal?.id)throw new Error('Deriv did not return a valid price proposal.');
  const bought=await socket.send({buy:quote.proposal.id,price:Number(quote.proposal.ask_price)});
  const contractId=bought.buy?.contract_id;if(!contractId)throw new Error('Deriv did not confirm the contract purchase.');
  return new Promise((resolve,reject)=>{
    let settled=false;const timeout=setTimeout(()=>{if(!settled){settled=true;reject(new Error('Timed out waiting for contract settlement; check Deriv portfolio before retrying.'));}},90000);
    socket.send({proposal_open_contract:1,contract_id:contractId,subscribe:1},d=>{
      const c=d.proposal_open_contract;if(!c)return;
      if(c.is_sold&&!settled){settled=true;clearTimeout(timeout);resolve({contractId,profit:Number(c.profit),status:c.status,buyPrice:Number(c.buy_price),sellPrice:Number(c.sell_price)});}
    }).catch(e=>{if(!settled){settled=true;clearTimeout(timeout);reject(e);}});
  });
}

// Derive the final displayed decimal digit from each live public tick.
export async function streamDigits(symbol, onDigit) {
  return streamTicks(symbol, tick => {
    const rawPrecision = Number(tick.pip_size);
    const precision = Number.isInteger(rawPrecision) ? Math.max(0, Math.min(10, rawPrecision)) : 2;
    const displayedQuote = Number(tick.quote).toFixed(precision);
    const match = displayedQuote.match(/(\d)$/);
    if (match) onDigit(Number(match[1]), tick);
  });
}
