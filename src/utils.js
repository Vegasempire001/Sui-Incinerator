import { CAMPAIGN } from "./config.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export const esc = s => String(s).replace(/[&<>"]/g, c => ESC[c]);
// Accepts 0x plus 1 to 64 hex characters and returns the full-length lowercase address, or null.
export function toAddress(input) {
  const h = String(input).trim().replace(/^0x/i, "");
  return /^[0-9a-fA-F]{1,64}$/.test(h) ? "0x" + h.toLowerCase().padStart(64, "0") : null;
}
// A seed phrase (12+ words) or a Sui private key must never be pasted into a website.
export const looksSecret = s => /suiprivkey/i.test(s) || String(s).trim().split(/\s+/).length >= 12;
export const validAddr = a => /^0x[0-9a-fA-F]{64}$/.test(a);
export const sui = mist => (Number(mist) / 1e9).toFixed(5);
// Runs fn over items with at most n running at once.
export async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}
export const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

// The network returns full-length addresses (0x000…02::sui::SUI); people type short ones (0x2::sui::SUI).
// Normalising both sides lets them compare.
export const norm = s => String(s).toLowerCase().replace(/0x0+(?=[0-9a-f])/g, "0x");
export const isSuiCoin = t => norm(t) === "0x2::sui::sui";
export const isCoinObject = t => norm(t).startsWith("0x2::coin::coin<");
export const hitsTarget = t => CAMPAIGN.targets.some(x => norm(t).includes(norm(x)));

// The site's link with only ?ref=<address> on it, for sharing.
export function referralLink(href, address) {
  const u = new URL(href);
  u.search = "";
  u.hash = "";
  u.searchParams.set("ref", address);
  return u.toString();
}
