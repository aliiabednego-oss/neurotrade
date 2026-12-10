// Pure, testable rule catalogue used by the Bot Arena.
const counts = (d, n) => { const c = Array(10).fill(0); d.slice(-n).forEach(x => c[x]++); return c; };
const share = (d, n, pred) => { const w = d.slice(-n); return w.length ? w.filter(pred).length / w.length : 0; };
const pct = (d, n, digit) => { const w = d.slice(-n); return w.length ? w.filter(x => x === digit).length / w.length * 100 : 0; };
const lastN = (d, n) => d.slice(-n);
const moves = (q, n) => { const l = q.slice(-(n + 1)); return l.length < n + 1 ? null : l.slice(1).map((v, i) => v - l[i]); };
const T = (type, barrier) => ({ type, barrier });
const par = x => x % 2;
const avg = (d, n) => { const w = d.slice(-n); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : 0; };
const runLen = (d, pred) => { let n = 0; for (let i = d.length - 1; i >= 0 && pred(d[i]); i--) n++; return n; };
const mem = st => (st.mem ??= {});
const W = (type, barrier, why) => ({ type, barrier, why });
const bar = (frac, n = 20) => { const f = Math.max(0, Math.min(n, Math.round(frac * n))); return '█'.repeat(f) + '░'.repeat(n - f); };
/* Ticks since each digit last printed (newest digit = 0 ticks ago; never seen = window length). */
const gaps = d => Array.from({ length: 10 }, (_, k) => { const i = d.lastIndexOf(k); return i < 0 ? d.length : d.length - 1 - i; });
/* For each pair of parities (E=0, O=1), how often an even or odd digit followed it. */
const pairTable = (d, n = 200) => { const w = d.slice(-n).map(par), t = { '00': [0, 0], '01': [0, 0], '10': [0, 0], '11': [0, 0] }; for (let i = 2; i < w.length; i++) t['' + w[i - 2] + w[i - 1]][w[i]]++; return t; };
const PL = { 0: 'E', 1: 'O' };
const LADDER = [2, 3, 4];
const ladderStep = a => a < 4 ? 0 : a <= 5 ? 1 : 2;
const mkt = (ctx, sym) => ctx && ctx.markets ? ctx.markets[sym] || [] : [];
const biasOf = d => { if (d.length < 20) return null; const h = share(d, 30, x => x >= 5); return h >= 0.6 ? 'H' : h <= 0.4 ? 'L' : 'N'; };
const consensus = ctx => { const c = { H: 0, L: 0, N: 0, none: 0 }; Object.keys((ctx && ctx.markets) || {}).forEach(s => { const b = biasOf(mkt(ctx, s)); c[b || 'none']++; }); return c; };


export const BOTS = [
  { id: 'over1-entry', cat: 'ou', name: 'Over 1 Entry Bot', tag: 'Waits for cold 0 and 1', cool: 3, chips: ['Over 1', '80% win'],
    rule: 'Buys Over 1 only when digits 0 and 1 are each under 10% of the last 100 ticks.',
    watch: d => `0 at ${pct(d, 100, 0).toFixed(0)}% · 1 at ${pct(d, 100, 1).toFixed(0)}% (needs under 10%)`,
    decide: d => d.length >= 60 && pct(d, 100, 0) < 10 && pct(d, 100, 1) < 10 ? T('over', 1) : null },
  { id: 'under8-watcher', cat: 'ou', name: 'Under 8 Watcher', tag: 'Cold 8 and 9 filter', cool: 3, chips: ['Under 8', '80% win'],
    rule: 'Buys Under 8 when digits 8 and 9 are each under 10% of the last 100 ticks.',
    watch: d => `8 at ${pct(d, 100, 8).toFixed(0)}% · 9 at ${pct(d, 100, 9).toFixed(0)}% (needs under 10%)`,
    decide: d => d.length >= 60 && pct(d, 100, 8) < 10 && pct(d, 100, 9) < 10 ? T('under', 8) : null },
  { id: 'over2-guard', cat: 'ou', name: 'Over 2 Guard Bot', tag: 'Cold 0 to 2 filter', cool: 3, chips: ['Over 2', '70% win'],
    rule: 'Buys Over 2 only when digits 0, 1 and 2 together are under 24% of the last 50 ticks (fair share is 30%).',
    watch: d => `Digits 0-2 at ${(share(d, 50, x => x <= 2) * 100).toFixed(0)}% (needs under 24%)`,
    decide: d => d.length >= 30 && share(d, 50, x => x <= 2) < 0.24 ? T('over', 2) : null },
  { id: 'under7-recovery', cat: 'ou', name: 'Under 7 · Recovery Over 3', tag: 'Switches contract after a loss', cool: 2, chips: ['Under 7', 'Over 3 recovery'], recovery: true,
    rule: 'Buys Under 7 when digits 7, 8 and 9 together are under 24% of the last 50 ticks. After a loss it waits for digits 0 to 3 to be under 32%, buys Over 3 until a win, then returns.',
    watch: (d, q, st) => st.recover ? `Recovery: digits 0-3 at ${(share(d, 50, x => x <= 3) * 100).toFixed(0)}% (needs under 32%)` : `Base: digits 7-9 at ${(share(d, 50, x => x >= 7) * 100).toFixed(0)}% (needs under 24%)`,
    decide: (d, q, st) => { if (d.length < 30) return null; if (st.recover) return share(d, 50, x => x <= 3) < 0.32 ? T('over', 3) : null; return share(d, 50, x => x >= 7) < 0.24 ? T('under', 7) : null; } },
  { id: 'eo-percent', cat: 'eo', name: 'Percentage Auto Even/Odd', tag: 'Follows the leading parity', cool: 4, chips: ['Even or Odd', '~50% win'],
    rule: 'Looks at the last 50 digits. When one parity has 58% or more, it trades that parity.',
    watch: d => `Even share ${(share(d, 50, x => x % 2 === 0) * 100).toFixed(0)}% (trades at 58%+ or 42%−)`,
    decide: d => { if (d.length < 30) return null; const e = share(d, 50, x => x % 2 === 0); return e >= 0.58 ? T('even') : e <= 0.42 ? T('odd') : null; } },
  { id: 'eo-flip', cat: 'eo', name: 'Consecutive Flip Even/Odd', tag: 'Fades 3-in-a-row parity', cool: 3, chips: ['Even or Odd', '~50% win'],
    rule: 'After three digits of the same parity in a row, it trades the opposite parity.',
    watch: d => `Last 3 digits ${lastN(d, 3).join(' ')}`,
    decide: d => { const l = lastN(d, 3); if (l.length < 3) return null; if (l.every(x => x % 2 === 0)) return T('odd'); if (l.every(x => x % 2 === 1)) return T('even'); return null; } },
  { id: 'differs-guard', cat: 'md', name: 'Differs Guard Bot', tag: 'High win rate, tiny payout', cool: 2, chips: ['Differs', '90% win'],
    rule: 'Bets the next digit differs from the last one, but only when that digit has printed 3 or more times in the last 10 ticks.',
    watch: d => { const l = d.length ? d[d.length - 1] : null; return l === null ? 'Collecting ticks…' : `Last digit ${l} printed ${lastN(d, 10).filter(x => x === l).length}× in 10 (needs 3+)`; },
    decide: d => { if (d.length < 10) return null; const l = d[d.length - 1]; return lastN(d, 10).filter(x => x === l).length >= 3 ? T('differs', l) : null; } },
  { id: 'rise-rider', cat: 'rf', name: 'Rise Rider Bot', tag: 'Tick momentum', cool: 4, chips: ['Rise / Fall', '~50% win'],
    rule: '3 ticks up → Rise. 3 ticks down → Fall. A flat tick counts as a loss.',
    watch: (d, q) => { const m = moves(q, 3); return m ? `Last 3 moves: ${m.filter(x => x > 0).length} up, ${m.filter(x => x <= 0).length} down or flat` : 'Collecting ticks…'; },
    decide: (d, q) => { const m = moves(q, 3); if (!m) return null; if (m.every(x => x > 0)) return T('rise'); if (m.every(x => x < 0)) return T('fall'); return null; } },
  { id: 'fall-reversal', cat: 'rf', name: 'Fall Reversal Bot', tag: 'Fades 3-tick runs', cool: 4, chips: ['Rise / Fall', '~50% win'],
    rule: 'After 3 ticks up it buys Fall. After 3 ticks down it buys Rise.',
    watch: (d, q) => { const m = moves(q, 3); return m ? `Last 3 moves: ${m.filter(x => x > 0).length} up, ${m.filter(x => x < 0).length} down` : 'Collecting ticks…'; },
    decide: (d, q) => { const m = moves(q, 3); if (!m) return null; if (m.every(x => x > 0)) return T('fall'); if (m.every(x => x < 0)) return T('rise'); return null; } },
  { id: 'ai-under7', cat: 'ai', name: 'Under 7 Frequency Bot', tag: 'Frequency read', cool: 3, chips: ['Under 7', '70% win'],
    rule: 'Rule-based frequency read: buys Under 7 when 75% or more of the last 40 digits were below 7.',
    watch: d => `Below 7: ${(share(d, 40, x => x < 7) * 100).toFixed(0)}% (needs 75%)`,
    decide: d => d.length >= 30 && share(d, 40, x => x < 7) >= 0.75 ? T('under', 7) : null }
  ,
  /* ---- V9.5 digit bots ---- */
  { id: 'barrier-ladder', cat: 'ou', name: 'Barrier Ladder', tag: 'Steps the barrier with the digit average', cool: 3, chips: ['Over 2 · 3 · 4'],
    rule: 'Reads the average of the last 30 digits. Under 4.0 it buys Over 2 (step 1), 4.0 to 5.0 Over 3 (step 2), above 5.0 Over 4 (step 3). Never more than 3 steps.',
    watch: d => { const a = avg(d, 30), s = ladderStep(a); return d.length < 20 ? 'Collecting digits…' : `Average ${a.toFixed(1)} → step ${s + 1} of 3 (Over ${LADDER[s]})`; },
    decide: d => { if (d.length < 20) return null; const a = avg(d, 30), s = ladderStep(a); return W('over', LADDER[s], `average ${a.toFixed(1)} puts the ladder on step ${s + 1} of 3`); } },
  { id: 'pendulum', cat: 'ou', name: 'Under-Over Pendulum', tag: 'Swings to the leading side', cool: 3, chips: ['Under 6 / Over 3'],
    rule: 'Counts the last 20 digits. If 12 or more are 0 to 4 it buys Under 6. If 12 or more are 5 to 9 it buys Over 3. Otherwise it waits.',
    watch: d => { const w = lastN(d, 20), lo = w.filter(x => x <= 4).length; return w.length < 20 ? 'Collecting digits…' : `0-4: ${lo} · 5-9: ${20 - lo} of 20 (needs 12+ on one side)`; },
    decide: d => { if (d.length < 20) return null; const lo = lastN(d, 20).filter(x => x <= 4).length; if (lo >= 12) return W('under', 6, `low digits led ${lo} of 20`); if (20 - lo >= 12) return W('over', 3, `high digits led ${20 - lo} of 20`); return null; } },
  { id: 'gap-sniper', cat: 'ou', name: 'Digit Gap Sniper', tag: 'One trade after a 4-digit run', cool: 4, chips: ['Over 4 / Under 5'],
    rule: 'After 4 or more digits in a row on one side (0-4 or 5-9) it takes one trade on the other side (Over 4 or Under 5), then waits for the run to end before it can fire again.',
    watch: (d, q, st) => { if (!d.length) return 'Collecting digits…'; const hi = d[d.length - 1] >= 5, n = runLen(d, x => (x >= 5) === hi); return `Run: ${n} on the ${hi ? '5-9' : '0-4'} side${mem(st).wait ? ' · waiting for run to end' : ' (needs 4+)'}`; },
    decide: (d, q, st) => { if (!d.length) return null; const hi = d[d.length - 1] >= 5, n = runLen(d, x => (x >= 5) === hi), m = mem(st); if (n < 4) { m.wait = false; return null; } if (m.wait) return null; m.wait = true; return hi ? W('under', 5, `${n} digits in a row on 5-9`) : W('over', 4, `${n} digits in a row on 0-4`); } },
  { id: 'parity-balance', cat: 'eo', name: 'Parity Balance Bot', tag: 'Trades the side that fell behind', cool: 4, chips: ['Even or Odd'],
    rule: 'Over the last 100 ticks, when even and odd are 8 or more points apart it trades the side that fell behind. $1 stake, stepping to $2 only when the gap is 12 points or more. Never doubles after a loss.',
    watch: d => { if (d.length < 60) return 'Collecting ticks…'; const e = share(d, 100, x => x % 2 === 0); return `Even ${(e * 100).toFixed(0)}% ${bar(e)} Odd ${((1 - e) * 100).toFixed(0)}%`; },
    stake: st => mem(st).stake || 1,
    decide: (d, q, st) => { if (d.length < 60) return null; const e = share(d, 100, x => x % 2 === 0), gap = Math.abs(e - 0.5) * 100; if (gap < 8) return null; mem(st).stake = gap >= 12 ? 2 : 1; return W(e < 0.5 ? 'even' : 'odd', undefined, `${e < 0.5 ? 'even' : 'odd'} trails by ${gap.toFixed(0)} points`); },
    extra: d => { const e = share(d, 100, x => x % 2 === 0); return d.length < 60 ? '' : `<div class="gauge2"><span>Even ${(e * 100).toFixed(0)}%</span><div class="g2"><i style="width:${(e * 100).toFixed(0)}%"></i><u></u></div><span>Odd ${((1 - e) * 100).toFixed(0)}%</span></div>`; } },
  { id: 'pair-predictor', cat: 'eo', name: 'Last-Digit Pair Predictor', tag: 'Learns what follows each parity pair', cool: 4, chips: ['Even or Odd'],
    rule: 'Looks at the last two digits as a parity pair (E/O). In the last 200 ticks it counts what followed that pair before. With 25 or more samples and 58% or more on one parity it trades that parity.',
    watch: d => { if (d.length < 100) return 'Collecting ticks…'; const w = d.slice(-2).map(par), s = pairTable(d)['' + w[0] + w[1]], n = s[0] + s[1]; return `Pair ${PL[w[0]]}${PL[w[1]]}: next Even ${s[0]} · Odd ${s[1]} (n=${n})`; },
    decide: d => { if (d.length < 100) return null; const w = d.slice(-2).map(par), s = pairTable(d)['' + w[0] + w[1]], n = s[0] + s[1]; if (n < 25) return null; const top = Math.max(s[0], s[1]); if (top / n < 0.58) return null; const odd = s[1] > s[0]; return W(odd ? 'odd' : 'even', undefined, `after ${PL[w[0]]}${PL[w[1]]}, ${top} of ${n} were ${odd ? 'odd' : 'even'}`); },
    extra: d => { if (d.length < 100) return ''; const t = pairTable(d), w = d.slice(-2).map(par), cur = '' + w[0] + w[1]; return '<table class="pairs"><tr><th>Pair</th><th>→ Even</th><th>→ Odd</th></tr>' + ['00', '01', '10', '11'].map(k => `<tr${k === cur ? ' class="now"' : ''}><td>${PL[k[0]]}${PL[k[1]]}</td><td>${t[k][0]}</td><td>${t[k][1]}</td></tr>`).join('') + '</table>'; } },
  { id: 'streak-fader', cat: 'eo', name: 'Streak Fader with a Cooldown', tag: 'One small trade after a run breaks', cool: 6, chips: ['Even or Odd'],
    rule: 'Waits for 5 or more digits of the same parity in a row to break. When a digit of the other parity ends the run it places one $1 trade on that new parity, then cools down. No stake doubling.',
    watch: d => { if (!d.length) return 'Collecting ticks…'; const p = par(d[d.length - 1]), n = runLen(d, x => par(x) === p); return `Run: ${n} ${p ? 'odd' : 'even'} in a row (waits for a 5+ run to break)`; },
    decide: d => { if (d.length < 7) return null; const last = d[d.length - 1], p = par(d[d.length - 2]); if (par(last) === p) return null; const run = runLen(d.slice(0, -1), x => par(x) === p); return run >= 5 ? W(par(last) ? 'odd' : 'even', undefined, `a run of ${run} ${p ? 'odd' : 'even'} just broke`) : null; } },
  { id: 'drought-hunter', cat: 'md', name: 'Digit Drought Hunter', tag: 'Hunts the most overdue digit', cool: 2, chips: ['Matches / Differs'],
    rule: 'Tracks ticks since each digit last printed. If the most overdue digit has been missing 30+ ticks it buys Matches on it. Otherwise, if the digit that just printed had been missing 20+ ticks, it buys Differs on it.',
    watch: d => { if (d.length < 60) return 'Collecting ticks…'; const g = gaps(d), m = Math.max(...g); return `Most overdue: digit ${g.indexOf(m)} at ${m} ticks (Matches at 30+)`; },
    decide: d => { if (d.length < 60) return null; const g = gaps(d), m = Math.max(...g), k = g.indexOf(m); if (m >= 30) return W('matches', k, `digit ${k} has been missing for ${m} ticks`); const L = d[d.length - 1], pi = d.lastIndexOf(L, d.length - 2), pg = pi < 0 ? d.length - 1 : d.length - 1 - pi; return pg >= 20 ? W('differs', L, `digit ${L} just broke a ${pg}-tick drought`) : null; },
    extra: d => { if (d.length < 60) return ''; const g = gaps(d); return '<div class="heat">' + g.map((v, k) => `<span style="--h:${Math.min(1, v / 40).toFixed(2)}"><b>${k}</b><i>${v}</i></span>`).join('') + '</div><small>Ticks since each digit last printed</small>'; } },
  { id: 'hot-dodger', cat: 'md', name: 'Hot Digit Dodger', tag: 'Differs on the hottest digit', cool: 2, stop: -5, chips: ['Differs'],
    rule: 'Finds the digit that printed most in the last 50 ticks. If it printed 8 or more times it buys Differs on it. Differs pays little per win, so this bot stops at a tight $5 virtual loss.',
    watch: d => { if (d.length < 40) return 'Collecting ticks…'; const c = counts(d, 50), m = Math.max(...c); return `Hottest digit ${c.lastIndexOf(m)} printed ${m}× in 50 (needs 8+)`; },
    decide: d => { if (d.length < 40) return null; const c = counts(d, 50), m = Math.max(...c); if (m < 8) return null; const k = c.map((v, i) => (v === m ? i : -1)).filter(i => i >= 0).sort((a, b) => lastN(d, 50).lastIndexOf(b) - lastN(d, 50).lastIndexOf(a))[0]; return W('differs', k, `digit ${k} is hot: ${m} of the last 50`); } },
  { id: 'consensus', cat: 'xm', name: 'Multi-Market Consensus', tag: 'Needs 3 of 5 markets to agree', cool: 4, chips: ['Over 4 / Under 5'],
    rule: 'Checks the last 30 digits of Vol 10, 25, 50, 75 and 100. A market leans high if 60% or more are 5-9 and low if 60% or more are 0-4. When 3 or more markets lean the same way it buys Over 4 (high) or Under 5 (low).',
    watch: (d, q, st, ctx) => { const c = consensus(ctx); return c.none === 5 ? 'Collecting ticks on all markets…' : `High ${c.H} · Low ${c.L} · Neutral ${c.N} (needs 3 on one side)`; },
    decide: (d, q, st, ctx) => { const c = consensus(ctx); if (c.H >= 3) return W('over', 4, `${c.H} of 5 markets lean high`); if (c.L >= 3) return W('under', 5, `${c.L} of 5 markets lean low`); return null; },
    extra: (d, q, st, ctx) => { const e = Object.keys((ctx && ctx.markets) || {}); if (!e.length) return ''; return '<div class="cons">' + e.map(s => { const b = biasOf(mkt(ctx, s)); return `<span class="b-${b || 'x'}"><b>${s.replace(/^1HZ|V$/g, '')}</b><i>${b === 'H' ? 'high' : b === 'L' ? 'low' : b === 'N' ? 'flat' : '…'}</i></span>`; }).join('') + '</div>'; } }
  ,
  { id: 'o1u8-recovery', cat: 'ou', name: 'Over 1 → Under 8 · Recovery Over 3', tag: 'Over 1, then Under 8, Over 3 after a loss', cool: 2, chips: ['Over 1 → Under 8', 'Over 3 recovery'], recovery: true,
    rule: 'Starts with Over 1 (when digits 0 and 1 are under 16% of the last 50 ticks). After a win it switches to Under 8 (when digits 8 and 9 are under 16%), then back again. After any loss it buys Over 3 (when digits 0 to 3 are under 32%) until a win, then returns to the base trade. Stake never doubles.',
    watch: (d, q, st) => { const m = mem(st); if (st.recover) return `Recovery Over 3: digits 0-3 at ${(share(d, 50, x => x <= 3) * 100).toFixed(0)}% (needs under 32%)`; return m.leg === 'u8' ? `Next: Under 8 · digits 8-9 at ${(share(d, 50, x => x >= 8) * 100).toFixed(0)}% (needs under 16%)` : `Next: Over 1 · digits 0-1 at ${(share(d, 50, x => x <= 1) * 100).toFixed(0)}% (needs under 16%)`; },
    decide: (d, q, st) => { if (d.length < 30) return null; const m = mem(st); if (st.recover) return share(d, 50, x => x <= 3) < 0.32 ? W('over', 3, 'recovering after a loss') : null; if (m.leg === 'u8') return share(d, 50, x => x >= 8) < 0.16 ? W('under', 8, 'switched after the Over 1 win') : null; return share(d, 50, x => x <= 1) < 0.16 ? W('over', 1, 'digits 0 and 1 are cold') : null; },
    after: (results, st) => { const m = mem(st), won = results.every(Boolean); if (st.recover) { if (won) st.recover = false; return; } if (!won) { st.recover = true; return; } m.leg = m.leg === 'u8' ? 'o1' : 'u8'; } }
];

export const BOT_IDS = BOTS.map(bot => bot.id);
