import { MARKETS, get, onTick, onStatus } from './tick-hub.js';
import * as Store from './results-store.js';

const $ = id => document.getElementById(id);
const PAPER_START = 10000;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = value => `${value < 0 ? '−' : ''}$${Math.abs(value).toFixed(2)}`;
const series = Object.fromEntries(MARKETS.map(m => [m.symbol, [...(get(m.symbol)?.quotes || [])].slice(-100)]));
const candles = Object.fromEntries(MARKETS.map(m => [m.symbol, []]));
let selected = $('deskChartMarket')?.value || '1HZ25V';
let liveSymbols = new Set();
let previewPrice = 25000;
let previewTimer = null;

function renderMarkets() {
  const host = $('deskMarkets'); if (!host) return;
  host.innerHTML = MARKETS.map(m => {
    const d = get(m.symbol), q = d?.quotes || [], last = q.at(-1), prev = q.at(-2);
    const move = Number.isFinite(last) && Number.isFinite(prev) ? last - prev : 0;
    return `<button type="button" class="desk-market-row${selected === m.symbol ? ' is-selected' : ''}" data-desk-market="${m.symbol}"><span class="desk-market-name"><i style="--market-accent:${m.color}"></i><b>${esc(m.name)}</b><small>${m.short}</small></span><strong>${Number.isFinite(last) ? last.toFixed(d?.precision ?? 2) : '—'}</strong><em class="${move > 0 ? 'up' : move < 0 ? 'down' : ''}">${move > 0 ? '▲' : move < 0 ? '▼' : '—'} ${Number.isFinite(last) && Number.isFinite(prev) ? Math.abs(move).toFixed(d?.precision ?? 2) : 'Preview'}</em></button>`;
  }).join('');
}
function makeCandle(symbol, price, time = Date.now()) {
  const list = candles[symbol] || (candles[symbol] = []);
  const bucket = Math.floor(time / 5000) * 5000;
  let c = list[list.length - 1];
  if (!c || c.time !== bucket) {
    c = { time: bucket, open: price, high: price, low: price, close: price };
    list.push(c); if (list.length > 48) list.shift();
  } else { c.high = Math.max(c.high, price); c.low = Math.min(c.low, price); c.close = price; }
  return c;
}
function drawChart() {
  const group = $('deskCandles'); if (!group) return;
  const list = candles[selected] || [];
  const market = MARKETS.find(m => m.symbol === selected);
  $('deskChartTitle').textContent = market?.name || 'Market chart';
  if (!list.length) { group.innerHTML = ''; $('deskChartPrice').textContent = '—'; $('deskChartChange').textContent = 'Preparing chart preview'; return; }
  const lo0 = Math.min(...list.map(c => c.low)), hi0 = Math.max(...list.map(c => c.high));
  const pad = (hi0 - lo0) * .16 || Math.max(Math.abs(hi0) * .0005, .05);
  const lo = lo0 - pad, hi = hi0 + pad, span = hi - lo || 1;
  const y = v => 210 - ((v - lo) / span) * 190;
  const slot = 720 / Math.max(1, list.length), bodyW = Math.max(4, Math.min(11, slot * .58));
  group.innerHTML = list.map((c, i) => {
    const x = i * slot + slot / 2, up = c.close >= c.open, color = up ? '#25d99a' : '#ff6578';
    const top = Math.min(y(c.open), y(c.close)), bodyH = Math.max(2, Math.abs(y(c.open) - y(c.close)));
    return `<g class="candle ${up?'up':'down'}"><line x1="${x.toFixed(2)}" y1="${y(c.high).toFixed(2)}" x2="${x.toFixed(2)}" y2="${y(c.low).toFixed(2)}" stroke="${color}" stroke-width="1.5"/><rect x="${(x-bodyW/2).toFixed(2)}" y="${top.toFixed(2)}" width="${bodyW.toFixed(2)}" height="${bodyH.toFixed(2)}" rx="1" fill="${color}"/></g>`;
  }).join('');
  const last = list.at(-1), first = list[0], change = first.open ? ((last.close-first.open)/first.open)*100 : 0;
  $('deskChartPrice').textContent = last.close.toFixed(get(selected)?.precision ?? 2);
  $('deskChartChange').textContent = `${change >= 0 ? '+' : ''}${change.toFixed(3)}% across displayed candles`;
  $('deskChartChange').className = change >= 0 ? 'is-positive' : 'is-negative';
  $('deskChartTime').textContent = new Date().toLocaleTimeString();
}
function renderAccountAndTrades() {
  const summary = Store.getSummary(), balance = PAPER_START + summary.pnl;
  $('deskBalance').textContent = money(balance); $('deskPnl').textContent = money(summary.pnl);
  $('deskPnl').className = summary.pnl > 0 ? 'is-positive' : summary.pnl < 0 ? 'is-negative' : '';
  $('deskPnlNote').textContent = summary.trades ? `${summary.wins} wins · ${summary.trades-summary.wins} losses` : 'No paper trades recorded';
  $('deskTrades').textContent = summary.trades.toLocaleString();
  $('deskWinRate').textContent = `Win rate ${summary.trades ? (summary.wins/summary.trades*100).toFixed(1)+'%' : '—'}`;
  $('deskBalanceNote').textContent = 'Virtual paper account · not withdrawable';
  const rows = Store.getRecentTrades(10);
  $('deskHistoryCount').textContent = `${rows.length} recent ${rows.length === 1 ? 'record' : 'records'}`;
  $('deskTradeRows').innerHTML = rows.length ? rows.map(t => `<tr><td><b>${esc(t.label)}</b></td><td>${esc(t.family)}</td><td><span class="desk-result ${t.won?'won':'lost'}">${t.won?'WIN':'LOSS'}</span></td><td>$${Number(t.stake).toFixed(2)}</td><td class="${t.pnl>=0?'is-positive':'is-negative'}">${money(Number(t.pnl))}</td><td>${new Date(t.time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</td></tr>`).join('') : '<tr><td colspan="6" class="desk-empty">Completed paper trades will appear here when strategies settle.</td></tr>';
}
function renderBots() {
  const cards = [...document.querySelectorAll('#botGrid .bot-card[data-bot]')].filter(c => c.classList.contains('is-run'));
  $('deskBotsRunning').textContent = cards.length; $('deskBotsNote').textContent = cards.length ? `${cards.length} paper ${cards.length===1?'strategy':'strategies'} active` : 'No strategies currently running';
  $('deskBotActivity').innerHTML = cards.length ? cards.map(c => `<div class="desk-bot-row"><span class="desk-bot-pulse"></span><div><b>${esc(c.querySelector('.bot-top h3')?.textContent || c.dataset.bot)}</b><small>${esc(c.querySelector('.js-line')?.textContent || 'Running · awaiting signal')}</small></div><span class="desk-running-tag">RUNNING</span></div>`).join('') : '<p class="desk-empty">No bots are running. Start a paper bot to see its activity here.</p>';
}
function previewTick() {
  // Clearly synthetic preview candles run before a market is selected or a feed is connected.
  if (!liveSymbols.has(selected)) {
    previewPrice += (Math.random() - .485) * (Math.abs(previewPrice) * .00042);
    makeCandle(selected, previewPrice);
    if (selected === $('deskChartMarket')?.value) {
      $('deskChartFeedBadge').innerHTML = '<i></i> SYNTHETIC PREVIEW';
      $('deskChartFootLabel').textContent = 'ILLUSTRATIVE CANDLES · NOT LIVE MARKET DATA';
      $('deskChartChange').title = 'Synthetic preview only until a public market tick is received.';
    }
    drawChart();
  }
}
$('deskChartMarket')?.addEventListener('change', e => { selected = e.target.value; renderMarkets(); drawChart(); });
$('deskMarkets')?.addEventListener('click', e => { const row=e.target.closest('[data-desk-market]'); if(!row)return; selected=row.dataset.deskMarket; $('deskChartMarket').value=selected; renderMarkets(); drawChart(); });
onTick(t => {
  if (!liveSymbols.has(t.symbol)) candles[t.symbol] = []; // do not mix illustrative preview candles with live quotes
  liveSymbols.add(t.symbol);
  const list = series[t.symbol] || (series[t.symbol] = []); list.push(t.quote); if(list.length>100)list.shift();
  makeCandle(t.symbol, t.quote, t.epoch ? t.epoch * 1000 : Date.now());
  renderMarkets();
  if(t.symbol===selected) {
    $('deskChartFeedBadge').innerHTML = '<i></i> LIVE PUBLIC FEED';
    $('deskChartFootLabel').textContent = 'LIVE TICK STREAM · 5-SECOND CANDLES';
    drawChart();
  }
});
onStatus(status => { $('deskFeedStatus').textContent = status === 'live' ? 'Market data connected' : status === 'paused' ? 'Market feed paused · chart preview continues' : 'Connecting · chart preview active'; $('deskFeedStatus').classList.toggle('is-live',status==='live'); });
window.addEventListener('tv:results',renderAccountAndTrades);
const botGrid=$('botGrid'); if(botGrid)new MutationObserver(renderBots).observe(botGrid,{subtree:true,attributes:true,attributeFilter:['class','data-bot']});
const connectionStatus=$('derivConnectionStatus'); if(connectionStatus){new MutationObserver(()=>{const connected=/CONNECTED/i.test(connectionStatus.textContent)&&!/NOT CONNECTED/i.test(connectionStatus.textContent);$('deskAccountStatus').textContent=connected?'DERIV CONNECTION ACTIVE · PAPER SUMMARY SEPARATE':'PAPER ACCOUNT · ACTIVE';}).observe(connectionStatus,{childList:true,characterData:true,subtree:true});}
document.addEventListener('click',e=>{if(e.target.closest('[data-bot-toggle],#botsRunVisible,#botsRunAll,#botsStopAll'))setTimeout(renderBots,30);});
setInterval(()=>{$('deskClock').textContent=new Date().toLocaleTimeString();},1000);
// Seed a full preview immediately, then keep it moving until real ticks take over.
for (const m of MARKETS) {
  let p = 25000 + MARKETS.indexOf(m) * 850;
  for (let i=0;i<36;i++) { p += (Math.random()-.48) * p * .00028; makeCandle(m.symbol,p,Date.now()-(36-i)*5000); }
}
previewTimer = setInterval(previewTick, 900);
renderMarkets(); drawChart(); renderAccountAndTrades(); renderBots();
