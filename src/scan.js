import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { SUI_TYPE } from "./config.js";

export const makeClient = network => new SuiClient({ url: getFullnodeUrl(network) });

async function allPages(fetchPage) {
  const out = [];
  let cursor = null;
  do {
    const r = await fetchPage(cursor);
    out.push(...r.data);
    cursor = r.hasNextPage ? r.nextCursor : null;
  } while (cursor);
  return out;
}

export async function scanCoins(client, owner) {
  const groups = [];
  for (const b of await client.getAllBalances({ owner })) {
    if (b.coinType === SUI_TYPE) continue;
    const objs = await allPages(cursor => client.getCoins({ owner, coinType: b.coinType, cursor }));
    const meta = await client.getCoinMetadata({ coinType: b.coinType }).catch(() => null);
    const zeros = objs.filter(o => o.balance === "0").length;
    const tidy = zeros > 0 || objs.length - zeros > 1;
    groups.push({
      type: b.coinType,
      sym: meta?.symbol || b.coinType.split("::").pop(),
      total: (Number(b.totalBalance) / 10 ** (meta?.decimals ?? 0)).toLocaleString(undefined, { maximumFractionDigits: 4 }),
      objs, zeros, tidy, act: tidy ? "tidy" : "none",
    });
  }
  return groups;
}

// Objects with display data are treated as NFTs. Capped at 300 to keep the scan quick.
export async function scanNfts(client, owner) {
  const nfts = [];
  let cursor = null;
  do {
    const r = await client.getOwnedObjects({ owner, cursor, options: { showType: true, showDisplay: true } });
    for (const { data: d } of r.data) {
      if (!d?.display?.data || d.type.startsWith("0x2::coin::Coin<")) continue;
      nfts.push({ id: d.objectId, type: d.type, name: d.display.data.name || d.type.split("::").pop(), act: "none" });
    }
    cursor = r.hasNextPage && nfts.length < 300 ? r.nextCursor : null;
  } while (cursor);
  return nfts;
}
