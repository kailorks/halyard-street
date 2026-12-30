// Where the rivals stand, from predicted.gg's public record. Scores come back best first, bots failing a gate left out.
import { FROM, SLUG, TO, mppm } from './plan.mjs';

const read = async (url) => (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json();

export async function names(own) {
  const { entries } = await read(`https://make.fun/api/competitions/${SLUG}/leaderboard`);
  const found = entries.map((e) => e.entry_link_url?.split('/a/')[1]).filter((name) => name && name !== own);
  return [...new Set(found)];
}

/** Null for a bot that breaks a gate or has not made its ten fills. */
export function rate({ splits, gates }) {
  if (!splits?.length || !gates || gates.window_fills < 10) return null;
  if (gates.tagged_orders < 0.8 * gates.orders_accepted) return null;
  if (gates.pre_window_fills || gates.out_of_class_fills || gates.liquidations) return null;
  return mppm(splits.map((s) => Number(s.return)));
}

export async function scores(list, lanes = 16) {
  const queue = [...list], rated = [];
  await Promise.all(Array.from({ length: lanes }, async () => {
    for (let name; (name = queue.pop()); ) {
      const window = await read(`https://api.predicted.gg/v1/agents/${name}/window?from=${FROM}&to=${TO}&class=stock`).catch(() => ({}));
      const score = rate(window);
      if (score !== null) rated.push({ name, score });
    }
  }));
  return rated.sort((a, b) => b.score - a.score);
}
