# Mediana

**Multi-Oracle Price Guard for Stellar Soroban** — built for **Stellar Hacks: Full Orbit**.

Mediana is a lightweight oracle security layer that computes median price consensus across **Reflector**, **RedStone**, and **Chainlink**, protecting downstream lending protocols and stablecoins from stale feeds and flash-crash manipulation via strict on-chain circuit breakers.

---

## Why Mediana?

Single-oracle DeFi protocols fail catastrophically when one feed lags, gets manipulated, or spikes during low liquidity. Mediana enforces three deterministic safety invariants before returning any price:

1. **Median Consensus (`get_safe_median`)**  
   Sorts prices from all three feeds ascending and selects the median, neutralizing single-oracle outliers.
2. **Staleness Circuit Breaker (`ERR_STALE_PRICE`)**  
   Rejects the entire update if any feed timestamp exceeds the configured `max_age_secs` window (default: `300s`).
3. **Deviation Circuit Breaker (`ERR_DEVIATION_EXCEEDED`)**  
   Computes total spread in basis points (`((max - min) * 10,000) / median`) and reverts if it breaches `max_deviation_bps` (default: `500 bps` / ±5.00%).

---

## Interactive Terminal Features

- **Live Median Readout & Guard Status:** Real-time consensus pricing across `XLM/USD`, `USDC/EURC`, and `BTC/USD` with instant visual revert states.
- **Price Band Visualizer:** Interactive range track plotting Reflector, RedStone, and Chainlink relative to the emerald safe zone and crimson danger bounds.
- **Attack Simulator & Guardrails:**
  - Trigger a **Flash Crash (+35%)** to watch the deviation circuit breaker revert the transaction.
  - Trigger a **Stale Feed (6m old)** to test timestamp enforcement.
  - Dynamically tune `Max Deviation (bps)` and `Max Staleness (s)` sliders.
- **One-Click Contract Self-Test (3/3):** Automatically runs Healthy → Flash Crash → Stale Feed → Reset in sequence and verifies each guard invariant live.
- **Embedded Soroban Contract Viewer:** Inspect the Rust `MedianaGuard` contract directly from the header.

---

## Local Development

```bash
npm install
npm run dev
