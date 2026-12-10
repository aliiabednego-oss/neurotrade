import * as Store from './results-store.js';

/*
 * NeuroTrade Strategy Intelligence: explains why a strategy won or lost, compares strategies fairly,
 * and shows risk warnings drawn from the scorecards. Educational; it never recommends a trade.
 */
const $ = id => document.getElementById(id);
const R = Store.RETURN;
const money = v => (v < 0 ? '−' : v > 0 ? '+' : '') + '$' + Math.abs(v).toFixed(2);
const pct = v => v.toFixed(0) + '%';
const erf = x => { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; };
const twoSided = z => 2 * (1 - 0.5 * (1 + erf(Math.abs(z) / Math.SQRT2)));

function analyse(s) {
  const n = s.n, pbar = s.sumP / n, sd = Math.sqrt(s.sumVar), z = sd ? (s.wins - s.sumP) / sd : 0;
  const marginCost = -(1 - R) * s.stake, luck = s.pnl - marginCost;
  return { n, wr: s.wins / n * 100, fair: pbar * 100, be: pbar / R * 100, z, pv: twoSided(z), marginCost, luck, pnl: s.pnl, dd: s.dd, maxLose: s.maxLose, pbar };
}
function verdict(a) {
  if (a.n < 30) return { h: 'Too few trades', t: `Only ${a.n} so far. Mostly luck.`, tone: 'amber' };
  if (a.z >= 2) return { h: 'Above the odds', t: `${pct(a.wr)} vs ${pct(a.fair)} fair. Chance alone does this ${(a.pv * 100).toFixed(1)}% of the time. Test more.`, tone: 'green' };
  if (a.z <= -2) return { h: 'Below the odds', t: `${pct(a.wr)} vs ${pct(a.fair)} fair, plus the margin.`, tone: 'pink' };
  return { h: 'Normal luck', t: `${pct(a.wr)} vs ${pct(a.fair)} fair. No sign of an edge.`, tone: 'blue' };
}
function reasons(s, a) {
  const out = [];
  if (a.pbar >= 0.7) out.push(['amber', `Wins ${pct(a.wr)}, but one loss erases ${(1 / (R / a.pbar - 1)).toFixed(0)} wins.`]);
  if (a.pbar <= 0.2) out.push(['violet', `Long shot. Longest losing run: ${s.maxLose}.`]);
  out.push(['blue', `Needs ${pct(a.be)} to break even. Fair chance is ${pct(a.fair)}.`]);
  if (/Recovery/.test(s.label)) out.push(['pink', 'Switching after a loss does not change the odds.']);
  if (s.maxLose >= 5) out.push(['teal', `Longest losing streak: ${s.maxLose}.`]);
  return out;
}
function waterfall(a) {
  const W = 360, H = 170, top = 22, bot = 30, vals = [0, a.marginCost, a.pnl, a.luck + a.marginCost];
  const mx = Math.max(1, ...vals.map(Math.abs)) * 1.15, y = v => top + (H - top - bot) * (1 - (v + mx) / (2 * mx)), zero = y(0);
  const steps = [['Fair odds', 0, 0, '#8fb0f7'], ['Margin', 0, a.marginCost, '#d6336c'], ['Luck', a.marginCost, a.pnl, a.luck >= 0 ? '#16a34a' : '#e08a00'], ['Result', 0, a.pnl, '#6d3df2']];
  const bw = 52, gap = (W - 4 * bw) / 5;
  const bars = steps.map(([l, f, t, c], i) => {
    const x = gap + i * (bw + gap), y1 = y(Math.max(f, t)), y2 = y(Math.min(f, t)), h = Math.max(2, y2 - y1), val = i === 0 ? '$0' : money(i === 2 ? a.luck : t);
    const ly = (t >= f ? y1 - 6 : y2 + 14);
    return `<rect x="${x}" y="${y1}" width="${bw}" height="${h}" rx="5" fill="${c}"/><text x="${x + bw / 2}" y="${ly}" text-anchor="middle" font-size="12" font-weight="700" fill="${c}">${val}</text><text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#5b6b8a">${l}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="si-chart" role="img" aria-label="From fair odds, minus margin, plus luck, to the result"><line x1="8" x2="${W - 8}" y1="${zero}" y2="${zero}" stroke="#c6d4f3" stroke-dasharray="4 4"/>${bars}</svg>`;
}
function meter(a) {
  const W = 360, H = 90, x = v => 20 + (Math.max(-3, Math.min(3, v)) + 3) / 6 * (W - 40), zc = a.z >= 2 ? '#16a34a' : a.z <= -2 ? '#d6336c' : '#0b5cff';
  return `<svg viewBox="0 0 ${W} ${H}" class="si-chart" role="img" aria-label="Luck meter"><rect x="20" y="34" width="${x(-2) - 20}" height="16" rx="8" fill="#fbd5e2"/><rect x="${x(-2)}" y="34" width="${x(2) - x(-2)}" height="16" fill="#dbe7ff"/><rect x="${x(2)}" y="34" width="${W - 20 - x(2)}" height="16" rx="8" fill="#cdeedb"/><path d="M${x(a.z)} 30 l-8 -14 h16z" fill="${zc}"/><circle cx="${x(a.z)}" cy="42" r="9" fill="#fff" stroke="${zc}" stroke-width="3"/><text x="${(20 + x(-2)) / 2}" y="72" text-anchor="middle" font-size="11" fill="#b4234f" font-weight="700">Unlucky</text><text x="${W / 2}" y="72" text-anchor="middle" font-size="11" fill="#0b5cff" font-weight="700">Normal luck</text><text x="${(x(2) + W - 20) / 2}" y="72" text-anchor="middle" font-size="11" fill="#12803f" font-weight="700">Lucky</text></svg>`;
}

let pick = 'all';
function options() {
  const all = Store.getAll(), sel = $('siPick'); if (!sel) return;
  const ids = Object.keys(all).filter(k => all[k].n > 0);
  const sig = ids.join('|');
  if (sel.dataset.sig !== sig) {
    sel.innerHTML = ids.length ? ids.map(id => `<option value="${id}">${all[id].label}</option>`).join('') : '<option value="">No results yet</option>';
    sel.dataset.sig = sig;
    if (!ids.includes(pick)) pick = ids[0] || '';
  }
  sel.value = pick;
}
function explain() {
  const all = Store.getAll(), body = $('siBody'); if (!body) return;
  const s = all[pick];
  if (!s || !s.n) { body.innerHTML = '<div class="si-empty"><b>No results yet</b><p>Run the bots to see the charts.</p><button type="button" class="hs-btn" data-act="run-all">Run all bots</button></div>'; return; }
  const a = analyse(s), v = verdict(a);
  const bar = (label, val, cls) => `<div class="si-bar"><span>${label}</span><div class="si-track"><i class="${cls}" style="width:${Math.min(100, val)}%"></i></div><b>${pct(val)}</b></div>`;
  body.innerHTML = `<div class="si-verdictrow tone-${v.tone}"><b>${v.h}</b><span>${v.t}</span></div>
    <div class="si-bars">${bar('Win rate', a.wr, 'v')}${bar('Fair chance', a.fair, '')}${bar('Break-even', a.be, 'o')}</div>
    <div class="si-charts"><figure><figcaption>From odds to result</figcaption>${waterfall(a)}</figure><figure><figcaption>Luck meter</figcaption>${meter(a)}<p class="si-z">${a.n} trades · drawdown $${a.dd.toFixed(2)}</p></figure></div>
    <ul class="si-chips">${reasons(s, a).map(([c, t]) => `<li class="c-${c}">${t}</li>`).join('')}</ul>`;
}
function spark(eq) {
  if (!eq || eq.length < 2) return '<svg viewBox="0 0 90 28" class="si-spark"></svg>';
  const mn = Math.min(...eq, 0), mx = Math.max(...eq, 0), r = (mx - mn) || 1;
  const pts = eq.map((v, i) => `${(i / (eq.length - 1) * 88 + 1).toFixed(1)},${(26 - (v - mn) / r * 24).toFixed(1)}`).join(' ');
  const zero = (26 - (0 - mn) / r * 24).toFixed(1);
  return `<svg viewBox="0 0 90 28" class="si-spark" aria-hidden="true"><line x1="0" x2="90" y1="${zero}" y2="${zero}" stroke="#c6d4f3" stroke-dasharray="3 3"/><polyline points="${pts}" fill="none" stroke="#0b5cff" stroke-width="1.8"/></svg>`;
}
function compare() {
  const all = Store.getAll(), box = $('siCompare'); if (!box) return;
  const rows = Object.entries(all).filter(([, s]) => s.n > 0).map(([id, s]) => ({ id, s, a: analyse(s) })).sort((x, y) => y.a.pnl - x.a.pnl);
  if (!rows.length) { box.innerHTML = '<div class="si-empty"><p>The comparison appears once at least one strategy has traded.</p></div>'; return; }
  const span = Math.max(1, ...rows.map(r => Math.abs(r.a.pnl)));
  box.innerHTML = `<div class="si-rows"><div class="si-row si-head"><span>Strategy</span><span>Trades</span><span>Win rate · break-even</span><span>Net result</span><span>Drawdown</span><span>Curve</span></div>${rows.map(({ s, a }) => `
    <div class="si-row"><span class="si-name">${s.label}</span><span>${a.n}</span><span>${pct(a.wr)} · ${pct(a.be)}</span>
    <span class="si-pl"><div class="si-pltrack"><i class="${a.pnl >= 0 ? '' : 'k'}" style="width:${Math.abs(a.pnl) / span * 100}%"></i></div><b class="${a.pnl >= 0 ? 'pos' : 'neg'}">${money(a.pnl)}</b></span>
    <span>$${a.dd.toFixed(2)}</span><span>${spark(s.equity)}</span></div>`).join('')}</div>
    <p class="note">${rows.length >= 3 ? 'The top one is usually just the luckiest.' : 'Win rate must beat break-even to profit.'}</p>`;
}
function lessonsDone() { try { return JSON.parse(localStorage.getItem('tradevanta.lessons.v1') || '{}') || {}; } catch { return {}; } }
function side() {
  const all = Store.getAll(), done = lessonsDone();
  const lessons = [['digits', 'What is the last digit?', 'learn.html#lesson-digits'], ['edge', 'Why the house edge exists', 'learn.html#lesson-edge'], ['streaks', 'Why streaks do not predict', 'learn.html#lesson-streaks']];
  const nLessons = lessons.filter(l => done[l[0]]).length, totalTrades = Object.values(all).reduce((a, s) => a + s.n, 0);
  const points = nLessons * 100 + Math.min(300, Math.floor(totalTrades / 5)), level = 1 + Math.floor(points / 150), frac = (points % 150) / 150, C = 2 * Math.PI * 44;
  $('siProgress').innerHTML = `<h4>Your progress</h4><div class="si-ring"><svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="44" class="trk"/><circle cx="55" cy="55" r="44" class="arc" transform="rotate(-90 55 55)" style="stroke-dasharray:${(frac * C).toFixed(1)} ${C.toFixed(1)}"/></svg><div><small>level</small><b>${level}</b></div></div>
    <p class="si-pts"><span>Your points</span><b>${points}</b></p><h4 style="margin-top:14px">Randomness lessons</h4>
    <ul class="si-lessons">${lessons.map(l => `<li><a href="${l[2]}"><span class="si-chk ${done[l[0]] ? 'on' : ''}"></span>${l[1]}<em>${done[l[0]] ? 'done' : 'start'}</em></a></li>`).join('')}</ul>`;
  const warns = [];
  Object.values(all).filter(s => s.n > 0).forEach(s => {
    const a = analyse(s);
    if (a.n < 30) warns.push(`${s.label}: under 30 trades. Mostly luck.`);
    if (a.pbar >= 0.7 && a.wr >= 70 && a.pnl < 0) warns.push(`${s.label}: wins ${pct(a.wr)} yet loses money. Low-payout trap.`);
    if (s.maxLose >= 6) warns.push(`${s.label}: ${s.maxLose} losses in a row. Normal. Use cool-downs.`);
  });
  const big = Object.values(all).filter(s => s.n >= 30).map(s => analyse(s));
  if (big.length >= 3 && big.some(a => a.z >= 2)) warns.push('One of several strategies looks lucky. That is not an edge.');
  const tot = Object.values(all).reduce((a, s) => a + s.pnl, 0);
  if (totalTrades >= 30 && tot < 0) warns.push(`All combined: ${money(tot)}. The margin at work.`);
  warns.push('Digits are random. Nothing predicts them.', 'Only risk what you can afford to lose.');
  $('siRisk').innerHTML = `<h4>Risk warnings</h4><ul class="si-warns">${warns.slice(0, 7).map(w => `<li><i aria-hidden="true">!</i><span>${w}</span></li>`).join('')}</ul>`;
}
function render() { options(); explain(); compare(); side(); }
let t = null; const schedule = () => { if (!t) t = setTimeout(() => { t = null; render(); }, 600); };
document.addEventListener('change', e => { if (e.target.id === 'siPick') { pick = e.target.value; explain(); } });
document.addEventListener('click', e => { if (e.target.closest('[data-act="run-all"]')) $('botsRunAll')?.click(); });
window.addEventListener('tv:results', schedule);
window.addEventListener('storage', schedule);
render();
