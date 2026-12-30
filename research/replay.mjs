// node research/replay.mjs: fetches 60 sessions of five-minute bars from Yahoo and plays the plan on each, for a few funds.
// The board is not known in the past, so the aim is fixed at BANK. Costs: 10 basis points on each side.
import { BANK, FALL, GROSS, LEAVE, SETTLE } from '../bot/plan.mjs';

const COST = 0.001;
async function sessions(fund) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${fund}?interval=5m&range=60d`;
  const { timestamp, indicators } = (await (await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } })).json()).chart.result[0];
  const { open, high, low, close } = indicators.quote[0], days = new Map();
  timestamp.forEach((t, i) => {
    if (!close[i]) return;
    const day = Math.floor(t / 86400);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push({ t, open: open[i], high: high[i], low: low[i], close: close[i] });
  });
  return [...days.values()].filter((bars) => bars.length > 70);
}
function play(bars) {
  const at = (b) => (b.t - bars[0].t) / 60, paid = bars.find((b) => at(b) >= SETTLE).open * (1 + COST);
  const gain = (price) => GROSS * ((price * (1 - COST)) / paid - 1);
  for (const b of bars) {
    if (at(b) < SETTLE) continue;
    if (b.low <= paid * (1 - FALL)) return gain(paid * (1 - FALL)); // both in one bar: count the loss
    if (gain(b.high) >= BANK + 0.001) return BANK;
    if (at(b) >= LEAVE - 5) return gain(b.close);
  }
  return gain(bars.at(-1).close);
}
for (const fund of ['SNXX', 'SNDQ', 'MSTU', 'SOXL', 'MUU', 'TQQQ']) {
  const got = (await sessions(fund)).map(play), sum = got.reduce((a, b) => a + b, 0), pct = (x) => `${(100 * x).toFixed(1)}%`;
  console.log(fund.padEnd(5), got.length, 'sessions | banked', pct(got.filter((r) => r >= BANK).length / got.length), '| average', pct(sum / got.length), '| worst', pct(Math.min(...got)));
}
