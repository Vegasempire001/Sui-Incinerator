// Builds a deployable copy of the site in dist/ and locks it down with a Content-Security-Policy.
//   npm run build          (DEFAULT_NETWORK=mainnet npm run build  to preselect mainnet)
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { FEE, CAMPAIGN, RPC } from "../src/config.js";
import { validAddr } from "../src/utils.js";

const fail = msg => { console.error("Build stopped: " + msg); process.exit(1); };
let html = readFileSync("index.html", "utf8");

// 1. The import map is the only inline script, and its library version must match the tested one.
const m = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
if (!m) fail("index.html has no import map.");
const mapVersion = JSON.parse(m[1]).imports["@mysten/sui/grpc"].match(/@mysten\/sui@([\d.]+)/)?.[1];
const testedVersion = JSON.parse(readFileSync("package.json", "utf8")).devDependencies["@mysten/sui"];
if (mapVersion !== testedVersion) fail(`import map uses @mysten/sui ${mapVersion} but tests ran against ${testedVersion}.`);

// 2. Config checks.
// The platform fee wallet comes from the FEE_ADDRESS build setting, or else from src/config.js.
const feeAddress = process.env.FEE_ADDRESS || FEE.address;
if (feeAddress && !validAddr(feeAddress)) fail("The fee wallet (FEE_ADDRESS or FEE.address) is not a valid Sui address.");
const feeOn = !!feeAddress && FEE.platformBps > 0;
if (FEE.platformBps > 5000 || FEE.platformWithRefBps + FEE.referrerBps > 5000) fail("fee settings take more than 50% of the refund. Check FEE in src/config.js.");
const pct = n => `${n / 100}%`;
if (feeOn) console.log(`Fee on: platform ${pct(FEE.platformBps)} (${pct(FEE.platformWithRefBps)} with a referrer, who gets ${pct(FEE.referrerBps)}) to ${feeAddress.slice(0, 10)}…  Make sure your page says so.`);
else console.log("Fee off: no fee will be charged.");
// The FAQ says a little fee is taken and gives the referral share, but not the platform's own share.
html = html.replace("<!--FEE_FAQ-->", feeOn
  ? ` We take a little fee from the total amount claimed. The exact amount is shown in SUI in the preview before you sign, and nothing is taken unless you come out ahead. If you arrived through a referral link, the person who referred you earns ${pct(FEE.referrerBps)} of the amount you claim.`
  : " No service fee is charged.");
html = html.replace("<!--REF_FAQ-->", feeOn
  ? `<details><summary>How do referrals work?</summary><p class="note">Add <code>?ref=</code> and your Sui address to the end of this site’s link. When someone claims through it, you earn ${pct(FEE.referrerBps)} of the amount they claim, sent straight to your wallet in the same transaction.</p></details>`
  : "");
if (CAMPAIGN.targets.length && !CAMPAIGN.name) console.warn("Warning: campaign has targets but no name.");

// 3. Network preselection.
const net = process.env.DEFAULT_NETWORK || "testnet";
if (!["testnet", "mainnet"].includes(net)) fail("DEFAULT_NETWORK must be testnet or mainnet.");
if (net === "mainnet") html = html.replace("<option>mainnet</option>", "<option selected>mainnet</option>");

// 4. Content-Security-Policy: only this site, esm.sh for libraries, and Sui RPC nodes.
const hash = createHash("sha256").update(m[1]).digest("base64");
const rpc = [...new Set(Object.values(RPC).map(u => new URL(u).origin))].join(" ");
const csp = `default-src 'none'; script-src 'self' https://esm.sh 'sha256-${hash}'; style-src 'self'; img-src 'self' data:; connect-src ${rpc}; base-uri 'none'; form-action 'none'`;
html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("src", "dist/src", { recursive: true });
if (process.env.FEE_ADDRESS) { // bake the fee wallet from the build setting into the built copy only
  const p = "dist/src/config.js", c = readFileSync(p, "utf8");
  if (!/address: "[^"]*"/.test(c)) fail("could not find the fee address in src/config.js.");
  writeFileSync(p, c.replace(/address: "[^"]*"/, `address: "${feeAddress}"`));
}
cpSync("styles.css", "dist/styles.css");
writeFileSync("dist/index.html", html);
// Netlify and Cloudflare Pages read this file. frame-ancestors only works as a header, not in a meta tag.
writeFileSync("dist/_headers", `/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
`);
console.log(`Built dist/ (network default: ${net}).`);
