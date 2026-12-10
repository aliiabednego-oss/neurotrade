import { MARKETS, get, onTick, onStatus, getStatus } from './tick-hub.js';
import * as Store from './results-store.js';
import * as Safety from './safety.js';

/*
 * NeuroTrade V9.2: Live Trading Signals + block builder.
 * Signals are a transparent frequency read of the last digits of each Volatility (1s) market.
 * "Confidence" is the share of recent digits on the leading side. It is NOT a win probability:
 * last digits are random. Everything here is PAPER trading; nothing is sent to Deriv.
 * Load Signal (and every bot card) opens the same block builder, then runs on paper.
 */
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CFGL = window.TRADEVANTA_CONFIG || {};
const MAX_STAKE = Number(CFGL.demoLimits?.maxStake ?? 5);
const RETURN = 0.95;
const FAM = {
  eo: { name: 'Even / Odd', types: ['even', 'odd'] },
  ou: { name: 'Over / Under', types: ['over', 'under'], barrier: true },
  md: { name: 'Matches / Differs', types: ['matches', 'differs'], barrier: true },
  rf: { name: 'Rise / Fall', types: ['rise', 'fall'] }
};
const CATNAME = { ou: 'Over / Under', eo: 'Even / Odd', md: 'Matches / Differs', xm: 'Cross-market', rf: 'Rise / Fall', ai: 'Frequency Rules', my: 'My bots' };
const NAME = { over: 'Over', under: 'Under', matches: 'Matches', differs: 'Differs', even: 'Even', odd: 'Odd', rise: 'Rise', fall: 'Fall' };
const hasB = t => t === 'over' || t === 'under' || t === 'matches' || t === 'differs';
const famOf = t => Object.keys(FAM).find(k => FAM[k].types.includes(t));
const pOf = (t, b) => ({ over: (9 - b) / 10, under: b / 10, matches: .1, differs: .9, even: .5, odd: .5, rise: .5, fall: .5 }[t]);
const label = (t, b) => `${NAME[t]}${hasB(t) ? ' ' + b : ''}`;
const wins = (t, b, d, q, entry) => ({ over: d > b, under: d < b, matches: d === b, differs: d !== b, even: d % 2 === 0, odd: d % 2 === 1, rise: q > entry, fall: q < entry }[t]);

/* ---------------- Live Trading Signals ---------------- */
const CANDS = [
  { k: 'even', type: 'even', label: 'Even', f: d => d % 2 === 0 },
  { k: 'odd', type: 'odd', label: 'Odd', f: d => d % 2 === 1 },
  { k: 'over4', type: 'over', barrier: 4, label: 'Over 4', f: d => d > 4 },
  { k: 'under5', type: 'under', barrier: 5, label: 'Under 5', f: d => d < 5 }
];
let win = 1000, sigs = {};
function analyse(m) {
  const d = get(m.symbol).digits.slice(-win), n = d.length;
  if (n < 30) return null;
  const counts = Array(10).fill(0); d.forEach(x => counts[x]++);
  const sh = Object.fromEntries(CANDS.map(c => [c.k, d.filter(c.f).length / n * 100]));
  const best = CANDS.reduce((a, c) => sh[c.k] > sh[a.k] ? c : a, CANDS[0]);
  const z = (sh[best.k] / 100 - .5) / Math.sqrt(.25 / n);
  return { m, n, counts, sh, best, conf: Math.round(sh[best.k]), z };
}
function buildCards() {
  const g = $('lsGrid'); if (!g) return;
  g.innerHTML = MARKETS.map(m => `<article class="ls-card" data-sym="${m.symbol}" style="--c:${m.color}">
    <div class="ls-top"><span class="ls-rank js-rank">#–</span><b class="ls-sig js-sig">Waiting</b></div>
    <div class="ls-mkt">${esc(m.name)} Index</div>
    <div class="ls-conf"><span>Confidence</span><b class="js-conf">–</b></div><div class="ls-bar"><i class="js-bar"></i></div>
    <dl class="ls-rows">${CANDS.map(c => `<div><dt>${c.label}</dt><dd class="js-${c.k}">–</dd></div>`).join('')}</dl>
    <button type="button" class="ls-more" aria-expanded="false">▼ Show details</button>
    <div class="ls-details" hidden><div class="ls-digs">${Array.from({ length: 10 }, (_, d) => `<div><i class="js-dg${d}"></i><b>${d}</b></div>`).join('')}</div><p class="js-note"></p></div>
    <button type="button" class="ls-load js-load" disabled>⚡ Load signal</button></article>`).join('');
}
function updateCards() {
  const rows = MARKETS.map(analyse), ready = rows.filter(Boolean);
  sigs = Object.fromEntries(ready.map(r => [r.m.symbol, r]));
  const cnt = $('lsCount'); if (cnt) cnt.textContent = `${ready.length} live signal${ready.length === 1 ? '' : 's'}`;
  const order = [...ready].sort((a, b) => b.conf - a.conf).map(r => r.m.symbol);
  document.querySelectorAll('.ls-card').forEach(card => {
    const r = sigs[card.dataset.sym], q = s => card.querySelector(s);
    if (!r) return;
    card.style.order = order.indexOf(card.dataset.sym);
    q('.js-rank').textContent = '#' + (order.indexOf(card.dataset.sym) + 1);
    q('.js-sig').textContent = r.best.label;
    q('.js-conf').textContent = r.conf + '%';
    q('.js-bar').style.width = Math.max(0, Math.min(100, r.sh[r.best.k])) + '%';
    CANDS.forEach(c => { const e = q('.js-' + c.k); e.textContent = r.sh[c.k].toFixed(1) + '%'; e.classList.toggle('is-lead', c.k === r.best.k); });
    const peak = Math.max(...r.counts, 1);
    r.counts.forEach((v, d) => { q('.js-dg' + d).style.height = Math.max(4, v / peak * 100) + '%'; q('.js-dg' + d).title = `Digit ${d}: ${(v / r.n * 100).toFixed(1)}%`; });
    q('.js-note').textContent = `${r.n} ticks. Lead is ${r.z.toFixed(1)} standard errors from 50%. ${Math.abs(r.z) < 2 ? 'That is within normal random variation, so it is not a reliable edge.' : 'Unusual in a short window, but digits are random and it can fade.'}`;
    const b = q('.js-load'); b.disabled = false; b.textContent = `⚡ Load ${r.best.label} Signal`;
  });
}
let t1 = null; const sched = () => { if (!t1) t1 = setTimeout(() => { t1 = null; updateCards(); }, 900); };
document.addEventListener('click', e => {
  const more = e.target.closest('.ls-more');
  if (more) { const det = more.nextElementSibling, open = det.hidden; det.hidden = !open; more.setAttribute('aria-expanded', String(open)); more.textContent = open ? '▲ Hide details' : '▼ Show details'; return; }
  const ld = e.target.closest('.ls-load');
  if (ld) { const r = sigs[ld.closest('.ls-card').dataset.sym]; if (r) openBuilder({ kind: 'signal', symbol: r.m.symbol, type: r.best.type, barrier: r.best.barrier ?? 5, title: `${r.best.label} signal · ${r.m.name}` }); }
});
document.addEventListener('change', e => { if (e.target.id === 'lsWindow') { win = Number(e.target.value) || 1000; updateCards(); } });
buildCards(); updateCards(); onStatus(sched);

/* ---------------- paper runner for loaded signals ---------------- */
let runner = null;
function runnerTick(t) {
  if (!runner || t.symbol !== runner.cfg.symbol) return;
  const c = runner.cfg;
  const left = [];
  runner.pending.forEach(tr => {
    if (t.no < tr.settleNo) { left.push(tr); return; }
    const won = !!wins(tr.type, tr.barrier, t.digit, t.quote, tr.entry), p = pOf(tr.type, tr.barrier);
    Store.recordTrade({ source: runner.source, label: runner.name, family: 'Live signals', won, stake: tr.stake, p });
    try { Safety.recordResult?.(won); } catch { /* ignore */ }
    runner.pnl += won ? tr.stake * (RETURN / p - 1) : -tr.stake; runner.trades++; runner.wins += won ? 1 : 0;
    runner.loseRun = won ? 0 : runner.loseRun + 1;
  });
  runner.pending = left;
  if (!runner.running) return;
  if (runner.loseRun >= 5) { runner.running = false; runner.halted = 'Safety break: 5 losses in a row'; }
  else if (runner.pnl <= -Math.abs(c.sl)) { runner.running = false; runner.halted = `Stop loss hit ($${Math.abs(c.sl)} virtual)`; }
  else if (c.tp != null && runner.pnl >= c.tp) { runner.running = false; runner.halted = `Take profit reached ($${c.tp} virtual)`; }
  else if (runner.trades >= c.runs) { runner.running = false; runner.halted = `Run limit of ${c.runs} trades reached`; }
  if (!runner.running || runner.pending.length) return;
  let block = ''; try { block = Safety.blockReason?.() || ''; } catch { /* ignore */ }
  if (block) { runner.running = false; runner.halted = 'Paused: ' + String(block); return; }
  runner.pending.push({ type: c.type, barrier: c.barrier, entry: t.quote, stake: c.stake, settleNo: t.no + c.duration });
}
onTick(runnerTick);

/* ---------------- block builder ---------------- */
let spec = null, cfg = null, modal = null, timer = null;
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && v !== '' ? n : d; };
const secs = () => `<div class="bb-menu"><button type="button" class="bb-quick" disabled>Quick strategy</button><div class="bb-mt">Blocks menu</div><a data-go="trade">Trade parameters</a><a data-go="buy">Purchase conditions</a><a data-go="sell">Sell conditions (optional)</a><a data-go="restart">Restart trading conditions</a></div>`;
const mOpts = sel => MARKETS.map(m => `<option value="${m.symbol}"${m.symbol === sel ? ' selected' : ''}>${esc(m.name)} Index</option>`).join('');
function blocks() {
  const isSig = spec.kind === 'signal', fam = FAM[cfg.family];
  const tradeType = isSig
    ? `<select data-f="family">${Object.entries(FAM).map(([k, v]) => `<option value="${k}"${k === cfg.family ? ' selected' : ''}>${v.name}</option>`).join('')}</select>`
    : `<span class="bb-val">${esc(CATNAME[spec.bot.cat])}</span>`;
  const contract = isSig
    ? `<select data-f="type">${fam.types.map(t => `<option value="${t}"${t === cfg.type ? ' selected' : ''}>${NAME[t]}</option>`).join('')}</select>${fam.barrier ? `<span class="bb-lbl">Barrier</span><select data-f="barrier">${Array.from({ length: 10 }, (_, d) => `<option${d === cfg.barrier ? ' selected' : ''}>${d}</option>`).join('')}</select>` : ''}`
    : `<span class="bb-val">${esc(spec.bot.chips.filter(c => !/win/i.test(c)).join(' · '))} (set by the entry rule)</span>`;
  const buy = isSig
    ? `<div class="bb-row"><span class="bb-lbl">Purchase</span><b class="bb-pill">${esc(label(cfg.type, cfg.barrier))}</b></div><div class="bb-row bb-sub">Buys one contract per cycle on the loaded signal side</div>`
    : `<div class="bb-row bb-if"><span class="bb-lbl">if</span><span class="bb-cond">${esc(spec.bot.rule)}</span></div><div class="bb-row"><span class="bb-lbl">then Purchase</span><b class="bb-pill">${esc(spec.bot.chips.filter(c => !/win/i.test(c))[0] || 'contract')}</b></div>`;
  return `<div class="bb-col">
   <div class="bb-block" id="bb-trade"><div class="bb-bh">1. Trade parameters</div><div class="bb-rows">
     <div class="bb-row"><span class="bb-lbl">Market:</span><span class="bb-chip">Derived</span><span class="bb-gt">&gt;</span><span class="bb-chip">Continuous Indices</span><span class="bb-gt">&gt;</span><select data-f="symbol">${mOpts(cfg.symbol)}</select></div>
     <div class="bb-row"><span class="bb-lbl">Trade Type:</span>${tradeType}</div>
     <div class="bb-row"><span class="bb-lbl">Contract Type:</span>${contract}</div>
     <div class="bb-row"><span class="bb-lbl">Candle interval:</span><span class="bb-val">1 tick (1s index)</span></div>
     <div class="bb-row"><span class="bb-lbl">Restart last trade on error:</span><span class="bb-check">✓</span></div>
     <div class="bb-sec">Run once at start: <em>fill these in, then press Run</em></div>
     <div class="bb-row"><span class="bb-lbl">set</span><span class="bb-chip">Stake (USD)</span><span class="bb-lbl">to</span><input type="number" data-f="stake" min="0.35" max="${MAX_STAKE}" step="0.01" value="${cfg.stake}"></div>
     <div class="bb-row"><span class="bb-lbl">set</span><span class="bb-chip">Stop loss (USD)</span><span class="bb-lbl">to</span><input type="number" data-f="sl" min="1" step="1" value="${cfg.sl}"></div>
     <div class="bb-row"><span class="bb-lbl">set</span><span class="bb-chip">Take profit (USD)</span><span class="bb-lbl">to</span><input type="number" data-f="tp" min="1" step="1" placeholder="off" value="${cfg.tp ?? ''}"></div>
     <div class="bb-row"><span class="bb-lbl">set</span><span class="bb-chip">Number of runs</span><span class="bb-lbl">to</span><input type="number" data-f="runs" min="1" max="500" step="1" value="${cfg.runs}"></div>
     <div class="bb-sec">Trade options:</div>
     <div class="bb-row"><span class="bb-lbl">Duration:</span>${isSig ? `<select data-f="duration">${[1, 2, 3, 4, 5].map(n => `<option${n === cfg.duration ? ' selected' : ''}>${n}</option>`).join('')}</select>` : '<span class="bb-val">1</span>'}<span class="bb-chip">Ticks</span><span class="bb-lbl">Stake: USD</span><span class="bb-chip">Stake</span></div>
   </div></div>
   <div class="bb-block" id="bb-buy"><div class="bb-bh">2. Purchase conditions</div><div class="bb-rows">${buy}</div></div></div>
  <div class="bb-col">
   <div class="bb-block bb-sell" id="bb-sell"><div class="bb-bh">3. Sell conditions</div><div class="bb-rows"><div class="bb-row bb-if"><span class="bb-lbl">if</span><span class="bb-chip">Sell is available</span><span class="bb-lbl">then</span></div><div class="bb-row bb-sub">Tick contracts settle by themselves on the exit tick</div></div></div>
   <div class="bb-block bb-sell" id="bb-restart"><div class="bb-bh">4. Restart trading conditions</div><div class="bb-rows"><div class="bb-row"><b class="bb-pill">Trade again</b></div><div class="bb-row bb-sub">Stops at take profit, stop loss, run limit or 5 losses in a row</div></div></div></div>`;
}
function running() { return spec.kind === 'signal' ? !!(runner && runner.running && runner.key === spec.key) : window.NeuroTradeArena.running(spec.bot.id); }
function statusText() {
  if (spec.kind === 'signal') {
    const r = runner && runner.key === spec.key ? runner : null;
    if (!r) return 'Not running. Fill in the blocks, then press Run bot.';
    return `${r.running ? 'Running' : r.halted || 'Stopped'} · ${r.trades} trade${r.trades === 1 ? '' : 's'} · Net ${r.pnl < 0 ? '−' : '+'}$${Math.abs(r.pnl).toFixed(2)}`;
  }
  const A = window.NeuroTradeArena, sc = Store.getAll()[spec.bot.id], n = sc?.n || 0, pnl = sc?.pnl || 0;
  return `${A.running(spec.bot.id) ? 'Running' : A.halted(spec.bot.id) || 'Not running'} · ${n} trade${n === 1 ? '' : 's'} recorded · Net ${pnl < 0 ? '−' : '+'}$${Math.abs(pnl).toFixed(2)}`;
}
function paintStatus() {
  if (!modal || modal.hidden) return;
  const s = $('bbStatus'); if (s) s.textContent = statusText();
  const b = $('bbRun'); if (b) { const on = running(); b.textContent = on ? 'Stop' : (spec.kind === 'signal' && runner?.key === spec.key && runner.halted ? 'Run again' : 'Run bot (paper)'); b.classList.toggle('is-stop', on); }
}
function ensureModal() {
  if (modal) return;
  modal = document.createElement('div'); modal.className = 'bb-modal'; modal.id = 'bbModal'; modal.hidden = true;
  modal.innerHTML = `<div class="bb-card" role="dialog" aria-modal="true" aria-labelledby="bbTitle">
   <header class="bb-head"><div><small>BOT BUILDER</small><b id="bbTitle"></b></div><span class="bb-tag">PAPER ONLY</span><button type="button" class="bb-x" id="bbClose" aria-label="Close">×</button></header>
   <div class="bb-body">${secs()}<div class="bb-canvas" id="bbCanvas"></div></div>
   <footer class="bb-foot">
     <p class="bb-status" id="bbStatus" role="status"></p>
     <div class="bb-actions"><button type="button" class="bb-btn ghost" id="bbDone">Close</button><button type="button" class="bb-btn primary" id="bbRun">Run bot (paper)</button></div>
     <p class="bb-note">Digits are random and every block combination has a negative expected return. Paper trades use virtual dollars only. Stake is capped at ${MAX_STAKE}.</p>
   </footer></div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => {
    if (e.target === modal || e.target.closest('#bbClose') || e.target.closest('#bbDone')) { closeBuilder(); return; }
    const go = e.target.closest('[data-go]'); if (go) { const el = $('bb-' + go.dataset.go); el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); el?.classList.add('is-flash'); setTimeout(() => el?.classList.remove('is-flash'), 900); return; }
    if (e.target.closest('#bbRun')) toggleRun();
  });
  modal.addEventListener('change', e => {
    const f = e.target.dataset?.f; if (!f) return;
    readField(f, e.target.value);
    if (['family', 'type', 'barrier', 'symbol', 'duration'].includes(f)) { $('bbCanvas').innerHTML = blocks(); }
    paintStatus();
  });
  modal.addEventListener('input', e => { const f = e.target.dataset?.f; if (f && e.target.tagName === 'INPUT') readField(f, e.target.value); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal && !modal.hidden) closeBuilder(); });
}
function readField(f, v) {
  if (f === 'family') { cfg.family = v; cfg.type = FAM[v].types[0]; if (FAM[v].barrier && !(cfg.barrier >= 0)) cfg.barrier = 5; }
  else if (f === 'type') cfg.type = v;
  else if (f === 'barrier') cfg.barrier = Number(v);
  else if (f === 'symbol') cfg.symbol = v;
  else if (f === 'duration') cfg.duration = Number(v);
  else if (f === 'stake') cfg.stake = Math.min(MAX_STAKE, Math.max(0.35, num(v, 1)));
  else if (f === 'tp') cfg.tp = v === '' ? null : Math.max(1, num(v, 10));
  else if (f === 'sl') cfg.sl = Math.max(1, num(v, 10));
  else if (f === 'runs') cfg.runs = Math.min(500, Math.max(1, Math.round(num(v, 30))));
}
function toggleRun() {
  if (running()) {
    if (spec.kind === 'signal') runner.running = false; else window.NeuroTradeArena.stop(spec.bot.id);
    paintStatus(); return;
  }
  cfg.stake = Math.min(MAX_STAKE, Math.max(0.35, cfg.stake));
  if (spec.kind === 'signal') {
    const name = `Signal · ${label(cfg.type, cfg.barrier)} · ${MARKETS.find(m => m.symbol === cfg.symbol).short}`;
    runner = { key: spec.key, cfg: { ...cfg }, source: `signal-${cfg.type}${hasB(cfg.type) ? cfg.barrier : ''}-${cfg.symbol}`, name, running: true, pending: [], pnl: 0, trades: 0, wins: 0, loseRun: 0, halted: '' };
  } else {
    const A = window.NeuroTradeArena;
    A.saveConfig(spec.bot.id, { stake: cfg.stake, sl: cfg.sl, tp: cfg.tp, trades: cfg.runs });
    A.setSymbol(cfg.symbol); A.start(spec.bot.id);
  }
  paintStatus();
}
function openBuilder(s) {
  const A = window.NeuroTradeArena;
  if (s.kind === 'bot') {
    const bot = A?.bots.find(b => b.id === s.bot); if (!bot) return;
    const saved = A.config(bot.id);
    spec = { kind: 'bot', bot }; cfg = { symbol: A.symbol(), family: bot.cat === 'ai' ? 'ou' : bot.cat, stake: saved.stake ?? 1, tp: saved.tp ?? null, sl: saved.sl ?? 10, runs: saved.trades ?? 200 };
    s.title = bot.name;
  } else {
    spec = { kind: 'signal', key: `${s.symbol}|${s.type}|${s.barrier}`, symbol: s.symbol };
    const prev = runner && runner.key === spec.key ? runner.cfg : null;
    if (runner?.running && runner.key !== spec.key) { runner.running = false; runner.halted = 'Stopped: another signal was loaded'; }
    cfg = prev ? { ...prev } : { symbol: s.symbol, family: famOf(s.type), type: s.type, barrier: s.barrier, duration: 1, stake: 1, tp: null, sl: 10, runs: 30 };
  }
  ensureModal();
  $('bbTitle').textContent = s.title;
  $('bbCanvas').innerHTML = blocks();
  modal.hidden = false; document.body.classList.add('bb-open');
  clearInterval(timer); timer = setInterval(paintStatus, 700); paintStatus();
  $('bbRun').focus();
}
function closeBuilder() { if (modal) modal.hidden = true; document.body.classList.remove('bb-open'); clearInterval(timer); }
window.addEventListener('nt:open-builder', e => { if (e.detail?.bot) openBuilder({ kind: 'bot', bot: e.detail.bot }); });
window.NeuroTradeSignals = { open: openBuilder, get: () => sigs };
