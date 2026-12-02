# Sui Incinerator

A wallet cleanup tool for Sui. It merges duplicate coin objects and deletes empty ones to recover storage deposits, and can burn coins and NFTs to a dead address. Optional service fee, referral links and burn-to-earn campaigns.

## Run it
There is no build step, but it must be served over HTTP (browsers block ES modules from `file://`).

    npx serve .

To deploy, upload the folder to any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages).

## Configure
Edit `src/config.js`: the `FEE` object (address, rate, referral share) and the `CAMPAIGN` object (name, target type strings, points per object).
Library versions are pinned in the import map in `index.html`.

## Layout
    index.html        page and import map
    styles.css        theme (light and dark)
    src/config.js     settings you edit
    src/utils.js      small helpers
    src/wallet.js     wallet discovery, connect, sign
    src/scan.js       read coins and NFTs from the chain
    src/tx.js         build, preview and fee logic
    src/campaign.js   claim line and on-chain verifier
    src/ui.js         rendering
    src/main.js       wiring
    tests/            unit tests (node:test)
    scripts/          testnet smoke check and build

## Test
    npm install
    npm test

The unit tests cover transaction building (tidy, burn, chunking, fees, referrals), scanning (pagination, filtering) and the campaign verifier, using mocked chain responses. They need no network.

To check against a real network without signing anything:

    ADDRESS=0xYourAddress npm run smoke

Set `NETWORK=mainnet` to switch from testnet. The `@mysten/sui` version in `package.json` should match the one in the import map in `index.html`.

## Deploy
    npm run build

Writes the site to `dist/` with a Content-Security-Policy. See `DEPLOY.md` for GitHub Pages (with a test gate), Netlify, Cloudflare Pages and Vercel.

## Notes
- Test on testnet first. This has not been run against a live network.
- Burning returns no refund. Only Tidy does.
- Never ship with a fee unless it is disclosed clearly to users.
