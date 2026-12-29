import {
  EvaluatedFeed,
  PairConfig,
  formatPrice,
  formatSignedPct,
} from '../data/oracles';

interface SpreadBarProps {
  feeds: EvaluatedFeed[];
  median: number;
  maxDeviationBps: number;
  spreadBps: number;
  pair: PairConfig;
  isReverted: boolean;
}

export function SpreadBar({
  feeds,
  median,
  maxDeviationBps,
  spreadBps,
  pair,
  isReverted,
}: SpreadBarProps) {
  const maxDevPct = maxDeviationBps / 100;

  // Dynamic symmetric scale keeps both tight healthy clusters (±0.21%) and +35% attacks legible
  const largestAbsDevPct = Math.max(
    ...feeds.map((f) => Math.abs(f.deviationPct)),
    0.5
  );
  const rangePct = Math.max(maxDevPct * 1.9, largestAbsDevPct * 1.18, 3.0);

  const toTrackPct = (devPct: number) => {
    const raw = 50 + (devPct / (rangePct * 2)) * 100;
    return Math.max(3, Math.min(97, raw));
  };

  const safeLeftPct = toTrackPct(-maxDevPct);
  const safeRightPct = toTrackPct(maxDevPct);
  const safeWidthPct = Math.max(0, safeRightPct - safeLeftPct);

  const lowBoundPrice = median * (1 - maxDevPct / 100);
  const highBoundPrice = median * (1 + maxDevPct / 100);

  const positioned = [...feeds]
    .map((feed) => ({
      feed,
      pos: toTrackPct(feed.deviationPct),
    }))
    .sort((a, b) => a.pos - b.pos);

  // Assign staggered vertical lanes when pins cluster near the median
  const tiers: Record<string, 'top-low' | 'top-high' | 'bottom'> = {};
  positioned.forEach((item, idx) => {
    if (idx === 0) {
      tiers[item.feed.id] = 'top-low';
    } else if (idx === 1) {
      tiers[item.feed.id] = 'bottom';
    } else {
      const leftPos = positioned[0].pos;
      tiers[item.feed.id] = item.pos - leftPos < 26 ? 'top-high' : 'top-low';
    }
  });

  const isSpreadSafe = spreadBps <= maxDeviationBps;

  return (
    <div
      aria-label="Live Price Band Visualizer"
      className={`pt-7 border-t transition-colors duration-300 ${
        isReverted ? 'border-[#C8233C]/20' : 'border-[#EADFD8]'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[11.5px] font-medium uppercase tracking-[0.09em] text-[#6E625E]">
            Price Band Visualizer
          </span>
          <span className="font-mono text-[11.5px] text-[#6E625E] tabular-nums">
            Safe band ±{maxDeviationBps} bps ({formatPrice(lowBoundPrice, pair)} — {formatPrice(highBoundPrice, pair)})
          </span>
        </div>

        <div className="flex items-center gap-4 text-[11.5px] text-[#6E625E]">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-[#107A57]" aria-hidden="true" />
            Safe zone
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-[#C8233C]" aria-hidden="true" />
            Danger zone
          </span>
        </div>
      </div>

      {/* Hairline Range Track with sliding circular oracle pins */}
      <div className="relative mt-4 pt-[92px] pb-[68px] select-none">
        {/* Track baseline (y: 92px to 104px, center at y: 98px) */}
        <div className="relative h-3 w-full rounded-full overflow-hidden border border-[#C8233C]/25 bg-[#FDECEE]">
          {/* Left & right danger hatching */}
          <div
            className="absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(200,35,60,0.18) 5px, rgba(200,35,60,0.18) 6px)',
            }}
          />

          {/* Soft emerald safe zone */}
          <div
            className="band-slide absolute top-0 bottom-0 bg-[#ECFDF5] border-x border-[#107A57]/60"
            style={{
              left: `${safeLeftPct}%`,
              width: `${safeWidthPct}%`,
            }}
          />

          {/* Active measured spread chord */}
          <div
            className={`band-slide absolute top-1/2 -translate-y-1/2 h-[2px] ${
              isSpreadSafe ? 'bg-[#107A57]' : 'bg-[#C8233C]'
            }`}
            style={{
              left: `${positioned[0].pos}%`,
              width: `${Math.max(0.5, positioned[positioned.length - 1].pos - positioned[0].pos)}%`,
            }}
          />

          {/* Median reference notch */}
          <div
            className="absolute top-0 bottom-0 w-[1.5px] -translate-x-1/2 bg-[#1F191A]/55"
            style={{ left: '50%' }}
            aria-hidden="true"
          />
        </div>

        {/* Lower safe band edge labels */}
        <div
          className="band-slide absolute top-[104px] h-2.5 w-px bg-[#107A57]/55 pointer-events-none"
          style={{ left: `${safeLeftPct}%` }}
        >
          <span className="absolute top-3 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-medium text-[#107A57] tabular-nums">
            −{maxDevPct.toFixed(1)}%
          </span>
        </div>

        <div
          className="band-slide absolute top-[104px] h-2.5 w-px bg-[#107A57]/55 pointer-events-none"
          style={{ left: `${safeRightPct}%` }}
        >
          <span className="absolute top-3 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-medium text-[#107A57] tabular-nums">
            +{maxDevPct.toFixed(1)}%
          </span>
        </div>

        {/* Physical sliding circular pins for Reflector, RedStone, Chainlink */}
        {positioned.map(({ feed, pos }) => {
          const tier = tiers[feed.id];
          const isAlert = feed.status === 'STALE' || feed.status === 'OUTLIER';
          const pinClasses = isAlert
            ? 'bg-[#C8233C] border-[#FFFFFF] ring-2 ring-[#C8233C]/25'
            : 'bg-[#1F191A] border-[#FFFFFF] ring-1 ring-[#1F191A]/20';
          const stemColor = isAlert ? 'bg-[#C8233C]/70' : 'bg-[#1F191A]/35';

          const labelAlign =
            pos < 13
              ? 'left-0 translate-x-0'
              : pos > 87
                ? 'right-0 translate-x-0'
                : 'left-1/2 -translate-x-1/2';

          const labelTone = isAlert
            ? 'text-[#C8233C] border-[#C8233C]/35 bg-[#FFFFFF]'
            : 'text-[#1F191A] border-[#EADFD8] bg-[#FFFFFF]';

          return (
            <div
              key={feed.id}
              className="pin-slide absolute top-[98px] w-0 h-0"
              style={{ left: `${pos}%`, zIndex: isAlert ? 25 : 10 }}
            >
              {/* Circular sliding pin centered on track */}
              <div
                className={`absolute top-0 left-0 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${pinClasses}`}
                title={`${feed.meta.name}: ${formatPrice(feed.price, pair)} (${formatSignedPct(feed.deviationPct)})`}
              />

              {tier === 'bottom' ? (
                <>
                  <div className={`absolute top-[8px] left-0 -translate-x-1/2 w-px h-[18px] ${stemColor}`} />
                  <div
                    className={`absolute top-[26px] whitespace-nowrap rounded border px-2 py-1 leading-none ${labelTone} ${labelAlign}`}
                  >
                    <span className="text-[10.5px] font-semibold">
                      {feed.meta.name}
                    </span>
                    <span className="ml-1.5 font-mono text-[10px] tabular-nums opacity-80">
                      {formatPrice(feed.price, pair)}
                    </span>
                    {feed.isStale && (
                      <span className="ml-1.5 font-mono text-[9.5px] font-semibold text-[#C8233C]">
                        STALE
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div
                    className={`absolute bottom-[8px] left-0 -translate-x-1/2 w-px ${
                      tier === 'top-high' ? 'h-[48px]' : 'h-[14px]'
                    } ${stemColor}`}
                  />
                  <div
                    className={`absolute ${
                      tier === 'top-high' ? 'bottom-[56px]' : 'bottom-[22px]'
                    } whitespace-nowrap rounded border px-2 py-1 leading-none ${labelTone} ${labelAlign}`}
                  >
                    <span className="text-[10.5px] font-semibold">
                      {feed.meta.name}
                    </span>
                    <span className="ml-1.5 font-mono text-[10px] tabular-nums opacity-80">
                      {formatPrice(feed.price, pair)}
                    </span>
                    {feed.isStale && (
                      <span className="ml-1.5 font-mono text-[9.5px] font-semibold text-[#C8233C]">
                        STALE
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Subtle scale footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#6E625E] tabular-nums">
        <span>−{rangePct.toFixed(1)}%</span>
        <span>
          Spread:{' '}
          <strong className={isSpreadSafe ? 'text-[#107A57]' : 'text-[#C8233C]'}>
            {spreadBps} bps
          </strong>{' '}
          / {maxDeviationBps} bps limit
        </span>
        <span>+{rangePct.toFixed(1)}%</span>
      </div>
    </div>
  );
}
