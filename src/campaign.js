import { CAMPAIGN, DEAD } from "./config.js";
import { hitsTarget, norm } from "./utils.js";

const count = (groups, nfts) =>
  groups.filter(g => g.act === "burn" && hitsTarget(g.type)).reduce((a, g) => a + g.objs.length, 0)
  + nfts.filter(n => n.act === "burn" && hitsTarget(n.type)).length;

// Call before rescanning, while the selections still exist.
export function claimLine(address, groups, nfts, digest) {
  const n = count(groups, nfts);
  return n ? `Your claim: ${address} burned ${n} campaign objects. Digest: ${digest}` : "";
}

// Checks each digest on-chain and totals campaign objects the sender moved to the burn address, per sender.
export async function verifyDigests(client, digests) {
  const rows = {}, lines = [];
  for (const d of new Set(digests)) {
    try {
      const r = await client.core.getTransaction({ digest: d, include: { effects: true, objectTypes: true, transaction: true } });
      const t = r.Transaction ?? r.FailedTransaction;
      if (!t.status.success) { lines.push(`${d}: failed transaction`); continue; }
      const sender = t.transaction.sender;
      const hits = t.effects.changedObjects.filter(c =>
        c.inputOwner?.AddressOwner && norm(c.inputOwner.AddressOwner) === norm(sender) &&
        c.outputOwner?.AddressOwner && norm(c.outputOwner.AddressOwner) === norm(DEAD) &&
        hitsTarget(t.objectTypes[c.objectId] || ""));
      if (!hits.length) { lines.push(`${d}: no campaign objects burned`); continue; }
      rows[sender] = (rows[sender] || 0) + hits.length;
      lines.push(`${d}: ${hits.length} objects from ${sender.slice(0, 10)}…`);
    } catch { lines.push(`${d}: not found on this network`); }
  }
  const csv = "address,objects,points\n" + Object.entries(rows)
    .map(([a, n]) => `${a},${n},${n * CAMPAIGN.pointsPerObject}`).join("\n");
  return lines.join("\n") + "\n\n" + csv;
}
