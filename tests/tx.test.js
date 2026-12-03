import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { buildTx, feeFor, preview, estimateGroup, actualNet } from "../src/tx.js";
import { FEE, DEAD } from "../src/config.js";
import { id, coin, cmds, u64s, addrs } from "./helpers.js";

const SENDER = id(0xabc), REF = id(0xdef), FEE_ADDR = id(0xfee);
const TYPE = "0xaa::spam::SPAM";
const group = (objs, act) => ({ type: TYPE, objs, act });
const build = (groups, nfts = [], extra = {}) => buildTx({ groups, nfts, sender: SENDER, ...extra });

beforeEach(() => Object.assign(FEE, { address: "", platformBps: 2000, platformWithRefBps: 1000, referrerBps: 2000 }));

test("tidy merges live coins into the first and destroys the empty ones", () => {
  const tx = build([group([coin(1, 5), coin(2, 7), coin(3, 0), coin(4, 0), coin(5, 9)], "tidy")]);
  const merges = cmds(tx, "MergeCoins");
  assert.equal(merges.length, 1);
  assert.equal(merges[0].MergeCoins.sources.length, 2);
  const calls = cmds(tx, "MoveCall").map(c => c.MoveCall);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(c => c.module === "coin" && c.function === "destroy_zero"));
  assert.ok(calls[0].typeArguments[0].endsWith("::spam::SPAM"));
});

test("tidy does nothing for a single live coin", () => {
  assert.equal(build([group([coin(1, 5)], "tidy")]).getData().commands.length, 0);
});

test("leave alone adds no commands, and preview refuses an empty transaction", async () => {
  const tx = build([group([coin(1, 5), coin(2, 0)], "none")]);
  assert.equal(tx.getData().commands.length, 0);
  await assert.rejects(preview({}, tx, SENDER), /Nothing selected/);
});

test("preview refuses transactions over the command limit", async () => {
  const fake = { getData: () => ({ commands: new Array(1001) }) };
  await assert.rejects(preview({}, fake, SENDER), /Too many actions/);
});

test("burn sends coins to the dead address in chunks of 400", () => {
  const objs = Array.from({ length: 900 }, (_, i) => coin(i + 1, 1));
  const tx = build([group(objs, "burn")]);
  assert.deepEqual(cmds(tx, "TransferObjects").map(c => c.TransferObjects.objects.length), [400, 400, 100]);
  assert.ok(addrs(tx).includes(DEAD));
});

test("burning NFTs sends them to the dead address", () => {
  const tx = build([], [{ id: id(9), type: "0xbb::nft::Nft", act: "burn" }, { id: id(10), type: "0xbb::nft::Nft", act: "none" }]);
  const t = cmds(tx, "TransferObjects");
  assert.equal(t.length, 1);
  assert.equal(t[0].TransferObjects.objects.length, 1);
  assert.deepEqual(addrs(tx), [DEAD]);
});

const burn1 = () => [group([coin(1, 1)], "burn")];

test("no payouts are added without a split or without a platform address", () => {
  assert.equal(cmds(build(burn1()), "SplitCoins").length, 0);
  assert.equal(cmds(build(burn1(), [], { split: { platform: 1_000_000, referrer: 0 } }), "SplitCoins").length, 0);
});

test("platform and referrer shares are paid from the gas coin", () => {
  FEE.address = FEE_ADDR;
  const tx = build(burn1(), [], { split: { platform: 100_000, referrer: 200_000 }, ref: REF });
  assert.equal(cmds(tx, "SplitCoins").length, 2);
  assert.ok(u64s(tx).includes(100_000n) && u64s(tx).includes(200_000n));
  assert.ok(addrs(tx).includes(FEE_ADDR) && addrs(tx).includes(REF));
});

test("zero shares are skipped", () => {
  FEE.address = FEE_ADDR;
  assert.equal(cmds(build(burn1(), [], { split: { platform: 0, referrer: 0 }, ref: REF }), "SplitCoins").length, 0);
  assert.equal(cmds(build(burn1(), [], { split: { platform: 500, referrer: 0 }, ref: REF }), "SplitCoins").length, 1);
});

test("without a referrer the platform takes 20% and the user keeps 80%", () => {
  FEE.address = FEE_ADDR;
  const r = feeFor(1, "", SENDER);
  assert.deepEqual(r.split, { platform: 200_000_000, referrer: 0 });
  assert.equal(r.total, 200_000_000);
  assert.match(r.text, /Service fee: 0\.20000 SUI\. You keep 0\.80000 SUI of the 1\.00000 SUI claimed/);
  assert.ok(!/%/.test(r.text), "the preview shows amounts, not the platform percentage");
  assert.ok(!/referrer/.test(r.text));
});

test("with a referrer the platform takes 10%, the referrer 20% and the user keeps 70%", () => {
  FEE.address = FEE_ADDR;
  const r = feeFor(1, REF, SENDER);
  assert.deepEqual(r.split, { platform: 100_000_000, referrer: 200_000_000 });
  assert.equal(r.total, 300_000_000);
  assert.match(r.text, /Service fee: 0\.30000 SUI, including your referrer’s share\. You keep 0\.70000 SUI/);
  assert.ok(!/%/.test(r.text));
});

test("self-referral and invalid referrers count as no referral", () => {
  FEE.address = FEE_ADDR;
  for (const ref of [SENDER, "0x123", ""]) assert.deepEqual(feeFor(1, ref, SENDER).split, { platform: 200_000_000, referrer: 0 }, `ref=${ref}`);
});

test("no fee when disabled or when the refund is not positive", () => {
  assert.equal(feeFor(1, REF, SENDER).total, 0);
  FEE.address = FEE_ADDR;
  assert.equal(feeFor(0, REF, SENDER).total, 0);
  assert.equal(feeFor(-0.01, REF, SENDER).total, 0);
  FEE.platformBps = 0;
  assert.equal(feeFor(1, "", SENDER).total, 0);
});

test("the fee is a share of the amount claimed, and is skipped if gas would make the person lose", () => {
  FEE.address = FEE_ADDR;
  assert.equal(feeFor(1, "", SENDER, 0.9).total, 200_000_000);
  assert.equal(feeFor(1, "", SENDER, 0.1).total, 0, "net after gas 0.1 is below the 0.2 fee");
  assert.equal(feeFor(1, "", SENDER, 0).total, 0);
});

const fakeSim = result => ({ core: { simulateTransaction: async () => result } });
const gas = { computationCost: "1000000", storageCost: "2000000", storageRebate: "5000000", nonRefundableStorageFee: "0" };

test("preview reports the net refund from the simulation", async () => {
  const tx = build([group([coin(1, 5), coin(2, 0)], "tidy")]);
  const client = fakeSim({ $kind: "Transaction", Transaction: { effects: { status: { success: true, error: null }, gasUsed: gas } } });
  const r = await preview(client, tx, SENDER);
  assert.equal(r.net, 0.002);
  assert.equal(r.claimed, 0.003, "claimed = rebate minus storage, with gas left out");
  assert.equal(r.gas, 0.001);
  assert.match(r.detail, /0\.00300 SUI.*0\.00100 SUI/);
});

test("preview turns a failed simulation into a readable error", async () => {
  const tx = build([group([coin(1, 5), coin(2, 0)], "tidy")]);
  const client = fakeSim({ $kind: "FailedTransaction", FailedTransaction: { effects: { status: { success: false, error: { message: "CommandArgumentError" } }, gasUsed: gas } } });
  await assert.rejects(preview(client, tx, SENDER), /Preview failed: CommandArgumentError/);
});

test("estimateGroup simulates a tidy of one coin type and returns its net", async () => {
  const client = fakeSim({ $kind: "Transaction", Transaction: { effects: { status: { success: true }, gasUsed: gas } } });
  const r = await estimateGroup(client, group([coin(1, 5), coin(2, 0)], "none"), SENDER);
  assert.equal(r.net, 0.002);
  assert.equal(r.claimed, 0.003);
});

test("actualNet subtracts the fee, retries, and gives null on failure", async () => {
  const ok = { $kind: "Transaction", Transaction: { effects: { status: { success: true }, gasUsed: gas } } };
  let calls = 0;
  const flaky = { core: { getTransaction: async () => { if (calls++ === 0) throw new Error("not yet"); return ok; } } };
  assert.equal(await actualNet(flaky, "D", 1_000_000, 3, 0), 0.001);
  assert.equal(calls, 2);
  const failed = { core: { getTransaction: async () => ({ $kind: "FailedTransaction", FailedTransaction: { effects: { status: { success: false }, gasUsed: gas } } }) } };
  assert.equal(await actualNet(failed, "D", 0, 3, 0), null);
  assert.equal(await actualNet({ core: { getTransaction: async () => { throw new Error("x"); } } }, "D", 0, 2, 0), null);
});
