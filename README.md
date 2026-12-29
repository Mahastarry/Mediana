# Mediana 🛡️

**A multi-oracle price guard for Soroban: if the feeds can't be trusted, no price is returned.**

Mediana reads Reflector, RedStone and Chainlink, drops stale or outlying readings, and returns the median only when at least 2 of 3 sources agree.

[Live demo](<YOUR_DEMO_URL>) · [90s video](<YOUR_VIDEO_URL>) · [Contract on testnet](<EXPLORER_LINK>)

## Verify it on testnet

| What | Proof |
| --- | --- |
| Mediana contract | `<CONTRACT_ID>` |
| Normal read returns a median | `<TX_HASH>` |
| Stale feed is dropped | `<TX_HASH>` |
| Outlier is excluded | `<TX_HASH>` |
| No quorum, call reverts | `<TX_HASH>` |

## Who it's for

Teams building lending pools, vaults and stablecoins on Stellar. A protocol that trusts one feed inherits that feed's outages and bad prints. A wrong price can trigger unfair liquidations or bad loans.

## How it works

```text
Reflector ─┐
RedStone  ─┼─► staleness filter ─► deviation filter ─► quorum check ─► median
Chainlink ─┘
```

1. A reading older than `max_staleness_secs` is dropped.
2. A reading more than `max_deviation_bps` from the median is excluded.
3. If fewer than 2 readings remain, the call reverts.
4. Otherwise the median of the remaining readings is returned.

| Scenario | Result |
| --- | --- |
| All three fresh and in agreement | Median of three |
| One feed stale | Median of the other two |
| One feed spikes 25% | Spike excluded, median of the other two |
| Two feeds stale, or no two agree | Revert |

## Use it

```rust
let guard = MedianaClient::new(&env, &mediana_contract_id);
let price = guard.get_safe_price(&asset_symbol); // reverts without quorum
```

## Run it

Requirements: `<RUST_VERSION>`, `<STELLAR_CLI_VERSION>`

```bash
git clone <YOUR_REPO_URL>
cd mediana
stellar contract build
cargo test
```

Call the deployed contract:

```bash
stellar contract invoke --id <CONTRACT_ID> --source <YOUR_KEY> --network testnet \
  -- get_safe_price --asset_symbol <SYMBOL>
```

## What's real and what's simulated

- **Live on testnet:** `<which feeds the contract actually reads>`
- **Simulated:** `<mock feeds used by the attack demo>`
- **Not done yet:** `<unfinished items>`
- **Audit:** not audited. Do not use with real funds.

## Limits

- Oracles can share upstream market data, so agreement does not prove a price is correct.
- A halt protects against bad prices but can also delay legitimate actions such as liquidations.

Built for Stellar Hacks: Full Orbit.
