import assert from 'node:assert/strict';
import { test } from 'node:test';
import { look, ranked, rate } from './field.mjs';
import { BANK, BELL, FUND, START, gainFor, mppm, overtaken, target } from './plan.mjs';
import { blank, turn } from './turn.mjs';
import { Declined, bindId } from './venue.mjs';

// A pretend venue: fills market orders at `price`, at most `cap` dollars of buying each, and works resting exits.
function pretend({ price = 10, cap = Infinity, lose = 0, decline } = {}) {
  let cash = START, qty = 0, cost = 0, id = 0;
  const open = [], seen = new Map(), sent = [];
  const trade = (n, at) => { if (n > 0) cost = (cost * qty + n * at) / (qty + n); cash -= n * at; qty += n; if (Math.abs(qty) < 1e-6) qty = 0; };
  return {
    sent, open,
    get qty() { return qty; }, get equity() { return cash + qty * price; },
    move(to) {
      price = to;
      for (const o of [...open]) if (o.type === 'limit' ? to >= +o.limit_price : to <= +o.stop_price) {
        trade(-Math.min(qty, +o.qty), o.type === 'limit' ? +o.limit_price : to); open.splice(open.indexOf(o), 1);
      }
    },
    account: async () => ({ equity: String(cash + qty * price), buying_power: String(2 * (cash + qty * price) - qty * price) }),
    positions: async () => (qty ? [{ symbol: FUND, qty: String(qty), avg_cost: String(cost), mark_price: String(price) }] : []),
    resting: async () => open.map((o) => ({ ...o })),
    cancel: async (gone) => { open.splice(open.findIndex((o) => o.id === gone), 1); },
    async send(order) {
      if (!seen.has(order.client_order_id)) {
        if (decline) throw new Declined(422, { details: { reason: decline } });
        seen.set(order.client_order_id, order); sent.push(order);
        if (order.type !== 'market') open.push({ ...order, id: ++id, filled_qty: '0' });
        else if (order.side === 'buy') trade(Math.min(+order.notional, cap) / price, price);
        else trade(-Math.min(qty, +order.qty), price);
      }
      if (lose-- > 0) throw new Error('the line dropped');
      return {};
    },
  };
}
const board = (gain) => Array.from({ length: 30 }, (_, i) => mppm([gain + (20 - i) / 1e4]));
async function run(venue, memo, from, to, rivals = []) {
  for (let m = from; m < to; m += 0.1) await turn({ venue, memo, save() {}, say() {}, tag: 'abcdef01', now: BELL + m * 60_000, rivals }).catch(() => {});
}

test('the score and the gain it needs are inverses, and one day cannot reach the leaders', () => {
  for (const r of [0.01, 0.05, 0.2]) assert.ok(Math.abs(gainFor(mppm([r])) - r) < 1e-9);
  assert.equal(mppm([]), -0);
  assert.equal(gainFor(20), Infinity);
});

test('it aims a step above place 20, and falls back when the board is missing or out of reach', () => {
  assert.equal(target([]), BANK);
  assert.ok(Math.abs(target(board(0.08)) - 0.0831) < 1e-3);
  assert.equal(target(board(0.02)), BANK);
  assert.equal(target(Array(30).fill(20)), BANK);
});

test('it waits for the open to settle, buys in ten or more orders and rests both exits', async () => {
  const venue = pretend(), memo = blank();
  await run(venue, memo, 0, 4.9);
  assert.equal(venue.sent.length, 0);
  await run(venue, memo, 5, 12);
  const buys = venue.sent.filter((o) => o.side === 'buy');
  assert.ok(buys.length >= 10 && buys.every((o) => +o.notional < 0.25 * START));
  assert.ok(Math.abs(venue.qty * 10 - 190_000) < 200);
  assert.deepEqual(venue.open.map((o) => o.type).sort(), ['limit', 'stop']);
  assert.ok(venue.sent.every((o, i) => o.client_order_id === `mf1.abcdef01.${i + 1}`));
});

test('the resting order banks the target with this machine off, and the leftover stop is taken away', async () => {
  const venue = pretend(), memo = blank();
  await run(venue, memo, 5, 12);
  venue.move(10.36);
  assert.equal(venue.qty, 0);
  assert.ok(venue.equity >= START * (1 + BANK) && venue.equity < START * (1 + BANK + 0.002));
  await run(venue, memo, 60, 62);
  assert.equal(memo.phase, 'rest');
  assert.equal(venue.open.length, 0);
});

test('a lost reply never buys twice', async () => {
  const venue = pretend({ lose: 4 }), memo = blank();
  await run(venue, memo, 5, 12);
  assert.ok(Math.abs(venue.qty * 10 - 190_000) < 200);
});

test('thin volume only slows it down', async () => {
  const venue = pretend({ cap: 7000 }), memo = blank();
  await run(venue, memo, 5, 12);
  assert.ok(Math.abs(venue.qty * 10 - 190_000) < 3000);
});

test('a venue that takes nothing ends in rest, without a flood of orders', async () => {
  const venue = pretend({ decline: 'halted' }), memo = blank();
  await run(venue, memo, 5, 40);
  assert.equal(memo.phase, 'rest');
  assert.ok(memo.count < 12);
});

test('a rising board moves the resting sale up', async () => {
  const venue = pretend(), memo = blank();
  await run(venue, memo, 5, 12);
  const before = +venue.open.find((o) => o.type === 'limit').limit_price;
  await run(venue, memo, 100, 102, board(0.1));
  const sales = venue.open.filter((o) => o.type === 'limit');
  assert.equal(sales.length, 1);
  assert.ok(+sales[0].limit_price > before + 0.1);
});

test('overtaken after banking it goes in again, but not from a hole and not late', async () => {
  const banked = async (price, minute, rivals) => {
    const venue = pretend(), memo = blank();
    await run(venue, memo, 5, 12); venue.move(price); await run(venue, memo, 60, 62);
    venue.move(10); await run(venue, memo, minute, minute + 8, rivals);
    return memo;
  };
  assert.equal((await banked(10.36, 120, board(0.09))).phase, 'ride');
  assert.equal((await banked(10.36, 120, board(0.05))).phase, 'rest');
  assert.equal((await banked(8, 120, board(0.09))).entries, 1);
  assert.equal((await banked(10.36, 340, board(0.09))).entries, 1);
  assert.ok(overtaken(0.065, board(0.09)));
});

test('everything is sold before the close, and a restart carries on from what is owned', async () => {
  const venue = pretend();
  let memo = blank();
  await run(venue, memo, 5, 12);
  memo = JSON.parse(JSON.stringify(memo));
  venue.move(10.1);
  await run(venue, memo, 384, 390);
  assert.equal(venue.qty, 0);
  assert.equal(memo.phase, 'rest');
  assert.equal(venue.open.length, 0);
});

test('rivals that break a gate are not counted, and the bind id has the shape the rules ask for', () => {
  const gates = { window_fills: 12, orders_accepted: 10, tagged_orders: 9, pre_window_fills: 0, out_of_class_fills: 0, liquidations: 0 };
  assert.ok(rate({ splits: [{ return: '0.05' }], gates }) > 0);
  assert.equal(rate({ splits: [{ return: '0.05' }], gates: { ...gates, window_fills: 9 } }), null);
  assert.equal(rate({ splits: [{ return: '0.05' }], gates: { ...gates, out_of_class_fills: 1 } }), null);
  assert.match(bindId('a', 'b', 'c'), /^mf1:[a-z2-7]{40}$/);
});

test('a rival that cannot be read keeps its last score, and one that breaks a gate drops out', async () => {
  const known = new Map([['steady', 1], ['broken', 2], ['gone', 3]]);
  const gates = { window_fills: 12, orders_accepted: 10, tagged_orders: 9, pre_window_fills: 0, out_of_class_fills: 0, liquidations: 0 };
  const get = async (url) => {
    if (url.includes('/gone/')) throw new Error('timeout');
    return { splits: [{ return: '0.05' }], gates: url.includes('/broken/') ? { ...gates, liquidations: 1 } : gates };
  };
  assert.equal(await look(['steady', 'broken', 'gone'], known, { lanes: 2, get }), 2);
  assert.deepEqual(ranked(known).map(([name]) => name), ['gone', 'steady']);
});
