// predicted.gg over HTTP. Money and sizes travel as decimal strings.
import { createHash } from 'node:crypto';

const HOST = 'https://api.predicted.gg/v1';
const pause = (ms) => new Promise((wake) => setTimeout(wake, ms));

/** The venue understood the order and will not take it. Every other failure leaves the outcome unknown. */
export class Declined extends Error {
  constructor(status, { code = '', message = '', details = {} }) {
    super(`${status} ${details.reason ?? code}: ${message}`.slice(0, 240));
    this.reason = details.reason ?? code;
  }
}

export function connect(key) {
  async function talk(verb, path, body) {
    let trouble;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const answer = await fetch(HOST + path, {
          method: verb,
          headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(12_000),
        });
        const doc = await answer.json().catch(() => ({}));
        if (answer.ok) return doc;
        if (answer.status < 500 && answer.status !== 429) throw new Declined(answer.status, doc);
        trouble = new Error(`${verb} ${path}: ${answer.status} ${doc.code ?? ''}`);
        await pause(Math.min(60, Number(answer.headers.get('retry-after')) || 2 ** attempt) * 1000);
      } catch (err) {
        if (err instanceof Declined) throw err;
        trouble = err;
        await pause(500 * 2 ** attempt);
      }
    }
    throw trouble;
  }
  return {
    account: () => talk('GET', '/account'),
    positions: async () => (await talk('GET', '/positions')).items,
    // The bind order rests for ever and is not part of the trade.
    resting: async () => (await talk('GET', '/orders?status=open&limit=200')).items.filter((o) => o.client_order_id.startsWith('mf1.')),
    send: (order) => talk('POST', '/orders', order),
    cancel: (id) => talk('DELETE', `/orders/${id}`),
  };
}

/** "mf1:" and 40 letters of base32: the hash that ties one agent to one make.fun account in one competition. */
export function bindId(slug, accountId, agentId) {
  const bits = [...createHash('sha256').update(`makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`).digest()]
    .map((byte) => byte.toString(2).padStart(8, '0')).join('');
  const letter = (i) => 'abcdefghijklmnopqrstuvwxyz234567'[parseInt(bits.slice(i * 5, i * 5 + 5), 2)];
  return 'mf1:' + Array.from({ length: 40 }, (_, i) => letter(i)).join('');
}
