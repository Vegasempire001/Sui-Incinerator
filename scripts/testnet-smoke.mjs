// Read-only check against a real network. Signs and sends nothing.
//   ADDRESS=0x... npm run smoke        (NETWORK=mainnet to switch; default testnet)
import { makeClient, scanCoins, scanNfts } from "../src/scan.js";
import { buildTx, preview } from "../src/tx.js";

const owner = process.env.ADDRESS;
if (!owner) { console.error("Usage: ADDRESS=0x... npm run smoke"); process.exit(1); }

const client = makeClient(process.env.NETWORK || "testnet");
const groups = await scanCoins(client, owner);
const nfts = await scanNfts(client, owner);
console.log(`${groups.length} coin types, ${nfts.length} NFTs`);
for (const g of groups) console.log(`- ${g.sym}: ${g.objs.length} objects, ${g.zeros} empty, default action: ${g.act}`);

try {
  const r = await preview(client, buildTx({ groups, nfts, sender: owner }), owner);
  console.log(r.detail, `\nNet: ${r.net.toFixed(5)} SUI`);
} catch (e) {
  console.log(e.message === "Nothing selected." ? "Nothing to tidy in this wallet." : "Preview failed: " + e.message);
}
