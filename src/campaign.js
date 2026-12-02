import { CAMPAIGN, DEAD } from "./config.js";
import { hitsTarget } from "./utils.js";

const count = (groups, nfts) =>
  groups.filter(g => g.act === "burn" && hitsTarget(g.type)).reduce((a, g) => a + g.objs.length, 0)
  + nfts.filter(n => n.act === "burn" && hitsTarget(n.type)).length;

// Call before rescanning, while the selections still exist.
export function claimLine(address, groups, nfts, digest) {
  const n = count(groups, nfts);
  return n ? `Your claim: ${address} burned ${n} campaign objects. Digest: ${digest}` : "";
}

// Checks each digest on-chain and totals campaign objects sent to the burn address, per sender.
export async function verifyDigests(client, digests) {
  const rows = {}, lines = [];
  for (const d of new Set(digests)) {
    try {
      const t = await client.getTransactionBlock({ digest: d, options: { showObjectChanges: true, showEffects: true } });
      if (t.effects?.status?.status !== "success") { lines.push(`${d}: failed transaction`); continue; }
      const hits = (t.objectChanges || []).filter(c =>
        c.type === "transferred" && c.recipient?.AddressOwner === DEAD && hitsTarget(c.objectType));
      if (!hits.length) { lines.push(`${d}: no campaign objects burned`); continue; }
      rows[hits[0].sender] = (rows[hits[0].sender] || 0) + hits.length;
      lines.push(`${d}: ${hits.length} objects from ${hits[0].sender.slice(0, 10)}…`);
    } catch { lines.push(`${d}: not found on this network`); }
  }
  const csv = "address,objects,points\n" + Object.entries(rows)
    .map(([a, n]) => `${a},${n},${n * CAMPAIGN.pointsPerObject}`).join("\n");
  return lines.join("\n") + "\n\n" + csv;
}
