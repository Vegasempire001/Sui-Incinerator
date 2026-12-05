import { Transaction } from "@mysten/sui/transactions";
import { TESTCOIN } from "./testcoin.js";

// Publishes the test coin contract and keeps the upgrade key with the sender.
export function publishTx(sender) {
  const tx = new Transaction();
  const [upgradeCap] = tx.publish({ modules: TESTCOIN.modules, dependencies: TESTCOIN.dependencies });
  tx.transferObjects([upgradeCap], sender);
  return tx;
}

// Mints `live` coins that each hold a balance, plus `empty` zero-balance coins, all as separate objects.
export function mintTx({ coinType, cap, live, empty, sender }) {
  const tx = new Transaction();
  const coins = [];
  for (let i = 0; i < live; i++) coins.push(tx.moveCall({ target: "0x2::coin::mint", typeArguments: [coinType], arguments: [tx.object(cap), tx.pure.u64(1000)] }));
  for (let i = 0; i < empty; i++) coins.push(tx.moveCall({ target: "0x2::coin::zero", typeArguments: [coinType], arguments: [] }));
  if (coins.length) tx.transferObjects(coins, sender);
  return tx;
}

// Finds the new coin's type and its mint key among the objects a publish created.
export function findTestCoin(objectTypes) {
  for (const [id, type] of Object.entries(objectTypes || {})) {
    const m = /TreasuryCap<(0x[0-9a-fA-F]+)::testcoin::TESTCOIN>/.exec(type);
    if (m) return { cap: id, type: `${m[1]}::testcoin::TESTCOIN` };
  }
  return null;
}
