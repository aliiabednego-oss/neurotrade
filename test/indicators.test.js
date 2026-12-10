import test from 'node:test';
import assert from 'node:assert/strict';
import {sma,ema,rsi} from '../integration/indicators.js';

test('SMA returns null until the requested window is complete',()=>assert.deepEqual(sma([1,2,3,4],3),[null,null,2,3]));
test('EMA starts at first observation and smooths subsequent values',()=>{const out=ema([10,12,14],3);assert.equal(out[0],10);assert.equal(out[1],11);assert.equal(out[2],12.5);});
test('RSI returns 100 for a strictly rising series',()=>assert.equal(rsi(Array.from({length:16},(_,i)=>i+1),14).at(-1),100));
test('RSI returns null until it has a full initial period',()=>assert.equal(rsi([1,2,3],3).at(-1),null));
test('indicator periods must be positive integers',()=>assert.throws(()=>sma([1,2],0)));
