// Cashier bar: shows a PRACTICE balance in KES and lets the user add practice funds.
// Virtual only: no payment is taken and no real money moves (config.execution.realMoneyEnabled is false).
(() => {
  if (document.querySelector('.cashier-bar')) return;
  const KEY = 'neurotrade.cashier.v1', DEFAULT = 10000, MAX = 1000000;
  const load = () => { try { const n = Number(JSON.parse(localStorage.getItem(KEY)).balance); return Number.isFinite(n) ? n : DEFAULT; } catch { return DEFAULT; } };
  let balance = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ balance })); } catch { /* in-memory only */ } };
  const fmt = n => n.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const bar = document.createElement('div');
  bar.className = 'cashier-bar';
  bar.innerHTML = `
    <span class="cb-methods" aria-hidden="true"><span class="cb-chip">KSH</span><span class="cb-chip card">CARD</span></span>
    <span class="cb-phone" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11 11 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.6 3.6a1 1 0 0 1-.25 1z"/></svg></span>
    <span class="cb-title"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/></svg>Cashier</span>
    <span class="cb-spacer"></span>
    <button type="button" class="cb-deposit" id="cbDeposit">Deposit</button>
    <span class="cb-menu"><button type="button" class="cb-bal" id="cbBal" aria-haspopup="true" aria-expanded="false"><span class="cb-flag" aria-hidden="true"></span><span id="cbAmt"></span><span>KES</span><span aria-hidden="true">⌄</span></button>
      <div class="cb-pop" id="cbPop" role="menu"><button type="button" id="cbReset" role="menuitem">Reset practice balance</button></div></span>`;
  const modal = document.createElement('div');
  modal.className = 'cb-modal';
  modal.innerHTML = `<div class="cb-card" role="dialog" aria-modal="true" aria-labelledby="cbT"><h3 id="cbT">Add practice funds</h3>
    <p>Practice balance only. No payment is taken and no real money moves.</p>
    <div class="cb-amts"><button type="button" data-a="1000">1,000</button><button type="button" data-a="5000">5,000</button><button type="button" data-a="10000">10,000</button></div>
    <input id="cbIn" type="number" min="1" step="1" inputmode="numeric" placeholder="Amount in KES">
    <div class="cb-row"><button type="button" class="cb-cancel" id="cbNo">Cancel</button><button type="button" class="cb-ok" id="cbYes">Add</button></div></div>`;

  const util = document.querySelector('.utility-bar');
  if (util) util.insertAdjacentElement('afterend', bar); else document.body.prepend(bar);
  document.body.appendChild(modal);

  const $ = id => document.getElementById(id);
  const render = () => { $('cbAmt').textContent = fmt(balance); };
  const set = n => { balance = Math.max(0, Math.round(n * 100) / 100); save(); render(); window.dispatchEvent(new CustomEvent('neurotrade:balance', { detail: { balance, currency: 'KES' } })); };
  const open = () => { modal.classList.add('open'); $('cbIn').value = ''; $('cbIn').focus(); };
  const close = () => modal.classList.remove('open');

  $('cbDeposit').onclick = open;
  $('cbNo').onclick = close;
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); pop.classList.remove('open'); } });
  modal.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { $('cbIn').value = b.dataset.a; });
  $('cbYes').onclick = () => {
    const a = Number($('cbIn').value);
    if (!Number.isFinite(a) || a <= 0) { $('cbIn').focus(); return; }
    set(Math.min(MAX, balance + a)); close();
  };
  const pop = $('cbPop');
  $('cbBal').onclick = e => { e.stopPropagation(); const o = pop.classList.toggle('open'); $('cbBal').setAttribute('aria-expanded', o); };
  document.addEventListener('click', () => pop.classList.remove('open'));
  $('cbReset').onclick = () => set(DEFAULT);
  window.NeuroTradeCashier = { get balance() { return balance; }, set };
  render();
})();
