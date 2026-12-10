const $ = id => document.getElementById(id);
const status = $('derivConnectionStatus');
if (status) {
  const area=$('derivAccountArea'), connect=$('connectDeriv'), refresh=$('refreshDerivAccounts'), disconnect=$('disconnectDeriv');
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function findAccounts(payload){
    const candidates=[payload?.data?.accounts,payload?.accounts,payload?.data,payload];
    for(const v of candidates) if(Array.isArray(v)) return v;
    return [];
  }
  function showAccounts(payload){
    const list=findAccounts(payload);
    if(!list.length){area.innerHTML='<p class="connection-note">Deriv authorisation is active, but no account list was returned. Check that your Deriv OAuth app has the required account-read permission.</p>';return;}
    const isDemoAccount=a=>{const raw=a.is_virtual??a.virtual;if(raw!==undefined&&raw!==null)return raw===true||raw===1||raw==='1'||String(raw).toLowerCase()==='true';return /demo|virtual/i.test(String(a.account_type||a.account_type_name||''));};
    const demoSelect=$('demoAcct');
    if(demoSelect){
      const demoItems=list.filter(isDemoAccount);
      demoSelect.innerHTML='<option value="">Select a Deriv demo account</option>'+demoItems.map(a=>{const id=String(a.account_id??a.loginid??a.id??'');return id?`<option value="${esc(id)}" data-currency="${esc(a.currency||'USD')}">${esc(a.currency||'')} · ••••${esc(id.slice(-4))}</option>`:''}).join('');
    }
    area.innerHTML='<p class="connection-note">Accounts returned by Deriv. Account identifiers are partially masked in this view.</p><div class="deriv-account-list">'+list.map(a=>{
      const id=String(a.account_id??a.loginid??a.id??'');
      const masked=id.length>5?'••••'+id.slice(-4):'Account';
      const currency=esc(a.currency||'');
      const balance=Number(a.balance);
      const balanceText=Number.isFinite(balance)?`${esc(currency)} ${balance.toFixed(2)}`:'Balance not supplied';
      const isDemo=isDemoAccount(a);
      return `<article class="deriv-account-card"><b>${isDemo?'Demo account':'Deriv account'}</b><small>${esc(masked)}${currency?' · '+currency:''}</small><div class="account-balance">${balanceText}</div><small>${isDemo?'Eligible for demo-only tools when supported':'Real account · trading disabled in NeuroTrade'}</small></article>`;
    }).join('')+'</div>';
  }
  async function load(){
    try{
      const s=await fetch('/api/session',{credentials:'same-origin'}).then(r=>r.json());
      if(!s.connected){status.textContent='NOT CONNECTED';connect.hidden=false;refresh.hidden=true;disconnect.hidden=true;area.innerHTML='<p class="connection-note">Connect your existing Deriv account to view account details. No NeuroTrade registration is required.</p>';return;}
      status.textContent='DERIV CONNECTED';connect.hidden=true;refresh.hidden=false;disconnect.hidden=false;
      const r=await fetch('/api/accounts',{credentials:'same-origin'});
      const j=await r.json();
      if(!r.ok) throw new Error(j.message||j.error||'Could not load Deriv accounts');
      showAccounts(j);
    }catch(e){area.innerHTML=`<p class="connection-note">${esc(e.message)}. You can reconnect or refresh the account list.</p>`;}
  }
  refresh?.addEventListener('click',load);
  disconnect?.addEventListener('click',async()=>{await fetch('/auth/logout',{method:'POST',credentials:'same-origin'});load();});
  load();
}
