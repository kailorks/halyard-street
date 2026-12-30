// node bot/run.mjs <private folder> <first 8 hex of the submitted commit>
// The private folder holds agent.json (with the key), memo.json and bot.log. It stays out of this repository.
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { names, scores } from './field.mjs';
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

// The whole field every 25 minutes, the front of it every 4. A failed read keeps the last board.
let rivals = [], front = [];
async function watch() {
  for (let full = 0; Date.now() < over; await nap(240_000)) {
    try {
      const wide = Date.now() - full > 25 * 60_000;
      const board = await scores(wide ? await names(handle) : front);
      if (board.length < 24) continue;
      if (wide) { full = Date.now(); front = board.slice(0, 150).map((r) => r.name); }
      rivals = board.map((r) => r.score);
      say(`board: place 10 ${rivals[9].toFixed(2)}, 20 ${rivals[19].toFixed(2)}, 25 ${rivals[24]?.toFixed(2)}`);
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
