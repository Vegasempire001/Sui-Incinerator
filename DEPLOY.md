# Going live

The site is static, so any static host works. Every option below runs `npm run build`, which writes the deployable site to `dist/` with a Content-Security-Policy that allows only this site, the `esm.sh` libraries, and Sui RPC nodes.

## Before you launch
0. Public Sui nodes are rate-limited. For anything beyond early testing, set a provider's gRPC-Web URL in `RPC` in `src/config.js`.
1. Run `ADDRESS=0xYourAddress npm run smoke` on testnet and check the numbers look right.
2. Do one real tidy on testnet through the page with your own wallet.
3. In `src/config.js`, set `FEE.address` to your platform wallet (leave it empty for no fee) and set your campaign. The FAQ text is generated from your fee settings when you build, and the preview always shows the exact fee before anyone signs.
4. Decide the default network. Testnet is preselected. Set `DEFAULT_NETWORK=mainnet` only after steps 1 and 2.
5. Use a domain you control and tell people the exact address. Fake copies of cleanup tools are the main risk to users.

## Option A: GitHub Pages (tests gate every deploy)
1. Push the project to a GitHub repository with the default branch named `main`.
2. Settings → Pages → Source: **GitHub Actions**.
3. Optional: Settings → Secrets and variables → Actions → Variables → add `DEFAULT_NETWORK` = `mainnet`.
4. Push. The workflow runs the tests, builds, and deploys only if they pass.
5. Custom domain: Settings → Pages → Custom domain.

GitHub Pages cannot send HTTP headers, so it relies on the CSP meta tag. It cannot block framing; Netlify and Cloudflare Pages can.

## Option B: Netlify or Cloudflare Pages
Connect the repository. Netlify reads `netlify.toml`. For Cloudflare Pages set build command `npm run build` and output directory `dist`. Add `DEFAULT_NETWORK` as an environment variable if you want mainnet. Both honour `dist/_headers`.

## Option C: Vercel
Import the repository. `vercel.json` sets the build and output folder.

## After changing the import map
Update the `@mysten/sui` version in `package.json` as well (the import map lists the `grpc` and `transactions` entries), then run `npm install` and `npm test`. The build refuses to run if the two versions differ.

## Platform fee wallet
The wallet that receives the platform's share is set at build time, so you don't have to edit code:

- **GitHub Pages:** repository Settings, Secrets and variables, Actions, Variables tab, add `FEE_ADDRESS` with your Sui address. The next push uses it.
- **Netlify, Cloudflare Pages, Vercel:** add an environment variable named `FEE_ADDRESS`.
- **Building on your own computer (Windows):** `set FEE_ADDRESS=0xYourAddress` then `npm run build`.
- **Or** put the address in `FEE.address` in `src/config.js`.

Leave it empty and no fee is charged, and the FAQ says so. The address is public, so it is a variable and not a secret. The build refuses an invalid address. Rates are in `FEE` in `src/config.js`: the platform share with and without a referrer, and the referrer share, all as a percentage of the amount claimed (before network gas). The FAQ names the referral share and says a little fee is taken, without stating the platform's own rate.

## Test coin lab (testnet, local only)
To test the fee and a real tidy you need a wallet holding duplicate and empty coins of a token other than SUI. The lab makes a worthless one:

    npm run lab

Then open http://localhost:3000/lab/lab.html, connect a testnet account, create the test coin, and mint some (default: 5 with a balance, 2 empty). Open the main page, scan that account's address, and try the cleanup. The lab is never included in the live site (`npm run build` leaves it out), and its Move source is in `lab/testcoin`.

## Cloudflare Pages with your own domain (ashback.app)
1. Buy the domain in Cloudflare (Domain Registration), turn on auto-renew and DNSSEC.
2. Workers & Pages, Create, **Pages** tab, Connect to Git, choose this repository, branch `main`, framework **None**.
3. Build command `npm ci && npm test && npm run build` (a failing test blocks the deploy). Build output directory `dist`.
4. Environment variables: `NODE_VERSION` = `20`, `FEE_ADDRESS` = your fee wallet, and `DEFAULT_NETWORK` = `mainnet` when you are ready.
5. After the first deploy, open the project, Custom domains, set up your domain, and wait for it to show Active. Turn on Always Use HTTPS under SSL/TLS.
6. Check the response headers include `content-security-policy` and `x-frame-options: DENY`.
Variables are read at build time, so after changing one, redeploy.

Cloudflare reads `wrangler.jsonc` to know it should publish the `dist` folder (the built site). Keep its `name` the same as the Worker's name in the dashboard. With that file present, Cloudflare no longer guesses the folder.

## Which service does what
Cloudflare builds and publishes the live site (ashback.app) on every push to `main`. The GitHub workflow in `.github/workflows/test.yml` only runs the tests and a build as a safety check, and no longer publishes to GitHub Pages.
