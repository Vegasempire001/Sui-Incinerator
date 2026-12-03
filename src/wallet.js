import { getWallets } from "@wallet-standard/app";

const supported = w => w.features["sui:signAndExecuteTransaction"] || w.features["sui:signAndExecuteTransactionBlock"];

export const listWallets = () => getWallets().get().filter(supported);
export const onWalletsChange = cb => getWallets().on("register", cb);

export async function disconnect(wallet) {
  try { await wallet.features["standard:disconnect"]?.disconnect(); } catch { /* not every wallet supports it */ }
}

export async function connect(wallet) {
  const r = await wallet.features["standard:connect"].connect();
  return (r.accounts && r.accounts[0]) || wallet.accounts[0];
}

export async function signAndExecute(wallet, account, network, tx) {
  const chain = `sui:${network}`;
  const f = wallet.features["sui:signAndExecuteTransaction"];
  if (f) return f.signAndExecuteTransaction({ transaction: tx, account, chain });
  return wallet.features["sui:signAndExecuteTransactionBlock"]
    .signAndExecuteTransactionBlock({ transactionBlock: tx, account, chain });
}
