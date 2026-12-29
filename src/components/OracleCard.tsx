import { Clock, RotateCcw } from 'lucide-react';
import {
  EvaluatedFeed,
  OracleId,
  PairConfig,
  formatAge,
  formatPrice,
  formatSignedPct,
} from '../data/oracles';

interface OracleCardProps {
  feed: EvaluatedFeed;
  pair: PairConfig;
  index: number;
  maxStalenessSecs: number;
  onPriceChange: (id: OracleId, newPrice: number) => void;
  onToggleStale: (id: OracleId) => void;
}

export function OracleCard({
  feed,
  pair,
  index,
  maxStalenessSecs,
  onPriceChange,
  onToggleStale,
}: OracleCardProps) {
  const isDanger = feed.status === 'STALE' || feed.status === 'OUTLIER';
  const offsetPct = pair.basePrice > 0 ? ((feed.price - pair.basePrice) / pair.basePrice) * 100 : 0;

  return (
    <article
      className={`p-6 sm:p-7 flex flex-col justify-between transition-colors duration-200 ${
        isDanger ? 'bg-[#FFF8F9]' : 'bg-[#FFFFFF]'
      }`}
    >
      <div>
        {/* Editorial index + oracle identity + single crisp status badge */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] text-[#6E625E] tracking-[0.04em]">
              0{index + 1} / {feed.meta.networkLabel}
            </p>
            <h3 className="mt-1 font-display text-[23px] font-semibold leading-tight text-[#1F191A] tracking-[-0.015em]">
              {feed.meta.name}
            </h3>
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.06em] whitespace-nowrap shrink-0 transition-colors duration-200 ${
              feed.status === 'FRESH'
                ? 'bg-[#ECFDF5] border-[#107A57]/20 text-[#107A57]'
                : 'bg-[#FDECEE] border-[#C8233C]/30 text-[#C8233C]'
            }`}
          >
            {feed.status}
          </span>
        </div>

        {/* Monospace reported price */}
        <div className="mt-7">
          <p
            className={`font-mono text-[30px] sm:text-[32px] font-semibold leading-none tracking-[-0.025em] tabular-nums transition-colors duration-200 ${
              feed.status === 'OUTLIER' ? 'text-[#C8233C]' : 'text-[#1F191A]'
            }`}
          >
            {formatPrice(feed.price, pair)}
          </p>
        </div>

        {/* Hairline metric ledger */}
        <dl className="mt-6 pt-4 border-t border-[#EADFD8] grid grid-cols-2 gap-4">
          <div>
            <dt className="text-[11px] text-[#6E625E]">From median</dt>
            <dd
              className={`mt-1 font-mono text-[13.5px] font-medium tabular-nums ${
                feed.status === 'OUTLIER'
                  ? 'text-[#C8233C]'
                  : Math.abs(feed.deviationPct) < 0.01
                    ? 'text-[#6E625E]'
                    : 'text-[#1F191A]'
              }`}
            >
              {formatSignedPct(feed.deviationPct)}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] text-[#6E625E]">Feed age</dt>
            <dd
              className={`mt-1 font-mono text-[13.5px] font-medium tabular-nums ${
                feed.isStale ? 'text-[#C8233C]' : 'text-[#107A57]'
              }`}
            >
              {formatAge(feed.ageSecs)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Direct live manipulation controls */}
      <div className="mt-6 pt-4 border-t border-[#EADFD8]/80 space-y-4">
        <div>
          <div className="flex items-center justify-between text-[11.5px] mb-2.5">
            <label htmlFor={`slider-${feed.id}`} className="text-[#6E625E]">
              Manual offset
            </label>
            <span
              className={`font-mono font-medium tabular-nums ${
                Math.abs(offsetPct) > 5 ? 'text-[#C8233C]' : 'text-[#1F191A]'
              }`}
            >
              {formatSignedPct(offsetPct)}
            </span>
          </div>
          <input
            id={`slider-${feed.id}`}
            type="range"
            min={-40}
            max={40}
            step={pair.sliderStepPct}
            value={Math.max(-40, Math.min(40, Number(offsetPct.toFixed(2))))}
            onChange={(e) => {
              const pct = parseFloat(e.target.value);
              const raw = pair.basePrice * (1 + pct / 100);
              const factor = Math.pow(10, pair.decimals);
              onPriceChange(feed.id, Math.round(raw * factor) / factor);
            }}
            className={`mediana-slider ${feed.status === 'OUTLIER' ? 'slider-danger' : ''}`}
            aria-label={`${feed.meta.name} price offset`}
          />
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#6E625E]/75 tabular-nums">
            <span>−40%</span>
            <span>0%</span>
            <span>+40%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleStale(feed.id)}
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A] ${
            feed.isStale
              ? 'border-[#C8233C]/35 bg-[#FDECEE] text-[#C8233C] hover:bg-[#FADCE1]'
              : 'border-[#EADFD8] bg-[#FFFCF8] text-[#1F191A] hover:bg-[#F9E7E5]/60'
          }`}
        >
          {feed.isStale ? (
            <>
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Restore fresh
            </>
          ) : (
            <>
              <Clock className="h-3 w-3 text-[#6E625E]" aria-hidden="true" />
              Set stale (&gt;{maxStalenessSecs}s)
            </>
          )}
        </button>
      </div>
    </article>
  );
}
