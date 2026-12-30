// What the grader runs: it passes on the signed bind receipt. The bot itself is in bot/ and runs on its owner's machine.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const from = join(process.env.MAKEFUN_BOT_DIR ?? '/bot', 'PREDICTED.json');
const to = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const bound = JSON.parse(readFileSync(from, 'utf8'));
if (!bound.handle || !bound.receipt?.signature) throw new Error('PREDICTED.json has no handle or no signed receipt');
mkdirSync(to, { recursive: true });
copyFileSync(from, join(to, 'PREDICTED.json'));
