// Everything you are meant to edit lives in this file.
export const FEE = {
  address: "0x639fa1081a51b1fde2c935f82f8d8dcee4cc405de0c299b03c498a447ab0a21f",              // platform wallet that receives fees. Leave empty for no fee, or set FEE_ADDRESS when you build.
  platformBps: 2000,        // platform share of the refund with no referrer (2000 = 20%); the user keeps the rest
  platformWithRefBps: 1000, // platform share when a referrer is present (10%)
  referrerBps: 2000,        // referrer share, paid in the same transaction (?ref=0x...) (20%)
};
export const CAMPAIGN = { name: "", targets: [], pointsPerObject: 1 }; // targets: full coin or NFT type strings

// Sui's public JSON-RPC is gone; the SDK now talks gRPC-Web. These public nodes are rate-limited
// development endpoints. For a busy public launch, swap in a provider's gRPC-Web URL.
export const RPC = {
  mainnet: "https://fullnode.mainnet.sui.io:443",
  testnet: "https://fullnode.testnet.sui.io:443",
};

export const DEAD = "0x000000000000000000000000000000000000000000000000000000000000dead";
export const SUI_TYPE = "0x2::sui::SUI";
export const CHUNK = 400;           // objects per command
export const MAX_COMMANDS = 1000;   // Sui limit per transaction
