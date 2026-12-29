export type PairKey = 'XLM/USD' | 'USDC/EURC' | 'BTC/USD';

export type OracleId = 'reflector' | 'redstone' | 'chainlink';

export type FeedStatus = 'FRESH' | 'STALE' | 'OUTLIER';

export type GuardErrorCode = 'ERR_STALE_PRICE' | 'ERR_DEVIATION_EXCEEDED';

export interface PairConfig {
  key: PairKey;
  label: string;
  description: string;
  basePrice: number;
  decimals: number;
  symbol: string;
  defaultPrices: Record<OracleId, number>;
  defaultAges: Record<OracleId, number>;
  sliderStepPct: number;
}

export interface OracleMeta {
  id: OracleId;
  name: string;
  networkLabel: string;
  feedType: string;
  sourceNote: string;
  markerColor: string;
}

export interface OracleFeedState {
  id: OracleId;
  price: number;
  ageSecs: number;
}

export interface EvaluatedFeed extends OracleFeedState {
  meta: OracleMeta;
  deviationPct: number;
  deviationBps: number;
  status: FeedStatus;
  isStale: boolean;
  isOutlier: boolean;
}

export interface GuardLogLine {
  id: string;
  fn: string;
  args: string;
  result: string;
  tone: 'neutral' | 'safe' | 'error';
}

export interface GuardEvaluation {
  median: number;
  sortedPrices: [number, number, number];
  minPrice: number;
  maxPrice: number;
  spreadBps: number;
  spreadPct: number;
  freshCount: number;
  staleFeeds: EvaluatedFeed[];
  outlierFeeds: EvaluatedFeed[];
  feeds: EvaluatedFeed[];
  status: 'COMMITTED' | 'REVERTED';
  errorCode: GuardErrorCode | null;
  secondaryIssue: GuardErrorCode | null;
  summaryMessage: string;
  logLines: GuardLogLine[];
  simulatedTxHash: string;
}

export const TESTNET_CONTRACT_ID =
  'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

export const ORACLE_META: Record<OracleId, OracleMeta> = {
  reflector: {
    id: 'reflector',
    name: 'Reflector',
    networkLabel: 'Stellar Native',
    feedType: 'Simulated Testnet',
    sourceNote: 'On-ledger DEX VWAP publisher',
    markerColor: '#1F191A',
  },
  redstone: {
    id: 'redstone',
    name: 'RedStone',
    networkLabel: 'Pull Model',
    feedType: 'Simulated Testnet',
    sourceNote: 'Signed off-chain payload relay',
    markerColor: '#6E625E',
  },
  chainlink: {
    id: 'chainlink',
    name: 'Chainlink',
    networkLabel: 'Data Streams',
    feedType: 'Simulated Testnet',
    sourceNote: 'Decentralized committee median',
    markerColor: '#107A57',
  },
};

export const ORACLE_ORDER: OracleId[] = ['reflector', 'redstone', 'chainlink'];

export const PAIR_CONFIGS: Record<PairKey, PairConfig> = {
  'XLM/USD': {
    key: 'XLM/USD',
    label: 'XLM/USD',
    description: 'Stellar Lumens · US Dollar',
    basePrice: 0.1428,
    decimals: 4,
    symbol: '$',
    defaultPrices: {
      reflector: 0.1428,
      redstone: 0.1431,
      chainlink: 0.1425,
    },
    defaultAges: {
      reflector: 12,
      redstone: 18,
      chainlink: 9,
    },
    sliderStepPct: 0.25,
  },
  'USDC/EURC': {
    key: 'USDC/EURC',
    label: 'USDC/EURC',
    description: 'Circle USD · Circle Euro',
    basePrice: 0.924,
    decimals: 4,
    symbol: '€',
    defaultPrices: {
      reflector: 0.924,
      redstone: 0.9249,
      chainlink: 0.9231,
    },
    defaultAges: {
      reflector: 8,
      redstone: 14,
      chainlink: 11,
    },
    sliderStepPct: 0.25,
  },
  'BTC/USD': {
    key: 'BTC/USD',
    label: 'BTC/USD',
    description: 'Bitcoin · US Dollar',
    basePrice: 94820.5,
    decimals: 2,
    symbol: '$',
    defaultPrices: {
      reflector: 94820.5,
      redstone: 94945.2,
      chainlink: 94712.8,
    },
    defaultAges: {
      reflector: 15,
      redstone: 21,
      chainlink: 6,
    },
    sliderStepPct: 0.25,
  },
};

export const PAIR_KEYS: PairKey[] = ['XLM/USD', 'USDC/EURC', 'BTC/USD'];

export function createInitialFeeds(pairKey: PairKey): OracleFeedState[] {
  const cfg = PAIR_CONFIGS[pairKey];
  return ORACLE_ORDER.map((id) => ({
    id,
    price: cfg.defaultPrices[id],
    ageSecs: cfg.defaultAges[id],
  }));
}

export function formatPrice(price: number, pair: PairConfig): string {
  const formatted = price.toLocaleString('en-US', {
    minimumFractionDigits: pair.decimals,
    maximumFractionDigits: pair.decimals,
  });
  return `${pair.symbol}${formatted}`;
}

export function formatRawPrice(price: number, pair: PairConfig): string {
  return price.toFixed(pair.decimals);
}

export function formatAge(secs: number): string {
  const clamped = Math.max(0, Math.floor(secs));
  if (clamped < 60) {
    return `${clamped}s ago`;
  }
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return rem === 0 ? `${mins}m ago` : `${mins}m ${String(rem).padStart(2, '0')}s ago`;
}

export function formatDuration(secs: number): string {
  const clamped = Math.max(0, Math.floor(secs));
  if (clamped < 60) return `${clamped}s`;
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

export function formatSignedPct(pct: number): string {
  if (Math.abs(pct) < 0.005) return '0.00%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

/** Deterministic pseudo tx-hash for reproducible simulated Stellar tx previews */
function deriveTxHash(seed: string): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const p3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const p4 = ((h1 + h2) >>> 0).toString(16).padStart(8, '0');
  const p5 = (Math.imul(h1, 31) >>> 0).toString(16).padStart(8, '0');
  const p6 = (Math.imul(h2, 17) >>> 0).toString(16).padStart(8, '0');
  return `${p1}${p2}${p3}${p4}${p5}${p6}${p1}${p2}`;
}

export interface SafeMedianOutput {
  ok: boolean;
  median: number;
  sortedPrices: [number, number, number];
  minPrice: number;
  maxPrice: number;
  spreadBps: number;
  errorCode: GuardErrorCode | null;
  staleFeed: OracleFeedState | null;
  assertionLine: string;
}

/**
 * Exact client-side mirror of Soroban `MedianaGuard::get_safe_median`:
 * 1. Sort the 3 prices -> compute exact median
 * 2. Check staleness: if ANY feed age > max_age_secs -> ERR_STALE_PRICE
 * 3. Check spread: spread_bps = ((max - min) * 10000) / median > max_deviation_bps -> ERR_DEVIATION_EXCEEDED
 */
export function get_safe_median(
  feeds: OracleFeedState[],
  max_age_secs: number,
  max_deviation_bps: number
): SafeMedianOutput {
  const prices = feeds.map((f) => f.price);
  const sorted = [...prices].sort((a, b) => a - b) as [number, number, number];
  const minPrice = sorted[0];
  const median = sorted[1];
  const maxPrice = sorted[2];

  // Exact basis-point spread matching integer division in Soroban Rust
  const spreadBps = median > 0 ? Math.floor(((maxPrice - minPrice) * 10000) / median) : 0;

  // Step 2: Check staleness across all feeds
  const staleFeed = feeds.find((f) => f.ageSecs > max_age_secs) ?? null;
  if (staleFeed) {
    return {
      ok: false,
      median,
      sortedPrices: sorted,
      minPrice,
      maxPrice,
      spreadBps,
      errorCode: 'ERR_STALE_PRICE',
      staleFeed,
      assertionLine: `age(${staleFeed.id})=${staleFeed.ageSecs}s > max=${max_age_secs}s -> REVERT (ERR_STALE_PRICE)`,
    };
  }

  // Step 3: Check spread against max_deviation_bps
  if (spreadBps > max_deviation_bps) {
    return {
      ok: false,
      median,
      sortedPrices: sorted,
      minPrice,
      maxPrice,
      spreadBps,
      errorCode: 'ERR_DEVIATION_EXCEEDED',
      staleFeed: null,
      assertionLine: `spread=${spreadBps} bps > max=${max_deviation_bps} bps -> REVERT (ERR_DEVIATION_EXCEEDED)`,
    };
  }

  return {
    ok: true,
    median,
    sortedPrices: sorted,
    minPrice,
    maxPrice,
    spreadBps,
    errorCode: null,
    staleFeed: null,
    assertionLine: `spread=${spreadBps} bps <= max=${max_deviation_bps} bps -> COMMIT`,
  };
}

export function evaluateGuard(
  feeds: OracleFeedState[],
  pair: PairConfig,
  maxDeviationBps: number,
  maxStalenessSecs: number
): GuardEvaluation {
  const result = get_safe_median(feeds, maxStalenessSecs, maxDeviationBps);
  const { sortedPrices: sorted, minPrice, maxPrice, median, spreadBps } = result;
  const spreadPct = spreadBps / 100;
  const isDeviationExceeded = spreadBps > maxDeviationBps;

  const evaluated: EvaluatedFeed[] = feeds.map((feed) => {
    const deviationPct = median > 0 ? ((feed.price - median) / median) * 100 : 0;
    const deviationBps = Math.floor(Math.abs(deviationPct) * 100);
    const isStale = feed.ageSecs > maxStalenessSecs;
    const isExtreme = feed.price === minPrice || feed.price === maxPrice;
    const isOutlier =
      deviationBps > maxDeviationBps ||
      (isDeviationExceeded && isExtreme && deviationBps >= maxDeviationBps / 2);

    let status: FeedStatus = 'FRESH';
    if (isStale) {
      status = 'STALE';
    } else if (isOutlier) {
      status = 'OUTLIER';
    }

    return {
      ...feed,
      meta: ORACLE_META[feed.id],
      deviationPct,
      deviationBps,
      status,
      isStale,
      isOutlier,
    };
  });

  const staleFeeds = evaluated.filter((f) => f.isStale);
  const outlierFeeds = evaluated.filter((f) => f.isOutlier);
  const freshCount = evaluated.length - staleFeeds.length;

  const status: 'COMMITTED' | 'REVERTED' = result.ok ? 'COMMITTED' : 'REVERTED';
  const errorCode = result.errorCode;
  const secondaryIssue: GuardErrorCode | null =
    errorCode === 'ERR_STALE_PRICE' && isDeviationExceeded ? 'ERR_DEVIATION_EXCEEDED' : null;

  let summaryMessage =
    'All three oracle quotes are fresh and aligned inside the ±' +
    `${(maxDeviationBps / 100).toFixed(2)}% guard band. Downstream lending collateral updates may settle safely.`;

  if (errorCode === 'ERR_STALE_PRICE') {
    const names = staleFeeds.map((f) => `${f.meta.name} (${formatAge(f.ageSecs)})`).join(', ');
    summaryMessage = `Atomic revert executed before state mutation: ${names} exceeded max age of ${maxStalenessSecs}s, blocking stale-price liquidation arbitrage.`;
  } else if (errorCode === 'ERR_DEVIATION_EXCEEDED') {
    const worst = [...evaluated].sort((a, b) => b.deviationBps - a.deviationBps)[0];
    summaryMessage = `Atomic revert executed before settlement: ${worst.meta.name} deviated ${formatSignedPct(worst.deviationPct)} from median (spread ${spreadBps} bps > ${maxDeviationBps} bps cap).`;
  }

  const rawSorted = sorted.map((p) => formatRawPrice(p, pair)).join(', ');
  const medianRaw = formatRawPrice(median, pair);

  const logLines: GuardLogLine[] = [
    {
      id: 'median',
      fn: 'sort_median',
      args: `[${rawSorted}]`,
      result: medianRaw,
      tone: 'neutral',
    },
  ];

  if (staleFeeds.length > 0) {
    const culprit = staleFeeds[0];
    logLines.push({
      id: 'staleness',
      fn: 'check_staleness',
      args: `age(${culprit.meta.id})=${culprit.ageSecs}s > max=${maxStalenessSecs}s`,
      result: 'REVERT · ERR_STALE_PRICE',
      tone: 'error',
    });
  } else {
    logLines.push({
      id: 'staleness',
      fn: 'check_staleness',
      args: `all_ages <= max=${maxStalenessSecs}s`,
      result: 'PASS',
      tone: 'safe',
    });
  }

  if (isDeviationExceeded) {
    logLines.push({
      id: 'deviation',
      fn: 'check_spread',
      args: `spread=${spreadBps} bps > max=${maxDeviationBps} bps`,
      result: errorCode === 'ERR_STALE_PRICE' ? 'FLAGGED' : 'REVERT · ERR_DEVIATION_EXCEEDED',
      tone: 'error',
    });
  } else {
    logLines.push({
      id: 'deviation',
      fn: 'check_spread',
      args: `spread=${spreadBps} bps <= max=${maxDeviationBps} bps`,
      result: staleFeeds.length > 0 ? 'SKIPPED' : 'COMMITTED',
      tone: staleFeeds.length > 0 ? 'neutral' : 'safe',
    });
  }

  const hashSeed = `${pair.key}:${rawSorted}:${maxDeviationBps}:${maxStalenessSecs}:${errorCode ?? 'OK'}`;
  const simulatedTxHash = deriveTxHash(hashSeed);

  return {
    median,
    sortedPrices: sorted,
    minPrice,
    maxPrice,
    spreadBps,
    spreadPct,
    freshCount,
    staleFeeds,
    outlierFeeds,
    feeds: evaluated,
    status,
    errorCode,
    secondaryIssue,
    summaryMessage,
    logLines,
    simulatedTxHash,
  };
}

export const SOROBAN_RUST_CONTRACT = `#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, Env, Symbol, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum GuardError {
    ErrStalePrice = 1,
    ErrDeviationExceeded = 2,
    ErrInsufficientFeeds = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OracleQuote {
    pub source: Symbol,
    pub price: i128,       // Scaled by 10^7 (Soroban standard)
    pub updated_at: u64,   // Ledger unix timestamp in seconds
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SafeMedianResult {
    pub median_price: i128,
    pub spread_bps: u32,
    pub verified_feeds: u32,
}

#[contract]
pub struct MedianaGuard;

#[contractimpl]
impl MedianaGuard {
    /// Returns a tamper-resistant median price from 3 independent Stellar oracles.
    /// Reverts atomically if any feed is stale or exceeds the max deviation band.
    pub fn get_safe_median(
        env: Env,
        quotes: Vec<OracleQuote>,
        max_staleness_secs: u64,
        max_deviation_bps: u32,
    ) -> Result<SafeMedianResult, GuardError> {
        if quotes.len() < 3 {
            return Err(GuardError::ErrInsufficientFeeds);
        }

        let now = env.ledger().timestamp();
        let mut prices: [i128; 3] = [0; 3];

        // 1. Staleness guard — reject expired oracle updates
        for i in 0..3u32 {
            let quote = quotes.get(i).unwrap();
            let age = now.saturating_sub(quote.updated_at);
            if age > max_staleness_secs {
                return Err(GuardError::ErrStalePrice);
            }
            prices[i as usize] = quote.price;
        }

        // 2. Deterministic 3-element sort for median extraction
        if prices[0] > prices[1] { prices.swap(0, 1); }
        if prices[1] > prices[2] { prices.swap(1, 2); }
        if prices[0] > prices[1] { prices.swap(0, 1); }

        let min_price = prices[0];
        let median_price = prices[1];
        let max_price = prices[2];

        // 3. Deviation guard — compute total spread in basis points
        let spread = max_price.saturating_sub(min_price);
        let spread_bps = ((spread * 10_000) / median_price) as u32;

        if spread_bps > max_deviation_bps {
            return Err(GuardError::ErrDeviationExceeded);
        }

        Ok(SafeMedianResult {
            median_price,
            spread_bps,
            verified_feeds: 3,
        })
    }
}`;
