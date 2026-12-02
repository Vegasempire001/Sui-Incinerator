import { test } from "node:test";
import assert from "node:assert/strict";
import { validAddr, chunks, esc, sui } from "../src/utils.js";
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
