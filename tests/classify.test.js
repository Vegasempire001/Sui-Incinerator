import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyGroup, describePlan } from "../src/classify.js";
import { loadStats, addStats, statsLine } from "../src/stats.js";
import { coin } from "./helpers.js";

const grp = (objs, act, extra = {}) => {
  const zeros = objs.filter(o => o.balance === "0").length;
  return { sym: "AAA", total: "9", objs, zeros, tidy: zeros > 0 || objs.length - zeros > 1, act, ...extra };
};

test("classifyGroup separates safe cleanups from coins that hold value", () => {
  assert.deepEqual(classifyGroup(grp([coin(1, 0), coin(2, 0)], "tidy")), { label: "Empty", risk: "safe" });
  assert.deepEqual(classifyGroup(grp([coin(1, 5), coin(2, 7)], "tidy")), { label: "Safe to tidy", risk: "safe" });
  assert.deepEqual(classifyGroup(grp([coin(1, 5), coin(2, 0)], "tidy")), { label: "Safe to tidy", risk: "safe" });
  assert.deepEqual(classifyGroup(grp([coin(1, 5)], "none")), { label: "Holds balance", risk: "check" });
});

test("describePlan lists each action in words and counts destroyed objects", () => {
  const groups = [
    grp([coin(1, 5), coin(2, 7), coin(3, 0)], "tidy"),
    grp([coin(4, 1), coin(5, 1)], "burn", { sym: "BBB", total: "2" }),
    grp([coin(6, 1)], "none", { sym: "CCC" }),
  ];
  const nfts = [{ name: "Cool Art", act: "burn" }, { name: "Other", act: "none" }];
  const p = describePlan({ groups, nfts });
  assert.deepEqual(p.lines, ["AAA: merge 2 coins into 1, delete 1 empty", "BBB: BURN 2 coin objects (balance 2)", "BURN 1 NFT: Cool Art"]);
  assert.equal(p.objects, 1 + 1 + 2 + 1); // 1 merged away, 1 empty, 2 burned coins, 1 NFT
  assert.equal(p.hasBurn, true);
});

test("describePlan reports no burn for a tidy-only plan", () => {
  const p = describePlan({ groups: [grp([coin(1, 5), coin(2, 7)], "tidy")], nfts: [] });
  assert.equal(p.hasBurn, false);
  assert.equal(p.objects, 1);
});

const memory = () => ({ d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } });

test("stats accumulate per network and survive missing storage", () => {
  const s = memory();
  addStats(s, "mainnet", { sui: 0.01, objects: 4 });
  addStats(s, "mainnet", { sui: 0.02, objects: 6 });
  assert.deepEqual(loadStats(s, "mainnet"), { sui: 0.03, cleanups: 2, objects: 10 });
  assert.equal(loadStats(s, "testnet").cleanups, 0);
  assert.match(statsLine(loadStats(s, "mainnet")), /0\.03000 across 2 cleanups \(10 objects\)/);
  assert.equal(statsLine(loadStats(s, "testnet")), "");
  assert.equal(addStats(null, "mainnet", { sui: 1, objects: 1 }).cleanups, 1);
  assert.equal(loadStats(null, "mainnet").cleanups, 0);
});
