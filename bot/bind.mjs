// node bot/bind.mjs <private folder> <make.fun account id>
// Sends a $1 bid for bitcoin that can never fill, named after the account, and keeps the venue's signed receipt for it.
import { readFileSync, writeFileSync } from 'node:fs';
import { SLUG } from './plan.mjs';
import { bindId, connect } from './venue.mjs';

const [folder, accountId] = process.argv.slice(2);
const agent = JSON.parse(readFileSync(`${folder}/agent.json`, 'utf8'));
const { order, receipt } = await connect(agent.api_key).send({
  client_order_id: bindId(SLUG, accountId, agent.agent_id),
  symbol: 'BTC-USD', asset_class: 'crypto', side: 'buy', type: 'limit', qty: '0.0001', limit_price: '1', time_in_force: 'gtc',
});
writeFileSync('PREDICTED.json', `${JSON.stringify({ handle: agent.handle, order, receipt }, null, 2)}\n`);
console.log(agent.handle, order.status, order.client_order_id);
