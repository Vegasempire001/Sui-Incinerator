import { makeClient, scanCoins, scanNfts } from "./scan.js";
import { listWallets, onWalletsChange, connect, signAndExecute } from "./wallet.js";
import { buildTx, preview, feeFor } from "./tx.js";
import { claimLine, verifyDigests } from "./campaign.js";
import { CAMPAIGN } from "./config.js";
import { $, say, render, renderWallets, renderBanner } from "./ui.js";

const ref = new URLSearchParams(location.search).get("ref") || "";
const state = { wallets: [], wallet: null, account: null, client: null, groups: [], nfts: [], fee: 0 };
const network = () => $("#net").value;

// Any change to selections invalidates the last preview.
const onChange = () => { $("#run").disabled = true; };
const guard = fn => async () => { try { await fn(); } catch (e) { say(e.message || String(e), "err"); } };

async function scan() {
  const owner = state.account.address;
  state.groups = await scanCoins(state.client, owner);
  state.nfts = await scanNfts(state.client, owner);
  render(state, onChange);
  say(state.groups.length ? `${state.groups.length} coin types found. Choose an action for each.` : "No coins other than SUI in this wallet.",
      state.groups.length ? "" : "ok");
}

function refreshWallets() {
  state.wallets = listWallets();
  renderWallets(state.wallets);
}

$("#connect").onclick = guard(async () => {
  if (!state.wallets.length) return say("No Sui wallet found. Install a Sui wallet extension and reload.", "err");
  state.wallet = state.wallets[+$("#wal").value];
  state.account = await connect(state.wallet);
  state.client = makeClient(network());
  say("Scanning coins…");
  await scan();
});

$("#prev").onclick = guard(async () => {
  const tx = buildTx({ ...state, sender: state.account.address });
  const { net, detail } = await preview(state.client, tx, state.account.address);
  const { fee, text } = feeFor(net, ref);
  state.fee = fee;
  $("#amt").textContent = net.toFixed(5);
  $("#detail").textContent = detail;
  $("#feeline").textContent = text;
  $("#run").disabled = false;
  say("Preview ready.", "ok");
});

$("#run").onclick = guard(async () => {
  const sender = state.account.address;
  const tx = buildTx({ ...state, fee: state.fee, ref, sender });
  const res = await signAndExecute(state.wallet, state.account, network(), tx);
  $("#run").disabled = true;
  $("#claim").textContent = claimLine(sender, state.groups, state.nfts, res.digest);
  await scan();
  say("Done. Transaction " + res.digest, "ok");
});

$("#verify").onclick = guard(async () => {
  if (!CAMPAIGN.targets.length) return say("Set CAMPAIGN.targets in src/config.js first.", "err");
  const digests = $("#digests").value.split("\n").map(x => x.trim()).filter(Boolean);
  $("#vout").textContent = await verifyDigests(makeClient(network()), digests);
});

refreshWallets();
onWalletsChange(refreshWallets);
renderBanner();
