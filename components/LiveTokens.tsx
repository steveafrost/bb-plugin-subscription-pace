import { useEffect, useRef, useState } from 'react';
import { useRpc } from '@get-bb/plugin-sdk/app';
import type { rpcContract } from '../server.js';
import type { LiveRateSnapshot } from '../live-rate.js';

const POLL_MS = 1_000;

function formatRateNumber(tokensPerSecond: number): string {
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond < 0.05) return '0';
  if (tokensPerSecond < 10) return tokensPerSecond.toFixed(1);
  return String(Math.round(tokensPerSecond));
}

export function formatLiveRate(tokensPerSecond: number): string {
  return `${formatRateNumber(tokensPerSecond)} tok/s`;
}

/**
 * A one-line readout above the pace strip: estimated output tokens per second
 * across every thread currently streaming in bb.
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

  const rate = snapshot?.tokensPerSecond ?? 0;
  const average = snapshot?.averageTokensPerSecond ?? 0;
  const active = snapshot !== null && rate > 0.05;
  const missing = failed || snapshot === null;
  const text = missing ? '— tok/s' : formatLiveRate(rate);
  const averageText = missing ? '— tok/s' : formatLiveRate(average);
  const label = failed
    ? 'Live token speed and recent average are unavailable.'
    : snapshot === null
      ? 'Reading live token speed.'
      : active
        ? `Live output speed: ${formatLiveRate(rate)}; average over the last minute: ${formatLiveRate(average)}. Estimated from streaming text in active threads.`
        : `No model output is streaming right now. Average over the last minute: ${formatLiveRate(average)}.`;

  return (
    <div
      data-live-tokens-per-second=""
      aria-label={label}
      className="group/live mx-2 flex w-[calc(100%-1rem)] shrink-0 items-center gap-1.5 px-2 pt-1.5 pb-0.5 text-[11px] leading-tight"
    >
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full"
        style={{
          background: active ? 'var(--success)' : 'var(--muted-foreground)',
          opacity: active ? 1 : 0.6,
        }}
      />
      <span className="group-hover/live:hidden ml-auto flex items-center gap-1.5 whitespace-nowrap">
        <span style={{ color: 'var(--muted-foreground)' }}>Live</span>
        <span
          className="tabular-nums font-medium"
          style={{ color: active ? 'var(--foreground)' : 'var(--muted-foreground)' }}
        >
          {text}
        </span>
      </span>
      <span
        data-live-average=""
        className="group-hover/live:flex ml-auto hidden shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums"
        style={{ color: 'var(--muted-foreground)' }}
      >
        <span>Average</span>
        <span
          className="font-medium"
          style={{ color: active ? 'var(--foreground)' : 'var(--muted-foreground)' }}
        >
          {averageText}
        </span>
      </span>
    </div>
  );
}
