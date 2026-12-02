import { test } from "node:test";
import assert from "node:assert/strict";
import { scanCoins, scanNfts } from "../src/scan.js";
import { id, coin } from "./helpers.js";

const T1 = "0xaa::good::GOOD", T2 = "0xbb::spam::SPAM";

test("scanCoins skips SUI, paginates, flags tidy-able coins and formats balances", async () => {
  const calls = [];
  const client = {
    getAllBalances: async () => [
      { coinType: "0x2::sui::SUI", totalBalance: "1" },
      { coinType: T1, totalBalance: "12345000" },
      { coinType: T2, totalBalance: "1" },
    ],
    getCoins: async ({ coinType, cursor }) => {
      calls.push([coinType, cursor]);
      if (coinType === T2) return { data: [coin(9, 1)], hasNextPage: false };
      return cursor
        ? { data: [coin(3, 0)], hasNextPage: false }
        : { data: [coin(1, 5), coin(2, 7)], hasNextPage: true, nextCursor: "c1" };
    },
    getCoinMetadata: async ({ coinType }) => coinType === T1 ? { symbol: "GOOD", decimals: 6 } : Promise.reject(new Error("none")),
  };
  const groups = await scanCoins(client, id(1));
  assert.equal(groups.length, 2);
  assert.ok(!groups.some(g => g.type === "0x2::sui::SUI"));
  assert.deepEqual(calls.filter(c => c[0] === T1).map(c => c[1]), [null, "c1"]);

  const [good, spam] = groups;
  assert.equal(good.objs.length, 3);
  assert.equal(good.zeros, 1);
  assert.equal(good.act, "tidy");
  assert.match(good.total, /^12[.,]345$/);
  assert.equal(spam.sym, "SPAM");
  assert.equal(spam.tidy, false);
  assert.equal(spam.act, "none");
});

test("scanNfts keeps only display objects that are not coins", async () => {
  const obj = (n, type, display) => ({ data: { objectId: id(n), type, display: display ? { data: display } : null } });
  const pages = {
    null: { data: [obj(1, "0x2::coin::Coin<0xaa::good::GOOD>", { name: "coin" }), obj(2, "0xcc::thing::Thing", null), obj(3, "0xdd::art::Art", { name: "Cool Art" })], hasNextPage: true, nextCursor: "p2" },
    p2: { data: [obj(4, "0xdd::art::Art", {})], hasNextPage: false },
  };
  const client = { getOwnedObjects: async ({ cursor }) => pages[cursor] };
  const nfts = await scanNfts(client, id(1));
  assert.deepEqual(nfts.map(n => n.name), ["Cool Art", "Art"]);
  assert.ok(nfts.every(n => n.act === "none"));
});
