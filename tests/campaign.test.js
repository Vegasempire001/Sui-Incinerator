import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { claimLine, verifyDigests } from "../src/campaign.js";
import { CAMPAIGN, DEAD } from "../src/config.js";
import { id, coin } from "./helpers.js";

const A = id(0xa), B = id(0xb);
const SPAM = "0xaa::spam::SPAM";
const LONG_SPAM = "0x" + "0".repeat(62) + "aa::spam::SPAM";
const coinType = t => `0x2::coin::Coin<${t}>`;

// One changed object: `n` moves from `from` to `to`.
const moved = (n, type, from, to = DEAD) => ({ n, type, from, to });
const txOf = (sender, items, success = true) => {
  const body = {
    status: { success },
    transaction: { sender },
    objectTypes: Object.fromEntries(items.map(i => [id(i.n), i.type])),
    effects: { changedObjects: items.map(i => ({ objectId: id(i.n), inputOwner: { AddressOwner: i.from }, outputOwner: { AddressOwner: i.to } })) },
  };
  return success ? { $kind: "Transaction", Transaction: body } : { $kind: "FailedTransaction", FailedTransaction: body };
};

beforeEach(() => Object.assign(CAMPAIGN, { name: "Test", targets: ["::spam::SPAM"], pointsPerObject: 2 }));
afterEach(() => Object.assign(CAMPAIGN, { name: "", targets: [], pointsPerObject: 1 }));

test("claimLine counts only campaign objects that are being burned", () => {
  const groups = [
    { type: SPAM, objs: [coin(1, 1), coin(2, 1)], act: "burn" },
    { type: "0xcc::other::OTHER", objs: [coin(3, 1)], act: "burn" },
    { type: SPAM, objs: [coin(4, 1)], act: "none" },
  ];
  const nfts = [{ id: id(5), type: "0xdd::spam::SPAM", act: "burn" }];
  assert.match(claimLine(A, groups, nfts, "DIGEST"), /burned 3 campaign objects.*DIGEST/);
  assert.equal(claimLine(A, [], [], "DIGEST"), "");
});

test("verifyDigests credits the sender, ignores non-campaign burns and applies points", async () => {
  const txs = {
    d1: txOf(A, [moved(1, coinType(SPAM), A), moved(2, coinType(LONG_SPAM), A), moved(3, coinType("0xcc::other::OTHER"), A)]),
    d2: txOf(B, [moved(4, coinType(SPAM), B)]),
    d3: txOf(A, [moved(5, coinType(SPAM), A, id(0x999))]),
    d4: txOf(A, [moved(6, coinType(SPAM), A)], false),
    d5: txOf(A, [moved(7, coinType(SPAM), A)]),
    d6: txOf(A, [moved(8, coinType(SPAM), B)]),
  };
  const client = { core: { getTransaction: async ({ digest }) => { if (!txs[digest]) throw new Error("nf"); return txs[digest]; } } };
  const out = await verifyDigests(client, ["d1", "d2", "d3", "d4", "d1", "d5", "d6", "missing"]);

  assert.match(out, /d3: no campaign objects burned/);
  assert.match(out, /d4: failed transaction/);
  assert.match(out, /d6: no campaign objects burned/, "objects the sender did not own are not credited");
  assert.match(out, /missing: not found/);
  assert.equal(out.match(/^d1:/gm).length, 1, "duplicate digests are counted once");
  const csv = out.split("address,objects,points\n")[1].split("\n");
  assert.deepEqual(csv.sort(), [`${A},3,6`, `${B},1,2`].sort(), "short and full-length type names both match");
});
