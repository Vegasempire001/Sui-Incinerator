import { CAMPAIGN } from "./config.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export const esc = s => String(s).replace(/[&<>"]/g, c => ESC[c]);
export const validAddr = a => /^0x[0-9a-fA-F]{64}$/.test(a);
export const hitsTarget = t => CAMPAIGN.targets.some(x => t.includes(x));
export const sui = mist => (Number(mist) / 1e9).toFixed(5);
export const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));
