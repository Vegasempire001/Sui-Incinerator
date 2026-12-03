import { test } from "node:test";
import assert from "node:assert/strict";
import { scanCoins, scanNfts } from "../src/scan.js";
import { id } from "./helpers.js";

const LONG_SUI = "0x" + "0".repeat(63) + "2::sui::SUI";
const T1 = "0xaa::good::GOOD", T2 = "0xbb::spam::SPAM", T3 = "0xcc::vault::VAULT";
const c = (n, balance) => ({ objectId: id(n), balance });

test("scanCoins skips SUI, follows pages, flags tidy-able coins and formats balances", async () => {
  const coinCalls = [];
  const core = {
    listBalances: async ({ cursor }) => cursor
      ? { balances: [{ coinType: T2, coinBalance: "1" }, { coinType: T3, coinBalance: "0" }], hasNextPage: false, cursor: null }
      : { balances: [{ coinType: LONG_SUI, coinBalance: "1" }, { coinType: T1, coinBalance: "12345000" }], hasNextPage: true, cursor: "b1" },
    listCoins: async ({ coinType, cursor }) => {
      coinCalls.push([coinType, cursor]);
      if (coinType === T3) return { objects: [], hasNextPage: false, cursor: null };
      if (coinType === T2) return { objects: [c(9, "1")], hasNextPage: false, cursor: null };
      return cursor
        ? { objects: [c(3, "0")], hasNextPage: false, cursor: null }
        : { objects: [c(1, "5"), c(2, "7")], hasNextPage: true, cursor: "c1" };
    },
    getCoinMetadata: async ({ coinType }) =>
      coinType === T1 ? { coinMetadata: { symbol: "GOOD", decimals: 6 } } : Promise.reject(new Error("none")),
  };
  const groups = await scanCoins({ core }, id(1));

  assert.deepEqual(groups.map(g => g.type), [T1, T2], "SUI and address-balance-only types are skipped");
  assert.deepEqual(coinCalls.filter(x => x[0] === T1).map(x => x[1]), [null, "c1"]);

  const [good, spam] = groups;
  assert.equal(good.objs.length, 3);
  assert.deepEqual(good.objs[0], { coinObjectId: id(1), balance: "5" });
  assert.equal(good.zeros, 1);
  assert.equal(good.act, "tidy");
  assert.match(good.total, /^12[.,]345$/);
  assert.equal(spam.sym, "SPAM");
  assert.equal(spam.tidy, false);
  assert.equal(spam.act, "none");
});

test("scanNfts keeps only display objects that are not coins", async () => {
  const obj = (n, type, output) => ({ objectId: id(n), type, display: output ? { output, errors: null } : null });
  const pages = {
    null: { objects: [obj(1, "0x" + "0".repeat(63) + "2::coin::Coin<0xaa::good::GOOD>", { name: "coin" }), obj(2, "0xcc::thing::Thing", null), obj(3, "0xdd::art::Art", { name: "Cool Art" })], hasNextPage: true, cursor: "p2" },
    p2: { objects: [obj(4, "0xdd::art::Art", {})], hasNextPage: false, cursor: null },
  };
  const nfts = await scanNfts({ core: { listOwnedObjects: async ({ cursor }) => pages[cursor] } }, id(1));
  assert.deepEqual(nfts.map(n => n.name), ["Cool Art", "Art"]);
  assert.ok(nfts.every(n => n.act === "none"));
});
