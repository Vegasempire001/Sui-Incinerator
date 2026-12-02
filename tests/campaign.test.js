import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { claimLine, verifyDigests } from "../src/campaign.js";
import { CAMPAIGN, DEAD } from "../src/config.js";
import { id, coin } from "./helpers.js";

const A = id(0xa), B = id(0xb);
const SPAM = "0xaa::spam::SPAM";
const burned = (sender, type = `0x2::coin::Coin<${SPAM}>`, to = DEAD) =>
  ({ type: "transferred", sender, recipient: { AddressOwner: to }, objectType: type });
const ok = objectChanges => ({ effects: { status: { status: "success" } }, objectChanges });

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

test("verifyDigests credits the real sender, ignores non-campaign burns and applies points", async () => {
  const txs = {
    d1: ok([burned(A), burned(A), burned(A, "0xcc::other::OTHER")]),
    d2: ok([burned(B)]),
    d3: ok([burned(A, undefined, id(0x999))]),
    d4: { effects: { status: { status: "failure" } }, objectChanges: [burned(A)] },
    d5: ok([burned(A)]),
  };
  const client = { getTransactionBlock: async ({ digest }) => { if (!txs[digest]) throw new Error("nf"); return txs[digest]; } };
  const out = await verifyDigests(client, ["d1", "d2", "d3", "d4", "d1", "d5", "missing"]);

  assert.match(out, /d3: no campaign objects burned/);
  assert.match(out, /d4: failed transaction/);
  assert.match(out, /missing: not found/);
  assert.equal(out.match(/^d1:/gm).length, 1, "duplicate digests are counted once");
  const csv = out.split("address,objects,points\n")[1].split("\n");
  assert.deepEqual(csv.sort(), [`${A},3,6`, `${B},1,2`].sort());
});
