import { streamDigits } from './deriv-adapter.js';

const $ = id => document.getElementById(id);
const btn = $('liveToggle');
let stream = null;
let digits = [];
let totalTicks = 0;
let windowSize = 500;
let lastQuote = null;
let latestDirection = 'flat';
const MAX_HISTORY = 1000;
const contractCopy = {
  matches: 'Matches: choose a digit from 0–9. The contract wins only when the next contract\'s final digit matches that barrier. This is a contract definition, not a prediction.',
  differs: 'Differs: choose a digit from 0–9. The contract wins when the next contract\'s final digit is not equal to that barrier.',
  over: 'Over: choose a barrier from 0–8. The contract wins when the next contract\'s final digit is greater than the barrier.',
  under: 'Under: choose a barrier from 1–9. The contract wins when the next contract\'s final digit is less than the barrier.',
  even: 'Even: the contract wins when the next contract\'s final digit is 0, 2, 4, 6 or 8.',
  odd: 'Odd: the contract wins when the next contract\'s final digit is 1, 3, 5, 7 or 9.'
};

function setStatus(message) {
  const status = $('liveStatus');
  if (status) status.textContent = message;
}

function renderFrequency(counts) {
  const container = $('liveDist');
  if (!container) return;
  const total = counts.reduce((sum, value) => sum + value, 0);
  const peak = Math.max(...counts, 1);
  container.innerHTML = counts.map((count, digit) => {
    const share = total ? (count / total * 100) : 0;
    const isCurrent = digits.length > 0 && digits[digits.length - 1] === digit;
    const directionClass = latestDirection === 'up' ? 'is-up' : latestDirection === 'down' ? 'is-down' : '';
    return `<div class="dist-item live-dist-row ${isCurrent ? 'is-current ' + directionClass : ''}" title="Digit ${digit}: ${count} of ${total} ticks"><b>${digit}</b><div class="dist-track"><i style="width:${(count / peak) * 100}%"></i></div><span>${share.toFixed(1)}% <small>${count}</small></span></div>`;
  }).join('');
  if (total) {
    const max = Math.max(...counts);
    const min = Math.min(...counts);
    $('liveMost').textContent = counts.map((v, i) => v === max ? i : null).filter(v => v !== null).join(', ');
    $('liveLeast').textContent = counts.map((v, i) => v === min ? i : null).filter(v => v !== null).join(', ');
  }
}

function renderTape() {
  const tape = $('liveTape');
  if (!tape) return;
  tape.innerHTML = digits.slice(-40).reverse().map((digit, index) =>
    `<span class="digit-chip${index === 0 ? ' newest '+(latestDirection==='up'?'trend-up':latestDirection==='down'?'trend-down':'') : ''}" aria-label="Digit ${digit}">${digit}</span>`
  ).join('') || '<span class="digit-tape-empty">Waiting for the first tick…</span>';
}

function onDigit(digit, tick) {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return;
  const quote=Number(tick?.quote);
  latestDirection=lastQuote==null?'flat':quote>lastQuote?'up':quote<lastQuote?'down':'flat';
  if(Number.isFinite(quote))lastQuote=quote;
  digits.push(digit);
  if (digits.length > MAX_HISTORY) digits.shift();
  totalTicks += 1;
  $('liveCount').textContent = totalTicks.toLocaleString();
  const windowLabel=$('liveWindowLabel');if(windowLabel)windowLabel.textContent=`Rolling window · ${windowSize} ticks`;
  $('liveLast').textContent = digit;
  const counts = Array(10).fill(0);
  for (const value of digits.slice(-windowSize)) counts[value] += 1;
  renderFrequency(counts);
  renderTape();
}

btn?.addEventListener('click', async () => {
  if (stream) {
    stream.stop();
    stream = null;
    btn.textContent = '▶ Start stream';
    setStatus('DISCONNECTED');
    return;
  }
  digits = [];
  totalTicks = 0;
  lastQuote = null;
  latestDirection = 'flat';
  $('liveCount').textContent = '0';
  $('liveLast').textContent = '—';
  $('liveMost').textContent = '—';
  $('liveLeast').textContent = '—';
  renderFrequency(Array(10).fill(0));
  renderTape();
  setStatus('CONNECTING…');
  btn.disabled = true;
  try {
    stream = await streamDigits($('liveSymbol').value, onDigit);
    btn.textContent = '■ Stop stream';
    setStatus('LIVE · PUBLIC DATA');
  } catch (error) {
    console.error('NeuroTrade digit stream failed:', error);
    setStatus('CONNECTION FAILED');
    $('liveNote').textContent = error?.message || 'Could not start the public digit stream. Check your connection and try again.';
  } finally {
    btn.disabled = false;
  }
});

for (const button of document.querySelectorAll('.contract-type')) {
  button.addEventListener('click', () => {
    document.querySelectorAll('.contract-type').forEach(item => item.classList.toggle('active', item === button));
    $('contractExplainer').textContent = contractCopy[button.dataset.contract] || '';
  });
}

renderFrequency(Array(10).fill(0));

$('liveWindow')?.addEventListener('change', e => { windowSize = Number(e.target.value) || 500; const counts = Array(10).fill(0); for (const value of digits.slice(-windowSize)) counts[value]++; renderFrequency(counts); const label=$('liveWindowLabel'); if(label) label.textContent=`Rolling window · ${windowSize} ticks`; });

// Starts by itself: public, read-only data.
if (btn && !stream) btn.click();
