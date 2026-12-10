import { DerivSocket } from './deriv-adapter.js';

/*
 * NeuroTrade shared live feed (V8.4). One public, read-only socket carries all five Volatility (1s) markets
 * for the heat strip and the bots. It starts by itself when the page loads and reconnects if the link drops.
 * Endpoint: Deriv's public market-data WebSocket (no sign-in), as listed in Deriv's developer documentation.
 */
const CFG = window.TRADEVANTA_CONFIG || {};
export const MARKETS = [
  { symbol: '1HZ10V', short: 'Vol 10', name: 'Volatility 10 (1s)', color: '#12a89d' },
  { symbol: '1HZ25V', short: 'Vol 25', name: 'Volatility 25 (1s)', color: '#3286e8' },
  { symbol: '1HZ50V', short: 'Vol 50', name: 'Volatility 50 (1s)', color: '#9256d8' },
  { symbol: '1HZ75V', short: 'Vol 75', name: 'Volatility 75 (1s)', color: '#e18b27' },
  { symbol: '1HZ100V', short: 'Vol 100', name: 'Volatility 100 (1s)', color: '#d94f79' }
];
const KEEP = 1000, HIST = 1000;
const data = Object.fromEntries(MARKETS.map(m => [m.symbol, { digits: [], quotes: [], precision: 2, n: 0 }]));
const tickFns = new Set(), statusFns = new Set();
let socket = null, status = 'connecting', error = '', token = 0, wanted = true, retry = 0, retryTimer = null;

const digitOf = (q, p) => { const m = Number(q).toFixed(p).match(/(\d)$/); return m ? Number(m[1]) : null; };
const setStatus = (s, e = '') => { status = s; error = e; statusFns.forEach(fn => { try { fn(s, e); } catch { /* ignore */ } }); };

export const get = symbol => data[symbol];
export const getStatus = () => ({ status, error });
export const onTick = fn => { tickFns.add(fn); return () => tickFns.delete(fn); };
export const onStatus = fn => { statusFns.add(fn); return () => statusFns.delete(fn); };

function handleClose(mine) {
  if (mine !== token || !wanted) return;
  setStatus('connecting', 'Connection lost. Reconnecting…');
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => start(), Math.min(15000, 2000 * 2 ** retry++));
}

export async function start() {
  wanted = true;
  if (status === 'live' && socket) return;
  const mine = ++token;
  setStatus('connecting');
  MARKETS.forEach(m => { data[m.symbol] = { digits: [], quotes: [], precision: 2, n: 0 }; });
  try {
    const sock = await new DerivSocket(CFG.publicWs).open();
    if (mine !== token) { sock.close(); return; }
    const prev = sock.ws.onclose;
    sock.ws.onclose = ev => { if (prev) prev(ev); handleClose(mine); };
    socket = sock;
    for (const m of MARKETS) {
      const h = await sock.send({ ticks_history: m.symbol, end: 'latest', count: HIST, style: 'ticks' }).catch(() => null);
      if (mine !== token) return;
      const d = data[m.symbol], pv = Number(h?.pip_size);
      if (Number.isInteger(pv)) d.precision = Math.max(0, Math.min(10, pv));
      (h?.history?.prices || []).forEach(p => { const g = digitOf(p, d.precision); if (g !== null) { d.digits.push(g); d.quotes.push(Number(p)); } });
      await sock.send({ ticks: m.symbol, subscribe: 1 }, msg => {
        if (mine !== token || msg.msg_type !== 'tick' || !msg.tick) return;
        const dd = data[m.symbol], pv2 = Number(msg.tick.pip_size);
        if (Number.isInteger(pv2)) dd.precision = Math.max(0, Math.min(10, pv2));
        const q = Number(msg.tick.quote), g = digitOf(q, dd.precision);
        if (g === null || !Number.isFinite(q)) return;
        dd.digits.push(g); dd.quotes.push(q); dd.n++;
        if (dd.digits.length > KEEP) { dd.digits.shift(); dd.quotes.shift(); }
        const t = { symbol: m.symbol, quote: q, digit: g, epoch: Number(msg.tick.epoch), no: dd.n };
        tickFns.forEach(fn => { try { fn(t); } catch { /* ignore */ } });
      });
    }
    if (mine !== token) return;
    retry = 0; setStatus('live');
  } catch (e) {
    if (mine !== token) return;
    try { socket?.close(); } catch { /* ignore */ } socket = null;
    setStatus('connecting', e.message || 'Could not connect.');
    if (wanted) { clearTimeout(retryTimer); retryTimer = setTimeout(() => start(), Math.min(15000, 2000 * 2 ** retry++)); }
  }
}

export function stop() {
  wanted = false; token++; clearTimeout(retryTimer);
  const s = socket; socket = null;
  if (s) { try { s.close(); } catch { /* ignore */ } }
  setStatus('paused');
}

start();
