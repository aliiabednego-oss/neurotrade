/*
 * NeuroTrade results store: one scorecard per strategy (the desk and each bot), kept in this browser.
 * Paper trades only. Return on a win uses an illustrative 95% average return, the same figure as Bot Studio
 * and the lessons, so every strategy is judged by the same yardstick.
 */
const KEY = 'tradevanta.results.v1';
export const RETURN = 0.95;
let db = { sources: {}, trades: [] };
try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && raw.sources) db = { ...raw, trades: Array.isArray(raw.trades) ? raw.trades : [] }; } catch { /* in-memory only */ }
let saveTimer = null;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ } }, 400); };
const emit = () => window.dispatchEvent(new CustomEvent('tv:results'));

export function recordTrade({ source, label, family, won, stake = 1, p }) {
  if (!source || !(p > 0 && p < 1)) return;
  const s = db.sources[source] || (db.sources[source] = { label, family, n: 0, wins: 0, pnl: 0, stake: 0, sumP: 0, sumVar: 0, peak: 0, dd: 0, cur: 0, maxLose: 0, equity: [] });
  s.label = label; s.family = family;
  const profit = won ? stake * (RETURN / p - 1) : -stake;
  const trade = { id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, source, label, family, won: !!won, stake: Number(stake), pnl: Math.round(profit * 100) / 100, time: new Date().toISOString() };
  db.trades.unshift(trade); if (db.trades.length > 100) db.trades.length = 100;
  s.n++; s.wins += won ? 1 : 0; s.pnl += profit; s.stake += stake; s.sumP += p; s.sumVar += p * (1 - p);
  s.cur = won ? 0 : s.cur + 1; s.maxLose = Math.max(s.maxLose, s.cur);
  s.peak = Math.max(s.peak, s.pnl); s.dd = Math.max(s.dd, s.peak - s.pnl);
  s.equity.push(Math.round(s.pnl * 100) / 100); if (s.equity.length > 240) s.equity.shift();
  save(); emit();
}
export const getAll = () => db.sources;
export const getRecentTrades = (limit = 12) => db.trades.slice(0, limit);
export const getSummary = () => Object.values(db.sources).reduce((a, s) => ({ trades: a.trades + (s.n || 0), wins: a.wins + (s.wins || 0), pnl: a.pnl + (s.pnl || 0) }), { trades: 0, wins: 0, pnl: 0 });
export function reset(ids) {
  const remove = ids || Object.keys(db.sources); remove.forEach(id => { delete db.sources[id]; });
  db.trades = db.trades.filter(t => !remove.includes(t.source));
  save(); emit();
}
