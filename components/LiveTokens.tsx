import { useEffect, useRef, useState } from 'react';
import { useRpc } from '@get-bb/plugin-sdk/app';
import type { rpcContract } from '../server.js';
import { providerLabel, type LiveRateSnapshot } from '../live-rate.js';

const POLL_MS = 1_000;

function formatRateNumber(tokensPerSecond: number): string {
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond < 0.05) return '0';
  if (tokensPerSecond < 10) return tokensPerSecond.toFixed(1);
  return String(Math.round(tokensPerSecond));
}

export function formatLiveRate(tokensPerSecond: number): string {
  return `${formatRateNumber(tokensPerSecond)} tok/s`;
}

interface RateRow {
  key: string;
  label: string;
  tokensPerSecond: number;
  averageTokensPerSecond: number;
}

/**
 * A one-line readout above the pace strip: estimated output tokens per second
 * per provider currently running in bb. Hovering swaps every row's live rate for
 * that provider's observed minute average.
 */
export function LiveTokens() {
  const rpc = useRpc<typeof rpcContract>();
  const [snapshot, setSnapshot] = useState<LiveRateSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    const read = () => {
      if (inFlight.current || document.visibilityState === 'hidden') return;
      inFlight.current = true;
      try {
        rpc.call('getLiveRate', {})
          .then(result => {
            if (!alive.current) return;
            setSnapshot(result as LiveRateSnapshot);
            setFailed(false);
          })
          .catch(() => {
            if (!alive.current) return;
            setSnapshot(null);
            setFailed(true);
          })
          .finally(() => { inFlight.current = false; });
      } catch {
        inFlight.current = false;
        if (alive.current) {
          setSnapshot(null);
          setFailed(true);
        }
      }
    };

    read();
    const timer = window.setInterval(read, POLL_MS);
    // Returning to a window should show a current reading without waiting for
    // the next tick; a hidden window does no polling.
    document.addEventListener('visibilitychange', read);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, [rpc]);

  const missing = failed || snapshot === null;
  const rows: RateRow[] = missing
    ? [{
        key: 'unavailable',
        label: '—',
        tokensPerSecond: 0,
        averageTokensPerSecond: 0,
      }]
    : (snapshot.providers ?? []).length > 0
      ? [...snapshot.providers]
          .sort((a, b) => providerLabel(a.providerId).localeCompare(providerLabel(b.providerId)))
          .map(provider => ({
            key: provider.providerId,
            label: providerLabel(provider.providerId),
            tokensPerSecond: provider.tokensPerSecond,
            averageTokensPerSecond: provider.averageTokensPerSecond,
          }))
      : (() => {
          const idle = snapshot.tokensPerSecond <= 0.05
            && snapshot.averageTokensPerSecond <= 0.05;
          return [{
            key: idle ? 'idle' : 'unattributed',
            label: idle ? 'Idle' : 'Unattributed',
            tokensPerSecond: snapshot.tokensPerSecond,
            averageTokensPerSecond: snapshot.averageTokensPerSecond,
          }];
        })();

  const label = failed
    ? 'Live token speed and recent average are unavailable.'
    : snapshot === null
      ? 'Reading live token speed.'
      : `${rows.map(row => `${row.label}: live ${formatLiveRate(row.tokensPerSecond)}, average over the last minute ${formatLiveRate(row.averageTokensPerSecond)}`).join('; ')}. Estimated from streaming text in active threads. Hover to show the average.`;

  return (
    <div
      data-live-tokens-per-second=""
      aria-label={label}
      className="group/live mx-2 flex w-[calc(100%-1rem)] shrink-0 flex-col gap-0.5 px-2 pt-1.5 pb-0.5 text-[11px] leading-tight"
    >
      {rows.map(row => {
        const active = !missing && row.tokensPerSecond > 0.05;
        const liveText = missing ? '— tok/s' : formatLiveRate(row.tokensPerSecond);
        const averageText = missing
          ? '— tok/s'
          : formatLiveRate(row.averageTokensPerSecond);
        return (
          <div
            key={row.key}
            data-live-provider={row.key}
            className="flex min-h-4 items-center gap-1.5"
          >
            <span
              className="min-w-0 flex-1 truncate"
              style={{ color: 'var(--muted-foreground)' }}
            >
              {row.label}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full"
                style={{
                  background: active ? 'var(--success)' : 'var(--muted-foreground)',
                  opacity: active ? 1 : 0.6,
                }}
              />
              <span
                className="w-[7ch]"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <span className="group-hover/live:hidden">Live</span>
                <span className="hidden group-hover/live:inline">Average</span>
              </span>
              <span
                data-live-rate=""
                className="w-[9ch] text-right tabular-nums font-medium"
                style={{ color: active ? 'var(--foreground)' : 'var(--muted-foreground)' }}
              >
                <span data-live-live="" className="group-hover/live:hidden">
                  {liveText}
                </span>
                <span data-live-average="" className="hidden group-hover/live:inline">
                  {averageText}
                </span>
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
