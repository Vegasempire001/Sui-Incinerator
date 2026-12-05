import { listWallets, onWalletsChange, connect, signAndExecute } from "../src/wallet.js";
import { makeClient } from "../src/scan.js";
import { publishTx, mintTx, findTestCoin } from "./labtx.js";

const $ = s => document.querySelector(s);
const say = (t, kind = "") => { $("#msg").textContent = t; $("#msg").className = kind; };
const guard = fn => async () => { try { await fn(); } catch (e) { say(e.message || String(e), "err"); } };
const store = (() => { try { return window.localStorage; } catch { return null; } })();
const client = makeClient("testnet");
let wallet = null, account = null, coin = null, stop = () => {};
const key = () => `lab:coin:${account.address}`;
const clamp = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));

function refresh() {
  $("#create").disabled = !account;
  $("#mint").disabled = !coin;
  $("#coininfo").textContent = coin ? `Test coin ready: ${coin.type.slice(0, 12)}…::testcoin::TESTCOIN` : "";
}

async function waitFor(digest) {
  for (let i = 0; i < 10; i++) {
    try { return await client.core.getTransaction({ digest, include: { effects: true, objectTypes: true } }); }
    catch { await new Promise(r => setTimeout(r, 1000)); }
  }
  throw new Error("The transaction went through, but I couldn't read it back yet. Wait a few seconds and press the button again only if you didn't see a digest.");
}

function closePicker() { stop(); stop = () => {}; $("#picker").hidden = true; $("#picker").replaceChildren(); }
function openPicker() {
  const draw = () => {
    const el = $("#picker");
    el.replaceChildren();
    for (const w of listWallets()) {
      const b = document.createElement("button");
      b.className = "pick";
      b.textContent = w.name;
      b.onclick = guard(async () => {
        closePicker();
        account = await connect(w);
        wallet = w;
        coin = null;
        try { coin = JSON.parse(store?.getItem(key()) || "null"); } catch { coin = null; }
        const a = account.address;
        $("#who").textContent = `${w.name}: ${a.slice(0, 6)}…${a.slice(-4)}`;
        $("#who").hidden = false;
        say("Connected. Make sure your wallet is set to Testnet.", "ok");
        refresh();
      });
      el.append(b);
    }
    const c = document.createElement("button");
    c.className = "pick cancel";
    c.textContent = listWallets().length ? "Cancel" : "No Sui wallet found. Install one, then reload.";
    c.onclick = closePicker;
    el.append(c);
    el.hidden = false;
  };
  stop = onWalletsChange(draw);
  draw();
}
$("#connect").onclick = openPicker;

$("#create").onclick = guard(async () => {
  say("Approve the publish request in your wallet…");
  const res = await signAndExecute(wallet, account, "testnet", publishTx(account.address));
  say("Published. Reading the result…");
  const r = await waitFor(res.digest);
  const t = r.Transaction ?? r.FailedTransaction;
  if (!t.status.success) throw new Error("The publish failed. Check you have testnet SUI and the wallet is on Testnet.");
  coin = findTestCoin(t.objectTypes);
  if (!coin) throw new Error("Published, but I couldn't find the new coin. Check the transaction in an explorer.");
  try { store?.setItem(key(), JSON.stringify(coin)); } catch { /* storage unavailable */ }
  say("Test coin created. Now mint some.", "ok");
  refresh();
});

$("#mint").onclick = guard(async () => {
  const live = clamp($("#nlive").value, 40), empty = clamp($("#nzero").value, 20);
  say("Approve the mint request in your wallet…");
  const res = await signAndExecute(wallet, account, "testnet", mintTx({ coinType: coin.type, cap: coin.cap, live, empty, sender: account.address }));
  say(`Minted ${live} coins with a balance and ${empty} empty ones. Transaction ${res.digest}. Now open the main page and scan your address.`, "ok");
});

refresh();
