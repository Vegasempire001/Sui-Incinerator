// Plain-language labels and summaries, built only from facts read from the chain.
export function classifyGroup(g) {
  const live = g.objs.length - g.zeros;
  if (g.zeros > 0 && live === 0) return { label: "Empty", risk: "safe" };
  if (g.tidy) return { label: "Safe to tidy", risk: "safe" };
  return { label: "Holds balance", risk: "check" };
}

// What the chosen actions will do, in words, plus how many objects they destroy.
export function describePlan({ groups, nfts }) {
  const lines = [];
  let objects = 0, burns = 0;
  for (const g of groups) {
    const live = g.objs.length - g.zeros;
    if (g.act === "tidy") {
      const merged = Math.max(live - 1, 0);
      const parts = [merged && `merge ${live} coins into 1`, g.zeros && `delete ${g.zeros} empty`].filter(Boolean);
      if (parts.length) { lines.push(`${g.sym}: ${parts.join(", ")}`); objects += merged + g.zeros; }
    } else if (g.act === "burn") {
      lines.push(`${g.sym}: BURN ${g.objs.length} coin objects (balance ${g.total})`);
      objects += g.objs.length;
      burns += g.objs.length;
    }
  }
  const n = nfts.filter(x => x.act === "burn");
  if (n.length) {
    lines.push(`BURN ${n.length} NFT${n.length > 1 ? "s" : ""}: ${n.map(x => x.name).join(", ")}`);
    objects += n.length;
    burns += n.length;
  }
  return { lines, objects, hasBurn: burns > 0 };
}
