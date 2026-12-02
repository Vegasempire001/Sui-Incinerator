import { CAMPAIGN } from "./config.js";
import { esc, hitsTarget } from "./utils.js";

export const $ = s => document.querySelector(s);
export const say = (t, kind = "") => { $("#msg").textContent = t; $("#msg").className = kind; };

const badge = t => hitsTarget(t) ? '<span class="badge">Campaign</span>' : "";
const row = (left, mid, i, options, selected, label) => `
  <div class="row">
    <div>${left}</div><div>${mid}</div>
    <select data-i="${i}" aria-label="${esc(label)}">
      ${options.map(([v, t]) => `<option value="${v}"${v === selected ? " selected" : ""}>${t}</option>`).join("")}
    </select>
  </div>`;
const bind = (el, list, onChange) => el.querySelectorAll("select").forEach(s =>
  s.onchange = () => { list[+s.dataset.i].act = s.value; onChange(); });

export function renderWallets(wallets) {
  $("#wal").innerHTML = wallets.map((w, i) => `<option value="${i}">${esc(w.name)}</option>`).join("");
}

export function renderBanner() {
  if (!CAMPAIGN.targets.length) return;
  $("#camp").hidden = false;
  $("#camp").textContent = `Campaign: ${CAMPAIGN.name || "Burn campaign"}. Burn the marked items to earn ${CAMPAIGN.pointsPerObject} point per object, then share your transaction link as proof.`;
}

export function render({ groups, nfts }, onChange) {
  const list = $("#list"), nl = $("#nfts");
  list.hidden = !groups.length;
  $("#out").hidden = !groups.length && !nfts.length;
  $("#nfth").hidden = nl.hidden = !nfts.length;

  list.innerHTML = groups.map((g, i) => row(
    `<div class="sym">${esc(g.sym)}${badge(g.type)}</div><div class="meta">${esc(g.type.split("::")[0].slice(0, 12))}…</div>`,
    `<div>${g.total}</div><div class="meta">${g.objs.length} objects, ${g.zeros} empty</div>`,
    i, [["none", "Leave alone"], ...(g.tidy ? [["tidy", "Tidy (refund)"]] : []), ["burn", "Burn (no refund)"]],
    g.act, `Action for ${g.sym}`)).join("");
  nl.innerHTML = nfts.map((n, i) => row(
    `<div class="sym">${esc(n.name)}${badge(n.type)}</div><div class="meta">${esc(n.type.split("::").slice(-2).join("::"))}</div>`,
    `<div class="meta">${esc(n.id.slice(0, 10))}…</div>`,
    i, [["none", "Leave alone"], ["burn", "Burn (no refund)"]], n.act, `Action for ${n.name}`)).join("");

  bind(list, groups, onChange);
  bind(nl, nfts, onChange);
}
