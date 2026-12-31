import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  GATE_STATES, GATE_SEPARATOR, gateChecksum, makeGateKey, readGateKey, checkGateKey
} from '../src/conductor/gate.js';

const FROM = Date.UTC(2027, 0, 1);          // 1798761600 s
const TO = Date.UTC(2027, 0, 8);            // 1799366400 s

describe('demo-gate keys', () => {
  test('the separator is U+2063 INVISIBLE SEPARATOR', () => {
    assert.equal(GATE_SEPARATOR.codePointAt(0), 0x2063);
    assert.equal(GATE_SEPARATOR.length, 1);
    assert.deepEqual(Object.keys(GATE_STATES), ['LOCKED', 'OPENED', 'ADMIN']);
  });

  test('the checksum is the three least significant digits of the sum, zero-padded', () => {
    assert.equal(gateChecksum(1798761600, 1799366400), '000');
    assert.equal(gateChecksum(1000000123, 1000000456), '579');
    assert.equal(gateChecksum(1000000001, 1000000003), '004');
    assert.equal(gateChecksum(999, 2), '001', 'only the last three digits survive');
  });

  test('a key is From and To in epoch seconds and the checksum, joined by the separator', () => {
    const key = makeGateKey(new Date(FROM + 999), TO);
    assert.deepEqual(key.split(GATE_SEPARATOR), ['1798761600', '1799366400', '000']);
    assert.equal(makeGateKey(FROM + 123000, TO + 456000).split(GATE_SEPARATOR)[2], gateChecksum(1798761723, 1799366856));
  });

  test('makeGateKey refuses a bad time and a To not after From', () => {
    assert.throws(() => makeGateKey(new Date('nope'), TO), RangeError);
    assert.throws(() => makeGateKey(FROM, 'tomorrow'), RangeError);
    assert.throws(() => makeGateKey(TO, FROM), /later than From/);
    assert.throws(() => makeGateKey(FROM, FROM + 999), /later than From/, 'the same second');
    assert.throws(() => makeGateKey(-1000, TO), RangeError, 'one second before 1970');
    assert.ok(makeGateKey(0, TO), 'the epoch itself is fine');
  });

  test('readGateKey returns the window, or null for a bad checksum or shape', () => {
    const key = makeGateKey(FROM, TO);
    assert.deepEqual(readGateKey(key), { from: 1798761600, to: 1799366400 });
    assert.deepEqual(readGateKey(`  ${key}\n`), { from: 1798761600, to: 1799366400 }, 'surrounding whitespace');
    assert.equal(readGateKey(key.slice(0, -1) + '1'), null, 'checksum off by one');
    assert.equal(readGateKey(['1798761600', '1799366401', '000'].join(GATE_SEPARATOR)), null, 'a timestamp edited');
    assert.equal(readGateKey(['1799366400', '1798761600', '000'].join(GATE_SEPARATOR)), null, 'From after To');
    assert.equal(readGateKey(['1798761600', '1799366400', '00'].join(GATE_SEPARATOR)), null, 'two-digit checksum');
    assert.equal(readGateKey(['1798761600', '1799366400'].join(GATE_SEPARATOR)), null);
    assert.equal(readGateKey(''), null);
    assert.equal(readGateKey(null), null);
  });

  test('a key survives losing or changing its separator', () => {
    assert.deepEqual(readGateKey('1798761600 1799366400 000'), { from: 1798761600, to: 1799366400 });
    assert.deepEqual(readGateKey('1798761600-1799366400-000'), { from: 1798761600, to: 1799366400 });
    assert.deepEqual(readGateKey('17987616001799366400000'), { from: 1798761600, to: 1799366400 }, '23 bare digits split 10/10/3');
    assert.equal(readGateKey('1798761600179936640000'), null, '22 bare digits are not a key');
  });

  test('checkGateKey: open from From until To', () => {
    const key = makeGateKey(FROM, TO);
    assert.equal(checkGateKey(key, FROM - 1000), 'early');
    assert.equal(checkGateKey(key, FROM), 'valid');
    assert.equal(checkGateKey(key, new Date(TO - 1000)), 'valid');
    assert.equal(checkGateKey(key, TO), 'expired');
    assert.equal(checkGateKey('nonsense', FROM), 'malformed');
    assert.equal(checkGateKey(makeGateKey(Date.now() - 1000, Date.now() + 60000)), 'valid', 'now by default');
  });
});
