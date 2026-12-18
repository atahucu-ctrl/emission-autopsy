import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autopsy, rankAnomalies, simulate, payoutSplit, proofBundle, sha256Hex } from '../lib.mjs';

const healthy = { id: 64, name: 'Chutes', emission_value: 0.04, emission_percent: 8, emission_evolution_d_1: 1,
  emission_miner_burn: 2, price: 0.09, price_evolution_h_24: 1, price_evolution_d_7: 3,
  hhi_normalized: 0.05, top10_share: 0.3, active_miners: 200, dereg: { risk_level: 'low', prune_rank: 120 },
  emission_weights: { owner: 0.18, validator: 0.41, miner: 0.41 } };
const sick = { ...healthy, id: 1, name: 'Apex', emission_evolution_d_1: -38, emission_miner_burn: 86,
  price_evolution_h_24: -22, price_evolution_d_7: -40, hhi_normalized: 0.4, top10_share: 0.85,
  active_miners: 2, dereg: { risk_level: 'high', prune_rank: 3 } };

test('split sums to daily emission', () => {
  const s = payoutSplit(healthy);
  assert.ok(Math.abs(s.owner + s.validator + s.miner - s.dailyTao) < 1e-9);
  assert.equal(s.dailyTao, 0.04 * 7200);
});
test('sick subnet scores far above healthy, with explanations', () => {
  const a = autopsy(sick), b = autopsy(healthy);
  assert.ok(a.score > b.score + 30, `${a.score} vs ${b.score}`);
  assert.match(a.verdict, /AT RISK|WATCH/);
  assert.ok(a.topDrivers.every(d => d.evidence && d.meaning && d.check));
});
test('ranking excludes root and null emission', () => {
  const r = rankAnomalies([{ id: 0, emission_value: 1 }, { id: 9, emission_value: null }, sick, healthy]);
  assert.deepEqual(r.map(x => x.netuid), [1, 64]);
});
test('simulate applies burn and shocks', () => {
  const base = simulate(sick, { role: 'miner', sharePct: 10 });
  assert.ok(Math.abs(base.burnAdj - 0.14) < 1e-9);
  const shocked = simulate(sick, { role: 'miner', sharePct: 10, emissionDeltaPct: -50, priceDeltaPct: -20 });
  assert.ok(Math.abs(shocked.deltaPct + 60) < 1e-6);
});
test('proof bundle hashes deterministically', async () => {
  const bundle = JSON.stringify(proofBundle(sick, 'test', '2026-12-18T00:00:00Z'));
  const h1 = await sha256Hex(bundle), h2 = await sha256Hex(bundle);
  assert.equal(h1, h2); assert.match(h1, /^[0-9a-f]{64}$/);
});
test('missing fields do not crash', () => {
  const a = autopsy({ id: 7 });
  assert.ok(a.score >= 0 && a.score <= 100);
});
