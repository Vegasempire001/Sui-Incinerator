// Totals kept in this browser only (localStorage), separately for each network.
const KEY = "sui-incinerator:stats:";
const empty = () => ({ sui: 0, cleanups: 0, objects: 0 });

export function loadStats(store, network) {
  try { return { ...empty(), ...JSON.parse(store?.getItem(KEY + network) || "{}") }; } catch { return empty(); }
}

export function addStats(store, network, { sui, objects }) {
  const s = loadStats(store, network);
  s.sui += sui; s.cleanups += 1; s.objects += objects;
  try { store?.setItem(KEY + network, JSON.stringify(s)); } catch { /* storage unavailable */ }
  return s;
}

export const statsLine = s => s.cleanups
  ? `Net SUI reclaimed with this tool in this browser: ${s.sui.toFixed(5)} across ${s.cleanups} cleanup${s.cleanups > 1 ? "s" : ""} (${s.objects} objects).`
  : "";
