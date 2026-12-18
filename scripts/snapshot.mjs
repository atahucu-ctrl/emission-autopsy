// Fetch live public data (Taoswap API, no key) and write a labeled fallback snapshot.
import { writeFileSync } from 'node:fs';
const FIELDS = ['id','name','price','price_evolution_h_24','price_evolution_d_7','emission_value','emission_percent',
 'emission_evolution_d_1','emission_miner_burn','emission_weights','hhi_normalized','top10_share','active_miners','dereg','volume_24h','market_cap'];
const res = await fetch('https://api.taoswap.org/v2/subnets/');
if (!res.ok) throw new Error('API ' + res.status);
const data = await res.json();
const rows = data.results.filter(s => s.id > 0).map(s => Object.fromEntries(FIELDS.map(f => [f, s[f] ?? null])));
const snap = { source: 'https://api.taoswap.org/v2/subnets/ (public, no key)', fetchedAt: new Date().toISOString(), count: rows.length, results: rows };
writeFileSync(new URL('../snapshot.json', import.meta.url), JSON.stringify(snap));
console.log('snapshot', rows.length, 'subnets at', snap.fetchedAt);
const { rankAnomalies } = await import('../lib.mjs');
console.log(rankAnomalies(rows).slice(0, 5).map(a => `SN${a.netuid} ${a.name} score=${a.score} ${a.verdict}`).join('\n'));
