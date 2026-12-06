import { useEffect, useState } from 'react';
import { useRpc, useSettings } from '@get-bb/plugin-sdk/app';
import type { rpcContract } from '../server.js';
import type { SlotSnapshot, Snapshot } from '../collector.js';
import { seriesColor } from '../lib/series.js';

/**
 * The sidebar footer: one ring per readable subscription, and almost no words.
 *
 * This is a glance, not a summary. The panel already carries every number a row
 * can justify — dollars, the projected hit day, the nested windows, the period
 * dates — and repeating any of it here would make the footer a second dashboard
 * that has to be read rather than seen. So a ring carries one fact: how much of
 * that subscription's allowance is **left**. The percentage beside it is the same
 * fact as a number, for the reader who wants to be sure of an arc.
 *
 * **The arc is the remaining share**, as in the Fireworks and Token Pass widgets
 * this follows: a full ring is an untouched allowance, an empty one is a spent
 * one. The opposite convention — filling as spend accumulates — would leave a
 * rarely used subscription drawn as an almost-empty circle, which at this size
 * reads as a broken icon rather than as good news.
 *
 * A subscription that cannot be read is listed by name rather than drawn: an
 * empty ring means "spent", and saying that about a source that failed is the
 * one lie this widget could tell.
 */

/** Ring geometry, in the SVG's own units, so the stroke scales with the size. */
const VIEW = 96;
const RADIUS = 40;
const STROKE = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * The snapshot, shared with the panel's own fetch.
 *
 * This mounts on every app start while the panel mounts only when opened, so it
 * is usually the first read. It asks with `refresh: false`, which lands on the
 * collector's cache whenever the panel has just filled it, and the server's own
 * 60-second window bounds the rest.
 */
function useFooterSnapshot() {
  const rpc = useRpc<typeof rpcContract>();
  const settings = useSettings();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const settingsKey = JSON.stringify(settings.values ?? {});

  useEffect(() => {
    let active = true;
    setFailed(false);
    rpc.call('getSnapshot', { refresh: false })
      .then(result => { if (active) setSnapshot(result as Snapshot); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setSnapshot(current => current); });
    return () => { active = false; };
  }, [rpc, settingsKey]);

  return { snapshot, failed };
}

/**
 * Whether the row is in trouble: over the limit, or forecast to be before the
 * reset. The same test the panel's header counts with, so the ring that goes
 * amber and the number that says "needs attention" always agree.
 */
const inTrouble = (slot: SlotSnapshot): boolean =>
  slot.usedPercent !== null && (slot.usedPercent >= 100 || slot.hitDay !== null);

/**
 * One subscription's ring.
 *
 * `usedPercent` is a share of that subscription's own allowance, which is the
 * unit the whole plugin works in — so a ring three-quarters full means the same
 * thing beside Vercel's $150 pass and beside OpenCode's per-model limit, and
 * comparing two rings is comparing two answers to the same question.
 */
function Ring({ slot }: { slot: SlotSnapshot }) {
  const used = Math.max(0, Math.min(100, slot.usedPercent ?? 0));
  const remaining = 100 - used;
  const warn = inTrouble(slot);
  // A slot in trouble is amber whatever colour its line has in the chart: the
  // one thing worth spotting at a glance has to beat the series palette.
  const color = warn ? 'var(--warning)' : seriesColor(slot.index);
  // A rounded cap on a zero-length arc draws a dot, so it is left square when
  // there is nothing left to draw.
  const arc = remaining / 100;
  return (
    <svg
      width={20}
      height={20}
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      aria-hidden
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* The track is always drawn, so a spent ring still reads as a ring. */}
      <circle
        cx={VIEW / 2}
        cy={VIEW / 2}
        r={RADIUS}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.18}
        strokeWidth={STROKE}
      />
      {arc > 0 ? (
        <circle
          cx={VIEW / 2}
          cy={VIEW / 2}
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap={arc >= 1 ? 'butt' : 'round'}
          transform={`rotate(-90 ${VIEW / 2} ${VIEW / 2})`}
          strokeDasharray={`${CIRCUMFERENCE * arc} ${CIRCUMFERENCE}`}
        />
      ) : null}
    </svg>
  );
}

/**
 * One line: ring, name, and what is left of that allowance.
 *
 * The reset date is deliberately absent. It is a second fact per row and it turns
 * four glanceable lines into a small table, which is the panel's job — and the
 * two rings it would most help compare are the two the panel's rows already put
 * side by side.
 */
function FooterRow({ slot }: { slot: SlotSnapshot }) {
  const warn = inTrouble(slot);
  const remaining = Math.max(0, 100 - (slot.usedPercent ?? 0));
  return (
    <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--muted-foreground)' }}>
      <Ring slot={slot} />
      <span className="min-w-0 flex-1 truncate">{slot.label}</span>
      <span
        className="shrink-0 tabular-nums font-medium"
        // Amber only where there is a problem, so a footer with one subscription
        // in trouble still points at that one.
        style={{ color: warn ? 'var(--warning-text)' : 'var(--foreground)' }}
      >
        {`${remaining.toFixed(0)}% left`}
      </span>
    </div>
  );
}

export function PaceFooter() {
  const { snapshot, failed } = useFooterSnapshot();
  const readable = (snapshot?.slots ?? []).filter(slot => slot.status === 'ok');
  // Named, not drawn: a tracked subscription with no reading must not vanish, or
  // the footer would disagree with the panel about what is being tracked.
  const unreadable = (snapshot?.slots ?? [])
    .filter(slot => slot.status !== 'ok' && slot.status !== 'disabled')
    .map(slot => slot.label);

  if (failed) {
    return (
      <p className="px-2 py-1 text-xs" role="status" style={{ color: 'var(--muted-foreground)' }}>
        Subscription Pace could not read its state.
      </p>
    );
  }
  if (snapshot === null) {
    return (
      <p className="px-2 py-1 text-xs" role="status" style={{ color: 'var(--muted-foreground)' }}>
        Reading subscriptions…
      </p>
    );
  }
  if (readable.length === 0 && unreadable.length === 0) {
    // Nothing tracked is not an error and has no ring to draw. Setup lives in the
    // panel; repeating it here would be the second dashboard this avoids.
    return (
      <p className="px-2 py-1 text-xs" role="status" style={{ color: 'var(--muted-foreground)' }}>
        No subscription tracked
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 px-2 py-1.5" aria-label="Subscription Pace">
      {readable.map(slot => <FooterRow key={slot.index} slot={slot} />)}
      {unreadable.length > 0 ? (
        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
          No reading: {unreadable.join(', ')}
        </p>
      ) : null}
    </div>
  );
}
