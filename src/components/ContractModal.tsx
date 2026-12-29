import { useEffect, useState } from 'react';
import { Check, Copy, FileCode2, Shield, X } from 'lucide-react';
import { SOROBAN_RUST_CONTRACT, TESTNET_CONTRACT_ID } from '../data/oracles';

interface ContractModalProps {
  open: boolean;
  onClose: () => void;
}

export function ContractModal({ open, onClose }: ContractModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SOROBAN_RUST_CONTRACT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1F191A]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contract-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-enter relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-[#EADFD8] bg-[#FFFCF8] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#EADFD8] bg-[#FAF7F2]">
          <div>
            <div className="flex items-center gap-2 text-[11.5px] font-medium text-[#6E625E]">
              <FileCode2 className="h-3.5 w-3.5 text-[#1F191A]" aria-hidden="true" />
              <span>soroban-sdk · lib.rs</span>
              <span aria-hidden="true">·</span>
              <span>MedianaGuard</span>
            </div>
            <h2
              id="contract-modal-title"
              className="mt-1 font-display text-[24px] font-semibold text-[#1F191A] tracking-[-0.01em]"
            >
              On-Chain Price Guard Contract
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EADFD8] bg-[#FFFCF8] px-3.5 py-2 text-[12px] font-medium text-[#1F191A] hover:bg-[#F9E7E5]/60 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#107A57]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#6E625E]" aria-hidden="true" />
                  Copy Rust
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close contract modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#EADFD8] bg-[#FFFCF8] text-[#6E625E] hover:text-[#1F191A] hover:bg-[#F9E7E5]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F191A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Highlights strip */}
        <div className="px-6 py-3 border-b border-[#EADFD8] bg-[#FFFCF8] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#6E625E]">
          <span className="inline-flex items-center gap-1.5 text-[#1F191A] font-medium">
            <Shield className="h-3.5 w-3.5 text-[#107A57]" aria-hidden="true" />
            get_safe_median
          </span>
          <span>1. Staleness ceiling check</span>
          <span aria-hidden="true">·</span>
          <span>2. 3-feed deterministic sort</span>
          <span aria-hidden="true">·</span>
          <span>3. Basis-point deviation revert</span>
        </div>

        {/* Code viewer (strict light mode cream terminal) */}
        <div className="flex-1 overflow-auto bg-[#FAF7F2] px-6 py-5">
          <pre className="font-mono text-[12.5px] leading-[1.7] text-[#1F191A] overflow-x-auto">
            <code>
              {SOROBAN_RUST_CONTRACT.split('\n').map((line, i) => {
                const isComment = line.trim().startsWith('//');
                const isError =
                  line.includes('ErrStalePrice') ||
                  line.includes('ErrDeviationExceeded') ||
                  line.includes('ErrInsufficientFeeds');
                const isFn = line.includes('pub fn get_safe_median');
                return (
                  <div key={i} className="flex">
                    <span className="w-8 shrink-0 select-none text-right pr-4 text-[#6E625E]/55 tabular-nums">
                      {i + 1}
                    </span>
                    <span
                      className={
                        isComment
                          ? 'text-[#6E625E] italic'
                          : isError
                            ? 'text-[#C8233C] font-medium'
                            : isFn
                              ? 'text-[#107A57] font-semibold'
                              : 'text-[#1F191A]'
                      }
                    >
                      {line || ' '}
                    </span>
                  </div>
                );
              })}
            </code>
          </pre>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#EADFD8] bg-[#FFFCF8] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6E625E]">
          <span className="font-mono truncate max-w-full">
            Testnet ID (placeholder): {TESTNET_CONTRACT_ID.slice(0, 12)}…{TESTNET_CONTRACT_ID.slice(-8)}
          </span>
          <span>Rust · no_std · Stellar Soroban</span>
        </div>
      </div>
    </div>
  );
}
