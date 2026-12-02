# Going live

The site is static, so any static host works. Every option below runs `npm run build`, which writes the deployable site to `dist/` with a Content-Security-Policy that allows only this site, the `esm.sh` libraries, and Sui RPC nodes.

## Before you launch
1. Run `ADDRESS=0xYourAddress npm run smoke` on testnet and check the numbers look right.
2. Do one real tidy on testnet through the page with your own wallet.
3. In `src/config.js`, set your fee (or leave the address empty for no fee) and your campaign. If you charge a fee, say so on the page.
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
Update the `@mysten/sui` version in `package.json` as well, then run `npm install` and `npm test`. The build refuses to run if the two versions differ.
