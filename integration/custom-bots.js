/*
 * NeuroTrade custom bots: turns a plain-English (or spoken) description into a rule-based PAPER bot.
 * This is a built-in language interpreter, not a trading model. Every bot MUST wait for a condition before it trades,
 * and results stay random like any other contract. Saved in this browser (localStorage) and loaded by the Bot Arena.
 */
export const KEY = 'nt.custombots.v1', CFG_KEY = 'edt.botcfg.v1', MAX_BOTS = 20;
export const LIMITS = { stake: [0.35, 50], tp: [1, 5000], sl: [1, 5000], runs: [1, 2000] };
export const DEFAULTS = { stake: 1, tp: 10, sl: 10, runs: 50, cool: 2 };
const RET = 0.95;
const store = { get: () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }, set: v => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } } };
export const load = () => store.get();
export const remove = id => { store.set(store.get().filter(b => b.id !== id)); try { const c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); delete c[id]; localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch {} };
export function save(spec) {
  const all = store.get().filter(b => b.id !== spec.id);
  if (all.length >= MAX_BOTS) return { ok: false, why: `You can keep up to ${MAX_BOTS} saved bots. Delete one first.` };
  all.push({ ...spec, created: spec.created || Date.now() });
  if (!store.set(all)) return { ok: false, why: 'This browser would not let me save. Check that storage is allowed.' };
  try { const c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); c[spec.id] = { stake: spec.stake, tp: spec.tp, sl: spec.sl, trades: spec.runs }; localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch {}
  return { ok: true };
}
/* ---------- contract maths ---------- */
export const winP = c => ({ over: (9 - c.barrier) / 10, under: c.barrier / 10, matches: .1, differs: .9, even: .5, odd: .5 }[c.kind]);
export const contractText = c => c.kind === 'even' ? 'Even' : c.kind === 'odd' ? 'Odd' : `${c.kind[0].toUpperCase() + c.kind.slice(1)} ${c.barrier === 'last' ? 'the last digit' : c.barrier}`;
export function triggerText(t) {
  if (t.type === 'streak') return `${t.n} digits in a row ${t.dir === 'le' ? 'at or below' : 'at or above'} ${t.x}`;
  if (t.type === 'share') return `${t.digits.length > 1 ? 'digits ' + t.digits.join(', ') + ' are each' : 'digit ' + t.digits[0] + ' is'} ${t.op === 'lt' ? 'under' : 'over'} ${t.pct}% of the last ${t.window} ticks`;
  if (t.type === 'repeat') return `the same digit ${t.n} times in a row`;
  if (t.type === 'parity') return `${t.n} ${t.parity} digits in a row`;
  return '';
}
export const describe = s => `Buys ${contractText(s.contract)} only when ${triggerText(s.trigger)}.`;
/* ---------- compile a spec into an Arena bot ---------- */
const lastN = (d, n) => d.slice(-n);
const share = (d, n, pred) => { const w = d.slice(-n); return w.length ? w.filter(pred).length / w.length : 0; };
function met(t, d) {
  if (t.type === 'streak') return d.length >= t.n && lastN(d, t.n).every(x => t.dir === 'le' ? x <= t.x : x >= t.x);
  if (t.type === 'share') return d.length >= t.window && t.digits.every(g => { const s = share(d, t.window, x => x === g) * 100; return t.op === 'lt' ? s < t.pct : s > t.pct; });
  if (t.type === 'repeat') return d.length >= t.n && lastN(d, t.n).every(x => x === d[d.length - 1]);
  if (t.type === 'parity') return d.length >= t.n && lastN(d, t.n).every(x => (x % 2 === 0) === (t.parity === 'even'));
  return false;
}
function watch(t, d) {
  if (!d.length) return 'Collecting ticks…';
  if (t.type === 'streak') { let k = 0; for (let i = d.length - 1; i >= 0 && (t.dir === 'le' ? d[i] <= t.x : d[i] >= t.x); i--) k++; return `Qualifying streak ${k}/${t.n}`; }
  if (t.type === 'share') return t.digits.map(g => `${g} at ${(share(d, t.window, x => x === g) * 100).toFixed(0)}%`).join(' · ') + ` (needs ${t.op === 'lt' ? 'under' : 'over'} ${t.pct}%)`;
  if (t.type === 'repeat') { let k = 1; for (let i = d.length - 1; i > 0 && d[i] === d[i - 1]; i--) k++; return `Same-digit run ${k}/${t.n}`; }
  let k = 0; for (let i = d.length - 1; i >= 0 && (d[i] % 2 === 0) === (t.parity === 'even'); i--) k++; return `${t.parity} streak ${k}/${t.n}`;
}
export function compile(s) {
  const c = s.contract;
  return { id: s.id, cat: 'my', name: s.name, tag: 'Made with the AI agent', cool: s.cool ?? DEFAULTS.cool, custom: true,
    chips: [contractText(c), 'Waits for rule'], rule: describe(s), watch: d => watch(s.trigger, d),
    decide: d => met(s.trigger, d) ? { type: c.kind, barrier: c.barrier === 'last' ? d[d.length - 1] : c.barrier } : null };
}
/* ---------- the language interpreter ---------- */
const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twice: 2, thrice: 3 };
const norm = t => t.toLowerCase().replace(/[’']/g, "'").replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|twice|thrice)\b/g, m => NUM[m]).replace(/\bto\b(?=\s*\d)/g, 'to').replace(/\s+/g, ' ').trim();
const CMP = '(at or below|or below|at most|no more than|<=|≤|at or above|or above|at least|>=|≥|below|under|less than|lower than|smaller than|above|over|greater than|higher than|more than|bigger than)';
function cmp(word, x) { // -> { dir, x } or null
  x = Number(x);
  const le = /(at or below|or below|at most|no more than|<=|≤)/.test(word), ge = /(at or above|or above|at least|>=|≥)/.test(word);
  if (le) return { dir: 'le', x }; if (ge) return { dir: 'ge', x };
  if (/(below|under|less than|lower than|smaller than)/.test(word)) return { dir: 'le', x: x - 1 };
  return { dir: 'ge', x: x + 1 };
}
export function parse(raw, draft) {
  const t = norm(raw), out = {}, notes = [], errors = [];
  let rest = ' ' + t + ' ';
  const cut = m => { rest = rest.replace(m[0], ' '); };
  /* trigger */
  let m;
  if ((m = rest.match(new RegExp(`(\\d+)\\s*(?:digits?|ticks?|numbers?)\\s*(?:in a row|straight|consecutive(?:ly)?)?\\s*(?:are |is |that are |showing )?${CMP}\\s*(\\d)\\b`)))) {
    const c = cmp(m[2], m[3]); out.trigger = { type: 'streak', n: +m[1], dir: c.dir, x: c.x }; cut(m);
  } else if ((m = rest.match(new RegExp(`(\\d+)\\s*(?:in a row|straight|consecutive(?:ly)?)\\s*(?:digits?\\s*)?(?:are |is )?${CMP}\\s*(\\d)\\b`)))) {
    const c = cmp(m[2], m[3]); out.trigger = { type: 'streak', n: +m[1], dir: c.dir, x: c.x }; cut(m);
  } else if ((m = rest.match(/(\d+)\s*(?:digits?|ticks?)\s*(?:in a row\s*)?(?:are |is )?(\d)\s*(or below|or lower|or less|or above|or higher|or more)/))) {
    const c = cmp(m[3], m[2]); out.trigger = { type: 'streak', n: +m[1], dir: c.dir, x: c.x }; cut(m);
  } else if ((m = rest.match(/(?:digits?|numbers?)\s*((?:\d(?:\s*(?:,|and|&)\s*)?)+)\s*(?:are |is |each |both |all |appears? |appearing |showing )*(?:each |both |all )?(under|below|less than|over|above|more than|at least)\s*(\d+(?:\.\d+)?)\s*%\s*(?:of|in)\s*(?:the\s*)?(?:last|past|previous)\s*(\d+)\s*(?:ticks?|digits?)/))) {
    const digits = [...new Set(m[1].match(/\d/g).map(Number))];
    out.trigger = { type: 'share', digits, op: /under|below|less/.test(m[2]) ? 'lt' : 'gt', pct: +m[3], window: +m[4] }; cut(m);
  } else if ((m = rest.match(/same digit[^.,]*?(?:(\d+)\s*times?|(?:appears?|repeats?|shows?|prints?|comes up)\s*(\d+)\b)/)) || (m = rest.match(/(\d+)\s*(?:same|identical|repeated) digits?/))) {
    out.trigger = { type: 'repeat', n: +(m[1] || m[2]) }; cut(m);
  } else if ((m = rest.match(/(\d+)\s*(even|odd)s?(?:\s*digits?)?\s*(?:in a row|straight|consecutive(?:ly)?)/)) || (m = rest.match(/(\d+)\s*(?:digits?\s*)?(?:in a row\s*)?(?:are\s*)?(even|odd)\b/))) {
    out.trigger = { type: 'parity', n: +m[1], parity: m[2] }; cut(m);
  }
  if (out.trigger) {
    const g = out.trigger;
    if (g.type === 'streak' && (g.n < 1 || g.n > 20)) { errors.push('A streak needs between 1 and 20 digits.'); delete out.trigger; }
    else if (g.type === 'streak' && (g.x < 0 || g.x > 9)) { errors.push(`No digit can be ${g.dir === 'le' ? 'at or below ' + g.x : 'at or above ' + g.x}, so that rule could never fire. Try a digit from 0 to 9.`); delete out.trigger; }
    else if (g.type === 'share' && (g.window < 10 || g.window > 1000 || g.pct <= 0 || g.pct >= 100)) { errors.push('For a share rule, use a window of 10 to 1000 ticks and a percentage between 0 and 100.'); delete out.trigger; }
    else if ((g.type === 'repeat' || g.type === 'parity') && (g.n < 2 || g.n > 12)) { errors.push('Use between 2 and 12 in a row.'); delete out.trigger; }
  }
  /* the bot's name must not be mistaken for a contract word */
  const NAME_RE = /(?:call(?:ed)?|name(?:d)?)\s*(?:it|this bot|the bot|my bot)?\s*(?:as|to)?\s*["“']?([^"”',.]+?)["”']?(?=\s+(?:with|and|then|when|stake|that|buy|trade|after|wait)\b|[,.]|$)/i;
  { const mr = rest.match(NAME_RE); if (mr) rest = rest.replace(mr[0], ' '); }
  /* contract */
  const lastRef = /(last digit|that digit|the same digit|it)\b/.test(rest);
  if ((m = rest.match(/\bover\s*(\d)\b/))) out.contract = { kind: 'over', barrier: +m[1] };
  else if ((m = rest.match(/\bunder\s*(\d)\b/))) out.contract = { kind: 'under', barrier: +m[1] };
  else if ((m = rest.match(/\bmatch(?:es)?\s*(?:the\s*)?(?:digit\s*)?(\d)\b/))) out.contract = { kind: 'matches', barrier: +m[1] };
  else if ((m = rest.match(/\bdiffer(?:s)?\s*(?:from\s*)?(?:the\s*)?(?:digit\s*)?(\d)\b/))) out.contract = { kind: 'differs', barrier: +m[1] };
  else if (/\bdiffer(?:s)?\b/.test(rest) && lastRef) out.contract = { kind: 'differs', barrier: 'last' };
  else if (/\bmatch(?:es)?\b/.test(rest) && lastRef) out.contract = { kind: 'matches', barrier: 'last' };
  else if (/\b(even)\b/.test(rest) && !/\b(odd)\b/.test(rest)) out.contract = { kind: 'even' };
  else if (/\b(odd)\b/.test(rest) && !/\b(even)\b/.test(rest)) out.contract = { kind: 'odd' };
  else if (/\b(rise|fall|higher|lower)\b/.test(rest) && !out.trigger) notes.push('Rise/Fall bots are not available in the agent yet. I can build Over, Under, Even, Odd, Matches or Differs.');
  if (out.contract) {
    const c = out.contract;
    if (c.kind === 'over' && c.barrier > 8) { errors.push('Over 9 can never win. Pick an Over barrier from 0 to 8.'); delete out.contract; }
    else if (c.kind === 'under' && c.barrier < 1) { errors.push('Under 0 can never win. Pick an Under barrier from 1 to 9.'); delete out.contract; }
  }
  /* money and limits */
  const n = s => Number(s);
  if ((m = rest.match(/(?:stake|bet|wager)(?: of| at| is| to| size)?\s*\$?\s*(\d+(?:\.\d+)?)/)) || (m = rest.match(/\$\s*(\d+(?:\.\d+)?)\s*(?:stake|per trade|a trade|each|per contract)/)) || (m = rest.match(/(\d+(?:\.\d+)?)\s*dollars?\s*(?:stake|per trade|a trade|each)/))) out.stake = n(m[1]);
  if ((m = rest.match(/(?:take[- ]?profit|profit target|target profit|target)(?: of| at| is| to)?\s*\$?\s*(\d+(?:\.\d+)?)/))) out.tp = n(m[1]);
  if ((m = rest.match(/(?:stop[- ]?loss|max(?:imum)? loss|loss limit)(?: of| at| is| to)?\s*\$?\s*(\d+(?:\.\d+)?)/))) out.sl = n(m[1]);
  if ((m = rest.match(/(?:max(?:imum)? of |up to |limit(?:ed)? to |for )?(\d+)\s*(?:runs|trades|contracts)\b/)) || (m = rest.match(/\bruns?(?: of| to| at| limit)?\s*(\d+)\b/))) out.runs = n(m[1]);
  if ((m = rest.match(/wait\s*(\d+)\s*ticks?\s*(?:between|after)/))) out.cool = n(m[1]);
  /* name from the original text so capitals survive */
  if ((m = raw.match(NAME_RE))) out.name = m[1].trim().slice(0, 40);
  /* clamp */
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (out[k] != null) { const v = out[k]; out[k] = Math.min(hi, Math.max(lo, v)); if (out[k] !== v) notes.push(`I kept ${k === 'tp' ? 'take-profit' : k === 'sl' ? 'stop-loss' : k} within ${lo} to ${hi}.`); }
  if (out.runs != null) out.runs = Math.round(out.runs);
  const found = Object.keys(out).length > 0;
  const next = { ...(draft || {}), ...out };
  if (found || draft) {
    if (!next.contract) delete next.contract;
    for (const [k, v] of Object.entries(DEFAULTS)) if (next[k] == null) next[k] = v;
    if (next.contract && next.trigger && !next.name) next.name = autoName(next);
    if (!next.id) next.id = 'my-' + Date.now().toString(36);
  }
  const missing = [];
  if (!next.contract) missing.push('contract'); else if (['matches', 'differs'].includes(next.contract.kind) && next.contract.barrier == null) missing.push('barrier');
  if (!next.trigger) missing.push('trigger');
  const unconditional = /(every tick|each tick|every \d+ ticks?|always|constantly|non[- ]?stop|all the time|on every)/.test(t);
  return { draft: found || draft ? next : null, found: Object.keys(out), missing, notes, errors, unconditional };
}
export function autoName(s) {
  const t = s.trigger, c = contractText(s.contract);
  const w = t.type === 'streak' ? `${t.n} ${t.dir === 'le' ? 'low' : 'high'}` : t.type === 'share' ? 'cold digits' : t.type === 'repeat' ? `${t.n}x repeat` : `${t.n} ${t.parity}s`;
  return `${c} after ${w}`;
}
export const expectedLossPct = () => Math.round((1 - RET) * 100);
