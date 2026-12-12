import { makeClient, scanCoins, scanNfts } from "./scan.js";
import { listWallets, onWalletsChange, connect, disconnect, signAndExecute } from "./wallet.js";
import { buildTx, preview, feeFor, estimateGroup, actualNet } from "./tx.js";
import { claimLine } from "./campaign.js";
import { describePlan } from "./classify.js";
import { loadStats, addStats, statsLine } from "./stats.js";
import { pool, norm, toAddress, looksSecret, referralLink } from "./utils.js";
import { $, say, render, renderBanner, showPicker, hidePicker, setConnected, setDisconnected, clearResults, showPlan } from "./ui.js";

const ref = toAddress(new URLSearchParams(location.search).get("ref") || "") || "";
// owner = the address being looked at (anyone's); account = the connected wallet, if any.
const state = { owner: null, wallet: null, account: null, client: null, groups: [], nfts: [], fee: 0, split: null, plan: null, showBurn: false };
const network = () => $("#net").value;
const store = (() => { try { return window.localStorage; } catch { return null; } })();
const showStats = () => { $("#stats").textContent = statsLine(loadStats(store, network())); };
const guard = fn => async () => { try { await fn(); } catch (e) { say(e.message || String(e), "err"); } };

// Claiming needs the connected wallet to be the scanned address, a plan, and (for burns) a ticked box.
const connectedHere = () => !!state.account && !!state.owner && norm(state.account.address) === norm(state.owner);
const syncRun = () => { $("#run").disabled = !(connectedHere() && state.plan && (!state.plan.hasBurn || $("#confirm").checked)); };
$("#confirm").onchange = syncRun;

// Re-simulates the chosen actions for the scanned address and updates the headline number.
let seq = 0;
async function refreshPreview() {
  const mine = ++seq;
  Object.assign(state, { plan: null, fee: 0, split: null });
  clearResults();
  $("#amt").textContent = "…";
  const tx = buildTx({ ...state, sender: state.owner });
  if (!tx.getData().commands.length) { $("#amt").textContent = "0"; $("#detail").textContent = "Nothing is selected to clean up."; return; }
  try {
    const { net, claimed, detail } = await preview(state.client, tx, state.owner);
    if (mine !== seq) return;
    const { split, total, text } = feeFor(claimed, ref, state.owner, net);
    Object.assign(state, { split, fee: total, plan: describePlan(state) });
    $("#amt").textContent = (claimed - total / 1e9).toFixed(5);
    $("#detail").textContent = detail;
    $("#feeline").textContent = text;
    showPlan(state.plan);
    $("#confirm").checked = false;
    syncRun();
  } catch (e) {
    if (mine === seq) { $("#amt").textContent = "0"; $("#detail").textContent = ""; say(e.message || String(e), "err"); }
  }
}

// Any change to the selections.
const onChange = () => { refreshPreview(); };

async function scanAddress(owner) {
  Object.assign(state, { owner, client: makeClient(network()), plan: null });
  say("Scanning…");
  [state.groups, state.nfts] = await Promise.all([scanCoins(state.client, owner), scanNfts(state.client, owner)]);
  render(state, onChange);
  $("#out").hidden = false;
  $("#amt").textContent = "…";
  $("#detail").textContent = "Working out what you’d receive…";
  showStats();
  await estimate(owner);
  await refreshPreview();
  revealResults();
}

// Brings the result into view if it is off-screen, so a scan never looks like it did nothing.
function revealResults() {
  const top = $("#out").getBoundingClientRect().top;
  if (top > window.innerHeight * 0.6 || top < 70) {
    $("#out").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
}

// Simulates each tidy-able row alone, so the page shows which ones return more than they cost.
async function estimate(owner) {
  const rows = state.groups.filter(g => g.tidy);
  if (!rows.length) {
    say(state.groups.length ? "Nothing to tidy here. Every coin type is a single coin with a balance." : "No coins other than SUI in this wallet.", "ok");
    return;
  }
  say("Estimating refunds…");
  await pool(rows, 3, async g => {
    try { Object.assign(g, await estimateGroup(state.client, g, owner)); } catch { g.net = null; g.claimed = null; }
    if (g.auto && g.net !== null && g.net <= 0) g.act = "none"; // costs more than it returns
  });
  if (state.owner !== owner) return;
  render(state, onChange);
  say(`${rows.length} coin type${rows.length > 1 ? "s" : ""} can be tidied. Rows with a + return more than they cost.`);
}

$("#scan").onclick = guard(async () => {
  const raw = $("#addr").value;
  if (looksSecret(raw)) {
    $("#addr").value = "";
    return say("That looks like a seed phrase or private key. Never paste those anywhere. Paste only your public wallet address, which starts with 0x.", "err");
  }
  const owner = toAddress(raw);
  if (!owner) return say("That isn’t a valid Sui address. It starts with 0x followed by up to 64 letters and numbers.", "err");
  const btn = $("#scan"), label = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = "Scanning…";
  try { await scanAddress(owner); } finally { btn.innerHTML = label; btn.disabled = false; }
});
$("#addr").onkeydown = e => { if (e.key === "Enter") $("#scan").click(); };

// Changing network (only possible while disconnected) clears the previous scan.
$("#net").onchange = () => {
  seq++;
  Object.assign(state, { owner: null, client: null, groups: [], nfts: [], fee: 0, plan: null });
  render(state, onChange);
  $("#out").hidden = true;
  $("#stats").textContent = "";
  clearResults();
  say("");
};

$("#showburn").onchange = () => {
  state.showBurn = $("#showburn").checked;
  if (!state.showBurn) {
    state.groups.forEach(g => { if (g.act === "burn") g.act = g.tidy ? "tidy" : "none"; });
    state.nfts.forEach(n => { n.act = "none"; });
  }
  render(state, onChange);
  refreshPreview();
};

// Wallets are not looked up at all until the person clicks Connect.
let stopWatching = () => {};
function closePicker() {
  stopWatching();
  stopWatching = () => {};
  hidePicker();
}

const pick = wallet => guard(async () => {
  closePicker();
  const account = await connect(wallet);
  Object.assign(state, { wallet, account });
  setConnected(account, wallet);
  if (!state.owner || norm(account.address) !== norm(state.owner)) {
    const hadScan = !!state.owner;
    $("#addr").value = account.address;
    await scanAddress(account.address);
    if (hadScan) say("Your connected wallet differs from the address you scanned, so your wallet was scanned instead.");
  } else {
    syncRun();
    say(state.plan ? "Wallet connected. Review the amount above, then click Clean up." : "Wallet connected. There is nothing selected to clean up.", "ok");
  }
  if ($("#refaddr") && !$("#refaddr").value) $("#refaddr").value = account.address;
})();

function openPicker() {
  const show = () => showPicker(listWallets(), pick, closePicker);
  stopWatching = onWalletsChange(show); // wallets that finish loading while the list is open
  show();
}
document.querySelectorAll(".js-connect").forEach(b => { b.onclick = openPicker; });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#picker").hidden) closePicker(); });

$("#disconnect").onclick = guard(async () => {
  await disconnect(state.wallet);
  Object.assign(state, { wallet: null, account: null });
  setDisconnected();
  syncRun();
  say("Disconnected. The scan results above are still shown.");
});

$("#run").onclick = guard(async () => {
  if (!connectedHere()) return;
  const sender = state.account.address;
  const { objects } = describePlan(state);
  const tx = buildTx({ ...state, ref, sender });
  const res = await signAndExecute(state.wallet, state.account, network(), tx);
  $("#run").disabled = true;
  $("#claim").textContent = claimLine(sender, state.groups, state.nfts, res.digest);
  say("Confirming on-chain…");
  const net = await actualNet(state.client, res.digest, state.fee);
  if (net !== null) addStats(store, network(), { sui: net, objects });
  await scanAddress(state.owner);
  say("Done. Transaction " + res.digest + (net !== null ? ` Net ${net.toFixed(5)} SUI.` : ""), "ok");
});


renderBanner();

// Respect reduced-motion settings: freeze the hero animation on a still frame.
if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelector(".hero-art svg")?.pauseAnimations();

// Referral link maker. The section only exists when a fee wallet is set.
if ($("#refaddr")) {
  const note = text => { $("#refnote").textContent = text; };
  $("#refmake").onclick = () => {
    const raw = $("#refaddr").value;
    if (looksSecret(raw)) { $("#refaddr").value = ""; return note("That looks like a seed phrase or private key. Never paste those anywhere. Paste only your public address."); }
    const a = toAddress(raw);
    if (!a) return note("That isn’t a valid Sui address. It starts with 0x followed by up to 64 letters and numbers.");
    $("#reflink").value = referralLink(location.href, a);
    $("#refout").hidden = false;
    note("Share this link. You earn when someone claims through it.");
  };
  $("#refcopy").onclick = async () => {
    try { await navigator.clipboard.writeText($("#reflink").value); note("Link copied."); }
    catch { $("#reflink").select(); note("Press Ctrl + C to copy the selected link."); }
  };
}
