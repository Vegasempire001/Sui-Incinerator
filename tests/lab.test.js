import { test } from "node:test";
import assert from "node:assert/strict";
import { publishTx, mintTx, findTestCoin } from "../lab/labtx.js";
import { TESTCOIN } from "../lab/testcoin.js";
import { id, cmds } from "./helpers.js";

const SENDER = id(0xabc), CAP = id(0xca9), T = "0x" + "ab".repeat(32) + "::testcoin::TESTCOIN";

test("the bundled test coin is a single module that depends on the Sui framework", () => {
  assert.equal(TESTCOIN.modules.length, 1);
  assert.deepEqual(TESTCOIN.dependencies.map(d => d.replace(/^0x0+/, "0x")), ["0x1", "0x2"]);
});

test("publishTx publishes the module and keeps the upgrade key", () => {
  const tx = publishTx(SENDER);
  assert.equal(cmds(tx, "Publish").length, 1);
  assert.equal(cmds(tx, "TransferObjects").length, 1);
});

test("mintTx makes separate coin objects: some funded, some empty", () => {
  const tx = mintTx({ coinType: T, cap: CAP, live: 5, empty: 2, sender: SENDER });
  const calls = cmds(tx, "MoveCall").map(c => c.MoveCall.function);
  assert.equal(calls.filter(f => f === "mint").length, 5);
  assert.equal(calls.filter(f => f === "zero").length, 2);
  assert.equal(cmds(tx, "TransferObjects")[0].TransferObjects.objects.length, 7);
});

test("mintTx with nothing to mint adds no commands", () => {
  assert.equal(mintTx({ coinType: T, cap: CAP, live: 0, empty: 0, sender: SENDER }).getData().commands.length, 0);
});

test("findTestCoin reads the type and mint key from a publish result", () => {
  const long = "0x" + "0".repeat(63) + "2::coin::TreasuryCap<0x" + "cd".repeat(32) + "::testcoin::TESTCOIN>";
  const found = findTestCoin({ [id(1)]: "0x2::package::UpgradeCap", [id(2)]: long });
  assert.deepEqual(found, { cap: id(2), type: "0x" + "cd".repeat(32) + "::testcoin::TESTCOIN" });
  assert.equal(findTestCoin({ [id(1)]: "0x2::package::UpgradeCap" }), null);
  assert.equal(findTestCoin(undefined), null);
});
