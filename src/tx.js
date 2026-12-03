import { Transaction } from "@mysten/sui/transactions";
import { DEAD, CHUNK, MAX_COMMANDS, FEE } from "./config.js";
import { chunks, sui, validAddr, norm, toAddress } from "./utils.js";

function burn(tx, ids) {
  chunks(ids, CHUNK).forEach(c => tx.transferObjects(c.map(id => tx.object(id)), DEAD));
}

// Merge live coins into one, then delete the empty ones. Both free storage deposits.
function tidy(tx, g) {
  const live = g.objs.filter(o => o.balance !== "0").map(o => o.coinObjectId);
  const empty = g.objs.filter(o => o.balance === "0").map(o => o.coinObjectId);
  if (live.length > 1) {
    const [first, ...rest] = live;
    chunks(rest, CHUNK).forEach(c => tx.mergeCoins(tx.object(first), c.map(id => tx.object(id))));
  }
  empty.forEach(id => tx.moveCall({ target: "0x2::coin::destroy_zero", typeArguments: [g.type], arguments: [tx.object(id)] }));
}

// Pays the platform and referrer shares from the gas coin, inside the same transaction.
function addPayouts(tx, { platform = 0, referrer = 0 }, ref) {
  if (platform > 0 && validAddr(FEE.address)) {
    const [c] = tx.splitCoins(tx.gas, [platform]);
    tx.transferObjects([c], FEE.address);
  }
  if (referrer > 0 && validAddr(ref)) {
    const [c] = tx.splitCoins(tx.gas, [referrer]);
    tx.transferObjects([c], ref);
  }
}

export function buildTx({ groups, nfts, split = null, ref = "", sender }) {
  const tx = new Transaction();
  for (const g of groups) {
    if (g.act === "burn") burn(tx, g.objs.map(o => o.coinObjectId));
    else if (g.act === "tidy") tidy(tx, g);
  }
  burn(tx, nfts.filter(n => n.act === "burn").map(n => n.id));
  if (split) addPayouts(tx, split, ref);
  return tx;
}

// Simulates the transaction and returns what it would cost or return, in SUI.
export async function preview(client, tx, sender) {
  const n = tx.getData().commands.length;
  if (!n) throw new Error("Nothing selected.");
  if (n > MAX_COMMANDS) throw new Error("Too many actions for one transaction. Select fewer coin types.");
  tx.setSender(sender);
  const r = await client.core.simulateTransaction({ transaction: tx, include: { effects: true } });
  const t = r.Transaction ?? r.FailedTransaction;
  if (!t.effects.status.success) throw new Error("Preview failed: " + (t.effects.status.error?.message || "unknown error"));
  const g = t.effects.gasUsed;
  const claimed = Math.max(Number(g.storageRebate) - Number(g.storageCost), 0); // deposits freed, in MIST
  const gas = Number(g.computationCost);
  return {
    net: (claimed - gas) / 1e9, claimed: claimed / 1e9, gas: gas / 1e9,
    detail: `Claimed from storage deposits: ${sui(claimed)} SUI. Sui network gas (paid to the network, not to us): about ${sui(gas)} SUI, not included in the number above.`,
  };
}

// Simulates a tidy of one coin type on its own (claimed, gas and net), so rows can be compared.
export async function estimateGroup(client, g, sender) {
  const tx = buildTx({ groups: [{ ...g, act: "tidy" }], nfts: [], sender });
  return preview(client, tx, sender);
}

// What a finished transaction really returned (after any fee), or null if it can't be read.
export async function actualNet(client, digest, feeMist = 0, tries = 5, delayMs = 1000) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await client.core.getTransaction({ digest, include: { effects: true } });
      const t = r.Transaction ?? r.FailedTransaction;
      if (!t.effects.status.success) return null;
      const g = t.effects.gasUsed;
      return (Number(g.storageRebate) - Number(g.storageCost) - Number(g.computationCost) - feeMist) / 1e9;
    } catch { await new Promise(r => setTimeout(r, delayMs)); }
  }
  return null;
}

// The platform and referrer shares of the amount claimed (in SUI). A referrer must be a valid address that is not the user.
// Nothing is taken if it would leave the person worse off after network gas (net = claimed minus gas).
export function feeFor(claimed, ref, sender, net = claimed) {
  const none = { split: { platform: 0, referrer: 0 }, total: 0, text: "" };
  if (!validAddr(FEE.address) || claimed <= 0 || net <= 0) return none;
  const hasRef = validAddr(ref) && norm(ref) !== norm(sender);
  const mist = Math.floor(claimed * 1e9);
  const platform = Math.floor(mist * (hasRef ? FEE.platformWithRefBps : FEE.platformBps) / 10000);
  const referrer = hasRef ? Math.floor(mist * FEE.referrerBps / 10000) : 0;
  const total = platform + referrer;
  if (!total || net - total / 1e9 <= 0) return none;
  const text = `Service fee: ${sui(total)} SUI${hasRef ? ", including your referrer’s share" : ""}. You keep ${(claimed - total / 1e9).toFixed(5)} SUI of the ${claimed.toFixed(5)} SUI claimed.`;
  return { split: { platform, referrer }, total, text };
}
