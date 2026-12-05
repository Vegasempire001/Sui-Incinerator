# Ashback (formerly Sui Incinerator)

A wallet cleanup tool for Sui. It merges duplicate coin objects and deletes empty ones to recover storage deposits, and can burn coins and NFTs to a dead address. Optional service fee (20% to the platform, or 10% plus 20% to a referrer), referral links and burn-to-earn campaigns.

## Run it
There is no build step, but it must be served over HTTP (browsers block ES modules from `file://`).

    npx serve .

To deploy, upload the folder to any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages).

## Configure
Edit `src/config.js`: the `FEE` object (platform address and the platform and referrer shares) and the `CAMPAIGN` object (name, target type strings, points per object).
Library versions are pinned in the import map in `index.html`.

## Layout
    index.html        page and import map
    styles.css        theme (light and dark)
    src/config.js     settings you edit
    src/utils.js      small helpers
    src/wallet.js     wallet discovery, connect, sign
    src/scan.js       read coins and NFTs from the chain
    src/tx.js         build, preview and fee logic
    src/campaign.js   campaign claim line
    src/ui.js         rendering
    src/main.js       wiring
    tests/            unit tests (node:test)
    scripts/          testnet smoke check and build

## Preview locally
    npm run preview

Builds the site and serves it at http://localhost:3000 in one step. Extracting new files does not change the page by itself: the page comes from the `dist` folder, which only updates when you build, so use this command each time.

## Test
    npm install
    npm test

The unit tests cover transaction building (tidy, burn, chunking, fees, referrals), scanning (pagination, filtering) and the campaign claim line, using mocked chain responses. They need no network.

To check against a real network without signing anything:

    ADDRESS=0xYourAddress npm run smoke

Set `NETWORK=mainnet` to switch from testnet. The `@mysten/sui` version in `package.json` should match the one in the import map in `index.html`.

## Deploy
    npm run build

Writes the site to `dist/` with a Content-Security-Policy. See `DEPLOY.md` for GitHub Pages (with a test gate), Netlify, Cloudflare Pages and Vercel.

## Network access
Sui switched off its public JSON-RPC in 2026, so this tool uses the SDK's gRPC-Web client (`@mysten/sui/grpc`). The endpoints are listed in `RPC` in `src/config.js`. The public Sui nodes are rate-limited development endpoints; for a busy launch, put a provider's gRPC-Web URL there. The build adds those hosts to the Content-Security-Policy automatically.

## Notes
- Test on testnet first. This has not been run against a live network.
- Burning returns no refund. Only Tidy does.
- Never ship with a fee unless it is disclosed clearly to users.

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
