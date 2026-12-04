import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { claimLine } from "../src/campaign.js";
import { CAMPAIGN } from "../src/config.js";
import { id, coin } from "./helpers.js";

const A = id(0xa);
const SPAM = "0xaa::spam::SPAM";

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
