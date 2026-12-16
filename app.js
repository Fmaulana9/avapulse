// AvaPulse — live Avalanche mainnet health from public RPC. No keys, no backend.
(function () {
  "use strict";
  const L = window.AvaPulseLib;
  const C_RPC = "https://api.avax.network/ext/bc/C/rpc";
  const P_API = "https://api.avax.network/ext/bc/P";
  const PRIMARY_SUBNET = "11111111111111111111111111111111LpoYY";
  const SAMPLE_BLOCKS = 30;
  const REFRESH_MS = 60000;

  const $ = (id) => document.getElementById(id);
  let lastGoodAt = null;

  async function rpc(url, method, params) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (!res.ok) throw new Error(method + " HTTP " + res.status);
    const json = await res.json();
    if (json.error) throw new Error(method + " " + JSON.stringify(json.error));
    return json.result;
  }

  function card(label, value, sub) {
    return (
      '<div class="card"><div class="card-label">' + label + '</div>' +
      '<div class="card-value">' + value + "</div>" +
      (sub ? '<div class="card-sub">' + sub + "</div>" : "") + "</div>"
    );
  }

  async function loadCChain() {
    const [blockHex, gasPriceHex] = await Promise.all([
      rpc(C_RPC, "eth_blockNumber", []),
      rpc(C_RPC, "eth_gasPrice", []),
    ]);
    const head = L.hexToNumber(blockHex);
    const numbers = [];
    for (let i = SAMPLE_BLOCKS - 1; i >= 0; i--) numbers.push(head - i);
    const raw = await Promise.all(
      numbers.map((n) =>
        rpc(C_RPC, "eth_getBlockByNumber", ["0x" + n.toString(16), false])
      )
    );
    const blocks = raw.filter(Boolean).map((b) => ({
      number: L.hexToNumber(b.number),
      timestamp: L.hexToNumber(b.timestamp),
      txCount: (b.transactions || []).length,
      gasUsed: L.hexToNumber(b.gasUsed),
      gasLimit: L.hexToNumber(b.gasLimit),
      baseFeeWei: b.baseFeePerGas ? L.hexToNumber(b.baseFeePerGas) : NaN,
    }));
    const stats = L.blockStats(blocks);
    const latest = blocks[blocks.length - 1];
    const gasGwei = L.hexToNumber(gasPriceHex) / 1e9;
    const baseGwei = latest && isFinite(latest.baseFeeWei)
      ? latest.baseFeeWei / 1e9 : NaN;

    $("cchain-cards").innerHTML = [
      card("Block height", L.formatNumber(head), "C-Chain head"),
      card("Throughput (sampled)", isFinite(stats.tps) ? stats.tps.toFixed(1) + " tx/s" : "—",
        stats.totalTx + " tx in " + stats.spanSec + "s window"),
      card("Avg block time", stats.avgBlockTimeSec.toFixed(2) + "s",
        "median " + stats.medianBlockTimeSec.toFixed(0) + "s"),
      card("Tx / block", stats.avgTxPerBlock.toFixed(1), "average, sampled"),
      card("Gas price", gasGwei.toFixed(2) + " nAVAX",
        isFinite(baseGwei) ? "base fee " + baseGwei.toFixed(2) + " nAVAX" : ""),
      card("Gas utilization", (stats.avgGasUtilization * 100).toFixed(1) + "%",
        "max block " + (stats.maxGasUtilization * 100).toFixed(1) + "%"),
    ].join("");

    const maxTx = Math.max(1, ...blocks.map((b) => b.txCount));
    $("tx-chart").innerHTML = blocks
      .map((b) =>
        '<div class="bar" title="Block ' + b.number + ": " + b.txCount + ' tx" style="height:' +
        Math.max(2, (b.txCount / maxTx) * 100) + '%"></div>'
      )
      .join("");
    $("window-note").textContent =
      "Sampled last " + stats.sampledBlocks + " blocks (" + blocks[0].number +
      "–" + latest.number + "), " + stats.spanSec + " seconds. Short-window TPS is an upper-bound estimate.";
  }

  async function loadValidators() {
    const result = await rpc(P_API, "platform.getCurrentValidators", {
      subnetID: PRIMARY_SUBNET,
    });
    const validators = result.validators || [];
    const nowSec = Math.floor(Date.now() / 1000);
    const s = L.validatorStats(validators, nowSec);
    if (!s) throw new Error("no validators returned");

    $("validator-cards").innerHTML = [
      card("Validators", L.formatNumber(s.count),
        s.connected + " connected (" + ((s.connected / s.count) * 100).toFixed(1) + "%)"),
      card("Total stake", L.formatAvax(s.totalStakeNAvax),
        "median validator " + L.formatAvax(s.medianStakeNAvax)),
      card("Top 10 share", (s.top10Share * 100).toFixed(1) + "%",
        "top 50: " + (s.top50Share * 100).toFixed(1) + "%"),
      card("Validators to exceed ⅓ stake", String(s.nakamotoThird),
        "BFT safety bound"),
      card("Avg uptime", s.avgUptime.toFixed(2) + "%",
        "min " + s.minUptime.toFixed(2) + "%"),
      card("Median delegation fee", s.medianDelegationFee.toFixed(2) + "%", ""),
      card("Expiring ≤ 7 days", String(s.expiring7d),
        s.expiring30d + " within 30 days"),
    ].join("");

    $("top-validators").innerHTML = L.topValidators(validators, 15)
      .map((v, i) =>
        "<tr><td>" + (i + 1) + "</td><td><code>" + L.shortNodeId(v.nodeID) + "</code></td>" +
        "<td>" + L.formatAvax(v.stakeNAvax) + "</td>" +
        "<td>" + (v.share * 100).toFixed(2) + "%</td>" +
        "<td>" + (isFinite(v.uptime) ? v.uptime.toFixed(2) + "%" : "—") + "</td>" +
        "<td>" + (isFinite(v.delegationFee) ? v.delegationFee.toFixed(2) + "%" : "—") + "</td>" +
        "<td>" + L.timeUntil(v.endTime, nowSec) + "</td>" +
        "<td>" + (v.connected ? "yes" : "no") + "</td></tr>"
      )
      .join("");
  }

  async function refresh() {
    try {
      await Promise.all([loadCChain(), loadValidators()]);
      lastGoodAt = new Date();
      $("status").textContent =
        "Live — updated " + lastGoodAt.toLocaleTimeString() +
        " · source api.avax.network · auto-refresh 60s";
      $("status").classList.remove("stale");
    } catch (err) {
      $("status").textContent = lastGoodAt
        ? "Stale — refresh failed (" + err.message + "); showing data from " +
          lastGoodAt.toLocaleTimeString()
        : "Could not load live data: " + err.message;
      $("status").classList.add("stale");
    }
  }

  refresh();
  setInterval(refresh, REFRESH_MS);
})();
