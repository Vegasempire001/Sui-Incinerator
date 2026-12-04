import { CAMPAIGN } from "./config.js";
import { esc, hitsTarget } from "./utils.js";
import { classifyGroup } from "./classify.js";

export const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
export const say = (t, kind = "") => { $("#msg").textContent = t; $("#msg").className = kind; };

const badge = t => hitsTarget(t) ? '<span class="badge">Campaign</span>' : "";
const chip = ({ label, risk }) => `<span class="chip ${risk}">${label}</span>`;
const netText = g => g.claimed === null ? "" : `<div class="meta">+${g.claimed.toFixed(5)} SUI if tidied${g.net <= 0 ? " (gas would cost more)" : ""}</div>`;
const row = (left, mid, i, options, selected, label) => `
  <div class="row">
    <div>${left}</div><div>${mid}</div>
    ${options.length < 2 ? '<div class="meta muted">Nothing to tidy</div>' : `<select data-i="${i}" aria-label="${esc(label)}">
      ${options.map(([v, t]) => `<option value="${v}"${v === selected ? " selected" : ""}>${t}</option>`).join("")}
    </select>`}
  </div>`;
const bind = (el, list, onChange) => el.querySelectorAll("select").forEach(s =>
  s.onchange = () => { Object.assign(list[+s.dataset.i], { act: s.value, auto: false }); onChange(); });

export function renderBanner() {
  if (!CAMPAIGN.targets.length) return;
  $("#camp").hidden = false;
  $("#camp").textContent = `Campaign: ${CAMPAIGN.name || "Burn campaign"}. Burn the marked items to earn ${CAMPAIGN.pointsPerObject} point per object, then share your transaction link as proof.`;
}

export function render({ groups, nfts, showBurn }, onChange) {
  const list = $("#list"), nl = $("#nfts");
  const showNfts = showBurn && nfts.length > 0;
  $("#rows").hidden = !groups.length && !nfts.length;
  $("#nfth").hidden = nl.hidden = !showNfts;

  list.innerHTML = groups.map((g, i) => row(
    `<div class="sym">${esc(g.sym)}${badge(g.type)}${chip(classifyGroup(g))}</div><div class="meta">${esc(g.type.split("::")[0].slice(0, 12))}…</div>`,
    `<div>${g.total}</div><div class="meta">${g.objs.length} objects, ${g.zeros} empty</div>${netText(g)}`,
    i, [["none", "Leave alone"], ...(g.tidy ? [["tidy", "Tidy (refund)"]] : []), ...(showBurn ? [["burn", "Burn (no refund)"]] : [])],
    g.act, `Action for ${g.sym}`)).join("");
  nl.innerHTML = showNfts ? nfts.map((n, i) => row(
    `<div class="sym">${esc(n.name)}${badge(n.type)}${chip({ label: "Check first", risk: "check" })}</div><div class="meta">${esc(n.type.split("::").slice(-2).join("::"))}</div>`,
    `<div class="meta">${esc(n.id.slice(0, 10))}…</div>`,
    i, [["none", "Leave alone"], ["burn", "Burn (no refund)"]], n.act, `Action for ${n.name}`)).join("") : "";

  bind(list, groups, onChange);
  bind(nl, nfts, onChange);
}

// Built with DOM calls, not innerHTML, because wallet names and icons come from browser extensions.
export function showPicker(wallets, onPick, onCancel) {
  const el = $("#picker");
  el.replaceChildren();
  for (const w of wallets) {
    const b = document.createElement("button");
    b.className = "pick";
    if (typeof w.icon === "string" && w.icon.startsWith("data:image/")) {
      const img = document.createElement("img");
      Object.assign(img, { src: w.icon, alt: "", width: 24, height: 24 });
      b.append(img);
    }
    b.append(document.createTextNode(w.name));
    b.onclick = () => onPick(w);
    el.append(b);
  }
  if (!wallets.length) {
    const p = document.createElement("p");
    p.className = "note pad";
    p.textContent = "No Sui wallet found. Install one, such as Slush, then reload this page.";
    el.append(p);
  }
  const c = document.createElement("button");
  c.className = "pick cancel";
  c.textContent = "Cancel";
  c.onclick = onCancel;
  el.append(c);
  el.hidden = false;
  el.querySelector("button")?.focus();
}

export function hidePicker() {
  $("#picker").hidden = true;
  $("#picker").replaceChildren();
}

export function setConnected(account, wallet) {
  const a = account.address;
  $("#acct").textContent = `${wallet.name}: ${a.slice(0, 6)}…${a.slice(-4)}`;
  $("#hacct").textContent = `${wallet.name} · ${a.slice(0, 6)}…${a.slice(-4)}`;
  $("#hacct").hidden = false;
  $("#acct").hidden = $("#disconnect").hidden = false;
  $$(".js-connect").forEach(b => { b.hidden = true; });
  $("#net").disabled = true; // the network is fixed for a connection
}

export function setDisconnected() {
  $("#hacct").hidden = true;
  $("#acct").hidden = $("#disconnect").hidden = true;
  $$(".js-connect").forEach(b => { b.hidden = false; });
  $("#net").disabled = false;
}

export function showPlan(plan) {
  $("#plan").replaceChildren(...(plan?.lines || []).map(t => Object.assign(document.createElement("li"), { textContent: t })));
  $("#plan").hidden = !plan?.lines.length;
  $("#confirmrow").hidden = !plan?.hasBurn;
}

export function clearResults() {
  $("#amt").textContent = "0";
  ["#detail", "#feeline", "#claim"].forEach(s => { $(s).textContent = ""; });
  $("#run").disabled = true;
  showPlan(null);
}
