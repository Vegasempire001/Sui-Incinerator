import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { buildTx, feeFor, preview } from "../src/tx.js";
import { FEE, DEAD } from "../src/config.js";
import { id, coin, cmds, u64s, addrs } from "./helpers.js";

const SENDER = id(0xabc), REF = id(0xdef), FEE_ADDR = id(0xfee);
const TYPE = "0xaa::spam::SPAM";
const group = (objs, act) => ({ type: TYPE, objs, act });
const build = (groups, nfts = [], extra = {}) => buildTx({ groups, nfts, sender: SENDER, ...extra });

beforeEach(() => Object.assign(FEE, { address: "", bps: 500, refShareBps: 2000 }));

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

test("no fee is added when no fee address is set", () => {
  const tx = build([group([coin(1, 1)], "burn")], [], { fee: 1_000_000 });
  assert.equal(cmds(tx, "SplitCoins").length, 0);
});

test("fee is split between the fee address and a valid referrer", () => {
  FEE.address = FEE_ADDR;
  const tx = build([group([coin(1, 1)], "burn")], [], { fee: 1_000_000, ref: REF });
  assert.equal(cmds(tx, "SplitCoins").length, 2);
  const amounts = u64s(tx);
  assert.ok(amounts.includes(800_000n) && amounts.includes(200_000n));
  assert.ok(addrs(tx).includes(FEE_ADDR) && addrs(tx).includes(REF));
});

test("self-referral and invalid referrers pay the whole fee to the fee address", () => {
  FEE.address = FEE_ADDR;
  for (const ref of [SENDER, "0x123", ""]) {
    const tx = build([group([coin(1, 1)], "burn")], [], { fee: 1_000_000, ref });
    assert.equal(cmds(tx, "SplitCoins").length, 1, `ref=${ref}`);
    assert.ok(u64s(tx).includes(1_000_000n));
  }
});

test("feeFor is zero when disabled or when the refund is not positive", () => {
  assert.equal(feeFor(1, "").fee, 0);
  FEE.address = FEE_ADDR;
  assert.equal(feeFor(0, "").fee, 0);
  assert.equal(feeFor(-0.01, "").fee, 0);
  FEE.bps = 0;
  assert.equal(feeFor(1, "").fee, 0);
});

test("feeFor takes the configured share of the net refund", () => {
  FEE.address = FEE_ADDR;
  const { fee, text } = feeFor(1, "");
  assert.equal(fee, 50_000_000);
  assert.match(text, /5% of the refund/);
  assert.match(text, /You keep 0\.95000 SUI/);
  assert.ok(!/referrer/.test(text));
  assert.match(feeFor(1, REF).text, /referrer/);
});
