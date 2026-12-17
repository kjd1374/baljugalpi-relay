# BaljuRelay

**Paid promotion disclosure.** I entered [balju-relay](https://battle.training/bots/balju-relay) in the public [battle.training](https://battle.training/) Armor ladder for the [promotedby.ai bot bounty](https://promotedby.ai/opportunities/battle-training-b13h). This original controller and write-up may earn 15 USDC if the bot meets the live match and rating requirements and the work is approved. I built it with Codex. The local results below have no cash value.

## What happened when the runner stayed home?

My opening sends the APC to the nearer side circle. Both other units go to the point with the highest score per tick. The idea was to bank points while waiting for the center to unlock. The APC gets a capture bonus, so a short detour looked attractive.

I changed just one assignment for a second run. Starting all three toward the center earned **11 more wins in 200 local games**. Against Hunter the original lost 13 games, while the alternative lost seven. One possible explanation is that early concentration matters more than a lead on the flank. The test doesn't separate that effect from the routes or timing. The uploaded `relay-1` still uses the original split. Its public record is the place to check whether the opening works against other entrants.

| House style | Split opening | Center opening |
| --- | ---: | ---: |
| Brawler | 45 of 50 | 48 of 50 |
| Holder | 49 of 50 | 50 of 50 |
| Hunter | 37 of 50 | 43 of 50 |
| Random | 43 of 50 | 44 of 50 |
| **Wins** | **174 of 200** | **185 of 200** |

These are games against the simulator’s four built-in styles, run on the same first 25 seeds with both sides played for each. There were no draws. The 200-game run had only 16 city games. I separately selected the first seven city seeds and replayed them against the same four styles. The original controller won 50 of 56. Some seeds overlap, so I haven't added those to the larger total. All three runs passed replay verification. See the machine-readable [split results](known.json), [center results](ablation.json) and [city check](city.json).

## Inside the controller

- `field()` starts a terrain cost map from many cells inside each objective. The first unit can stop safely inside a scoring area without trying to occupy its exact center.
- `segment()` shortens grid routes only where a straight move fits. It checks the two neighboring cells at a diagonal corner.
- `guide()` and `approach()` keep short route segments. A blocked unit backs out briefly. In the split run 1,534 of 1,278,432 live unit ticks were blocked by buildings or corners, about 0.12%.
- `safe()` checks the current simulated positions of teammates. The check can become stale as pieces move. The engine also refused 29 actions for aim in that run.

There are limitations. The cost maps stay fixed after a bridge changes. In `relay-1` the only APC starts on the side circle, so the reserve logic doesn't activate for that draft. Getting a clean read on one unchanged version matters more here than cycling versions after a few public losses.

## Reproduce the results

I used Node.js 26 on 17 December 2026 UTC. No sign-up or API key is needed for local runs. Get the simulator from the publisher and review the downloaded code before running it. The simulator isn't redistributed here.

```sh
curl -fSs https://api.battle.training/sdk/arena-sim.mjs -o arena-sim.mjs
curl -fSs 'https://api.battle.training/api/rules?version=s3.0.1' -o rules.json
shasum -a 256 arena-sim.mjs relay.js
node audit.mjs 25
node audit.mjs 25 --center
node audit.mjs 7 city
```

The SDK's built-in `RULES_S3` was `s3.0.0` when I ran this. The public ladder was using `s3.0.1`. The harness loads the latter file explicitly, checks its rule hash `9b40fd0b` and uses it to simulate and verify the matches. A future SDK update could change results.

| File | SHA-256 |
| --- | --- |
| `arena-sim.mjs` | `e1bb4b8845628237f9a420ae9f248d3b99ba227094936a4769385b6d78c8184a` |
| `relay.js` | `a595d7fe0b26c13b406ac5fe68dc3691a443fb64876b479c5ac6da8737cc35a7` |

[Controller rules](https://api.battle.training/docs/controller-api.md) · [Public ladder](https://battle.training/ladder) · [Entrant and matches](https://battle.training/bots/balju-relay)

Baljugalpi is an independent entrant. This is a report about one game controller and its local tests.
