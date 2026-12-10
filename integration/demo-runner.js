import {session,openDemo,tradeDigit} from './deriv-adapter.js';
const C=window.TRADEVANTA_CONFIG,$=id=>document.getElementById(id);const panel=$('demoPanel');
if(panel&&C.mode==='deriv-demo'){
 panel.hidden=false;
 session().then(s=>{$('demoStatus').textContent=s.connected?'DERIV CONNECTED':'NOT CONNECTED';}).catch(()=>{$('demoStatus').textContent='NOT CONNECTED';});
 let running=false,stopRequested=false;
 $('demoStop')?.addEventListener('click',()=>{stopRequested=true;$('demoRun').disabled=false;$('demoStatus').textContent='STOP REQUESTED';});
 $('demoRun').addEventListener('click',async()=>{
  if(running)return;const account=$('demoAcct').value;if(!account){$('demoLog').textContent='Select a demo account in the Deriv connection panel first.';return;}
  const risk={maxStake:Number($('demoMaxStake').value),dailyLoss:Number($('demoDailyLoss').value),maxTrades:Math.min(Number($('demoMaxTrades').value),C.demoLimits.maxTrades)};
  if(!Number.isFinite(risk.maxStake)||risk.maxStake<=0||risk.maxStake>C.demoLimits.maxStake||!Number.isFinite(risk.dailyLoss)||risk.dailyLoss<=0||!Number.isInteger(risk.maxTrades)||risk.maxTrades<1){$('demoLog').textContent='Invalid risk settings. Check stake, loss limit and trade count.';return;}
  if(!confirm(`Confirm DEMO execution only. Maximum stake ${risk.maxStake}; daily/session loss stop ${risk.dailyLoss}; maximum ${risk.maxTrades} trades. Continue?`))return;
  running=true;stopRequested=false;$('demoRun').disabled=true;$('demoStatus').textContent='CONNECTING DEMO';$('demoLog').textContent='';let socket,pnl=0,trades=0,consecutiveLosses=0;
  const log=m=>{$('demoLog').textContent+=m+'\n';};
  try{socket=await openDemo(account);$('demoStatus').textContent='DEMO AUTHORISED';const S=window.NEUROTRADE_GET_STRATEGY?.();if(!S)throw new Error('Strategy configuration unavailable.');if(S.contract.type==='custom')throw new Error('Custom strategy blocks are simulation-only.');
   let stake=Number(S.stake.base);for(let i=1;i<=risk.maxTrades&&!stopRequested;i++){
    if(stake>risk.maxStake)throw new Error('Next stake exceeds your maximum stake. Stopped before order.');
    const result=await tradeDigit(socket,{type:S.contract.type,digit:S.contract.digit,stake,symbol:$('marketSymbol')?.value||'1HZ100V',currency:$('demoAcct').selectedOptions[0]?.dataset.currency||'USD',limits:{maxStake:risk.maxStake}});
    trades++;pnl+=result.profit;consecutiveLosses=result.profit<0?consecutiveLosses+1:0;log(`#${i} ${result.status||'settled'} ${result.profit>=0?'+':''}${result.profit.toFixed(2)} | session P/L ${pnl.toFixed(2)} | loss streak ${consecutiveLosses}/5`);
    if(consecutiveLosses>=5){log('SAFETY BREAK: 5 consecutive losses. No further demo trades will be placed.');break;}
    if(pnl<=-risk.dailyLoss){log('Loss limit reached. No further trades will be placed.');break;}
    if(pnl>=Number(S.stop.tp)||-pnl>=Number(S.stop.sl)){log('Strategy stop rule reached.');break;}
    stake=result.profit<0&&S.stake.type==='increase'?stake*Number(S.stake.mult):Number(S.stake.base);
   }
   log(`Finished: ${trades} settled trades; session P/L ${pnl.toFixed(2)}. Check Deriv portfolio for the authoritative account record.`);
  }catch(e){log('Stopped: '+e.message);$('demoStatus').textContent='DEMO ERROR';}
  finally{socket?.close();running=false;$('demoRun').disabled=false;if(!stopRequested&&$('demoStatus').textContent!=='DEMO ERROR')$('demoStatus').textContent='DEMO SESSION ENDED';}
 });
}
