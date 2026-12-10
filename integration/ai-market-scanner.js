import { DerivSocket } from './deriv-adapter.js';
import * as Safety from './safety.js';
import * as Store from './results-store.js';
import { get as hubGet, getStatus as hubStatus } from './tick-hub.js';

/*
 * NeuroTrade V8.2 - Digit trading desk with AI market-type signal.
 *
 * Cycle for the selected Volatility (1s) market:
 *   ANALYSING  5 live ticks are read.
 *   FORECAST   AI picks a digit market type (e.g. OVER 3) and forecasts the next 3 ticks.
 *   COUNTDOWN  ENTRY_LEAD ticks until a fixed entry tick; the entry marker is drawn on the chart.
 *   ENTRY      the entry tick arrives: ENTER NOW (manual) or the armed auto-trade fires.
 *   WINDOW     the 3 forecast ticks are scored against the real digits, then the next forecast is issued.
 *
 * Last digits of synthetic volatility indices are random. The model is a transparent frequency read
 * (100-tick digit window blended with the last 5 digits); strength is capped and is not a win
 * probability. Every forecast and paper trade is scored so the trader can see the real hit rate.
 * All trades are PAPER trades: nothing is sent to Deriv.
 */
const ANALYSIS_TICKS = 5;
const FORECAST_TICKS = 3;
const ENTRY_LEAD = 2;
const MAX_STRENGTH = 70;
const DECAY = 0.85;
const MIN_Z = 0.5;          // below this the AI reports "no edge" instead of a market type
const WINDOW = 100;         // digit-frequency window (matches the circles)
const VISIBLE = 60;         // ticks drawn on the chart
const KEEP = 220;
const CFG = window.TRADEVANTA_CONFIG || {};
const MAX_STAKE = Number(CFG.demoLimits?.maxStake ?? 5);

const MARKETS = [
  { symbol: '1HZ10V',  name: 'Volatility 10 (1s) Index',  short: 'Vol 10',  color: '#12a89d' },
  { symbol: '1HZ25V',  name: 'Volatility 25 (1s) Index',  short: 'Vol 25',  color: '#3286e8' },
  { symbol: '1HZ50V',  name: 'Volatility 50 (1s) Index',  short: 'Vol 50',  color: '#9256d8' },
  { symbol: '1HZ75V',  name: 'Volatility 75 (1s) Index',  short: 'Vol 75',  color: '#e18b27' },
  { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index', short: 'Vol 100', color: '#d94f79' }
];

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setText = (id, t) => { const e = $(id); if (e && e.textContent !== String(t)) e.textContent = t; };

let selected = null, socket = null, subscriptionId = null, session = null, connecting = false;
let mode = 'manual';
let family = 'overunder';                 // contract family shown on the order panel
let soundOn = true, audioCtx = null;
let userBarrier = null;                       // barrier the trader clicked this cycle (overrides the AI's)
const score = { tickHits: 0, tickTotal: 0, cycles: 0, goodCycles: 0, w: 0, l: 0 };
const auto = { armed: false, runs: 3, left: 0, streak: 0, note: '', lastNo: -99 };
const cfgAuto = { base: 1, mart: 1, tp: Infinity, sl: 3, pnl: 0, fromScan: false };   // set by the AI scan popup
let scanPick = null;          // { family, symbol, type, barrier, strength, z, reason }
let pendingArm = false;

const freshSession = () => ({ ticks: [], n: 0, precision: 2, forecast: null, noEdge: false, status: 'CONNECTING', error: '', trades: [], tradeSeq: 0, last: null });

/* ---------- contract maths ---------- */
const NAMES = { over: 'OVER', under: 'UNDER', matches: 'MATCHES', differs: 'DIFFERS', even: 'EVEN', odd: 'ODD', rise: 'RISE', fall: 'FALL' };
const FAMILIES = {
  overunder: { title: 'Over / Under', a: 'over', b: 'under', barrier: true },
  matchdiff: { title: 'Matches / Differs', a: 'matches', b: 'differs', barrier: true },
  evenodd: { title: 'Even / Odd', a: 'even', b: 'odd', barrier: false },
  risefall: { title: 'Rise / Fall', a: 'rise', b: 'fall', barrier: false }
};
const usesBarrier = t => t === 'over' || t === 'under' || t === 'matches' || t === 'differs';
const isPrice = t => t === 'rise' || t === 'fall';
const label = c => `${NAMES[c.type]}${usesBarrier(c.type) ? ` ${c.barrier}` : ''}`;
const wins = (c, d) => {
  switch (c.type) {
    case 'over': return d > c.barrier;
    case 'under': return d < c.barrier;
    case 'matches': return d === c.barrier;
    case 'differs': return d !== c.barrier;
    case 'even': return d % 2 === 0;
    case 'odd': return d % 2 === 1;
    default: return false;                 // rise / fall are decided on price, not on the digit
  }
};
const winDigits = c => isPrice(c.type) ? [] : Array.from({ length: 10 }, (_, d) => d).filter(d => wins(c, d));
const baseP = c => isPrice(c.type) ? 0.5 : winDigits(c).length / 10;
function rangeText(ds) {
  const out = []; let i = 0;
  while (i < ds.length) { let j = i; while (j + 1 < ds.length && ds[j + 1] === ds[j] + 1) j++; out.push(j - i >= 2 ? `${ds[i]}–${ds[j]}` : ds.slice(i, j + 1).join(', ')); i = j + 1; }
  return out.join(', ');
}
const winText = c => c.type === 'rise' ? 'wins if price is higher' : c.type === 'fall' ? 'wins if price is lower' : `wins on ${rangeText(winDigits(c))}`;
const CANDIDATES = [
  ...[1, 2, 3, 4, 5, 6, 7].map(b => ({ type: 'over', barrier: b })),
  ...[2, 3, 4, 5, 6, 7, 8].map(b => ({ type: 'under', barrier: b }))
];

function zFor(c, digits) {
  const n = Math.min(WINDOW, digits.length);
  if (n < ANALYSIS_TICKS) return -9;
  const w = digits.slice(-n), l5 = digits.slice(-ANALYSIS_TICKS);
  const p = baseP(c), sd = Math.sqrt(p * (1 - p));
  const z = hits => (hits.length ? (hits.filter(d => wins(c, d)).length / hits.length - p) / (sd / Math.sqrt(hits.length)) : 0);
  return 0.7 * z(w) + 0.3 * z(l5);
}

function pickContract(digits) {
  let best = null;
  for (const c of CANDIDATES) {
    const z = zFor(c, digits);
    if (!best || z > best.z) best = { c, z };
  }
  if (!best || best.z < MIN_Z) return null;
  const n = Math.min(WINDOW, digits.length);
  const obs = digits.slice(-n).filter(d => wins(best.c, d)).length / n;
  return { c: best.c, z: best.z, strength: Math.round(Math.min(MAX_STRENGTH, 50 + 6 * best.z)), obs, base: baseP(best.c), n };
}

function digitStats(ticks) {
  const w = ticks.slice(-WINDOW);
  const counts = Array(10).fill(0);
  w.forEach(t => counts[t.digit]++);
  const n = w.length || 1;
  const pct = counts.map(v => v / n * 100);
  const max = Math.max(...counts), min = Math.min(...counts);
  return { n: w.length, counts, pct, most: w.length ? counts.indexOf(max) : -1, least: w.length ? counts.indexOf(min) : -1, maxPct: Math.max(...pct) || 1 };
}

/* ---------- forecasting ---------- */
function startForecast() {
  const s = session;
  let r = pickContract(s.ticks.map(t => t.digit));
  if (scanPick && scanPick.family === 'overunder' && scanPick.symbol === selected?.symbol) {     // the scan chose the market type
    const c = { type: scanPick.type, barrier: scanPick.barrier };
    r = { c, z: scanPick.z, strength: scanPick.strength, obs: scanPick.obs, base: baseP(c), n: Math.min(WINDOW, s.ticks.length) };
  }
  if (!r) { s.forecast = null; s.noEdge = true; return; }
  s.noEdge = false;
  userBarrier = null;
  const strength = r.strength;
  s.forecast = {
    c: r.c, strength, obs: r.obs, base: r.base, n: r.n,
    perTick: Array.from({ length: FORECAST_TICKS }, (_, k) => ({ n: k + 1, conf: Math.round(50 + (strength - 50) * Math.pow(DECAY, k)) })),
    issuedAt: s.n, entryTickNo: s.n + ENTRY_LEAD, settleTickNo: s.n + ENTRY_LEAD + FORECAST_TICKS,
    entry: null, valid: null, results: []
  };
}

/* ---------- paper trades ---------- */
function placeTrade({ type, barrier, stake, duration, via }) {
  const s = session;
  if (!s || s.status !== 'LIVE' || !s.ticks.length) return null;
  const block = Safety.blockReason();
  if (block) { setText('tdMsg', block); return null; }
  const t = { id: ++s.tradeSeq, type, barrier, stake, duration, via, placedAt: s.n, settleAt: s.n + duration, quote: s.ticks[s.ticks.length - 1].quote, result: null, digit: null, offSignal: !((s.forecast && s.forecast.c.type === type && s.forecast.c.barrier === barrier) || (scanPick && scanPick.family === family && scanPick.symbol === selected?.symbol && scanPick.type === type && (scanPick.barrier ?? null) === (barrier ?? null))) };
  s.trades.unshift(t);
  s.trades = s.trades.slice(0, 40);
  return t;
}

function settleTrades(tick) {
  for (const t of session.trades) {
    if (t.result === null && t.settleAt === tick.no) {
      t.digit = tick.digit;
      // Rise/Fall compares the settle quote with the quote at placement; a tie loses. Digit contracts use the last digit.
      const won = t.type === 'rise' ? tick.quote > t.quote : t.type === 'fall' ? tick.quote < t.quote : wins(t, tick.digit);
      t.result = won ? 'win' : 'loss';
      score[won ? 'w' : 'l']++;
      Safety.recordResult(won);
      Store.recordTrade({ source: 'scanner', label: 'AI Market Scanner and desk trades', family: 'Desk', won, stake: t.stake, p: baseP(t) });
      if (t.via === 'auto') {
        auto.streak = t.result === 'loss' ? auto.streak + 1 : 0;
        cfgAuto.pnl += won ? t.stake * (Store.RETURN / baseP(t) - 1) : -t.stake;
        const slLimit = cfgAuto.sl || 3;
        if (auto.armed && cfgAuto.pnl >= cfgAuto.tp) { auto.armed = false; auto.note = `Take profit reached (+$${cfgAuto.pnl.toFixed(2)}). Auto stopped.`; }
        else if (auto.streak >= slLimit && auto.armed) { auto.armed = false; auto.note = `Auto stopped after ${slLimit} loss${slLimit === 1 ? '' : 'es'} in a row.`; }
      }
    }
  }
}

function autoStake() {                       // base stake, raised by the martingale multiplier after losses, capped
  const raw = cfgAuto.base * Math.pow(cfgAuto.mart || 1, auto.streak);
  return Math.min(MAX_STAKE, Math.round(raw * 100) / 100);
}
function autoOther(item) {                    // auto-trading for the non Over/Under families: one paper trade every few ticks
  if (!(mode === 'auto' && auto.armed && auto.left > 0 && scanPick && scanPick.family !== 'overunder' && scanPick.family === family)) return;
  if (session.trades.some(t => t.via === 'auto' && t.result === null)) return;
  if (item.no - auto.lastNo < 3) return;
  const t = placeTrade({ type: scanPick.type, barrier: usesBarrier(scanPick.type) ? scanPick.barrier : null, stake: autoStake(), duration: durationValue(), via: 'auto' });
  if (t) { auto.lastNo = item.no; auto.left--; auto.note = `Auto placed ${label(t)} on tick #${item.no}.`; if (auto.left <= 0) { auto.armed = false; auto.note += ' Run limit reached.'; } }
}

function stakeValue() {
  const v = Number($('tdStake')?.value);
  return Number.isFinite(v) ? v : NaN;
}
function stakeOk() {
  const v = stakeValue();
  if (!(v >= 0.35 && v <= MAX_STAKE)) { setText('tdMsg', `Stake must be between 0.35 and ${MAX_STAKE} USD in this build.`); return false; }
  return true;
}
const durationValue = () => Number($('tdDur')?.value) || 1;

/* ---------- tick handling ---------- */
function digitOf(quote, precision) { const m = Number(quote).toFixed(precision).match(/(\d)$/); return m ? Number(m[1]) : null; }

function onTick(tick) {
  const s = session;
  if (!s) return;
  const pv = Number(tick.pip_size);
  if (Number.isInteger(pv)) s.precision = Math.max(0, Math.min(10, pv));
  const quote = Number(tick.quote);
  const digit = digitOf(quote, s.precision);
  if (!Number.isFinite(quote) || digit === null) return;
  const item = { quote, digit, epoch: Number(tick.epoch), no: ++s.n };
  s.ticks.push(item);
  if (s.ticks.length > KEEP) s.ticks.shift();
  s.status = 'LIVE';
  settleTrades(item);
  autoOther(item);
  let enterNow = false;
  const f = s.forecast;
  if (!f) {
    if (s.n >= ANALYSIS_TICKS) startForecast();
  } else {
    if (item.no === f.entryTickNo) {
      f.entry = item;
      f.valid = zFor(f.c, s.ticks.map(t => t.digit)) >= 0.25;      // is the market type still supported at entry?
      if (f.valid) {
        enterNow = true;
        if (mode === 'auto' && family === 'overunder' && auto.armed && auto.left > 0 && stakeOk()) {
          const t = placeTrade({ type: f.c.type, barrier: f.c.barrier, stake: autoStake(), duration: durationValue(), via: 'auto' });
          if (t) { auto.left--; auto.note = `Auto placed ${label(t)} on tick #${item.no}.`; if (auto.left <= 0) { auto.armed = false; auto.note += ' Run limit reached.'; } }
        }
      }
    }
    if (item.no > f.entryTickNo && item.no <= f.settleTickNo && f.entry) {
      f.results.push({ n: item.no - f.entryTickNo, digit: item.digit, hit: wins(f.c, item.digit) });
    }
    if (item.no === f.settleTickNo) {
      if (f.valid) {
        const hits = f.results.filter(r => r.hit).length;
        score.cycles++; if (hits >= 2) score.goodCycles++;
        score.tickTotal += f.results.length; score.tickHits += hits;
      }
      s.last = f;
      startForecast();
    }
  }
  render();
  if (enterNow) alertEntry();
}

/* ---------- alerts ---------- */
function beep() {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    [0, 0.18].forEach(off => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.08;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(audioCtx.currentTime + off); o.stop(audioCtx.currentTime + off + 0.12);
    });
  } catch { /* audio unavailable */ }
}
function alertEntry() { beep(); if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([120, 60, 120]); }

/* ---------- view state ---------- */
function view() {
  if (!selected) return { stage: 'IDLE' };
  const s = session;
  if (!s || s.status === 'CONNECTING') return { stage: 'CONNECTING' };
  if (s.status === 'ERROR') return { stage: 'ERROR' };
  const f = s.forecast;
  if (!f) return s.n < ANALYSIS_TICKS ? { stage: 'ANALYSING', have: s.n } : { stage: 'NO_EDGE' };
  const left = f.entryTickNo - s.n;
  if (left > 0) return { stage: 'COUNTDOWN', left, f };
  if (left === 0) return { stage: f.valid ? 'ENTRY' : 'SKIP', left: 0, f };
  return { stage: f.valid ? 'WINDOW' : 'SKIPPED', left: 0, f, k: s.n - f.entryTickNo };
}

/* ---------- skeleton (built once, then updated in place so clicks are never lost) ---------- */
function buildSkeleton() {
  const host = $('volFocus');
  if (!host || host.dataset.built) return;
  host.dataset.built = '1';
  host.innerHTML = `
  <div class="td" id="td">
    <section class="td-chart" aria-label="Live tick chart">
      <div class="td-top">
        <div class="td-mkt" id="tdMkt"><i id="tdMktDot"></i><div><b id="tdMktName">No market selected</b><small id="tdMktQuote">Choose a volatility</small></div></div>
        <div class="td-orb" id="tdOrb" title="AI signal"><span>AI</span></div>
      </div>
      <div class="td-plot" id="tdPlot">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="tdFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8d94a3" stop-opacity=".28"/><stop offset="1" stop-color="#8d94a3" stop-opacity="0"/></linearGradient></defs>
          <g class="td-grid-lines"><line x1="0" x2="1000" y1="0" y2="0"/><line x1="0" x2="1000" y1="25" y2="25"/><line x1="0" x2="1000" y1="50" y2="50"/><line x1="0" x2="1000" y1="75" y2="75"/><line x1="0" x2="1000" y1="100" y2="100"/></g>
          <path id="tdArea" fill="url(#tdFill)"/>
          <path id="tdLine" class="td-line"/>
          <line id="tdLead" class="td-lead"/>
          <line id="tdEntryLine" class="td-entry-line" y1="0" y2="100"/>
        </svg>
        <div class="td-axis" id="tdAxis"></div>
        <div class="td-dot" id="tdDot"></div>
        <div class="td-price" id="tdPrice">—</div>
        <div class="td-entry-tag" id="tdEntryTag" hidden></div>
        <div class="td-marks" id="tdMarks"></div>
        <div class="td-banner" id="tdBanner" role="alert" hidden></div>
      </div>
      <div class="td-digits" id="tdDigits" aria-label="Last digit frequency, last 100 ticks">
        ${Array.from({ length: 10 }, (_, d) => `<div class="td-d" data-d="${d}"><svg viewBox="0 0 44 44"><circle class="trk" cx="22" cy="22" r="18"/><circle class="arc" cx="22" cy="22" r="18" transform="rotate(-90 22 22)"/></svg><b>${d}</b><small>–</small></div>`).join('')}
        <div class="td-cursor" id="tdCursor" aria-hidden="true"></div>
      </div>
      <div class="td-legend"><span><i class="g"></i>Most frequent</span><span><i class="r"></i>Least frequent</span><span><i class="w"></i>Wins on AI market type</span><span id="tdWinN"></span></div>
    </section>

    <aside class="td-panel" aria-label="Order panel">
      <div class="td-ph"><b id="tdPanelTitle">Over / Under</b><button type="button" class="td-icon" id="tdSound" aria-pressed="true" title="Entry alert sound">♪</button></div>
      <div class="td-scan" id="tdScan" hidden></div>
      <div class="td-tabs" role="tablist"><button type="button" role="tab" data-mode="manual" class="is-on" aria-selected="true">Manual</button><button type="button" role="tab" data-mode="auto" aria-selected="false">Auto</button></div>

      <div class="td-field"><label for="tdFamily">Contract type</label><select id="tdFamily"><option value="overunder">Over / Under</option><option value="matchdiff">Matches / Differs</option><option value="evenodd">Even / Odd</option><option value="risefall">Rise / Fall</option></select></div>

      <div class="td-signal" id="tdSignal">
        <div class="td-badge" id="tdBadge">WAIT</div>
        <div class="td-sig-row">
          <div class="td-count"><b id="tdCount">–</b><span id="tdCountLbl">&nbsp;</span></div>
          <div class="td-ai"><small>AI market type</small><b id="tdContract">—</b><span id="tdStrength">Forecast after ${ANALYSIS_TICKS} ticks</span></div>
        </div>
        <div class="td-tiles" id="tdTiles">${Array.from({ length: FORECAST_TICKS }, (_, k) => `<div class="td-tile" data-k="${k}"><small>Tick ${k + 1}</small><b>·</b><span>—</span></div>`).join('')}</div>
        <p class="td-note" id="tdNote">Pick a volatility in the sidebar to start.</p>
      </div>

      <div class="td-field"><label for="tdDur">Duration</label><select id="tdDur">${[1, 2, 3, 4, 5].map(n => `<option value="${n}">${n} tick${n > 1 ? 's' : ''}</option>`).join('')}</select></div>
      <div class="td-field" id="tdBarrierField"><label>Last digit prediction (barrier)</label><div class="td-barriers" id="tdBarriers">${Array.from({ length: 10 }, (_, d) => `<button type="button" data-barrier="${d}">${d}</button>`).join('')}</div></div>
      <div class="td-field"><label for="tdStake">Stake (USD, max ${MAX_STAKE})</label><input id="tdStake" type="number" min="0.35" max="${MAX_STAKE}" step="0.01" value="1"></div>

      <div class="td-auto" id="tdAutoBox" hidden>
        <div class="td-field"><label for="tdRuns">Auto-trade runs</label><select id="tdRuns"><option>3</option><option>5</option><option>10</option></select></div>
        <button type="button" class="td-arm" id="tdArm">Arm auto-trade</button>
        <p class="td-note" id="tdAutoNote">Auto places a paper trade on the entry tick once the AI market type is confirmed, then waits for the next signal. It stops at the run limit or after 3 losses in a row.</p>
      </div>

      <p class="td-lock" id="tdLock" role="status" hidden></p>
      <div class="td-place" id="tdPlace">
        <button type="button" class="td-over" id="tdOver" data-place="over"><b id="tdOverT">Over 5</b><small id="tdOverW">—</small></button>
        <button type="button" class="td-under" id="tdUnder" data-place="under"><b id="tdUnderT">Under 5</b><small id="tdUnderW">—</small></button>
      </div>
      <p class="td-msg" id="tdMsg" role="status">Paper trades only. Nothing is sent to Deriv.</p>
      <button type="button" class="td-stop" id="volStop">Stop auto-trade</button>
    </aside>

    <section class="td-foot">
      <div class="td-entry-box" id="tdEntryBox"></div>
      <div class="td-hist"><div class="td-hist-head"><b>Paper trades</b><span id="tdScore"></span></div><div id="tdHist"></div></div>
    </section>

    <div class="td-idle" id="tdIdle">
      <div><b>Find a market with the AI scanner</b><p>Choose a trade type, scan all markets, then trade manually or let auto-trade run.</p>
      <button type="button" class="td-open" data-ai-open>Open AI Market Scanner</button>
      <small>or pick a market yourself</small>
      <div class="td-chips">${MARKETS.map(m => `<button type="button" class="td-chip" data-vol-pick="${m.symbol}" style="--c:${m.color}">${esc(m.short)}</button>`).join('')}</div></div>
    </div>
  </div>`;
}

/* ---------- rendering ---------- */
function sidebarState() {
  document.querySelectorAll('[data-vol-pick]').forEach(btn => {
    const on = selected && btn.dataset.volPick === selected.symbol;
    btn.classList.toggle('is-selected', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

const q2 = (v) => Number.isFinite(v) ? v.toFixed(session?.precision ?? 2) : '—';

function renderChart(v) {
  const s = session;
  const vis = s ? s.ticks.slice(-VISIBLE) : [];
  const dot = $('tdDot'), price = $('tdPrice'), line = $('tdLine'), area = $('tdArea'), lead = $('tdLead');
  const entryLine = $('tdEntryLine'), tag = $('tdEntryTag'), marks = $('tdMarks'), axis = $('tdAxis');
  if (vis.length < 2) { line.setAttribute('d', ''); area.setAttribute('d', ''); lead.setAttribute('x1', 0); lead.setAttribute('x2', 0); dot.style.display = 'none'; price.style.display = 'none'; tag.hidden = true; entryLine.style.display = 'none'; marks.innerHTML = ''; axis.innerHTML = ''; return; }
  const qs = vis.map(t => t.quote);
  let lo = Math.min(...qs), hi = Math.max(...qs);
  const pad = (hi - lo) * 0.14 || 0.1; lo -= pad; hi += pad;
  const XL = 860, dx = XL / (VISIBLE - 1);
  const xOf = i => XL - (vis.length - 1 - i) * dx;
  const yOf = val => 100 - (val - lo) / (hi - lo) * 100;
  const pts = vis.map((t, i) => [xOf(i), yOf(t.quote)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('');
  line.setAttribute('d', d);
  area.setAttribute('d', `${d}L${XL},100L${pts[0][0].toFixed(2)},100Z`);
  const last = pts[pts.length - 1];
  lead.setAttribute('x1', last[0]); lead.setAttribute('x2', 1000); lead.setAttribute('y1', last[1]); lead.setAttribute('y2', last[1]);
  dot.style.display = ''; price.style.display = '';
  dot.style.left = `${last[0] / 10}%`; dot.style.top = `${last[1]}%`;
  price.style.top = `${last[1]}%`; price.textContent = q2(vis[vis.length - 1].quote);
  axis.innerHTML = [0, 1, 2, 3, 4].map(i => `<span style="top:${i * 25}%">${q2(hi - (hi - lo) * i / 4)}</span>`).join('');

  // entry marker: future tick during countdown, the latest tick at entry, fixed on the tick afterwards
  const f = v.f;
  let ex = null, tagText = '';
  if (f && v.stage === 'COUNTDOWN') { ex = XL + v.left * dx; tagText = `ENTRY · ${v.left}`; }
  else if (f && v.stage === 'ENTRY') { ex = XL; tagText = 'ENTER NOW'; }
  else if (f && f.entry && (v.stage === 'WINDOW')) { const idx = vis.findIndex(t => t.no === f.entry.no); if (idx >= 0) { ex = xOf(idx); tagText = 'ENTRY'; } }
  if (ex !== null) {
    entryLine.style.display = ''; entryLine.setAttribute('x1', ex); entryLine.setAttribute('x2', ex);
    tag.hidden = false; tag.textContent = tagText; tag.style.left = `${ex / 10}%`;
    tag.classList.toggle('is-now', v.stage === 'ENTRY');
  } else { entryLine.style.display = 'none'; tag.hidden = true; }

  // trade markers sit on the tick where the trade was placed
  marks.innerHTML = s.trades.filter(t => t.placedAt >= (vis[0]?.no ?? 0)).map(t => {
    const idx = vis.findIndex(x => x.no === t.placedAt); if (idx < 0) return '';
    const cls = t.result === 'win' ? 'w' : t.result === 'loss' ? 'l' : '';
    return `<i class="td-mark ${cls}" style="left:${xOf(idx) / 10}%;top:${yOf(vis[idx].quote)}%" title="${esc(label(t))} · ${esc(t.via)}"></i>`;
  }).join('');
}

function renderDigits(v) {
  const s = session;
  const st = digitStats(s ? s.ticks : []);
  const f = v.f;
  const winSet = f ? new Set(winDigits(f.c)) : new Set();
  const cur = s && s.ticks.length ? s.ticks[s.ticks.length - 1].digit : -1;
  document.querySelectorAll('#tdDigits .td-d').forEach(el => {
    const d = Number(el.dataset.d);
    const frac = st.n ? st.pct[d] / st.maxPct : 0;
    const arc = el.querySelector('.arc');
    const C = 2 * Math.PI * 18;
    arc.style.strokeDasharray = `${(frac * C).toFixed(1)} ${C.toFixed(1)}`;
    el.classList.toggle('is-most', st.n >= 10 && d === st.most);
    el.classList.toggle('is-least', st.n >= 10 && d === st.least);
    el.classList.toggle('is-win', winSet.has(d));
    el.classList.toggle('is-cur', d === cur);
    el.querySelector('small').textContent = st.n ? `${st.pct[d].toFixed(1)}%` : '–';
  });
  const cursor = $('tdCursor');
  cursor.style.opacity = cur >= 0 ? 1 : 0;
  if (cur >= 0) cursor.style.left = `${cur * 10 + 5}%`;
  setText('tdWinN', st.n ? `Window ${st.n} ticks` : '');
}

function renderPanel(v) {
  const f = v.f, s = session;
  const badge = $('tdBadge'), signal = $('tdSignal'), orb = $('tdOrb'), banner = $('tdBanner');
  let text = 'WAIT', cls = 'is-wait', note = '', count = '–', lbl = '\u00a0';
  switch (v.stage) {
    case 'IDLE': note = 'Pick a volatility in the sidebar to start.'; break;
    case 'CONNECTING': note = 'Connecting to the Deriv public feed…'; break;
    case 'ERROR': text = 'ERROR'; cls = 'is-skip'; note = s.error || 'Could not connect.'; break;
    case 'ANALYSING': count = ANALYSIS_TICKS - v.have; lbl = `tick${count === 1 ? '' : 's'} to forecast`; note = `Reading live ticks: ${v.have} of ${ANALYSIS_TICKS}.`; break;
    case 'NO_EDGE': text = 'NO EDGE'; cls = 'is-wait'; note = 'No Over/Under market type stands out. Re-checking on every tick. Do not trade.'; break;
    case 'COUNTDOWN': count = v.left; lbl = `tick${v.left === 1 ? '' : 's'} to entry`; note = `Get ready: ${label(f.c)} on tick #${f.entryTickNo}.`; break;
    case 'ENTRY': text = 'ENTER NOW'; cls = 'is-go'; count = 0; lbl = 'entry tick'; note = mode === 'auto' && auto.armed ? `Auto-trade is placing ${label(f.c)}.` : `Enter ${label(f.c)} now.`; break;
    case 'SKIP': text = 'SKIP'; cls = 'is-skip'; count = 0; lbl = 'entry tick'; note = `${label(f.c)} is no longer supported at the entry tick. Do not enter this cycle.`; break;
    case 'WINDOW': text = 'IN WINDOW'; cls = 'is-in'; note = `Scoring forecast tick ${v.k} of ${FORECAST_TICKS}.`; break;
    case 'SKIPPED': text = 'SKIPPED'; cls = 'is-skip'; note = `Cycle skipped. Next forecast on tick #${f.settleTickNo}.`; break;
  }
  badge.textContent = text;
  badge.className = `td-badge ${cls}`;
  setText('tdCount', count); setText('tdCountLbl', lbl);
  setText('tdNote', family !== 'overunder' && f ? `${note} The AI signal covers Over/Under only, so ${FAMILIES[family].title} trades are off-signal.` : note);
  signal.classList.toggle('is-enter', v.stage === 'ENTRY');
  orb.className = `td-orb ${v.stage === 'ENTRY' ? 'is-enter' : v.stage === 'COUNTDOWN' ? 'is-count' : s && s.status === 'LIVE' ? 'is-live' : ''}`;

  setText('tdContract', f ? label(f.c) : v.stage === 'NO_EDGE' ? 'NO EDGE' : '—');
  setText('tdStrength', f ? `${f.strength}% signal · ${(f.obs * 100).toFixed(0)}% seen vs ${(f.base * 100).toFixed(0)}% fair` : v.stage === 'ANALYSING' ? `Forecast after ${ANALYSIS_TICKS} ticks` : v.stage === 'NO_EDGE' ? 'Waiting for a clearer pattern' : '');

  document.querySelectorAll('#tdTiles .td-tile').forEach((el, k) => {
    const p = f?.perTick[k], r = f?.results.find(x => x.n === k + 1);
    el.classList.toggle('is-hit', !!r?.hit); el.classList.toggle('is-miss', !!r && !r.hit);
    el.classList.toggle('is-next', !!f && !r && v.stage === 'WINDOW' && v.k === k);
    el.querySelector('b').textContent = r ? String(r.digit) : f ? (f.c.type === 'over' ? '↑' : '↓') : '·';
    el.querySelector('span').textContent = r ? (r.hit ? 'HIT' : 'MISS') : p ? `${label(f.c)} · ${p.conf}%` : '—';
  });

  // barrier grid + place buttons (static elements, updated in place)
  const fam = FAMILIES[family];
  const barrier = userBarrier ?? (f ? f.c.barrier : 5);
  const block = Safety.blockReason();
  setText('tdPanelTitle', fam.title);
  $('tdBarrierField').hidden = !fam.barrier;
  document.querySelectorAll('#tdBarriers button').forEach(b => {
    const d = Number(b.dataset.barrier);
    b.classList.toggle('is-on', d === barrier);
    b.classList.toggle('is-ai', (family === 'overunder' && !!f && d === f.c.barrier) || (scanPick && scanPick.family === family && scanPick.symbol === selected?.symbol && d === scanPick.barrier && usesBarrier(scanPick.type)));
  });
  const cA = { type: fam.a, barrier }, cB = { type: fam.b, barrier };
  const okA = !(fam.a === 'over' && barrier > 8), okB = !(fam.b === 'under' && barrier < 1);
  const fair = c => `${(baseP(c) * 100).toFixed(0)}% fair`;
  const live = !!s && s.status === 'LIVE';
  const ov = $('tdOver'), un = $('tdUnder');
  ov.dataset.place = fam.a; un.dataset.place = fam.b;
  setText('tdOverT', label(cA)); setText('tdUnderT', label(cB));
  setText('tdOverW', okA ? `${winText(cA)} · ${fair(cA)}` : 'not available');
  setText('tdUnderW', okB ? `${winText(cB)} · ${fair(cB)}` : 'not available');
  ov.disabled = !live || !okA || mode !== 'manual' || !!block; un.disabled = !live || !okB || mode !== 'manual' || !!block;
  const scanOn = scanPick && scanPick.family === family && scanPick.symbol === selected?.symbol;
  const aiSide = f && family === 'overunder' ? f.c.type : (scanOn ? scanPick.type : null);
  const sc = $('tdScan');
  if (sc) { sc.hidden = !scanPick; if (scanPick) sc.innerHTML = `<b>AI scan pick</b> ${esc(label(scanPick))} on ${esc(selected?.short || '')} · strength ${scanPick.strength}<small>${esc(scanPick.reason)}</small>`; }
  const aiB = f && family === 'overunder' ? f.c.barrier : (scanOn ? scanPick.barrier : undefined);
  ov.classList.toggle('is-ai', aiSide === fam.a && (!fam.barrier || barrier === aiB));
  un.classList.toggle('is-ai', aiSide === fam.b && (!fam.barrier || barrier === aiB));
  ov.classList.toggle('is-enter', v.stage === 'ENTRY' && aiSide === 'over' && mode === 'manual');
  un.classList.toggle('is-enter', v.stage === 'ENTRY' && aiSide === 'under' && mode === 'manual');
  const lk = $('tdLock'); if (lk) { lk.hidden = !block; if (block) lk.textContent = block; }
  $('td')?.classList.toggle('is-locked', !!block);

  // banner on the chart (hidden when the trade comes from a scan of another contract family)
  const scanOther = !!scanOn && family !== 'overunder';
  const sg = $('tdSignal'); if (sg) sg.hidden = scanOther;
  if (v.stage === 'ENTRY' && !scanOther) {
    const wasHidden = banner.hidden;
    banner.hidden = false;
    banner.textContent = `ENTER NOW · ${label(f.c)}`;
    if (wasHidden) { banner.classList.remove('blink'); void banner.offsetWidth; banner.classList.add('blink'); }
  } else banner.hidden = true;

  // auto box
  const armBtn = $('tdArm');
  armBtn.textContent = auto.armed ? `Disarm auto-trade (${auto.left} left)` : 'Arm auto-trade';
  armBtn.classList.toggle('is-armed', auto.armed);
  armBtn.disabled = !live || !!block;
  setText('tdAutoNote', auto.armed ? (auto.note || `Armed. Waiting for the AI market type… ${auto.left} run${auto.left === 1 ? '' : 's'} left.`) + (cfgAuto.fromScan ? ` P/L ${cfgAuto.pnl >= 0 ? '+' : '−'}$${Math.abs(cfgAuto.pnl).toFixed(2)} · next stake $${autoStake()}.` : '') : (auto.note || 'Auto places paper trades from the AI pick. It stops at take profit, the loss limit or the run limit.'));
}

function renderFoot(v) {
  const f = v.f, s = session;
  let rows = '<p class="td-muted">The exact entry tick and market type appear when the AI issues a forecast.</p>';
  if (f) {
    const wd = winDigits(f.c);
    const when = v.stage === 'COUNTDOWN' ? `in ${v.left} tick${v.left === 1 ? '' : 's'}` : v.stage === 'ENTRY' ? 'now' : 'passed';
    const eq = f.entry ? `<b>${q2(f.entry.quote)}</b> <em>last digit ${f.entry.digit}${f.valid ? '' : ' · not confirmed'}</em>` : `<b>Pending</b> <em>tick #${f.entryTickNo}</em>`;
    rows = `<dl class="td-rows">
      <div><dt>Entry tick</dt><dd><b>#${f.entryTickNo}</b> <em>${when}</em></dd></div>
      <div><dt>Market type</dt><dd><b>${label(f.c)}</b> <em>wins on ${wd.join(', ')}</em></dd></div>
      <div><dt>Observed entry quote</dt><dd>${eq}</dd></div>
      <div><dt>Forecast window</dt><dd>${FORECAST_TICKS} ticks after entry (to #${f.settleTickNo})</dd></div>
    </dl>`;
  }
  const L = s?.last;
  if (L) { const hits = L.results.filter(r => r.hit).length; rows += `<p class="td-last ${!L.valid ? 'is-skip' : hits >= 2 ? 'is-hit' : 'is-miss'}"><b>Previous forecast</b> ${label(L.c)} · ${L.valid ? `${hits} of ${L.results.length} ticks hit` : 'skipped'}</p>`; }
  $('tdEntryBox').innerHTML = `<small>Entry point</small>${rows}`;
}

function renderHistory() {
  const s = session;
  const tot = score.w + score.l;
  setText('tdScore', `${score.w}W · ${score.l}L${tot ? ` · ${(score.w / tot * 100).toFixed(0)}%` : ''}${score.tickTotal ? ` · forecast ticks ${(score.tickHits / score.tickTotal * 100).toFixed(0)}%` : ''}`);
  $('tdHist').innerHTML = s && s.trades.length
    ? `<table class="td-table"><thead><tr><th>Tick</th><th>Type</th><th>Stake</th><th>Digit</th><th>Result</th></tr></thead><tbody>${s.trades.slice(0, 8).map(t => `<tr><td>#${t.placedAt}</td><td>${esc(label(t))} <em>${esc(t.via)}${t.offSignal ? ' · off-signal' : ''}</em></td><td>${t.stake.toFixed(2)}</td><td>${t.digit ?? '…'}</td><td class="${t.result === 'win' ? 'w' : t.result === 'loss' ? 'l' : ''}">${t.result ? (t.result === 'win' ? 'WIN' : 'LOSS') : `settles #${t.settleAt}`}</td></tr>`).join('')}</tbody></table>`
    : '<p class="td-muted">No paper trades yet. Place one when the AI calls ENTER NOW, or arm Auto.</p>';
}

function render() {
  buildSkeleton();
  sidebarState();
  const v = view();
  const idle = $('tdIdle');
  if (idle) idle.hidden = true;                 // the live curve and digit circles are always shown; no scan is required
  $('td')?.classList.remove('is-idle');
  const STEP = { IDLE: 1, CONNECTING: 1, ERROR: 1, ANALYSING: 2, NO_EDGE: 3, SKIP: 3, SKIPPED: 3, COUNTDOWN: 5, ENTRY: 5, WINDOW: 6 };
  $('scannerFlow')?.setAttribute('data-active', String(STEP[v.stage] || 1));
  const status = $('scannerStatus');
  const live = session && session.status === 'LIVE';
  if (status) { status.textContent = !selected ? 'NO MARKET SELECTED' : live ? `ANALYSING · ${selected.short}` : v.stage; status.classList.toggle('is-live', !!live); }
  if (selected) {
    setText('tdMktName', selected.name);
    $('tdMktDot').style.background = selected.color;
    const t = session?.ticks;
    if (t && t.length > 1) { const ch = t[t.length - 1].quote - t[t.length - 2].quote; setText('tdMktQuote', `${q2(t[t.length - 1].quote)} ${ch >= 0 ? '+' : ''}${q2(ch)} · tick #${session.n}`); }
    else setText('tdMktQuote', 'Waiting for ticks…');
  } else { setText('tdMktName', 'No market selected'); setText('tdMktQuote', 'Choose a volatility'); }
  renderChart(v); renderDigits(v); renderPanel(v); renderFoot(v); renderHistory();
}

/* ---------- connection ---------- */
async function closeSocket() {
  const sock = socket, sid = subscriptionId;
  socket = null; subscriptionId = null;
  if (sock) { try { if (sid) await sock.unsubscribe(sid); } catch { /* ignore */ } sock.close(); }
}

async function select(symbol, { scroll = true } = {}) {
  const market = MARKETS.find(m => m.symbol === symbol);
  if (!market || connecting) return;
  if (selected?.symbol === symbol && session?.status === 'LIVE') { if (scroll) $('ai-scanner')?.scrollIntoView({ behavior: 'smooth' }); return; }
  connecting = true;
  await closeSocket();
  auto.armed = false; auto.left = 0; auto.streak = 0; auto.note = '';
  selected = market;
  const mine = session = freshSession();
  render();
  if (scroll) $('ai-scanner')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const sock = await new DerivSocket(CFG.publicWs).open();
    if (session !== mine) { sock.close(); return; }
    socket = sock;
    try {                                              // history makes the chart and digit circles useful immediately
      const h = await sock.send({ ticks_history: market.symbol, end: 'latest', count: WINDOW, style: 'ticks' });
      const prices = h.history?.prices || [], times = h.history?.times || [];
      const pv = Number(h.pip_size);
      if (Number.isInteger(pv)) mine.precision = Math.max(0, Math.min(10, pv));
      prices.forEach((p, i) => {
        const digit = digitOf(p, mine.precision);
        if (digit !== null) mine.ticks.push({ quote: Number(p), digit, epoch: Number(times[i]), no: i - prices.length + 1, history: true });
      });
    } catch { /* continue with live ticks only */ }
    if (session !== mine) { sock.close(); return; }
    const ack = await sock.send({ ticks: market.symbol, subscribe: 1 }, d => {
      if (session === mine && d.msg_type === 'tick' && d.tick) onTick(d.tick);
    });
    subscriptionId = ack.subscription?.id || null;
    if (session === mine) { mine.status = 'LIVE'; if (pendingArm) { pendingArm = false; armAuto(); } render(); }
  } catch (error) {
    if (session === mine) { mine.status = 'ERROR'; mine.error = error.message; render(); }
    await closeSocket();
  } finally { connecting = false; }
}

async function stop() {                          // stops auto-trading only; the live view stays on
  auto.armed = false; auto.left = 0; auto.note = 'Auto-trade stopped.'; pendingArm = false;
  render();
}

/* ---------- events ---------- */
document.addEventListener('click', event => {
  const pick = event.target.closest('[data-vol-pick]');
  if (pick) { event.preventDefault(); select(pick.dataset.volPick); if (soundOn) { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch { /* ignore */ } } return; }
  if (event.target.closest('#volStop')) { stop(); return; }
  const toggle = event.target.closest('#volGroupToggle');
  if (toggle) { const open = $('volGroup').classList.toggle('is-collapsed') === false; toggle.setAttribute('aria-expanded', open ? 'true' : 'false'); return; }

  const tab = event.target.closest('[data-mode]');
  if (tab) {
    mode = tab.dataset.mode;
    document.querySelectorAll('.td-tabs button').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    $('tdAutoBox').hidden = mode !== 'auto'; $('tdPlace').hidden = mode === 'auto';
    if (mode === 'manual' && auto.armed) { auto.armed = false; auto.note = 'Auto disarmed.'; }
    render(); return;
  }
  const bar = event.target.closest('[data-barrier]');
  if (bar) { userBarrier = Number(bar.dataset.barrier); render(); return; }
  if (event.target.closest('#tdSound')) { soundOn = !soundOn; const b = $('tdSound'); b.setAttribute('aria-pressed', soundOn ? 'true' : 'false'); b.classList.toggle('is-off', !soundOn); if (soundOn) beep(); return; }

  const place = event.target.closest('[data-place]');
  if (place) {
    if (!stakeOk()) return;
    const f = session?.forecast;
    const barrier = userBarrier ?? (f ? f.c.barrier : 5);
    const type = place.dataset.place;
    const t = placeTrade({ type, barrier: usesBarrier(type) ? barrier : null, stake: stakeValue(), duration: durationValue(), via: 'manual' });
    if (t) setText('tdMsg', `Paper trade placed: ${label(t)} · ${t.stake.toFixed(2)} USD · settles on tick #${t.settleAt}.${t.offSignal ? ' Off-signal: this is not the AI market type.' : ''}`);
    render(); return;
  }
  if (event.target.closest('#tdArm')) {
    if (auto.armed) { auto.armed = false; auto.note = 'Auto disarmed.'; }
    else if (stakeOk()) { if (!cfgAuto.fromScan) cfgAuto.base = stakeValue(); cfgAuto.pnl = 0; auto.armed = true; auto.left = Number($('tdRuns').value) || 3; auto.streak = 0; auto.note = ''; }
    render();
  }
});

document.addEventListener('change', event => {
  if (event.target && event.target.id === 'tdFamily') { family = event.target.value in FAMILIES ? event.target.value : 'overunder'; render(); }
});

Safety.init({
  isActive: () => !!session && session.status === 'LIVE',
  onChange: () => {
    const block = Safety.blockReason();
    if (block && auto.armed) { auto.armed = false; auto.note = 'Auto stopped: trading is paused (cool-down or daily limit).'; }
    render();
  }
});

render();
select('1HZ100V', { scroll: false });          // live view starts by itself on Volatility 100 (1s)

/* =====================================================================
   AI scan popup: choose a trade type, scan all markets on the live feed,
   then load the best pick on the desk (manual) or load and run it (auto).
   ===================================================================== */
const SCAN_N = 1000, SCAN_MIN = 40;
let scanState = null;       // { family, rows, best, top }
const FAMS = { overunder: 'Over / Under', matchdiff: 'Matches / Differs', evenodd: 'Even / Odd', risefall: 'Rise / Fall' };
const pad = (v, d = 1) => Number(v).toFixed(d);

function evalMarket(m, fam) {
  const h = hubGet(m.symbol), d = h.digits, q = h.quotes, n = Math.min(SCAN_N, d.length);
  if (n < SCAN_MIN) return { m, ready: false, n };
  const w = d.slice(-n), cnt = Array(10).fill(0); w.forEach(x => cnt[x]++);
  const sh = i => cnt[i] / n, strengthOf = z => Math.round(Math.min(MAX_STRENGTH, Math.max(30, 50 + 6 * z)));
  const zOf = (obs, p) => (obs - p) / (Math.sqrt(p * (1 - p)) / Math.sqrt(n));
  if (fam === 'overunder') {
    let best = null;
    for (const c of CANDIDATES) {
      const losing = [...Array(10).keys()].filter(x => !wins(c, x)), p = baseP(c), obs = w.filter(x => wins(c, x)).length / n, z = zOf(obs, p);
      const cold = losing.every(x => sh(x) < 0.10), score = z + (cold ? 1 : 0);
      if (!best || score > best.score) best = { c, z, cold, losing, score, obs, p };
    }
    return { m, ready: true, n, type: best.c.type, barrier: best.c.barrier, z: best.z, obs: best.obs, strength: strengthOf(best.z), good: best.cold && best.z >= MIN_Z,
      reason: `${label(best.c)}: digits ${best.losing.join(',')} ${best.cold ? 'all under 10%' : 'not all under 10%'} over ${n} ticks` };
  }
  if (fam === 'matchdiff') {
    const hot = cnt.indexOf(Math.max(...cnt)), cold = cnt.indexOf(Math.min(...cnt));
    const zM = zOf(sh(hot), 0.1), zD = zOf(1 - sh(cold), 0.9);
    const matches = zM >= zD, z = matches ? zM : zD;
    return { m, ready: true, n, type: matches ? 'matches' : 'differs', barrier: matches ? hot : cold, z, obs: matches ? sh(hot) : 1 - sh(cold), strength: strengthOf(z), good: z >= MIN_Z,
      reason: matches ? `Matches ${hot}: digit ${hot} at ${pad(sh(hot) * 100)}% over ${n} ticks (fair 10%)` : `Differs ${cold}: digit ${cold} at ${pad(sh(cold) * 100)}% over ${n} ticks (fair 10%)` };
  }
  if (fam === 'evenodd') {
    const e = w.filter(x => x % 2 === 0).length / n, even = e >= 0.5, obs = even ? e : 1 - e, z = zOf(obs, 0.5);
    return { m, ready: true, n, type: even ? 'even' : 'odd', barrier: null, z, obs, strength: strengthOf(z), good: z >= MIN_Z, reason: `${even ? 'Even' : 'Odd'} at ${pad(obs * 100, 0)}% over ${n} ticks (fair 50%)` };
  }
  const l = q.slice(-41), mv = l.slice(1).map((v, i) => v - l[i]), up = mv.filter(x => x > 0).length, dn = mv.filter(x => x < 0).length, tot = up + dn;
  if (tot < 15) return { m, ready: false, n };
  const rise = up >= dn, obs = (rise ? up : dn) / tot, z = (obs - 0.5) / (0.5 / Math.sqrt(tot));
  return { m, ready: true, n: tot, type: rise ? 'rise' : 'fall', barrier: null, z, obs, strength: strengthOf(z), good: z >= MIN_Z, reason: `${rise ? 'Rise' : 'Fall'}: ${rise ? up : dn} of ${tot} recent ticks moved ${rise ? 'up' : 'down'}` };
}
function scanAll(fam, only) {
  const rows = MARKETS.filter(m => !only || m.symbol === only).map(m => evalMarket(m, fam));
  const ready = rows.filter(r => r.ready).sort((a, b) => (b.good - a.good) || (b.z - a.z));
  return { family: fam, rows: [...ready, ...rows.filter(r => !r.ready)], best: ready.find(r => r.good) || null, top: ready[0] || null };
}

const aiEl = id => document.getElementById(id);
function aiStep(step) { const c = document.querySelector('#aiModal .ai-card'); if (c) c.dataset.step = step; aiEl('aiResult').hidden = step !== 'result'; }
function aiOpen() { const m = aiEl('aiModal'); if (!m) return; m.hidden = false; aiStep('form'); aiEl('aiStatus').textContent = hubStatus().status === 'live' ? '' : 'Connecting to the live feed…'; document.body.classList.add('ai-open'); aiEl('aiScan')?.focus(); }
function aiClose() { const m = aiEl('aiModal'); if (m) m.hidden = true; document.body.classList.remove('ai-open'); }
function aiFamily() { return document.querySelector('#aiFam .is-on')?.dataset.aiFamily || 'overunder'; }
function aiReadFields() {
  const stake = Number(aiEl('aiStake').value), mart = Number(aiEl('aiMart').value), tp = Number(aiEl('aiTp').value), sl = Number(aiEl('aiSl').value);
  if (!(stake >= 0.35 && stake <= MAX_STAKE)) return { error: `Stake must be between 0.35 and ${MAX_STAKE} USD.` };
  if (!(mart >= 1 && mart <= 5)) return { error: 'Martingale must be between 1 and 5.' };
  if (!(tp >= 1)) return { error: 'Take profit must be at least $1.' };
  if (!(sl >= 1 && sl <= 8)) return { error: 'Stop loss is 1 to 8 losses.' };
  return { stake, mart, tp, sl };
}
async function aiScan() {
  const f = aiReadFields(), status = aiEl('aiStatus');
  if (f.error) { status.textContent = f.error; return; }
  if (hubStatus().status !== 'live') { status.textContent = 'Still connecting to the live feed. Try again in a moment.'; return; }
  const fam = aiFamily(), only = aiEl('aiMulti').getAttribute('aria-pressed') === 'true' ? null : aiEl('aiMarketPick').value;
  const btn = aiEl('aiScan'); btn.disabled = true;
  for (const m of MARKETS.filter(m => !only || m.symbol === only)) { status.textContent = `Scanning ${m.name}…`; await new Promise(r => setTimeout(r, 280)); }
  btn.disabled = false; status.textContent = '';
  scanState = scanAll(fam, only);
  renderScan();
}
function renderScan() {
  const sc = scanState, box = aiEl('aiResult'), pick = sc.best || sc.top;
  if (!pick) { box.innerHTML = '<div class="ai-card-res is-none"><b>Not enough data yet</b><p>Wait a few seconds for ticks to arrive, then scan again.</p></div>'; aiStep('result'); aiEl('aiRun').disabled = true; aiEl('aiLoad').disabled = true; return; }
  const good = !!sc.best;
  const rows = sc.rows.filter(r => r.ready).map(r => `<tr${r.m.symbol === pick.m.symbol ? ' class="is-pick"' : ''}><td>${esc(r.m.short)}</td><td>${esc(label(r))}</td><td>${r.strength}</td><td>${pad(r.obs * 100, 0)}%</td></tr>`).join('');
  box.innerHTML = `<div class="ai-card-res ${good ? 'is-good' : 'is-none'}"><b>${good ? 'Suitable market found!' : 'No clear edge right now'}</b>
    <div class="ai-res-row"><strong>${esc(pick.m.name)}</strong><span class="ai-chip">${esc(label(pick))}</span></div>
    <div class="ai-conf"><small>Signal strength</small><b>${pick.strength}<em> / ${MAX_STRENGTH}</em></b></div>
    <p>${esc(pick.reason)}</p>
    <details><summary>All markets scanned</summary><table class="ai-tbl"><thead><tr><th>Market</th><th>Contract</th><th>Strength</th><th>Seen</th></tr></thead><tbody>${rows}</tbody></table></details>
    <small class="ai-note">${good ? 'Strength compares recent digits with fair odds. It is not a win probability, and digits stay random.' : 'Digits are random, so waiting is a valid choice. You can still load the closest match.'}</small></div>`;
  aiStep('result'); aiEl('aiRun').disabled = !good; aiEl('aiLoad').disabled = false;
}
function armAuto() {
  if (!stakeOk()) return;
  cfgAuto.pnl = 0; auto.armed = true; auto.left = 30; auto.streak = 0; auto.lastNo = -99; auto.note = 'Auto-trade started from the AI scan.';
}
function setModeUi(m) {
  mode = m;
  document.querySelectorAll('.td-tabs button').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  const ab = $('tdAutoBox'), pl = $('tdPlace'); if (ab) ab.hidden = mode !== 'auto'; if (pl) pl.hidden = mode === 'auto';
}
async function aiApply(run) {
  const f = aiReadFields(); if (f.error) { aiEl('aiStatus').textContent = f.error; return; }
  const pick = scanState.best || scanState.top; if (!pick) return;
  aiClose();
  family = scanState.family; userBarrier = usesBarrier(pick.type) ? pick.barrier : null;
  scanPick = { family: scanState.family, symbol: pick.m.symbol, type: pick.type, barrier: pick.barrier, strength: pick.strength, z: pick.z, obs: pick.obs, reason: pick.reason };
  cfgAuto.base = f.stake; cfgAuto.mart = f.mart; cfgAuto.tp = f.tp; cfgAuto.sl = f.sl; cfgAuto.pnl = 0; cfgAuto.fromScan = true;
  if (run) pendingArm = true;
  await select(pick.m.symbol, { scroll: true });
  if ($('tdStake')) $('tdStake').value = f.stake;
  if ($('tdFamily')) $('tdFamily').value = family;
  setModeUi(run ? 'auto' : 'manual');
  if (run && session?.status === 'LIVE' && pendingArm) { pendingArm = false; armAuto(); }
  render();
}
document.addEventListener('click', e => {
  if (e.target.closest('#aiFab') || e.target.closest('[data-ai-open]')) { aiOpen(); return; }
  if (e.target.closest('#aiClose') || e.target.closest('#aiCancel')) { aiClose(); return; }
  if (e.target.id === 'aiModal') { aiClose(); return; }
  const fam = e.target.closest('[data-ai-family]');
  if (fam) { document.querySelectorAll('#aiFam button').forEach(b => { const on = b === fam; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); return; }
  if (e.target.closest('#aiMulti')) { const b = aiEl('aiMulti'), on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); aiEl('aiMultiTxt').textContent = on ? 'Scanning all 5 markets' : 'Scanning one market'; aiEl('aiOne').hidden = on; return; }
  if (e.target.closest('#aiScan')) { aiScan(); return; }
  if (e.target.closest('#aiAgain')) { aiStep('form'); aiEl('aiStatus').textContent = ''; return; }
  if (e.target.closest('#aiLoad')) { aiApply(false); return; }
  if (e.target.closest('#aiRun')) { aiApply(true); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !aiEl('aiModal')?.hidden) aiClose(); });
const aiPick = aiEl('aiMarketPick'); if (aiPick) aiPick.innerHTML = MARKETS.map(m => `<option value="${m.symbol}">${esc(m.name)}</option>`).join('');
