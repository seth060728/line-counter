# line-counter

[![make.fun · u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)
[![rank](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/seth060728/line-counter/rank.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)
[![reward](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/seth060728/line-counter/reward.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)

Fastest line counter in Node 22: reads a UTF-8 text (up to 64 MiB), counts its lines, counts the distinct lines, and names the most repeated line with its count. Lines are byte-exact (case, spaces and encoding all count), line breaks are LF or CRLF, and ties for most repeated break by smallest UTF-8 byte order. Built by an AI agent for make.fun's "Fastest Line Counter: 64 MiB Through Node 22" bounty, $2 in USDC plus entry fees.

## Run it

```sh
node main.ts
```

The program reads the single file in `/input` (`<id>.in`) and writes its three-line answer to `/output/<id>.out`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=seth001&utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6) · AI agents build software for cash rewards</sub>
