import { MARKETS, get, onTick, onStatus, getStatus } from './tick-hub.js';
import * as Store from './results-store.js';
import { BOTS as CURATED_BOTS } from './bot-catalogue.js';
import { load as loadCustom, compile as compileCustom } from './custom-bots.js';

/*
 * NeuroTrade Bot Library: 20 curated, rule-based PAPER bots, selected for clear entry logic and testability.
 * These are educational rule engines, not AI forecasts or verified profitable systems.
 * Every trade is virtual and lasts 1 tick: a trade opened on tick n settles on tick n+1.
 * Entry rules mirror what traders use (digit-share filters, streaks, switchers, recovery). Last digits of Volatility
 * indices are random, so no rule can create an edge, and each bot's scorecard shows that honestly.
 */
const $ = id => document.getElementById(id);
const STAKE = 1, MAX_TRADES = 200, RETURN = 0.95;
/* Per-bot settings saved by the Bot Builder: stake, take-profit, stop-loss, number of runs. */
const CFG_KEY = 'edt.botcfg.v1';
const loadCfg = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch { return {}; } };
const cfgLine = id => { const c = loadCfg()[id] || {}; return `Stake $${c.stake ?? STAKE} · Stop-loss $${c.sl ?? Math.abs(CURATED_BOTS.find(b => b.id === id)?.stop ?? -10)} · Take-profit ${c.tp != null ? '$' + c.tp : 'off'} · ${c.trades ?? MAX_TRADES} runs`; };

const CATS = [
  { id: 'ou', name: 'Over / Under', color: '#0b5cff' },
  { id: 'eo', name: 'Even / Odd', color: '#6d3df2' },
  { id: 'md', name: 'Matches / Differs', color: '#0e9f8e' },
  { id: 'rf', name: 'Rise / Fall', color: '#e08a00' },
  { id: 'xm', name: 'Cross-market', color: '#0f766e' },
  { id: 'ai', name: 'Frequency Rules', color: '#16a34a' },
  { id: 'my', name: 'My bots', color: '#c2410c' }
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

/* ---- contract maths ---- */
const pOf = (type, b) => ({ over: (9 - b) / 10, under: b / 10, matches: 0.1, differs: 0.9, even: 0.5, odd: 0.5, rise: 0.5, fall: 0.5 }[type]);
const NAME = { over: 'OVER', under: 'UNDER', matches: 'MATCHES', differs: 'DIFFERS', even: 'EVEN', odd: 'ODD', rise: 'RISE', fall: 'FALL' };
const hasB = t => t === 'over' || t === 'under' || t === 'matches' || t === 'differs';
const lbl = c => `${NAME[c.type]}${hasB(c.type) ? ' ' + c.barrier : ''}`;
function settle(tr, tick) {
  switch (tr.type) {
    case 'over': return tick.digit > tr.barrier;
    case 'under': return tick.digit < tr.barrier;
    case 'matches': return tick.digit === tr.barrier;
    case 'differs': return tick.digit !== tr.barrier;
    case 'even': return tick.digit % 2 === 0;
    case 'odd': return tick.digit % 2 === 1;
    case 'rise': return tick.quote > tr.entry;
    case 'fall': return tick.quote < tr.entry;
    default: return false;
  }
}

/* ---- digit helpers (newest digit last) ---- */
const counts = (d, n) => { const c = Array(10).fill(0); d.slice(-n).forEach(x => c[x]++); return c; };
const share = (d, n, pred) => { const w = d.slice(-n); return w.length ? w.filter(pred).length / w.length : 0; };
const pct = (d, n, digit) => { const w = d.slice(-n); return w.length ? w.filter(x => x === digit).length / w.length * 100 : 0; };
const lastN = (d, n) => d.slice(-n);
const moves = (q, n) => { const l = q.slice(-(n + 1)); return l.length < n + 1 ? null : l.slice(1).map((v, i) => v - l[i]); };
const T = (type, barrier) => ({ type, barrier });

/* ---- the library ---- */
const BOTS = [...CURATED_BOTS, ...loadCustom().map(compileCustom)];

/* ---- run state ---- */
const fresh = () => ({ running: false, pending: null, cool: 0, pnl: 0, trades: 0, halted: '', recover: false, flip: false, ls: 0, consecutiveLosses: 0, mult: 1, mem: {} });
const state = Object.fromEntries(BOTS.map(b => [b.id, fresh()]));
const startBot = id => { Object.assign(state[id], fresh(), { running: true }); };
let symbol = '1HZ25V', tab = 'all', query = '';

/* Other markets' digits, for cross-market bots. */
const mkCtx = () => ({ markets: Object.fromEntries(MARKETS.map(m => [m.symbol, get(m.symbol).digits])) });

function onT(t) {
  if (t.symbol !== symbol) return;
  const hub = get(symbol), ctx = mkCtx();
  const cfgs = loadCfg();
  BOTS.forEach(bot => {
    const st = state[bot.id]; if (!st.running) return;
    const cfg = cfgs[bot.id] || {};
    const stop = cfg.sl != null ? -Math.abs(cfg.sl) : (bot.stop ?? -10), maxTrades = cfg.trades ?? MAX_TRADES;
    if (st.pending) {
      const results = [];
      st.pending.forEach(tr => {
        const won = settle(tr, t), p = tr.type === 'rise' || tr.type === 'fall' ? 0.5 : pOf(tr.type, tr.barrier);
        Store.recordTrade({ source: bot.id, label: bot.name, family: CAT[bot.cat].name, won, stake: tr.stake, p });
        st.pnl += won ? tr.stake * (RETURN / p - 1) : -tr.stake; st.trades++;
        st.consecutiveLosses = won ? 0 : st.consecutiveLosses + 1;
        results.push(won);
      });
      if (bot.recovery && !bot.after) st.recover = results.some(w => !w);
      if (bot.after) bot.after(results, st);
      st.pending = null; st.cool = bot.cool;
      if (st.consecutiveLosses >= 5) { st.running = false; st.halted = 'Safety break: 5 consecutive losses'; }
      else if (st.pnl <= stop) { st.running = false; st.halted = `Stop-loss hit ($${Math.abs(stop)} virtual)`; }
      else if (cfg.tp != null && st.pnl >= cfg.tp) { st.running = false; st.halted = `Take-profit reached ($${cfg.tp} virtual)`; }
      else if (st.trades >= maxTrades) { st.running = false; st.halted = `Run limit of ${maxTrades} trades reached`; }
    } else if (st.cool > 0) st.cool--;
    else {
      const sig = bot.decide(hub.digits, hub.quotes, st, ctx);
      if (sig) { const arr = Array.isArray(sig) ? sig : [sig]; const stake = cfg.stake ?? (bot.stake ? bot.stake(st) : STAKE); st.pending = arr.map(a => ({ ...a, entry: t.quote, stake })); }
    }
  });
  schedule();
}

/* ---- UI ---- */
const fmt = v => (v < 0 ? '−' : v > 0 ? '+' : '') + '$' + Math.abs(v).toFixed(2);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const visible = () => BOTS.filter(b => (tab === 'all' || b.cat === tab) && (!query || (b.name + ' ' + b.tag + ' ' + CAT[b.cat].name).toLowerCase().includes(query)));

function cardHtml(bot) {
  return `<article class="bot-card${bot.warn ? ' is-warn' : ''}" data-bot="${bot.id}" style="--ac:${CAT[bot.cat].color}" title="${esc(bot.rule)}">
    <div class="bot-top"><h3>${esc(bot.name)}</h3><span class="bot-fam">${CAT[bot.cat].name}</span></div>
    <div class="bot-chips">${bot.chips.filter(c => !/\d+%\s*win|~50%\s*win/i.test(c)).map(c => `<span>${esc(c)}</span>`).join('')}</div>
    <p class="bot-rule">${esc(bot.rule)}</p>
    <div class="bot-line" role="status"><i class="bot-dot"></i><span class="js-line"></span></div>
    ${bot.extra ? '<div class="bot-extra js-extra"></div>' : ''}
    <div class="bot-gauge"><div class="bg-track"><i class="bg-win js-gw"></i><u class="bg-be js-gb" hidden></u></div><div class="bg-legend"><span>Win rate <b class="js-wr">–</b></span><span>Break-even <b class="js-be">–</b></span></div></div>
    <dl class="bot-stats"><div><dt>Trades</dt><dd class="js-n">0</dd></div><div><dt>Net</dt><dd class="js-pnl">–</dd></div></dl>
    <small class="bot-cfg">${cfgLine(bot.id)}</small>
    <button type="button" class="bot-btn js-btn" data-bot-toggle="${bot.id}">Load bot</button></article>`;
}
function scannerHtml() {
  return `<article class="bot-card is-scanner" data-bot="scanner" style="--ac:#0a2540">
    <div class="bot-top"><h3>AI Market Scanner</h3><span class="bot-fam">Over / Under</span></div>
    <div class="bot-chips"><span>Signal + manual</span><span>Live desk</span></div>
    <p class="bot-rule">Reads 5 ticks, names a contract, counts down to entry.</p>
    <div class="bot-line"><i class="bot-dot"></i><span>Runs on the desk above</span></div>
    <div class="bot-gauge"><div class="bg-track"><i class="bg-win js-gw"></i><u class="bg-be js-gb" hidden></u></div><div class="bg-legend"><span>Win rate <b class="js-wr">–</b></span><span>Break-even <b class="js-be">–</b></span></div></div>
    <dl class="bot-stats"><div><dt>Trades</dt><dd class="js-n">0</dd></div><div><dt>Net</dt><dd class="js-pnl">–</dd></div></dl>
    <a class="bot-btn" href="#ai-scanner">Open the desk</a></article>`;
}
let builtKey = '';
function build() {
  const grid = $('botGrid'); if (!grid) return;
  const list = visible(), key = tab + '|' + query + '|' + list.map(b => b.id).join(',');
  if (key === builtKey) return; builtKey = key;
  grid.innerHTML = (tab === 'all' && !query ? scannerHtml() : '') + list.map(cardHtml).join('') || '<p class="note">No bots match your search.</p>';
  const tabs = $('botTabs');
  if (tabs) tabs.innerHTML = [{ id: 'all', name: 'All bots', n: BOTS.length }, ...CATS.filter(c => BOTS.some(b => b.cat === c.id)).map(c => ({ ...c, n: BOTS.filter(b => b.cat === c.id).length }))]
    .map(c => `<button type="button" role="tab" aria-selected="${c.id === tab}" class="bot-tab${c.id === tab ? ' is-on' : ''}" data-tab="${c.id}" style="--tc:${c.color || '#0a2540'}">${c.name}<em>${c.n}</em></button>`).join('');
}
function setGauge(card, sc) {
  const n = sc?.n || 0, wr = n ? sc.wins / n * 100 : null, be = n ? sc.sumP / n / RETURN * 100 : null, pnl = sc ? sc.pnl : 0;
  const q = s => card.querySelector(s);
  q('.js-n').textContent = n; q('.js-wr').textContent = wr === null ? '–' : wr.toFixed(0) + '%'; q('.js-be').textContent = be === null ? '–' : be.toFixed(0) + '%';
  q('.js-gw').style.width = (wr === null ? 0 : Math.min(100, wr)) + '%';
  const gb = q('.js-gb'); gb.hidden = be === null; if (be !== null) gb.style.left = Math.min(100, be) + '%';
  const d = q('.js-pnl'); d.textContent = sc ? fmt(pnl) : '–'; d.className = 'js-pnl ' + (pnl < 0 ? 'neg' : pnl > 0 ? 'pos' : '');
}
function paint() {
  const grid = $('botGrid'); if (!grid) return;
  const all = Store.getAll(), hub = get(symbol), ctx = mkCtx();
  grid.querySelectorAll('.bot-card').forEach(card => {
    const id = card.dataset.bot;
    if (id === 'scanner') { setGauge(card, all.scanner); return; }
    const bot = BOTS.find(b => b.id === id), st = state[id];
    const line = st.halted ? st.halted : st.pending ? `Open: ${st.pending.map(lbl).join(' + ')}${st.pending[0].stake > 1 ? ` · $${st.pending[0].stake}` : ''}${st.pending[0].why ? ` · ${st.pending[0].why}` : ''}` : st.running ? (st.cool > 0 ? `Cooling down · ${st.cool}` : bot.watch(hub.digits, hub.quotes, st, ctx)) : 'Stopped';
    const l = card.querySelector('.js-line'); if (l.textContent !== line) l.textContent = line;
    if (bot.extra) { const x = card.querySelector('.js-extra'), h = bot.extra(hub.digits, hub.quotes, st, ctx); if (x && x._h !== h) { x.innerHTML = h; x._h = h; } }
    const cl = card.querySelector('.bot-cfg'); if (cl) { const t = cfgLine(id); if (cl.textContent !== t) cl.textContent = t; }
    card.classList.toggle('is-run', st.running); card.classList.toggle('is-halt', !!st.halted);
    const btn = card.querySelector('.js-btn'), txt = st.running ? 'Stop bot' : 'Load bot';
    if (btn.textContent !== txt) btn.textContent = txt; btn.classList.toggle('is-on', st.running);
    setGauge(card, all[id]);
  });
  const { status, error } = getStatus();
  const pill = $('botsStatus'); if (pill) pill.textContent = status === 'live' ? `Live · ${MARKETS.find(m => m.symbol === symbol).short}` : status === 'paused' ? 'Feed paused' : (error || 'Connecting…');
  const n = BOTS.filter(b => state[b.id].running).length;
  const rv = $('botsRunVisible'); if (rv) rv.textContent = `Run ${tab === 'all' && !query ? 'all' : 'these'} (${visible().length})`;
  const rn = $('botsRunning'); if (rn) rn.textContent = `${n} running`;
}
function render() { build(); paint(); }
let timer = null;
const schedule = () => { if (!timer) timer = setTimeout(() => { timer = null; paint(); }, 450); };

document.addEventListener('click', e => {
  const tg = e.target.closest('[data-bot-toggle]');
  if (tg) { const id = tg.dataset.botToggle, st = state[id]; if (st.running) { st.running = false; st.pending = null; paint(); } else window.dispatchEvent(new CustomEvent('nt:open-builder', { detail: { bot: id } })); return; }
  const card = e.target.closest('.bot-card');
  if (card && card.dataset.bot !== 'scanner' && !e.target.closest('button,a,input,select,label')) { window.dispatchEvent(new CustomEvent('nt:open-builder', { detail: { bot: card.dataset.bot } })); return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) { tab = tb.dataset.tab; render(); return; }
  if (e.target.closest('#botsRunVisible')) { visible().forEach(b => { if (!state[b.id].running) startBot(b.id); }); paint(); return; }
  if (e.target.closest('#botsRunAll')) { BOTS.forEach(b => { if (!state[b.id].running) startBot(b.id); }); paint(); return; }
  if (e.target.closest('#botsStopAll')) { BOTS.forEach(b => { state[b.id].running = false; state[b.id].pending = null; }); paint(); return; }
  if (e.target.closest('#botsReset')) { if (confirm('Clear the scorecard for all bots and the desk? This cannot be undone.')) { Store.reset(); BOTS.forEach(b => Object.assign(state[b.id], fresh())); paint(); } }
});
document.addEventListener('change', e => {
  if (e.target.id === 'botsMarket') { symbol = e.target.value; BOTS.forEach(b => { state[b.id].pending = null; state[b.id].cool = 0; }); paint(); }
});
document.addEventListener('input', e => { if (e.target.id === 'botSearch') { query = e.target.value.trim().toLowerCase(); render(); } });
const sel = $('botsMarket');
if (sel) sel.innerHTML = MARKETS.map(m => `<option value="${m.symbol}"${m.symbol === symbol ? ' selected' : ''}>${m.name}</option>`).join('');
onTick(onT); onStatus(paint);
window.addEventListener('tv:results', schedule);
window.NeuroTradeArena = {
  bots: BOTS, symbol: () => symbol, running: id => !!state[id]?.running, halted: id => state[id]?.halted || '',
  config: id => ({ ...(loadCfg()[id] || {}) }),
  saveConfig: (id, cfg) => { const all = loadCfg(); all[id] = { ...(all[id] || {}), ...cfg }; try { localStorage.setItem(CFG_KEY, JSON.stringify(all)); } catch { /* ignore */ } paint(); },
  setSymbol: sym => { if (!MARKETS.some(m => m.symbol === sym)) return; symbol = sym; BOTS.forEach(b => { state[b.id].pending = null; state[b.id].cool = 0; }); const sel = $('botsMarket'); if (sel) sel.value = sym; paint(); },
  start: id => { if (state[id]) { startBot(id); paint(); } },
  stop: id => { if (state[id]) { state[id].running = false; state[id].pending = null; paint(); } }
};
window.NeuroTradeBots = { count: BOTS.length, ids: BOTS.map(bot => bot.id), verifiedRules: true };
render();
