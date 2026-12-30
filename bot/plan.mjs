// The plan as arithmetic: no clock, no network.
//
// This entry joined for the last of five sessions, so four of its days are flat. The race pays by place, and one day can
// only be worth so much, so the plan is to reach the paid places once and stop there.

export const SLUG = 'predicted-stocks-week-01';
export const FROM = '2026-12-23T04:13:00Z';
export const TO = '2026-12-30T22:13:00Z';
export const BELL = Date.parse('2026-12-30T14:30:00Z'); // the last opening bell inside the window
export const DAYS = 5;
export const START = 100_000; // what a new agent is given

export const FUND = 'SNXX'; // twice SanDisk's daily move: the widest ranges among funds liquid enough to fill in minutes
export const GROSS = 1.9; // dollars held per dollar of equity; the venue allows 2
export const SLICES = 10; // orders per entry: the race wants ten fills, and one order may be 25% of equity at most
export const SETTLE = 5; // minutes after the bell before buying
export const LAST_BUY = 330; // no new entry after this minute
export const LEAVE = 385; // everything is sold from here, five minutes before the close
export const BANK = 0.065; // smallest gain worth banking
export const FALL = 0.18; // fall in the fund that ends the ride, well before the margin call near 0.37

/** MPPM with gamma 10 and 252 days a year. Days a bot has not reached yet count as flat. */
export function mppm(returns) {
  let sum = DAYS - returns.length;
  for (const r of returns) sum += Math.max(1e-6, 1 + r) ** -9;
  return -28 * Math.log(sum / DAYS);
}

/** The gain on one day, the other four flat, that scores `score`. Infinity when one day cannot be worth that much. */
export function gainFor(score) {
  const g = DAYS * Math.exp(-score / 28) - (DAYS - 1);
  return g > 0 ? g ** (-1 / 9) - 1 : Infinity;
}

/**
 * What to aim for, given rivals' scores from best to worst: a step above place 20, never under BANK.
 * Out of reach in one day (above 20%), or no board to read: BANK.
 */
export function target(scores) {
  const want = scores.length >= 20 ? gainFor(scores[19]) + 0.003 : BANK;
  return want > 0.2 ? BANK : Math.max(BANK, want);
}

/** True when a banked gain no longer holds a paid place, with one place to spare. */
export const overtaken = (gain, scores) => scores.length >= 24 && gainFor(scores[23]) > gain;

/** Sell price that takes the account to START * (1 + aim), rounded up to a cent. */
export const bankPrice = ({ mark, shares, equity, aim }) => Math.ceil((mark + (START * (1 + aim) - equity) / shares) * 100 - 1e-6) / 100;

/** Price of the resting stop, rounded down to a cent. */
export const stopPrice = (cost) => Math.floor(cost * (1 - FALL) * 100) / 100;
