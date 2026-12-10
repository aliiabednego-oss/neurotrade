import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {BOTS, BOT_IDS} from '../integration/bot-catalogue.js';

const root = new URL('../', import.meta.url).pathname;
const arena = readFileSync(join(root, 'integration/bot-arena.js'), 'utf8');
const bot = id => BOTS.find(item => item.id === id);

test('public bot catalogue contains 20 unique, curated bots', () => {
  assert.equal(BOTS.length, 20);
  assert.equal(new Set(BOT_IDS).size, 20);
  assert.deepEqual(BOT_IDS, [
    'over1-entry', 'under8-watcher', 'over2-guard', 'under7-recovery',
    'eo-percent', 'eo-flip', 'differs-guard',
    'rise-rider', 'fall-reversal', 'ai-under7',
    'barrier-ladder', 'pendulum', 'gap-sniper', 'parity-balance', 'pair-predictor',
    'streak-fader', 'drought-hunter', 'hot-dodger', 'consensus', 'o1u8-recovery'
  ]);
});

test('all ten bot entry rules return the expected contract for controlled test data', () => {
  const coldDigits = Array(100).fill(5);
  assert.deepEqual(bot('over1-entry').decide(coldDigits), {type:'over',barrier:1});
  assert.deepEqual(bot('under8-watcher').decide(coldDigits), {type:'under',barrier:8});
  assert.deepEqual(bot('over2-guard').decide(coldDigits), {type:'over',barrier:2});
  assert.deepEqual(bot('under7-recovery').decide(coldDigits, [], {recover:false}), {type:'under',barrier:7});
  assert.deepEqual(bot('under7-recovery').decide(coldDigits, [], {recover:true}), {type:'over',barrier:3});
  assert.deepEqual(bot('eo-percent').decide(Array(40).fill(2)), {type:'even',barrier:undefined});
  assert.deepEqual(bot('eo-flip').decide([2,4,6]), {type:'odd',barrier:undefined});
  assert.deepEqual(bot('differs-guard').decide([1,2,3,4,5,6,7,7,7,7]), {type:'differs',barrier:7});
  assert.deepEqual(bot('rise-rider').decide([], [1,2,3,4]), {type:'rise',barrier:undefined});
  assert.deepEqual(bot('fall-reversal').decide([], [1,2,3,4]), {type:'fall',barrier:undefined});
  assert.deepEqual(bot('ai-under7').decide(Array(40).fill(3)), {type:'under',barrier:7});
});

const pick = (r, ...k) => r && Object.fromEntries(k.map(x => [x, r[x]]));
const ok = (r, type, barrier) => assert.deepEqual(pick(r, 'type', 'barrier'), {type, barrier});

test('Barrier Ladder steps Over 2/3/4 with the digit average and never exceeds three steps', () => {
  const b = bot('barrier-ladder');
  ok(b.decide(Array(30).fill(1)), 'over', 2);
  ok(b.decide(Array(30).fill(4)), 'over', 3);
  ok(b.decide(Array(30).fill(8)), 'over', 4);
  assert.equal(b.decide(Array(10).fill(8)), null);
});

test('Pendulum picks the leading side of the last 20 digits', () => {
  const b = bot('pendulum');
  ok(b.decide([...Array(8).fill(7), ...Array(12).fill(1)]), 'under', 6);
  ok(b.decide([...Array(8).fill(1), ...Array(12).fill(7)]), 'over', 3);
  assert.equal(b.decide([...Array(10).fill(1), ...Array(10).fill(7)]), null);
});

test('Gap Sniper fires once per run and re-arms when the run ends', () => {
  const b = bot('gap-sniper'), st = {mem: {}};
  assert.equal(b.decide([7, 1, 2, 3], [], st), null);
  ok(b.decide([7, 1, 2, 3, 4], [], st), 'over', 4);
  assert.equal(b.decide([7, 1, 2, 3, 4, 0], [], st), null, 'must wait while the run continues');
  assert.equal(b.decide([7, 1, 2, 3, 4, 0, 8], [], st), null);
  ok(b.decide([1, 8, 6, 7, 9], [], st), 'under', 5);
});

test('Parity Balance trades the lagging side with small capped stakes', () => {
  const b = bot('parity-balance'), st = {mem: {}};
  const mostlyOdd = [...Array(80).fill(0).map((_, i) => i % 5 === 0 ? 2 : 3), ...Array(20).fill(3)];
  ok(b.decide(mostlyOdd, [], st), 'even');
  assert.equal(b.stake(st), 2);
  assert.equal(b.decide(Array.from({length: 100}, (_, i) => i % 2), [], {mem: {}}), null);
});

test('Pair Predictor trades the parity that usually follows the current pair', () => {
  const b = bot('pair-predictor');
  const d = Array.from({length: 200}, (_, i) => [2, 4, 3][i % 3]); // E E O repeating
  const r = b.decide(d.slice(0, 199), [], {mem: {}}); // ends ... after pair
  assert.ok(r && (r.type === 'even' || r.type === 'odd'));
  assert.match(b.extra(d), /<table class="pairs">/);
});

test('Streak Fader waits for a run of 5+ to break and then trades the new parity once', () => {
  const b = bot('streak-fader');
  assert.equal(b.decide([2, 4, 6, 8, 0, 2]), null, 'run still going');
  ok(b.decide([1, 2, 4, 6, 8, 0, 3]), 'odd');
  assert.equal(b.decide([2, 4, 6, 8, 3]), null, 'run of 4 is too short');
});

test('Drought Hunter buys Matches on an overdue digit and Differs after a broken drought', () => {
  const b = bot('drought-hunter');
  const d = Array.from({length: 80}, (_, i) => [1, 2, 3, 4, 5, 6, 7, 8][i % 8]); // 0 and 9 never print
  const m = b.decide(d);
  assert.equal(m.type, 'matches'); assert.ok([0, 9].includes(m.barrier));
  const e = [...Array(70).fill(0).map((_, i) => [1, 2, 3, 4, 5, 6, 7, 8, 9][i % 9]), 0]; // 0 breaks a 70-tick drought
  ok(b.decide(e), 'differs', 0);
  assert.match(b.extra(d), /class="heat"/);
});

test('Hot Dodger buys Differs on the hottest digit with a tight stop', () => {
  const b = bot('hot-dodger');
  ok(b.decide([...[0, 1, 2, 3, 4, 5, 6, 8, 9].flatMap(k => Array(4).fill(k)), ...Array(14).fill(7)]), 'differs', 7);
  assert.equal(b.decide(Array.from({length: 50}, (_, i) => i % 10)), null);
  assert.equal(b.stop, -5);
});

test('Consensus needs three of five markets to lean the same way', () => {
  const b = bot('consensus');
  const hi = Array(30).fill(8), lo = Array(30).fill(1), mid = [...Array(15).fill(8), ...Array(15).fill(1)];
  const mk = (...v) => ({markets: Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k, i) => [k, v[i]]))});
  ok(b.decide([], [], {}, mk(hi, hi, hi, lo, mid)), 'over', 4);
  ok(b.decide([], [], {}, mk(lo, lo, lo, hi, mid)), 'under', 5);
  assert.equal(b.decide([], [], {}, mk(hi, hi, lo, lo, mid)), null);
  assert.equal(b.decide([], [], {}, undefined), null);
});

test('Over 1 then Under 8, with Over 3 recovery after a loss', () => {
  const b = bot('o1u8-recovery'), mid = Array(40).fill(5), st = {mem: {}, recover: false};
  ok(b.decide(mid, [], st), 'over', 1);
  b.after([true], st); assert.equal(st.recover, false);
  ok(b.decide(mid, [], st), 'under', 8);          // switched after the win
  b.after([true], st);
  ok(b.decide(mid, [], st), 'over', 1);           // and back again
  b.after([false], st); assert.equal(st.recover, true);
  ok(b.decide(mid, [], st), 'over', 3);           // recovery
  assert.equal(b.decide(Array(40).fill(2), [], st), null);
  b.after([false], st); assert.equal(st.recover, true); // still recovering after another loss
  b.after([true], st);  assert.equal(st.recover, false); // win returns to base
  assert.equal(b.decide(Array(40).fill(0), [], {mem: {}, recover: false}), null);
});

test('bot cards do not advertise unsupported win-rate claims', () => {
  assert.match(arena, /bot\.chips\.filter\(c => !\/\\d\+%\\s\*win\|~50%\\s\*win\/i/);
});

test('legacy third-party indicator brand and script destinations are absent', () => {
  const scan = dir => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) scan(path);
      else if (/\.(html|js|css|json|md|txt|prisma)$/i.test(name)) {
        const body = readFileSync(path, 'utf8');
        assert.doesNotMatch(body, new RegExp('money' + '8gg', 'i'), `forbidden text in ${path}`);
        assert.doesNotMatch(body, /tradingview\.com\/script\//i, `stale script link in ${path}`);
      }
    }
  };
  scan(root);
});
