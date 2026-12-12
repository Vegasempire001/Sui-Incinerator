// Builds a deployable copy of the site in dist/ and locks it down with a Content-Security-Policy.
//   npm run build          (DEFAULT_NETWORK=mainnet npm run build  to preselect mainnet)
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { FEE, CAMPAIGN, RPC } from "../src/config.js";
import { validAddr } from "../src/utils.js";

const fail = msg => { console.error("Build stopped: " + msg); process.exit(1); };
let html = readFileSync("index.html", "utf8");

// 2. Config checks.
// The platform fee wallet comes from the FEE_ADDRESS build setting, or else from src/config.js.
const feeAddress = (process.env.FEE_ADDRESS || FEE.address).trim();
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
html = html.replace("<!--BUILD_STAMP-->", ` · Built ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`);
html = html.replace("<!--REF_FAQ-->", feeOn
  ? `<details><summary>How do referrals work?</summary><p class="note">Use the “Earn by referring” box on this page: paste your Sui address and copy your personal link. When someone claims through it, you earn ${pct(FEE.referrerBps)} of the amount they claim, paid to your wallet in the same transaction. Using your own link on your own wallet doesn’t count.</p></details>`
  : "");
html = html.replace("<!--REF_SECTION-->", feeOn
  ? `<section id="refer" class="refer" aria-labelledby="referh">
  <h2 id="referh">Earn by referring</h2>
  <p class="note">Share your personal link. When someone claims through it, you earn ${pct(FEE.referrerBps)} of the amount they claim, paid straight to your wallet in the same transaction.</p>
  <div class="bar">
    <input id="refaddr" type="text" autocomplete="off" spellcheck="false" placeholder="Your Sui address (0x…)" aria-label="Your Sui address for referral payouts">
    <button id="refmake">Create my link</button>
  </div>
  <div class="bar" id="refout" hidden>
    <input id="reflink" type="text" readonly aria-label="Your referral link">
    <button id="refcopy">Copy link</button>
  </div>
  <p class="note" id="refnote" role="status"></p>
</section>`
  : "");
if (CAMPAIGN.targets.length && !CAMPAIGN.name) console.warn("Warning: campaign has targets but no name.");

// 3. Network preselection.
const net = process.env.DEFAULT_NETWORK || "testnet";
if (!["testnet", "mainnet"].includes(net)) fail("DEFAULT_NETWORK must be testnet or mainnet.");
if (net === "mainnet") html = html.replace("<option>mainnet</option>", "<option selected>mainnet</option>");

// 4. Content-Security-Policy: scripts only from this site (the libraries are bundled in at build time), connections only to the Sui nodes.
const rpc = [...new Set(Object.values(RPC).map(u => new URL(u).origin))].join(" ");
const csp = `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src ${rpc}; base-uri 'none'; form-action 'none'`;
html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);

rmSync("dist", { recursive: true, force: true });
rmSync(".build", { recursive: true, force: true });
mkdirSync("dist");
// Bundle the app and its libraries into one file, so a visit loads one script instead of dozens from a third-party host.
cpSync("src", ".build/src", { recursive: true });
cpSync("lab", ".build/lab", { recursive: true });
if (process.env.FEE_ADDRESS?.trim()) { // bake the fee wallet from the build setting into the bundle only
  const p = ".build/src/config.js", c = readFileSync(p, "utf8");
  if (!/address: "[^"]*"/.test(c)) fail("could not find the fee address in src/config.js.");
  writeFileSync(p, c.replace(/address: "[^"]*"/, `address: "${feeAddress}"`));
}
const bundle = (entry, outfile) => build({ entryPoints: [entry], outfile, bundle: true, minify: true, format: "esm", target: "es2022", platform: "browser", legalComments: "none", logLevel: "warning" });
await bundle(".build/src/main.js", "dist/app.js");
html = html.replace('src="src/main.js"', 'src="app.js"');
cpSync("styles.css", "dist/styles.css");
cpSync("icons", "dist", { recursive: true }); // favicon and home-screen icons, at the site root
writeFileSync("dist/index.html", html);
if (process.argv.includes("--lab")) { // local testing only: the test coin lab is never part of the live site
  mkdirSync("dist/lab");
  await bundle(".build/lab/lab.js", "dist/lab/lab.js");
  writeFileSync("dist/lab/lab.html", readFileSync("lab/lab.html", "utf8")
    .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`));
  console.log("Test coin lab included at /lab/lab.html (testnet only).");
}
rmSync(".build", { recursive: true, force: true });
// Netlify and Cloudflare Pages read this file. frame-ancestors only works as a header, not in a meta tag.
writeFileSync("dist/_headers", `/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
`);
console.log(`Built dist/ (network default: ${net}).`);
