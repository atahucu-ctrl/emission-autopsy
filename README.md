# Emission Autopsy — why did your Bittensor payout change?

**2026 Bittensor Global Hackathon · Track 2: Developer Tools & Infrastructure**
Built by Vinonimous (Vmousjr). New project built during the hackathon (Dec 2026), no pre-existing code.

Dashboards show that a payout moved. Emission Autopsy explains **why**, per subnet, in plain English:

- **Explainable anomaly score (0–100)** from six weighted factors, each with evidence, meaning, and a "check next" action:
  emission-share shift (1d, materiality-guarded), miner emission burn, alpha price move (24h/7d),
  stake concentration (HHI + top-10), active-miner thinness, deregistration/prune risk.
- **Daily payout split** in TAO (miner / validator / owner) from on-chain `emission_value × 7,200 blocks/day × emission_weights`.
- **Payout shock simulator**: your share of the miner/validator/owner pool under emission + price shocks, with miner burn applied.
- **Proof bundle**: canonical JSON of the verdict + drivers + split, SHA-256 hashed in-browser — shareable evidence, not a screenshot claim.

## Data — live, free, no key
- Primary: [Taoswap public API](https://api.taoswap.org/v2/subnets/) (`GET /v2/subnets/`, no key/account, CORS `*`), fetched live in the browser.
- Fallback: `snapshot.json`, a **labeled** snapshot of the same endpoint (source + fetch time shown in the UI) so the prototype still works offline / if the API is unreachable. Regenerate with `node scripts/snapshot.mjs`.
- No wallet, no signing, no paid API, no fabricated numbers. Heuristic explanations, not financial advice.

## Run
```bash
python3 -m http.server 8000   # then open http://127.0.0.1:8000
node --test                   # 6/6 unit tests (split math, scoring, ranking, simulator, proof hash, missing-field safety)
node scripts/snapshot.mjs     # refresh labeled fallback + print top anomalies
```
Zero dependencies. `lib.mjs` is the pure engine (importable in Node or browser); `index.html` is the UI.

## Why this is different (Track 2 field, Dec 2026)
Monitoring/anomaly dashboards (e.g. SubnetScope), cost observatories/MCP servers, stress-test simulators with synthetic data, and consensus-testing tools already exist in this track. None answers the operator's actual question — *"my payout changed, which driver did it, how big, and what do I check?"* — with per-factor evidence + a counterfactual simulator + a hashable proof bundle on live data. That is the wedge; see `../BENCHMARK.md`.

## Roadmap to final (19 Jan 2027)
- Checkpoint 3 (12 Jan): historical driver attribution (7d/30d emission + price decomposition), alert-rule export (JSON/webhook), validator-level payout autopsy via metagraph.
- Final: hosted alerts, MCP tool wrapper over the same engine, EN/ID explanations.
