import { test } from "node:test";
import assert from "node:assert/strict";
import { validAddr, chunks, esc, sui, norm, isSuiCoin, isCoinObject, pool, toAddress, looksSecret, referralLink } from "../src/utils.js";
import { id } from "./helpers.js";

test("validAddr accepts only full 32-byte hex addresses", () => {
  assert.ok(validAddr(id(1)));
  assert.ok(!validAddr("0x1"));
  assert.ok(!validAddr(""));
  assert.ok(!validAddr(id(1).replace("0x", "0z")));
});

test("chunks splits into fixed-size pieces", () => {
  assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunks([], 2), []);
});

test("esc neutralises HTML", () => {
  assert.equal(esc('<img src="x">&'), "&lt;img src=&quot;x&quot;&gt;&amp;");
});

test("sui formats MIST to 5 decimals", () => assert.equal(sui(1_500_000_000), "1.50000"));

test("norm makes full-length and short addresses comparable", () => {
  assert.equal(norm("0x" + "0".repeat(63) + "2::sui::SUI"), "0x2::sui::sui");
  assert.equal(norm("0x0"), "0x0");
  assert.ok(isSuiCoin("0x" + "0".repeat(63) + "2::sui::SUI") && isSuiCoin("0x2::sui::SUI"));
  assert.ok(!isSuiCoin("0xaa::sui::SUI"));
  assert.ok(isCoinObject("0x" + "0".repeat(63) + "2::coin::Coin<0xaa::x::X>"));
});

test("pool runs everything with a concurrency cap", async () => {
  let running = 0, peak = 0;
  const done = [];
  await pool([1, 2, 3, 4, 5, 6, 7], 3, async n => {
    peak = Math.max(peak, ++running);
    await new Promise(r => setTimeout(r, 5));
    running--; done.push(n);
  });
  assert.equal(done.length, 7);
  assert.ok(peak <= 3 && peak > 1);
  await pool([], 3, async () => { throw new Error("never"); });
});

test("toAddress pads short addresses and rejects junk", () => {
  assert.equal(toAddress("0x2"), "0x" + "0".repeat(63) + "2");
  assert.equal(toAddress("  0xABC  "), "0x" + "0".repeat(61) + "abc");
  assert.equal(toAddress("0x" + "a".repeat(64)), "0x" + "a".repeat(64));
  for (const bad of ["", "0x", "hello", "0x" + "a".repeat(65), "0xzz"]) assert.equal(toAddress(bad), null, bad);
});

test("looksSecret catches seed phrases and Sui private keys", () => {
  assert.ok(looksSecret("suiprivkey1qabc"));
  assert.ok(looksSecret("one two three four five six seven eight nine ten eleven twelve"));
  assert.ok(!looksSecret("0x" + "a".repeat(64)));
  assert.ok(!looksSecret("0x2"));
});

test("referralLink keeps only the ref, whatever else was in the address", () => {
  const a = "0x" + "a".repeat(64);
  assert.equal(referralLink("https://x.io/app/?ref=0x1&utm=2#top", a), `https://x.io/app/?ref=${a}`);
  assert.equal(referralLink("http://localhost:3000/", a), `http://localhost:3000/?ref=${a}`);
});
