import { SuiGrpcClient } from "@mysten/sui/grpc";
import { RPC } from "./config.js";
import { isSuiCoin, isCoinObject, pool } from "./utils.js";

export const makeClient = network => new SuiGrpcClient({ network, baseUrl: RPC[network] });

async function allPages(fetchPage, pick) {
  const out = [];
  let cursor = null;
  do {
    const r = await fetchPage(cursor);
    out.push(...pick(r));
    cursor = r.hasNextPage ? r.cursor : null;
  } while (cursor);
  return out;
}

export async function scanCoins(client, owner) {
  const core = client.core;
  const balances = (await allPages(cursor => core.listBalances({ owner, cursor }), r => r.balances)).filter(b => !isSuiCoin(b.coinType));
  const found = new Array(balances.length);
  // Look up several coin types at once; a wallet full of airdropped tokens has many.
  await pool(balances.map((b, i) => [b, i]), 6, async ([b, i]) => {
    const coins = await allPages(cursor => core.listCoins({ owner, coinType: b.coinType, cursor }), r => r.objects);
    if (!coins.length) return; // held only as an address balance, so there is nothing to tidy
    const objs = coins.map(c => ({ coinObjectId: c.objectId, balance: c.balance }));
    const meta = (await core.getCoinMetadata({ coinType: b.coinType }).catch(() => null))?.coinMetadata;
    const zeros = objs.filter(o => o.balance === "0").length;
    const tidy = zeros > 0 || objs.length - zeros > 1;
    found[i] = {
      type: b.coinType,
      sym: meta?.symbol || b.coinType.split("::").pop(),
      total: (Number(b.coinBalance) / 10 ** (meta?.decimals ?? 0)).toLocaleString(undefined, { maximumFractionDigits: 4 }),
      objs, zeros, tidy, act: tidy ? "tidy" : "none", auto: true, net: null, claimed: null,
    };
  });
  return found.filter(Boolean); // keeps the wallet's own order
}

// Objects with display data are treated as NFTs. Capped at 300 to keep the scan quick.
export async function scanNfts(client, owner) {
  const nfts = [];
  let cursor = null;
  do {
    const r = await client.core.listOwnedObjects({ owner, cursor, include: { display: true } });
    for (const o of r.objects) {
      const shown = o.display?.output;
      if (!shown || isCoinObject(o.type)) continue;
      nfts.push({ id: o.objectId, type: o.type, name: String(shown.name ?? o.type.split("::").pop()), act: "none" });
    }
    cursor = r.hasNextPage && nfts.length < 300 ? r.cursor : null;
  } while (cursor);
  return nfts;
}
