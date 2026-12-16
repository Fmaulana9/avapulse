const test = require("node:test");
const assert = require("node:assert");
const lib = require("../lib.js");

test("hexToNumber parses RPC hex", () => {
  assert.equal(lib.hexToNumber("0x627893a"), 103254330);
  assert.ok(Number.isNaN(lib.hexToNumber(12)));
});

test("nAvaxToAvax converts units", () => {
  assert.equal(lib.nAvaxToAvax("2000000000"), 2);
  assert.equal(lib.formatAvax(1500000000000000), "1.50M AVAX");
});

test("median and mean", () => {
  assert.equal(lib.median([3, 1, 2]), 2);
  assert.equal(lib.median([1, 2, 3, 4]), 2.5);
  assert.equal(lib.mean([2, 4]), 3);
});

test("blockStats computes tps and utilization", () => {
  const blocks = [
    { number: 100, timestamp: 1000, txCount: 10, gasUsed: 500, gasLimit: 1000 },
    { number: 101, timestamp: 1002, txCount: 20, gasUsed: 1000, gasLimit: 1000 },
    { number: 102, timestamp: 1004, txCount: 30, gasUsed: 250, gasLimit: 1000 },
  ];
  const s = lib.blockStats(blocks);
  assert.equal(s.totalTx, 60);
  assert.equal(s.tps, 15);
  assert.equal(s.avgBlockTimeSec, 2);
  assert.ok(Math.abs(s.avgGasUtilization - 0.5833) < 0.001);
  assert.equal(s.maxGasUtilization, 1);
});

test("blockStats needs at least two blocks", () => {
  assert.equal(lib.blockStats([{ number: 1, timestamp: 1, txCount: 1 }]), null);
});

function fakeValidators(n, now) {
  return Array.from({ length: n }, (_, i) => ({
    nodeID: "NodeID-" + i,
    weight: String((n - i) * 1000000000),
    uptime: "99.5",
    delegationFee: "2.0000",
    endTime: String(now + (i + 1) * 86400),
    connected: i % 10 !== 0,
  }));
}

test("validatorStats concentration and nakamoto-third", () => {
  const now = 1700000000;
  const vs = fakeValidators(10, now);
  const s = lib.validatorStats(vs, now);
  assert.equal(s.count, 10);
  assert.equal(s.connected, 9);
  // weights 10..1 (x1e9): total 55; top10 = all
  assert.equal(s.top10Share, 1);
  // >1/3 of 55 = 18.33: 10+9=19 -> 2 validators
  assert.equal(s.nakamotoThird, 2);
  assert.equal(s.expiring7d, 7);
  assert.equal(s.expiring30d, 10);
  assert.equal(s.medianDelegationFee, 2);
});

test("topValidators sorts and shares sum sanely", () => {
  const now = 1700000000;
  const top = lib.topValidators(fakeValidators(10, now), 3);
  assert.equal(top[0].nodeID, "NodeID-0");
  assert.ok(Math.abs(top[0].share - 10 / 55) < 1e-9);
});

test("shortNodeId and timeUntil", () => {
  assert.equal(lib.shortNodeId("NodeID-A8s1Y2b9EQAR7wuYDCY1bfXYVErxGsH2D").includes("…"), true);
  assert.equal(lib.timeUntil(1700000000 + 3 * 86400, 1700000000), "3d");
  assert.equal(lib.timeUntil(1699999999, 1700000000), "ended");
});
