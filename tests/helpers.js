export const id = n => "0x" + n.toString(16).padStart(64, "0");
export const coin = (n, bal) => ({ coinObjectId: id(n), balance: String(bal) });
export const cmds = (tx, kind) => tx.getData().commands.filter(c => c.$kind === kind);
// Raw bytes of every pure input (amounts are 8 bytes, addresses are 32).
export const pures = tx => tx.getData().inputs.filter(i => i.Pure).map(i => Buffer.from(i.Pure.bytes, "base64"));
export const u64s = tx => pures(tx).filter(b => b.length === 8).map(b => b.readBigUInt64LE());
export const addrs = tx => pures(tx).filter(b => b.length === 32).map(b => "0x" + b.toString("hex"));
