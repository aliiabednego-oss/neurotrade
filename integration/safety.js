/*
 * NeuroTrade safety layer (V8.3): cool-down lock after consecutive losses, daily time limit and
 * session reminders. Everything is stored in this browser only and applies to PAPER trades, because
 * the habits are the point. It is a self-control aid, not a server-enforced restriction.
 */
const KEY = 'tradevanta.safety.v1';
const DEFAULTS = { coolLosses: 3, coolMinutes: 2, limitMinutes: 90, remindMinutes: 30 };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const $ = id => document.getElementById(id);

let st = { date: today(), seconds: 0, streak: 0, lockUntil: 0, lockReason: '', limitShown: false, lastRemind: 0, settings: { ...DEFAULTS } };
const listeners = new Set();
let isActive = () => false, hideCard = false, lastLocked = false, lastBlocked = false;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      st = { ...st, ...raw, settings: { ...DEFAULTS, ...(raw.settings || {}) } };
      if (st.date !== today()) st = { ...st, date: today(), seconds: 0, streak: 0, limitShown: false, lastRemind: 0 };
    }
  } catch { /* storage unavailable: run in memory */ }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ } }

const clock = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtMin = sec => sec < 3600 ? `${Math.floor(sec / 60)}m` : `${Math.floor(sec / 3600)}h ${Math.floor(sec % 3600 / 60)}m`;

export const lockRemaining = () => Math.max(0, st.lockUntil - Date.now());
export const limitReached = () => st.settings.limitMinutes > 0 && st.seconds >= st.settings.limitMinutes * 60;
export const getState = () => ({ ...st, settings: { ...st.settings } });
export function blockReason() {
  if (lockRemaining() > 0) return `Cool-down active until ${clock(st.lockUntil)}. ${st.lockReason}`;
  if (limitReached()) return `Daily time limit of ${st.settings.limitMinutes} minutes reached. Raise it in Safety settings if you choose to continue.`;
  return null;
}
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach(fn => { try { fn(); } catch { /* ignore */ } });

function toast(msg) {
  let box = $('sfToasts');
  if (!box) { box = document.createElement('div'); box.id = 'sfToasts'; box.className = 'sf-toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const el = document.createElement('div'); el.className = 'sf-toast'; el.textContent = msg;
  const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', 'Dismiss'); x.textContent = '×'; x.onclick = () => el.remove();
  el.appendChild(x); box.appendChild(el); setTimeout(() => el.remove(), 20000);
}

export function lock(minutes, reason) {
  st.lockUntil = Date.now() + minutes * 60000; st.lockReason = reason; hideCard = false; save(); render(); emit();
}
export const takeBreak = minutes => lock(minutes, 'You chose to take a break.');

export function recordResult(win) {
  if (win) { st.streak = 0; save(); return; }
  st.streak++;
  const { coolLosses, coolMinutes } = st.settings;
  if (coolLosses > 0 && st.streak >= coolLosses) {
    const n = st.streak; st.streak = 0;
    lock(coolMinutes, `${n} losses in a row.`);
  } else save();
}

export function setSettings(patch) { st.settings = { ...st.settings, ...patch }; if (!limitReached()) st.limitShown = false; save(); render(); emit(); }

function card() {
  let c = $('sfLock');
  if (!c) {
    c = document.createElement('div'); c.id = 'sfLock'; c.className = 'sf-lock'; c.setAttribute('role', 'alertdialog'); c.setAttribute('aria-labelledby', 'sfLockTitle'); c.hidden = true;
    c.innerHTML = '<div class="sf-lock-ico" aria-hidden="true">⏸</div><div><b id="sfLockTitle">Take a break</b><p id="sfLockMsg"></p><div class="sf-lock-time" id="sfLockTime"></div></div><button type="button" id="sfLockHide">Hide</button>';
    document.body.appendChild(c);
    c.querySelector('#sfLockHide').onclick = () => { hideCard = true; render(); };
  }
  return c;
}

function render() {
  const locked = lockRemaining() > 0;
  const c = card();
  c.hidden = !locked || hideCard;
  if (locked) {
    $('sfLockMsg').textContent = `${st.lockReason} Step away from the screen, stretch and have some water. Chasing losses is the quickest way to lose more, even when the trades are on paper. The desk unlocks at ${clock(st.lockUntil)}.`;
    $('sfLockTime').textContent = mmss(lockRemaining());
  }
  const { seconds, streak, settings: S } = st;
  const chip = $('sfChip');
  if (chip) {
    const lim = S.limitMinutes ? ` of ${S.limitMinutes}m` : '';
    chip.textContent = locked ? `Break ${mmss(lockRemaining())}` : `Today ${fmtMin(seconds)}${lim}`;
    chip.classList.toggle('is-lock', locked || limitReached());
  }
  const set = (id, v) => { const e = $(id); if (e && e.textContent !== v) e.textContent = v; };
  set('sfToday', fmtMin(seconds));
  set('sfStreak', `${streak} loss${streak === 1 ? '' : 'es'} in a row`);
  set('sfStatus', locked ? `Locked until ${clock(st.lockUntil)}` : limitReached() ? 'Daily limit reached' : 'Trading allowed');
  const bar = $('sfBar'); if (bar) bar.style.width = S.limitMinutes ? `${Math.min(100, seconds / (S.limitMinutes * 60) * 100)}%` : '0%';
  const bs = $('sfBreakNow'); if (bs) bs.disabled = locked;
}

function tick() {
  if (st.date !== today()) { st = { ...st, date: today(), seconds: 0, streak: 0, limitShown: false, lastRemind: 0 }; save(); }
  if (isActive()) {
    st.seconds++;
    const m = Math.floor(st.seconds / 60), R = st.settings.remindMinutes;
    if (R > 0 && m > 0 && m % R === 0 && st.lastRemind !== m && st.seconds % 60 === 0) {
      st.lastRemind = m; toast(`You've been trading for ${m} minutes. Stand up, stretch and check your limits before the next trade.`);
    }
    if (limitReached() && !st.limitShown) { st.limitShown = true; toast(`Daily time limit reached (${st.settings.limitMinutes} minutes). New paper trades are blocked until you change the limit or tomorrow.`); }
    if (st.seconds % 5 === 0) save();
  }
  const locked = lockRemaining() > 0, blocked = !!blockReason();
  render();
  if (locked !== lastLocked || blocked !== lastBlocked) { lastLocked = locked; lastBlocked = blocked; emit(); }
}

function bindPanel() {
  const map = { sfCoolLosses: 'coolLosses', sfCoolMinutes: 'coolMinutes', sfLimit: 'limitMinutes', sfRemind: 'remindMinutes' };
  Object.entries(map).forEach(([id, key]) => {
    const el = $(id); if (!el) return;
    el.value = String(st.settings[key]);
    el.addEventListener('change', () => setSettings({ [key]: Number(el.value) }));
  });
  $('sfBreakNow')?.addEventListener('click', () => takeBreak(15));
}

export function init(opts = {}) {
  if (opts.isActive) isActive = opts.isActive;
  if (opts.onChange) subscribe(opts.onChange);
  load(); bindPanel(); render();
  lastLocked = lockRemaining() > 0; lastBlocked = !!blockReason();
  setInterval(tick, 1000);
  window.addEventListener('beforeunload', save);
}
