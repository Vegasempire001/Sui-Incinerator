// Everything you are meant to edit lives in this file.
export const FEE = {
  address: "",       // your Sui address; leave empty to charge no fee
  bps: 500,          // fee as a share of the net refund, in basis points (500 = 5%)
  refShareBps: 2000, // share of the fee paid to a referrer (?ref=0x...)
};
export const CAMPAIGN = { name: "", targets: [], pointsPerObject: 1 }; // targets: full coin or NFT type strings

export const DEAD = "0x000000000000000000000000000000000000000000000000000000000000dead";
export const SUI_TYPE = "0x2::sui::SUI";
export const CHUNK = 400;           // objects per command
export const MAX_COMMANDS = 1000;   // Sui limit per transaction
