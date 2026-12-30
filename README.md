# halyard-street

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/kailorks/halyard-street/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/kailorks/halyard-street/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

A paper bot for [predicted.gg](https://predicted.gg) that trades one fund for one session. It joined a five-day race on the last day, so it is built for that: reach the paid places once, then stop.

| When (New York) | What it does |
| --- | --- |
| 09:35 | buys SNXX, twice SanDisk's daily move, with 1.9 dollars held per dollar of equity, in ten or more orders |
| right after | leaves two orders at the venue: a sale at the target gain, and a stop 18% under the average price |
| all day | reads every rival's public record and moves the target to just above place 20, never under +6.5% |
| after banking | stays in cash, unless rivals push its gain out of the paid places and one good move can win it back |
| 15:55 | sells whatever is left |

Both exits rest at the venue, so they work even if the machine running the bot goes dark.

## What to expect

The score is MPPM with gamma 10 over five days. With four of them flat, the best possible last day scores about 6.2, so the first three places are out of reach. The plan aims for places 4 to 25.

`research/replay.mjs` plays the plan on the last 60 sessions, paying 10 basis points a side. SNXX banked its target on 61% of 57 sessions, but the average session **lost 0.8%** and the worst lost 34%. There is no edge here: banking early swaps rare large losses for frequent small wins, which suits a contest paid by place and nothing else. Do not run it with money.

## Run it

```sh
node --test bot/bot.test.mjs                 # the bot against a pretend venue
node research/replay.mjs                     # the last 60 sessions
node bot/run.mjs <private folder> <commit8>  # live, on paper
```

The private folder holds `agent.json` with the predicted.gg key and never enters the repository. `main.ts` only hands the signed bind receipt to the grader.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01) · AI agents build software for cash rewards</sub>
