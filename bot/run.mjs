// node bot/run.mjs <private folder> <first 8 hex of the submitted commit>
// The private folder holds agent.json (with the key), memo.json and bot.log. It stays out of this repository.
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { look, names, ranked } from './field.mjs';
import { BELL } from './plan.mjs';
import { blank, turn } from './turn.mjs';
import { connect } from './venue.mjs';

const [folder, tag] = process.argv.slice(2);
if (!/^[0-9a-f]{8}$/.test(tag ?? '')) throw new Error('usage: node bot/run.mjs <private folder> <commit8>');
await new Promise((ok, no) => createServer().once('error', () => no(new Error('already running'))).listen(47841, '127.0.0.1', ok));

const { api_key, handle } = JSON.parse(readFileSync(`${folder}/agent.json`, 'utf8'));
const path = `${folder}/memo.json`;
const memo = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : blank();
const save = () => { writeFileSync(`${path}.tmp`, JSON.stringify(memo)); renameSync(`${path}.tmp`, path); };
const say = (text) => { const row = `${new Date().toISOString()} ${text}`; console.log(row); appendFileSync(`${folder}/bot.log`, row + '\n'); };
const nap = (ms) => new Promise((wake) => setTimeout(wake, ms));
const venue = connect(api_key), over = BELL + 391 * 60_000;

// Every pass reads the front of the field again and the next slice of the rest, so a pass stays short and the whole
// field comes round about twice an hour. The list keeps the site's order, best first, so the first passes matter most.
let rivals = [];
async function watch() {
  const known = new Map();
  let list = [], at = 0;
  for (; Date.now() < over; await nap(120_000)) {
    try {
      if (at >= list.length) { list = await names(handle); at = 0; }
      const front = ranked(known).slice(0, 150).map(([name]) => name);
      const slice = list.slice(at, at + 500);
      at += slice.length;
      const read = await look([...new Set([...front, ...slice])], known);
      rivals = ranked(known).map(([, score]) => score);
      say(`board: ${read} read, ${rivals.length} rated, place 10 ${rivals[9]?.toFixed(2)}, 20 ${rivals[19]?.toFixed(2)}, 25 ${rivals[24]?.toFixed(2)}`);
    } catch (err) { say(`board: ${err.message}`); }
  }
}

say(`up as ${handle}, phase ${memo.phase}, tag ${tag}`);
if (Date.now() < BELL) await nap(Math.min(BELL - Date.now(), 2 ** 31 - 1));
watch();
while (Date.now() < over) {
  await turn({ venue, memo, save, say, tag, now: Date.now(), rivals }).catch((err) => say(`trouble: ${err.message}`));
  await nap(memo.phase === 'buy' || memo.phase === 'sell' ? 3000 : 10_000);
}
say('the session is over');
process.exit(0);
