import { hitsTarget } from "./utils.js";

const count = (groups, nfts) =>
  groups.filter(g => g.act === "burn" && hitsTarget(g.type)).reduce((a, g) => a + g.objs.length, 0)
  + nfts.filter(n => n.act === "burn" && hitsTarget(n.type)).length;

// Call before rescanning, while the selections still exist.
export function claimLine(address, groups, nfts, digest) {
  const n = count(groups, nfts);
  return n ? `Your claim: ${address} burned ${n} campaign objects. Digest: ${digest}` : "";
}
