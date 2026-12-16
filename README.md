# AvaPulse — Avalanche C-Chain & Validator Health Monitor

Live demo: https://fmaulana9.github.io/avapulse/

AvaPulse is a zero-dependency, no-API-key dashboard that reads Avalanche
mainnet health directly in the browser from the public Avalanche API
(`api.avax.network`):

- **C-Chain**: block height, sampled throughput (tx/s), block time,
  transactions per block, gas price / base fee, gas utilization, and a
  per-block transaction chart over the most recent 30 blocks.
- **Primary Network validators**: validator count and connectivity, total
  and median stake, stake concentration (top-10 / top-50 share), the
  smallest validator set exceeding ⅓ of stake (BFT safety bound), average
  and minimum uptime, median delegation fee, validators expiring within
  7/30 days, and a top-15 validator table.

Auto-refresh every 60 seconds. If a refresh fails, the last good data stays
on screen labelled stale — numbers are never invented.

## Why

Validator concentration, uptime, and expiry are the health signals that
matter for Avalanche's security, but they are scattered across explorers.
AvaPulse puts them on one page, computed transparently from primary sources,
free for any builder, delegator, or L1 operator to check before staking or
launching.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Tests

```bash
node --test test/lib.test.js
```

## Method & limitations

- Throughput is sampled over the most recent 30 blocks, not a 24h average;
  short-window TPS is an upper-bound estimate (labelled in the UI).
- Validator figures are as reported by `platform.getCurrentValidators` at
  load time.
- Only the Primary Network validator set is shown today. Avalanche L1
  (subnet) validator monitoring, historical trend storage, and alerting are
  the funded milestones in the Team1 Mini Grants application.

## License

MIT
