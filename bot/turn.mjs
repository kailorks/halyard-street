// One turn of the desk. It reads what is really owned, does at most a few small things and saves, so it can be stopped
// anywhere and started again. Phases: wait, buy, ride, sell, rest.
import { BELL, FUND, GROSS, LAST_BUY, LEAVE, SETTLE, SLICES, START, bankPrice, overtaken, stopPrice, target } from './plan.mjs';
import { Declined } from './venue.mjs';

export const blank = () => ({ phase: 'wait', count: 0, entries: 0, declined: 0 });

const left = (order) => Number(order.qty) - Number(order.filled_qty ?? 0);

export async function turn({ venue, memo, save, say, tag, now, rivals }) {
  const minute = (now - BELL) / 60_000;
  const become = (phase, why) => { memo.phase = phase; save(); say(`${phase}: ${why}`); };

  // The order is written down before it leaves. If the answer is lost, the same id goes out again and cannot fill twice.
  async function send(order) {
    memo.pending = { client_order_id: `mf1.${tag}.${++memo.count}`, symbol: FUND, asset_class: 'stock', time_in_force: 'day', ...order };
    save();
    await deliver();
  }
  async function deliver() {
    const { pending } = memo;
    try {
      await venue.send(pending);
      say(`${pending.side} ${pending.notional ? `$${pending.notional}` : pending.qty} ${pending.type} ${pending.limit_price ?? pending.stop_price ?? ''}`);
    } catch (err) {
      if (!(err instanceof Declined)) throw err;
      if (err.reason !== 'volume_cap') memo.declined++; // too large for this minute's volume is no refusal: ask again later
      say(`declined ${pending.side} ${pending.type}: ${err.message}`);
    }
    delete memo.pending;
    save();
  }
  const drop = async (orders) => {
    for (const o of orders) await venue.cancel(o.id).catch((err) => { if (!(err instanceof Declined)) throw err; });
  };

  if (memo.pending) return deliver();
  if (minute < SETTLE) return;
  if (memo.phase === 'wait') return minute < LAST_BUY ? enter('the open has settled') : become('rest', 'too late to start');

  const [account, positions, resting] = await Promise.all([venue.account(), venue.positions(), venue.resting()]);
  const held = positions.find((p) => p.symbol === FUND);
  const shares = Number(held?.qty ?? 0), equity = Number(account.equity), gain = equity / START - 1;
  const mark = Number(held?.mark_price ?? held?.avg_cost ?? 0), aim = target(rivals);
  if (now - (memo.told ?? 0) > 300_000) {
    memo.told = now;
    say(`${memo.phase}, ${shares.toFixed(0)} ${FUND} at ${mark}, equity ${equity.toFixed(0)} (${(100 * gain).toFixed(2)}%), aim ${(100 * aim).toFixed(2)}%`);
  }

  function enter(why) {
    Object.assign(memo, { entries: memo.entries + 1, began: minute, declined: 0 });
    become('buy', why);
  }

  if (memo.phase === 'buy') {
    if (resting.some((o) => o.type === 'market')) return; // let it finish before counting again
    if (shares && gain >= aim) return become('sell', `${(100 * gain).toFixed(2)}% while still buying`);
    const goal = GROSS * equity;
    const dollars = Math.min(goal - shares * mark, goal / SLICES, 0.95 * Number(account.buying_power));
    if (dollars < 0.02 * equity || memo.declined > 8 || minute > memo.began + 30) {
      return shares ? become('ride', `${shares.toFixed(0)} ${FUND} at ${Number(held.avg_cost).toFixed(3)}`) : become('rest', 'nothing was filled');
    }
    return send({ side: 'buy', type: 'market', notional: dollars.toFixed(2) });
  }

  if (memo.phase === 'ride') {
    if (!shares) return become('rest', `a resting order sold everything, ${(100 * gain).toFixed(2)}%`);
    if (minute >= LEAVE) return become('sell', `the close is near, ${(100 * gain).toFixed(2)}%`);
    // Both exits wait at the venue, so they work with this machine off. "close" keeps the two from selling twice.
    const exits = { side: 'sell', qty: held.qty, position_effect: 'close' };
    const price = bankPrice({ mark, shares, equity, aim });
    const banks = resting.filter((o) => o.type === 'limit'), stops = resting.filter((o) => o.type === 'stop');
    const stale = banks.filter((o) => Math.abs(Number(o.limit_price) / price - 1) > 0.004 || Math.abs(left(o) - shares) > 1);
    if (stale.length) return drop(stale);
    if (!banks.length && memo.declined <= 20) await send({ ...exits, type: 'limit', limit_price: Math.max(price, 0.01).toFixed(2) });
    if (!stops.length && memo.declined <= 20) await send({ ...exits, type: 'stop', stop_price: stopPrice(Number(held.avg_cost)).toFixed(2) });
    if (gain >= aim + 0.004) return become('sell', `${(100 * gain).toFixed(2)}% and the resting order has not filled`);
    return;
  }

  if (memo.phase === 'sell') {
    const exits = resting.filter((o) => o.type !== 'market');
    if (exits.length) return drop(exits);
    if (resting.length) return;
    if (!shares) return become('rest', `flat at ${equity.toFixed(2)}, ${(100 * gain).toFixed(2)}%`);
    return send({ side: 'sell', type: 'market', qty: held.qty, position_effect: 'close' });
  }

  if (resting.length) return drop(resting); // the exit that did not fill
  // Resting. A gain that no longer pays is worth nothing, so go again if the places moved past it and one good move is enough.
  const again = (1 + aim) / (1 + gain) - 1;
  if (minute < LAST_BUY && memo.entries < 3 && again < 0.12 && overtaken(gain, rivals)) enter(`overtaken at ${(100 * gain).toFixed(2)}%`);
}
