/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { ContractModal } from './components/ContractModal';
import { OracleCard } from './components/OracleCard';
import { SpreadBar } from './components/SpreadBar';
import {
  OracleFeedState,
  OracleId,
  PAIR_CONFIGS,
  PAIR_KEYS,
  PairKey,
  TESTNET_CONTRACT_ID,
  createInitialFeeds,
  evaluateGuard,
  formatDuration,
  formatPrice,
  get_safe_median,
} from './data/oracles';

interface JournalEntry {
  id: number;
  time: string;
  label: string;
  assertion: string;
  status: 'COMMITTED' | 'REVERTED';
}

type SelfTestKey = 'healthy' | 'flash' | 'stale';
type InvariantState = 'idle' | 'running' | 'passed';

interface SelfTestProgress {
  healthy: InvariantState;
  flash: InvariantState;
  stale: InvariantState;
}

function nowStamp(): string {
  const d = new Date();
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const INITIAL_PROGRESS: SelfTestProgress = {
  healthy: 'idle',
  flash: 'idle',
  stale: 'idle',
};

export default function App() {
  const [pairKey, setPairKey] = useState<PairKey>('XLM/USD');
  const [feeds, setFeeds] = useState<OracleFeedState[]>(() => createInitialFeeds('XLM/USD'));
  const [maxDeviationBps, setMaxDeviationBps] = useState<number>(500);
  const [maxStalenessSecs, setMaxStalenessSecs] = useState<number>(300);
  const [contractOpen, setContractOpen] = useState<boolean>(false);
  const [copiedContract, setCopiedContract] = useState<boolean>(false);
  const [copiedTx, setCopiedTx] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<'healthy' | 'flash' | 'stale' | 'custom'>('healthy');

  // Contract Self-Test (3/3) state
  const [selfTestRunning, setSelfTestRunning] = useState<boolean>(false);
  const [selfTestStepLabel, setSelfTestStepLabel] = useState<string | null>(null);
  const [selfTestProgress, setSelfTestProgress] = useState<SelfTestProgress>(INITIAL_PROGRESS);
  const [selfTestComplete, setSelfTestComplete] = useState<boolean>(false);
  const timersRef = useRef<number[]>([]);

  const seqRef = useRef(2);
  const [journal, setJournal] = useState<JournalEntry[]>(() => {
    const initial = createInitialFeeds('XLM/USD');
    const res = get_safe_median(initial, 300, 500);
    return [
      {
        id: 1,
        time: nowStamp(),
        label: 'BOOT · XLM/USD',
        assertion: res.assertionLine,
        status: 'COMMITTED',
      },
    ];
  });

  const pair = PAIR_CONFIGS[pairKey];

  const clearSelfTestTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => clearSelfTestTimers, [clearSelfTestTimers]);

  // Live 1-second feed age ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setFeeds((prev) =>
        prev.map((feed) => ({
          ...feed,
          ageSecs: feed.ageSecs + 1,
        }))
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const evaluation = useMemo(
    () => evaluateGuard(feeds, pair, maxDeviationBps, maxStalenessSecs),
    [feeds, pair, maxDeviationBps, maxStalenessSecs]
  );

  const isReverted = evaluation.status === 'REVERTED';

  const appendJournal = useCallback(
    (label: string, assertion: string, status: 'COMMITTED' | 'REVERTED') => {
      const id = seqRef.current++;
      setJournal((prev) =>
        [{ id, time: nowStamp(), label, assertion, status }, ...prev].slice(0, 7)
      );
    },
    []
  );

  const cancelRunningTest = useCallback(() => {
    clearSelfTestTimers();
    setSelfTestRunning(false);
    setSelfTestStepLabel(null);
  }, [clearSelfTestTimers]);

  const applyFlashCrash = useCallback(
    (targetPair: PairKey, devBps: number, ageSecsLimit: number, sourceTag: string) => {
      const cfg = PAIR_CONFIGS[targetPair];
      const factor = Math.pow(10, cfg.decimals);
      const spiked = Math.round(cfg.basePrice * 1.35 * factor) / factor;

      const next = createInitialFeeds(targetPair).map((feed) =>
        feed.id === 'redstone' ? { ...feed, price: spiked, ageSecs: 4 } : feed
      );
      setFeeds(next);
      setActivePreset('flash');

      const res = get_safe_median(next, ageSecsLimit, devBps);
      appendJournal(
        `${sourceTag} · RedStone +35%`,
        res.assertionLine,
        res.ok ? 'COMMITTED' : 'REVERTED'
      );
      return res;
    },
    [appendJournal]
  );

  const applyStaleFeed = useCallback(
    (targetPair: PairKey, devBps: number, ageSecsLimit: number, sourceTag: string) => {
      const next = createInitialFeeds(targetPair).map((feed) =>
        feed.id === 'reflector' ? { ...feed, ageSecs: 360 } : feed
      );
      setFeeds(next);
      setActivePreset('stale');

      const res = get_safe_median(next, ageSecsLimit, devBps);
      appendJournal(
        `${sourceTag} · Reflector 360s`,
        res.assertionLine,
        res.ok ? 'COMMITTED' : 'REVERTED'
      );
      return res;
    },
    [appendJournal]
  );

  const applyHealthyReset = useCallback(
    (targetPair: PairKey, devBps: number, ageSecsLimit: number, sourceTag: string) => {
      const fresh = createInitialFeeds(targetPair);
      setFeeds(fresh);
      setActivePreset('healthy');

      const res = get_safe_median(fresh, ageSecsLimit, devBps);
      appendJournal(
        `${sourceTag} · ${targetPair}`,
        res.assertionLine,
        res.ok ? 'COMMITTED' : 'REVERTED'
      );
      return res;
    },
    [appendJournal]
  );

  const handleSelectPair = (nextPair: PairKey) => {
    if (nextPair === pairKey) return;
    cancelRunningTest();
    setPairKey(nextPair);
    setSelfTestComplete(false);
    setSelfTestProgress(INITIAL_PROGRESS);
    applyHealthyReset(nextPair, maxDeviationBps, maxStalenessSecs, 'PAIR');
  };

  const handlePriceChange = (id: OracleId, newPrice: number) => {
    if (selfTestRunning) cancelRunningTest();
    setActivePreset('custom');
    setFeeds((prev) => prev.map((f) => (f.id === id ? { ...f, price: newPrice } : f)));
  };

  const handleToggleStale = (id: OracleId) => {
    if (selfTestRunning) cancelRunningTest();
    setActivePreset('custom');
    setFeeds((prev) => {
      const next = prev.map((f) => {
        if (f.id !== id) return f;
        const currentlyStale = f.ageSecs > maxStalenessSecs;
        return {
          ...f,
          ageSecs: currentlyStale ? 8 : Math.max(360, maxStalenessSecs + 60),
        };
      });
      const res = get_safe_median(next, maxStalenessSecs, maxDeviationBps);
      const changed = next.find((f) => f.id === id);
      if (changed) {
        appendJournal(
          changed.ageSecs > maxStalenessSecs ? `STALE · ${changed.id}` : `FRESH · ${changed.id}`,
          res.assertionLine,
          res.ok ? 'COMMITTED' : 'REVERTED'
        );
      }
      return next;
    });
  };

  const handleSimulateFlashCrash = () => {
    cancelRunningTest();
    applyFlashCrash(pairKey, maxDeviationBps, maxStalenessSecs, 'ATTACK');
  };

  const handleSimulateStaleFeed = () => {
    cancelRunningTest();
    applyStaleFeed(pairKey, maxDeviationBps, maxStalenessSecs, 'ATTACK');
  };

  const handleResetHealthy = () => {
    cancelRunningTest();
    applyHealthyReset(pairKey, maxDeviationBps, maxStalenessSecs, 'RESET');
  };

  const handleRunSelfTest = () => {
    if (selfTestRunning) {
      cancelRunningTest();
      return;
    }

    clearSelfTestTimers();
    setSelfTestRunning(true);
    setSelfTestComplete(false);

    // Ensure standard Soroban thresholds so all 3 invariants execute deterministically
    const testDevBps = 500;
    const testMaxAge = 300;
    setMaxDeviationBps(testDevBps);
    setMaxStalenessSecs(testMaxAge);

    setSelfTestProgress({ healthy: 'running', flash: 'idle', stale: 'idle' });
    setSelfTestStepLabel('1/3 · Verifying healthy baseline');
    const r1 = applyHealthyReset(pairKey, testDevBps, testMaxAge, 'TEST 1/3');

    const t1 = window.setTimeout(() => {
      setSelfTestProgress({
        healthy: r1.ok ? 'passed' : 'idle',
        flash: 'running',
        stale: 'idle',
      });
      setSelfTestStepLabel('2/3 · Injecting +35% flash crash');
      const r2 = applyFlashCrash(pairKey, testDevBps, testMaxAge, 'TEST 2/3');

      const t2 = window.setTimeout(() => {
        setSelfTestProgress({
          healthy: r1.ok ? 'passed' : 'idle',
          flash: r2.errorCode === 'ERR_DEVIATION_EXCEEDED' ? 'passed' : 'idle',
          stale: 'running',
        });
        setSelfTestStepLabel('3/3 · Injecting 6m stale feed');
        const r3 = applyStaleFeed(pairKey, testDevBps, testMaxAge, 'TEST 3/3');

        const t3 = window.setTimeout(() => {
          setSelfTestProgress({
            healthy: r1.ok ? 'passed' : 'idle',
            flash: r2.errorCode === 'ERR_DEVIATION_EXCEEDED' ? 'passed' : 'idle',
            stale: r3.errorCode === 'ERR_STALE_PRICE' ? 'passed' : 'idle',
          });
          setSelfTestStepLabel('Resetting market');
          applyHealthyReset(pairKey, testDevBps, testMaxAge, 'TEST PASS');
          setSelfTestRunning(false);
          setSelfTestComplete(true);
          setSelfTestStepLabel(null);
        }, 1500);
        timersRef.current.push(t3);
      }, 1500);
      timersRef.current.push(t2);
    }, 1500);
    timersRef.current.push(t1);
  };

  const handleDeviationSlider = (nextBps: number) => {
    setMaxDeviationBps(nextBps);
    const res = get_safe_median(feeds, maxStalenessSecs, nextBps);
    if (res.errorCode !== evaluation.errorCode) {
      appendJournal(`GUARD · ±${nextBps} bps`, res.assertionLine, res.ok ? 'COMMITTED' : 'REVERTED');
    }
  };

  const handleStalenessSlider = (nextAge: number) => {
    setMaxStalenessSecs(nextAge);
    const res = get_safe_median(feeds, nextAge, maxDeviationBps);
    if (res.errorCode !== evaluation.errorCode) {
      appendJournal(`GUARD · ${nextAge}s max`, res.assertionLine, res.ok ? 'COMMITTED' : 'REVERTED');
    }
  };

  const handleCopyContractId = async () => {
    try {
      await navigator.clipboard.writeText(TESTNET_CONTRACT_ID);
      setCopiedContract(true);
      window.setTimeout(() => setCopiedContract(false), 1800);
    } catch {
      setCopiedContract(false);
    }
  };

  const handleCopyTxHash = async () => {
    try {
      await navigator.clipboard.writeText(evaluation.simulatedTxHash);
      setCopiedTx(true);
      window.setTimeout(() => setCopiedTx(false), 1800);
    } catch {
      setCopiedTx(false);
    }
  };

  const passedCount = (Object.keys(selfTestProgress) as SelfTestKey[]).filter(
    (k) => selfTestProgress[k] === 'passed'
  ).length;

  const truncatedTx = `${evaluation.simulatedTxHash.slice(0, 10)}…${evaluation.simulatedTxHash.slice(-8)}`;
  const shortContractId = `${TESTNET_CONTRACT_ID.slice(0, 8)}…${TESTNET_CONTRACT_ID.slice(-6)}`;

  const invariants: Array<{
    key: SelfTestKey;
    index: string;
    title: string;
    detail: string;
    liveOk: boolean;
  }> = [
    {
      key: 'healthy',
      index: '01',
      title: 'Median Consensus',
      detail: `Sorted 3 feeds → ${formatPrice(evaluation.median, pair)}`,
      liveOk: !isReverted,
    },
    {
      key: 'flash',
      index: '02',
      title: 'Deviation Circuit Breaker',
      detail:
        evaluation.spreadBps > maxDeviationBps
          ? `Caught ${evaluation.spreadBps} bps > ${maxDeviationBps} bps`
          : `Spread ${evaluation.spreadBps} bps ≤ ${maxDeviationBps} bps`,
      liveOk: evaluation.spreadBps <= maxDeviationBps,
    },
    {
      key: 'stale',
      index: '03',
      title: 'Freshness Ceiling',
      detail:
        evaluation.staleFeeds.length > 0
          ? `Caught ${evaluation.staleFeeds[0].meta.name} (${evaluation.staleFeeds[0].ageSecs}s)`
          : `${evaluation.freshCount}/3 feeds ≤ ${maxStalenessSecs}s`,
      liveOk: evaluation.staleFeeds.length === 0,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFCF8] text-[#1F191A] flex flex-col">
      {/* 1. Minimal Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EADFD8] bg-[#FFFCF8]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1220px] px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3 min-w-0">
            <a
              href="#top"
              className="font-display text-[26px] sm:text-[28px] font-semibold tracking-[-0.025em] leading-none text-[#1F191A] whitespace-nowrap shrink-0"
            >
              Mediana
            </a>
            <span className="hidden md:inline text-[12px] text-[#6E625E] whitespace-nowrap">
              Oracle Price Guard · Stellar Soroban
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRunSelfTest}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 sm:px-4 py-1.5 text-[11.5px] sm:text-[12px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFCF8] ${
                selfTestRunning
                  ? 'border-[#1F191A] bg-[#1F191A] text-[#FFFCF8]'
                  : selfTestComplete
                    ? 'border-[#107A57]/35 bg-[#ECFDF5] text-[#107A57] hover:bg-[#DCFCE7]'
                    : 'border-[#1F191A] bg-[#1F191A] text-[#FFFCF8] hover:bg-[#3A2F31]'
              }`}
            >
              {selfTestRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              ) : selfTestComplete ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {selfTestRunning
                  ? `Testing (${passedCount}/3)…`
                  : selfTestComplete
                    ? 'Self-Test Passed (3/3)'
                    : 'Run Contract Self-Test (3/3)'}
              </span>
              <span className="sm:hidden">
                {selfTestRunning ? `${passedCount}/3…` : selfTestComplete ? 'Passed 3/3' : 'Self-Test'}
              </span>
            </button>

            <span
              className="hidden lg:inline-flex items-center gap-2 rounded-full border border-[#107A57]/20 bg-[#ECFDF5] px-3 py-1.5 font-mono text-[10.5px] font-semibold tracking-[0.06em] text-[#107A57] whitespace-nowrap shrink-0"
              title="Live simulated Stellar Soroban testnet environment"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#107A57] dot-live shrink-0" aria-hidden="true" />
              TESTNET LIVE
            </span>

            <button
              type="button"
              onClick={() => setContractOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EADFD8] bg-[#FFFFFF] px-3 sm:px-3.5 py-1.5 text-[11.5px] sm:text-[12px] font-medium text-[#1F191A] hover:bg-[#F9E7E5]/65 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A]"
            >
              <Code2 className="h-3.5 w-3.5 text-[#6E625E]" aria-hidden="true" />
              <span className="hidden sm:inline">View Rust Contract</span>
              <span className="sm:hidden">Rust</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 mx-auto w-full max-w-[1220px] px-5 sm:px-8 py-8 sm:py-12 space-y-10 sm:space-y-12">
        {/* 2. Asymmetric Editorial Hero Surface + Integrated Price Band Visualizer */}
        <section
          aria-live="polite"
          className={`rounded-2xl border transition-colors duration-300 ease-out overflow-hidden ${
            isReverted
              ? 'bg-[#FDECEE] border-[#C8233C]'
              : 'bg-[#FFFFFF] border-[#EADFD8]'
          }`}
        >
          {/* Top hairline meta row: Pair switcher + live guard pill */}
          <div
            className={`px-6 sm:px-9 py-4 border-b flex flex-wrap items-center justify-between gap-3 transition-colors duration-300 ${
              isReverted ? 'border-[#C8233C]/20' : 'border-[#EADFD8]'
            }`}
          >
            <div className="inline-flex items-center gap-1 rounded-full border border-[#EADFD8] bg-[#FFFCF8] p-0.5">
              {PAIR_KEYS.map((key) => {
                const active = key === pairKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectPair(key)}
                    className={`rounded-full px-3.5 py-1 font-mono text-[11px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A] ${
                      active
                        ? isReverted
                          ? 'bg-[#C8233C] text-[#FFFFFF]'
                          : 'bg-[#1F191A] text-[#FFFFFF]'
                        : 'text-[#6E625E] hover:text-[#1F191A] hover:bg-[#F9E7E5]/70'
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              {selfTestRunning && selfTestStepLabel && (
                <span className="font-mono text-[11px] text-[#6E625E] hidden sm:inline">
                  {selfTestStepLabel}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-[11px] font-semibold tracking-[0.05em] whitespace-nowrap transition-colors duration-200 ${
                  isReverted
                    ? 'bg-[#FFFFFF] border-[#C8233C]/45 text-[#C8233C]'
                    : 'bg-[#ECFDF5] border-[#107A57]/20 text-[#107A57]'
                }`}
              >
                {isReverted ? (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                )}
                {isReverted
                  ? `TX REVERTED · ${evaluation.errorCode}`
                  : `GUARD ACTIVE · ${evaluation.freshCount}/3 FRESH`}
              </span>
            </div>
          </div>

          {/* Asymmetric main editorial grid */}
          <div className="px-6 sm:px-9 pt-8 sm:pt-10 pb-8 sm:pb-9">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Left dominant anchor: giant Playfair median + mono spread */}
              <div className="lg:col-span-8 flex flex-col justify-between">
                <div>
                  <p className="text-[11.5px] font-medium uppercase tracking-[0.09em] text-[#6E625E]">
                    Verified Median · {pair.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
                    <h1
                      className={`font-display font-semibold leading-[0.98] tracking-[-0.035em] tabular-nums transition-colors duration-300 ${
                        isReverted ? 'text-[#C8233C]' : 'text-[#1F191A]'
                      }`}
                      style={{ fontSize: 'clamp(3rem, 7vw, 5.5rem)' }}
                    >
                      {formatPrice(evaluation.median, pair)}
                    </h1>

                    <span
                      className={`font-mono text-[16px] sm:text-[18px] font-medium tabular-nums whitespace-nowrap transition-colors duration-200 ${
                        evaluation.spreadBps > maxDeviationBps
                          ? 'text-[#C8233C]'
                          : 'text-[#107A57]'
                      }`}
                    >
                      {evaluation.spreadPct.toFixed(2)}% spread
                    </span>
                  </div>

                  <p
                    className={`mt-5 max-w-2xl text-[14.5px] leading-[1.6] transition-colors duration-200 ${
                      isReverted ? 'text-[#6A1624]' : 'text-[#6E625E]'
                    }`}
                  >
                    {evaluation.summaryMessage}
                  </p>
                </div>

                {/* Live inline assertion readout */}
                <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11.5px] tabular-nums">
                  <span className={isReverted ? 'text-[#C8233C] font-semibold' : 'text-[#107A57] font-semibold'}>
                    get_safe_median()
                  </span>
                  <span className={isReverted ? 'text-[#6A1624]' : 'text-[#6E625E]'}>
                    {evaluation.errorCode
                      ? evaluation.errorCode === 'ERR_STALE_PRICE'
                        ? `age(${evaluation.staleFeeds[0]?.meta.id})=${evaluation.staleFeeds[0]?.ageSecs}s > max=${maxStalenessSecs}s -> REVERT`
                        : `spread=${evaluation.spreadBps} bps > max=${maxDeviationBps} bps -> REVERT`
                      : `spread=${evaluation.spreadBps} bps <= max=${maxDeviationBps} bps -> COMMIT`}
                  </span>
                </div>
              </div>

              {/* Right rail: Live Contract Invariants / Self-Test proof checklist */}
              <aside
                aria-label="Contract Invariants"
                className={`lg:col-span-4 lg:pl-9 lg:border-l pt-6 lg:pt-0 border-t lg:border-t-0 flex flex-col justify-center transition-colors duration-300 ${
                  isReverted ? 'border-[#C8233C]/20' : 'border-[#EADFD8]'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[11px] font-medium uppercase tracking-[0.09em] text-[#6E625E]">
                    Guard Invariants
                  </h2>
                  {passedCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-[#107A57] tabular-nums">
                      {passedCount}/3 verified
                    </span>
                  )}
                </div>

                <ul className="divide-y divide-[#EADFD8]/80">
                  {invariants.map((inv) => {
                    const testStatus = selfTestProgress[inv.key];
                    return (
                      <li key={inv.key} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-[10.5px] text-[#6E625E]">{inv.index}</span>
                            <span className="text-[13.5px] font-medium text-[#1F191A]">
                              {inv.title}
                            </span>
                          </div>
                          <p className="mt-0.5 pl-6 font-mono text-[11px] text-[#6E625E] tabular-nums truncate">
                            {inv.detail}
                          </p>
                        </div>

                        <div className="shrink-0 mt-0.5" aria-label={testStatus === 'passed' ? 'Invariant verified' : inv.liveOk ? 'Healthy' : 'Triggered'}>
                          {testStatus === 'running' ? (
                            <Loader2 className="h-4 w-4 text-[#1F191A] animate-spin" aria-hidden="true" />
                          ) : testStatus === 'passed' ? (
                            <CheckCircle2 className="h-4 w-4 text-[#107A57]" strokeWidth={2.2} aria-hidden="true" />
                          ) : inv.liveOk ? (
                            <Check className="h-4 w-4 text-[#107A57]/85" strokeWidth={2.2} aria-hidden="true" />
                          ) : (
                            <ShieldAlert className="h-4 w-4 text-[#C8233C]" strokeWidth={2.2} aria-hidden="true" />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </aside>
            </div>

            {/* Integrated visual Price Band / Range Visualizer right underneath the hero number */}
            <div className="mt-8">
              <SpreadBar
                feeds={evaluation.feeds}
                median={evaluation.median}
                maxDeviationBps={maxDeviationBps}
                spreadBps={evaluation.spreadBps}
                pair={pair}
                isReverted={isReverted}
              />
            </div>
          </div>
        </section>

        {/* 3. Unified Editorial Attack Simulator & Guardrail Controls Strip */}
        <section
          aria-label="Attack Simulator and Guardrail Controls"
          className="rounded-2xl border border-[#EADFD8] bg-[#FFFFFF] overflow-hidden"
        >
          <div className="px-6 sm:px-9 py-6 border-b border-[#EADFD8] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.09em] text-[#6E625E]">
                Adversarial Stress Tests
              </p>
              <h2 className="mt-1 font-display text-[24px] font-semibold text-[#1F191A] tracking-[-0.015em]">
                Attack Simulator &amp; Guardrails
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSimulateFlashCrash}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[12.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8233C] ${
                  activePreset === 'flash'
                    ? 'bg-[#C8233C] border-[#C8233C] text-[#FFFFFF]'
                    : 'bg-[#FDECEE] border-[#C8233C]/30 text-[#C8233C] hover:bg-[#FADCE1]'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                Simulate Flash Crash (+35%)
              </button>

              <button
                type="button"
                onClick={handleSimulateStaleFeed}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[12.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8233C] ${
                  activePreset === 'stale'
                    ? 'bg-[#C8233C] border-[#C8233C] text-[#FFFFFF]'
                    : 'bg-[#FDECEE] border-[#C8233C]/30 text-[#C8233C] hover:bg-[#FADCE1]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Simulate Stale Feed (6m old)
              </button>

              <button
                type="button"
                onClick={handleResetHealthy}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[12.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A] ${
                  activePreset === 'healthy'
                    ? 'bg-[#1F191A] border-[#1F191A] text-[#FFFFFF]'
                    : 'bg-[#FFFCF8] border-[#EADFD8] text-[#1F191A] hover:bg-[#F9E7E5]/60'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Healthy Market
              </button>
            </div>
          </div>

          <div className="px-6 sm:px-9 py-6 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 bg-[#FFFCF8]/50">
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <label htmlFor="max-deviation-slider" className="text-[13px] font-medium text-[#1F191A]">
                  Max Deviation Band
                </label>
                <span className="font-mono text-[13px] font-semibold text-[#1F191A] tabular-nums">
                  {maxDeviationBps} bps{' '}
                  <span className="font-normal text-[#6E625E]">
                    (±{(maxDeviationBps / 100).toFixed(2)}%)
                  </span>
                </span>
              </div>
              <input
                id="max-deviation-slider"
                type="range"
                min={50}
                max={2000}
                step={10}
                value={maxDeviationBps}
                onChange={(e) => handleDeviationSlider(Number(e.target.value))}
                className={`mediana-slider ${
                  evaluation.spreadBps > maxDeviationBps ? 'slider-danger' : 'slider-safe'
                }`}
              />
              <div className="mt-2 flex justify-between font-mono text-[10.5px] text-[#6E625E] tabular-nums">
                <span>50 bps</span>
                <span>500 bps default</span>
                <span>2000 bps</span>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <label htmlFor="max-staleness-slider" className="text-[13px] font-medium text-[#1F191A]">
                  Max Staleness Window
                </label>
                <span className="font-mono text-[13px] font-semibold text-[#1F191A] tabular-nums">
                  {maxStalenessSecs}s{' '}
                  <span className="font-normal text-[#6E625E]">
                    ({formatDuration(maxStalenessSecs)})
                  </span>
                </span>
              </div>
              <input
                id="max-staleness-slider"
                type="range"
                min={30}
                max={600}
                step={10}
                value={maxStalenessSecs}
                onChange={(e) => handleStalenessSlider(Number(e.target.value))}
                className={`mediana-slider ${
                  evaluation.staleFeeds.length > 0 ? 'slider-danger' : 'slider-safe'
                }`}
              />
              <div className="mt-2 flex justify-between font-mono text-[10.5px] text-[#6E625E] tabular-nums">
                <span>30s</span>
                <span>300s default</span>
                <span>600s (10m)</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Hairline-Divided 3-Column Oracle Committee Ledger */}
        <section aria-label="Oracle Committee Feeds">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-4 px-1">
            <h2 className="font-display text-[24px] font-semibold text-[#1F191A] tracking-[-0.015em]">
              Oracle Feed Committee
            </h2>
            <p className="text-[12.5px] text-[#6E625E]">
              Live 1s heartbeat · drag any offset slider to watch the hero pins slide in real time.
            </p>
          </div>

          <div className="rounded-2xl border border-[#EADFD8] bg-[#FFFFFF] overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EADFD8]">
            {evaluation.feeds.map((feed, idx) => (
              <OracleCard
                key={feed.id}
                index={idx}
                feed={feed}
                pair={pair}
                maxStalenessSecs={maxStalenessSecs}
                onPriceChange={handlePriceChange}
                onToggleStale={handleToggleStale}
              />
            ))}
          </div>
        </section>

        {/* 5. Soroban Guard Execution Log (Editorial Hairline Ledger) */}
        <section
          aria-label="Soroban Guard Execution Log"
          className="rounded-2xl border border-[#EADFD8] bg-[#FFFFFF] overflow-hidden"
        >
          <div className="px-6 sm:px-9 py-5 border-b border-[#EADFD8] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.09em] text-[#6E625E]">
                Deterministic Trace
              </p>
              <h2 className="mt-0.5 font-display text-[22px] font-semibold text-[#1F191A] tracking-[-0.015em]">
                Soroban Execution Log
              </h2>
            </div>

            <button
              type="button"
              onClick={handleCopyTxHash}
              title="Copy simulated Soroban transaction hash"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A] ${
                isReverted
                  ? 'border-[#C8233C]/30 bg-[#FDECEE] text-[#C8233C] hover:bg-[#FADCE1]'
                  : 'border-[#EADFD8] bg-[#FFFCF8] text-[#6E625E] hover:text-[#1F191A]'
              }`}
            >
              {copiedTx ? (
                <>
                  <Check className="h-3 w-3 text-[#107A57]" aria-hidden="true" />
                  Copied hash
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  tx: {truncatedTx}
                </>
              )}
            </button>
          </div>

          {/* Current live assertion steps */}
          <div className="divide-y divide-[#EADFD8]/80 font-mono text-[12.5px]">
            {evaluation.logLines.map((line) => (
              <div
                key={line.id}
                className={`px-6 sm:px-9 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 transition-colors duration-200 ${
                  line.tone === 'error' ? 'bg-[#FDECEE]/65 text-[#C8233C]' : 'bg-[#FFFFFF] text-[#1F191A]'
                }`}
              >
                <div className="break-all sm:break-normal">
                  <span className="font-semibold">{line.fn}</span>
                  <span className={line.tone === 'error' ? 'text-[#C8233C]/80' : 'text-[#6E625E]'}>
                    ({line.args})
                  </span>
                </div>
                <span
                  className={`font-semibold tabular-nums shrink-0 ${
                    line.tone === 'safe'
                      ? 'text-[#107A57]'
                      : line.tone === 'error'
                        ? 'text-[#C8233C]'
                        : 'text-[#1F191A]'
                  }`}
                >
                  -&gt; {line.result}
                </span>
              </div>
            ))}
          </div>

          {/* Append-only timestamped assertion journal */}
          <div className="border-t border-[#EADFD8] bg-[#FFFCF8]">
            <div className="px-6 sm:px-9 py-2.5 border-b border-[#EADFD8]/70 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.08em] text-[#6E625E]">
              <span>Live Event History</span>
              <span className="font-mono normal-case tracking-normal tabular-nums">
                {journal.length} recent
              </span>
            </div>
            <ul className="divide-y divide-[#EADFD8]/60 font-mono text-[11.5px]">
              {journal.map((entry) => (
                <li
                  key={entry.id}
                  className="log-row-enter px-6 sm:px-9 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                    <span className="text-[#6E625E]/80 tabular-nums shrink-0">{entry.time}</span>
                    <span className="font-semibold text-[#1F191A] shrink-0">{entry.label}</span>
                    <span
                      className={`break-all sm:break-normal ${
                        entry.status === 'REVERTED' ? 'text-[#C8233C]' : 'text-[#6E625E]'
                      }`}
                    >
                      {entry.assertion}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 font-semibold ${
                      entry.status === 'REVERTED' ? 'text-[#C8233C]' : 'text-[#107A57]'
                    }`}
                  >
                    {entry.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-[#EADFD8] bg-[#FFFCF8]">
        <div className="mx-auto max-w-[1220px] px-5 sm:px-8 py-7 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12.5px] text-[#6E625E]">
          <p className="text-center sm:text-left">
            Built for <span className="text-[#1F191A] font-medium">Stellar Hacks: Full Orbit</span>
            <span aria-hidden="true" className="mx-2 text-[#C8B9B0]">·</span>
            Contract: <span className="font-mono text-[#1F191A]">MedianaGuard</span> (Soroban Rust)
          </p>

          <button
            type="button"
            onClick={handleCopyContractId}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EADFD8] bg-[#FFFFFF] px-3.5 py-1.5 font-mono text-[11.5px] text-[#1F191A] hover:bg-[#F9E7E5]/65 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A]"
            title="Copy placeholder Testnet Contract ID"
          >
            {copiedContract ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#107A57]" aria-hidden="true" />
                Copied Contract ID
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#6E625E]" aria-hidden="true" />
                {shortContractId}
              </>
            )}
          </button>
        </div>
      </footer>

      <ContractModal open={contractOpen} onClose={() => setContractOpen(false)} />
    </div>
  );
}
