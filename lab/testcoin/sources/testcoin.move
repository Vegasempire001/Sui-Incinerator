// A throwaway coin for testing the Sui Incinerator on testnet. It has no value.
module testcoin::testcoin;

use sui::coin;

public struct TESTCOIN has drop {}

fun init(witness: TESTCOIN, ctx: &mut TxContext) {
    let (treasury, metadata) = coin::create_currency(
        witness, 6, b"TST", b"Test coin", b"Throwaway coin for testing the Sui Incinerator", option::none(), ctx,
    );
    transfer::public_freeze_object(metadata);
    transfer::public_transfer(treasury, ctx.sender());
}
