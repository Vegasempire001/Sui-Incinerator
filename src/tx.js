import { Transaction } from "@mysten/sui/transactions";
import { DEAD, CHUNK, MAX_COMMANDS, FEE } from "./config.js";
import { chunks, sui, validAddr } from "./utils.js";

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

function addFee(tx, fee, ref, sender) {
  const refShare = validAddr(ref) && ref !== sender ? Math.floor(fee * FEE.refShareBps / 10000) : 0;
  const [cut] = tx.splitCoins(tx.gas, [fee - refShare]);
  tx.transferObjects([cut], FEE.address);
  if (refShare > 0) {
    const [r] = tx.splitCoins(tx.gas, [refShare]);
    tx.transferObjects([r], ref);
  }
}

export function buildTx({ groups, nfts, fee = 0, ref = "", sender }) {
  const tx = new Transaction();
  for (const g of groups) {
    if (g.act === "burn") burn(tx, g.objs.map(o => o.coinObjectId));
    else if (g.act === "tidy") tidy(tx, g);
  }
  burn(tx, nfts.filter(n => n.act === "burn").map(n => n.id));
  if (fee > 0 && validAddr(FEE.address)) addFee(tx, fee, ref, sender);
  return tx;
}

// Simulates the transaction and returns what it would cost or return, in SUI.
export async function preview(client, tx, sender) {
  const n = tx.getData().commands.length;
  if (!n) throw new Error("Nothing selected.");
  if (n > MAX_COMMANDS) throw new Error("Too many actions for one transaction. Select fewer coin types.");
  tx.setSender(sender);
  const r = await client.dryRunTransactionBlock({ transactionBlock: await tx.build({ client }) });
  if (r.effects.status.status !== "success") throw new Error("Preview failed: " + (r.effects.status.error || "unknown error"));
  const g = r.effects.gasUsed;
  const net = (Number(g.storageRebate) - Number(g.storageCost) - Number(g.computationCost)) / 1e9;
  return {
    net,
    detail: `Rebate ${sui(g.storageRebate)} SUI, minus storage ${sui(g.storageCost)} and gas ${sui(g.computationCost)}. A negative number means this costs more than it returns.`,
  };
}

// Fee in MIST plus the text shown to the user. Zero when no fee address is set or the refund is not positive.
export function feeFor(net, ref) {
  if (!validAddr(FEE.address) || FEE.bps <= 0 || net <= 0) return { fee: 0, text: "" };
  const fee = Math.floor(net * 1e9 * FEE.bps / 10000);
  const text = `Service fee: ${sui(fee)} SUI (${FEE.bps / 100}% of the refund)${validAddr(ref) ? ", with part going to your referrer" : ""}. You keep ${(net - fee / 1e9).toFixed(5)} SUI.`;
  return { fee, text };
}
