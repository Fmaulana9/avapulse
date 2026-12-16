// AvaPulse pure helpers — no DOM, no network. Tested in test/lib.test.js.
(function (root) {
  "use strict";

  function hexToNumber(hex) {
    if (typeof hex !== "string") return NaN;
    return parseInt(hex, 16);
  }

  // nAVAX (P-Chain weight unit) -> AVAX
  function nAvaxToAvax(n) {
    return Number(n) / 1e9;
  }

  function formatNumber(n, digits) {
    if (!isFinite(n)) return "—";
    return n.toLocaleString("en-US", {
      minimumFractionDigits: digits || 0,
      maximumFractionDigits: digits || 0,
    });
  }

  function formatAvax(nAvax) {
    const a = nAvaxToAvax(nAvax);
    if (!isFinite(a)) return "—";
    if (a >= 1e6) return (a / 1e6).toFixed(2) + "M AVAX";
    if (a >= 1e3) return (a / 1e3).toFixed(1) + "K AVAX";
    return a.toFixed(2) + " AVAX";
  }

  function median(xs) {
    if (!xs.length) return NaN;
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function mean(xs) {
    if (!xs.length) return NaN;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  }

  // blocks: [{number, timestamp(sec), txCount, gasUsed, gasLimit}] ascending.
  // Returns throughput stats over the sampled window.
  function blockStats(blocks) {
    if (!blocks || blocks.length < 2) return null;
    const sorted = [...blocks].sort((a, b) => a.number - b.number);
    const spanSec = sorted[sorted.length - 1].timestamp - sorted[0].timestamp;
    const totalTx = sorted.reduce((a, b) => a + b.txCount, 0);
    const intervals = [];
    for (let i = 1; i < sorted.length; i++) {
      intervals.push(sorted[i].timestamp - sorted[i - 1].timestamp);
    }
    const utils = sorted
      .filter((b) => b.gasLimit > 0)
      .map((b) => b.gasUsed / b.gasLimit);
    return {
      sampledBlocks: sorted.length,
      spanSec,
      totalTx,
      // TPS over the window; the first block's txs predate the window start,
      // so this is a slight overestimate on short windows — labelled in UI.
      tps: spanSec > 0 ? totalTx / spanSec : NaN,
      avgBlockTimeSec: mean(intervals),
      medianBlockTimeSec: median(intervals),
      avgTxPerBlock: totalTx / sorted.length,
      avgGasUtilization: mean(utils),
      maxGasUtilization: utils.length ? Math.max(...utils) : NaN,
    };
  }

  // validators: raw platform.getCurrentValidators entries.
  function validatorStats(validators, nowSec) {
    if (!validators || !validators.length) return null;
    const weights = validators.map((v) => Number(v.weight));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const sortedDesc = [...weights].sort((a, b) => b - a);
    const topShare = (k) =>
      totalWeight > 0
        ? sortedDesc.slice(0, k).reduce((a, b) => a + b, 0) / totalWeight
        : NaN;
    // Nakamoto-style: smallest count controlling > 1/3 of stake
    // (the BFT-relevant threshold for Avalanche consensus safety).
    let nakamotoThird = NaN;
    let acc = 0;
    for (let i = 0; i < sortedDesc.length; i++) {
      acc += sortedDesc[i];
      if (totalWeight > 0 && acc / totalWeight > 1 / 3) {
        nakamotoThird = i + 1;
        break;
      }
    }
    const uptimes = validators
      .map((v) => parseFloat(v.uptime))
      .filter((x) => isFinite(x));
    const fees = validators
      .map((v) => parseFloat(v.delegationFee))
      .filter((x) => isFinite(x));
    const connected = validators.filter((v) => v.connected).length;
    const DAY = 86400;
    const expiring = (days) =>
      validators.filter((v) => {
        const end = Number(v.endTime);
        return end > nowSec && end - nowSec <= days * DAY;
      }).length;
    return {
      count: validators.length,
      connected,
      totalStakeNAvax: totalWeight,
      medianStakeNAvax: median(weights),
      top10Share: topShare(10),
      top50Share: topShare(50),
      nakamotoThird,
      avgUptime: mean(uptimes),
      minUptime: uptimes.length ? Math.min(...uptimes) : NaN,
      medianDelegationFee: median(fees),
      expiring7d: expiring(7),
      expiring30d: expiring(30),
    };
  }

  function topValidators(validators, k) {
    const total = validators.reduce((a, v) => a + Number(v.weight), 0);
    return [...validators]
      .sort((a, b) => Number(b.weight) - Number(a.weight))
      .slice(0, k)
      .map((v) => ({
        nodeID: v.nodeID,
        stakeNAvax: Number(v.weight),
        share: total > 0 ? Number(v.weight) / total : NaN,
        uptime: parseFloat(v.uptime),
        delegationFee: parseFloat(v.delegationFee),
        endTime: Number(v.endTime),
        connected: !!v.connected,
      }));
  }

  function shortNodeId(id) {
    if (!id || id.length <= 22) return id || "—";
    return id.slice(0, 14) + "…" + id.slice(-6);
  }

  function timeUntil(sec, nowSec) {
    const d = sec - nowSec;
    if (!isFinite(d)) return "—";
    if (d < 0) return "ended";
    const days = Math.floor(d / 86400);
    if (days >= 1) return days + "d";
    const hours = Math.floor(d / 3600);
    if (hours >= 1) return hours + "h";
    return Math.max(1, Math.floor(d / 60)) + "m";
  }

  const api = {
    hexToNumber,
    nAvaxToAvax,
    formatNumber,
    formatAvax,
    median,
    mean,
    blockStats,
    validatorStats,
    topValidators,
    shortNodeId,
    timeUntil,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.AvaPulseLib = api;
})(typeof window !== "undefined" ? window : globalThis);
