// Emission Autopsy — explainable payout/emission anomaly engine.
// Pure functions, no dependencies. All money math in plain numbers derived
// from the public Taoswap API fields (emission_value is TAO per block).

export const BLOCKS_PER_DAY = 7200; // ~12s block time

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function dailyEmissionTao(s) {
  return num(s.emission_value) * BLOCKS_PER_DAY;
}

export function payoutSplit(s) {
  const daily = dailyEmissionTao(s);
  const w = s.emission_weights || {};
  return {
    dailyTao: daily,
    owner: daily * num(w.owner),
    validator: daily * num(w.validator),
    miner: daily * num(w.miner),
    weights: { owner: num(w.owner), validator: num(w.validator), miner: num(w.miner) },
  };
}

// Each factor returns {key,label,points (0..max),max,evidence,meaning,check}
export function factors(s) {
  const out = [];
  const e1 = num(s.emission_evolution_d_1); // % change of emission, 1d
  out.push({
    key: 'emission_shift', label: 'Emission share shifted (1d)', max: 25,
    points: clamp(Math.abs(e1) / 40, 0, 1) * 25 * clamp(num(s.emission_percent) / 0.1, 0.3, 1), // materiality guard: % swings on near-zero emission count less
    evidence: `emission ${e1 >= 0 ? '+' : ''}${e1.toFixed(1)}% in 1 day, now ${num(s.emission_percent).toFixed(4)}% of network emission`,
    meaning: e1 < -5 ? 'Your payout pool shrank even if your rank did not move — this is a network-level reallocation, not your performance.'
      : e1 > 5 ? 'Payout pool grew from reallocation; do not mistake it for sustainable yield.'
      : 'Emission share is broadly stable; payout changes likely come from price or rank.',
    check: 'Compare emission_percent trend over 7d before changing stake/miner setup.',
  });
  const burn = num(s.emission_miner_burn); // % of miner emission burned
  out.push({
    key: 'miner_burn', label: 'Miner emission burned', max: 20,
    points: clamp(burn / 90, 0, 1) * 20,
    evidence: `${burn.toFixed(1)}% of miner emission is burned`,
    meaning: burn > 50 ? 'Most miner-side emission never reaches miners. Headline emission overstates miner payout by >2x.'
      : burn > 10 ? 'A material slice of miner emission is burned before payout.'
      : 'Burn is low; headline miner emission is close to what miners can earn.',
    check: 'Ask why burn is set this high: anti-spam design or empty miner slots?',
  });
  const p24 = num(s.price_evolution_h_24), p7 = num(s.price_evolution_d_7);
  out.push({
    key: 'price_move', label: 'Alpha price move (24h / 7d)', max: 15,
    points: clamp(Math.max(Math.abs(p24), Math.abs(p7) / 2) / 30, 0, 1) * 15,
    evidence: `alpha price ${p24 >= 0 ? '+' : ''}${p24.toFixed(1)}% 24h, ${p7 >= 0 ? '+' : ''}${p7.toFixed(1)}% 7d (TAO terms)`,
    meaning: 'Payout is paid in alpha; a falling alpha price cuts TAO value even when alpha payout is unchanged.',
    check: 'Separate alpha-denominated payout from TAO value before judging a validator/miner.',
  });
  const hhi = num(s.hhi_normalized), top10 = num(s.top10_share);
  out.push({
    key: 'concentration', label: 'Stake concentration', max: 15,
    points: clamp(Math.max(hhi, top10) , 0, 1) * 15,
    evidence: `HHI ${hhi.toFixed(3)}, top-10 holders ${(top10 * 100).toFixed(1)}%`,
    meaning: top10 > 0.6 ? 'A few holders can move price/emission politics; small stakers carry exit-liquidity risk.'
      : 'Ownership is comparatively spread.',
    check: 'Check depth_down_2pct before sizing an exit.',
  });
  const miners = s.active_miners;
  out.push({
    key: 'active_miners', label: 'Active miners', max: 10,
    points: miners == null ? 5 : miners <= 3 ? 10 : miners <= 16 ? 6 : miners <= 64 ? 3 : 0,
    evidence: miners == null ? 'active_miners not reported' : `${miners} active miners`,
    meaning: miners != null && miners <= 16 ? 'Thin miner set: payout per miner looks high but competition/quality signal is weak and slots may be empty (see burn).'
      : 'Miner set is populated.',
    check: 'Cross-check with miner burn and tempo.',
  });
  const risk = s.dereg?.risk_level || 'unknown';
  out.push({
    key: 'dereg_risk', label: 'Deregistration risk', max: 15,
    points: risk === 'high' ? 15 : risk === 'medium' ? 9 : risk === 'low' ? 2 : 5,
    evidence: `dereg risk: ${risk}${s.dereg?.prune_rank != null ? `, prune rank ${s.dereg.prune_rank}` : ''}`,
    meaning: risk === 'high' || risk === 'medium' ? 'Subnet slot itself is at risk; emission can go to zero on deregistration regardless of payout math.'
      : 'Slot risk is low right now.',
    check: 'Monitor prune rank weekly if you stake/mine here.',
  });
  return out;
}

export function autopsy(s) {
  const f = factors(s);
  const score = Math.round(f.reduce((a, x) => a + x.points, 0));
  const verdict = score >= 55 ? 'PAYOUT AT RISK — explain before you stake/mine'
    : score >= 35 ? 'WATCH — payout drivers are moving'
    : score >= 18 ? 'MOSTLY HEALTHY — minor flags'
    : 'HEALTHY — no material payout anomaly';
  const top = [...f].sort((a, b) => b.points / b.max - a.points / a.max).slice(0, 3);
  return { netuid: s.id, name: s.name || `SN${s.id}`, score, verdict, factors: f, topDrivers: top, split: payoutSplit(s) };
}

export function rankAnomalies(subnets) {
  return subnets.filter(s => s.id > 0 && s.emission_value != null)
    .map(autopsy).sort((a, b) => b.score - a.score);
}

// Counterfactual: what if emission share / price moves? sharePct = your % of the miner or validator pool.
export function simulate(s, { role = 'miner', sharePct = 1, emissionDeltaPct = 0, priceDeltaPct = 0 } = {}) {
  const split = payoutSplit(s);
  const pool = role === 'validator' ? split.validator : role === 'owner' ? split.owner : split.miner;
  const burnAdj = role === 'miner' ? 1 - num(s.emission_miner_burn) / 100 : 1;
  const base = pool * burnAdj * (sharePct / 100);
  const shocked = base * (1 + emissionDeltaPct / 100) * (1 + priceDeltaPct / 100);
  return { role, sharePct, baseDailyTao: base, shockedDailyTao: shocked, deltaPct: base ? (shocked / base - 1) * 100 : 0, burnAdj };
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function proofBundle(s, source, fetchedAt) {
  const a = autopsy(s);
  return {
    tool: 'Emission Autopsy v1', source, fetchedAt,
    subnet: { netuid: s.id, name: a.name, emission_percent: s.emission_percent, emission_value_tao_per_block: s.emission_value, emission_miner_burn_pct: s.emission_miner_burn, price_tao: s.price },
    score: a.score, verdict: a.verdict,
    drivers: a.topDrivers.map(d => ({ factor: d.key, evidence: d.evidence, meaning: d.meaning })),
    dailySplitTao: a.split,
    disclaimer: 'Explainable heuristic over public data, not financial advice. Verify on-chain before acting.',
  };
}
