import type { BbPluginApi } from '@get-bb/plugin-sdk';

/**
 * The streaming output events that carry model-generated text.
 *
 * Tool output (`item/commandExecution/outputDelta`, `item/fileChange/outputDelta`)
 * is deliberately absent: it is not model output, so counting it would report a
 * fast token rate while an agent waits on a shell command. Reasoning and plan
 * text are included because providers bill and emit them as generated tokens.
 */
export const LIVE_DELTA_EVENT_TYPES = [
  'item/agentMessage/delta',
  'item/reasoning/textDelta',
  'item/reasoning/summaryTextDelta',
  'item/plan/delta',
] as const;

/**
 * A trailing window short enough to react when a turn stops, long enough that
 * chunk arrival noise does not make the number jump every second.
 */
export const LIVE_RATE_WINDOW_MS = 2_000;

/** The longer window behind the quiet `avg` figure beside the live rate. */
export const LIVE_AVG_WINDOW_MS = 60_000;

/** bb rejects an event page larger than 100 rows, so every read stays below it. */
const EVENT_PAGE_LIMIT = 100;

/**
 * Models tokenize differently, and a streaming delta carries text rather than a
 * token count. Four characters per token is the common English/code estimate;
 * the widget labels this figure as an estimate so it does not claim the
 * precision of a provider's own token usage event.
 */
export const CHARS_PER_TOKEN = 4;

export interface LiveDeltaRow {
  seq: number;
  createdAt: number;
  chars: number;
}

export interface LiveRateSource {
  listActiveThreads(): Promise<{ id: string }[]>;
  listEvents(args: {
    threadId: string;
    afterSeq?: number;
    order: 'asc' | 'desc';
    limit: number;
  }): Promise<LiveDeltaRow[]>;
}

export interface LiveRateSnapshot {
  tokensPerSecond: number;
  averageTokensPerSecond: number;
  windowMs: number;
  sampledAt: string;
}

export function charsInDelta(value: unknown): number {
  return typeof value === 'string' ? Array.from(value).length : 0;
}

/** Sliding character count backing the trailing live and average rates. */
export function createLiveRateWindow(
  windowMs = LIVE_RATE_WINDOW_MS,
  averageWindowMs = LIVE_AVG_WINDOW_MS,
) {
  const retentionMs = Math.max(windowMs, averageWindowMs);
  let samples: { atMs: number; chars: number }[] = [];
  // The earliest sample we observed bounds the first minute's average. Without
  // it a freshly started plugin would divide a few seconds of output by a full
  // minute and understate the average until the window filled.
  let observedSince: number | null = null;

  const prune = (nowMs: number) => {
    const cutoff = nowMs - retentionMs;
    if (samples.length > 0 && samples[0]!.atMs <= cutoff) {
      samples = samples.filter(sample => sample.atMs > cutoff);
    }
  };

  const rateOver = (nowMs: number, spanMs: number): number => {
    prune(nowMs);
    const cutoff = nowMs - spanMs;
    let chars = 0;
    for (const sample of samples) {
      if (sample.atMs >= cutoff) chars += sample.chars;
    }
    if (chars <= 0) return 0;
    return (chars / CHARS_PER_TOKEN) / (spanMs / 1000);
  };

  return {
    record(atMs: number, chars: number, nowMs = Date.now()): void {
      if (!Number.isFinite(atMs) || !Number.isFinite(chars) || chars <= 0) return;
      // Clamp a slightly future event timestamp so it cannot outlive its window.
      const at = Math.min(atMs, nowMs);
      if (at <= nowMs - retentionMs) return;
      observedSince = observedSince === null ? at : Math.min(observedSince, at);
      samples.push({ atMs: at, chars });
      samples.sort((a, b) => a.atMs - b.atMs);
      prune(nowMs);
    },
    tokensPerSecond(nowMs = Date.now()): number {
      return rateOver(nowMs, windowMs);
    },
    averageTokensPerSecond(nowMs = Date.now()): number {
      if (observedSince === null) return 0;
      // Never divide by less than the live window: a single chunk should not
      // make the average spike above the rate the same chunk produced.
      const observedMs = Math.min(averageWindowMs, Math.max(windowMs, nowMs - observedSince));
      return rateOver(nowMs, observedMs);
    },
  };
}

/**
 * Polls active threads' streaming text deltas and returns a live output-token
 * estimate. Cursors keep each poll to only the events that arrived since the
 * previous one; the first sight of a thread baselines its newest events so a
 * long-running session cannot dump its whole history into one reading.
 */
export function createLiveRateTracker(
  source: LiveRateSource,
  options?: { windowMs?: number; averageWindowMs?: number; now?: () => number },
) {
  const windowMs = options?.windowMs ?? LIVE_RATE_WINDOW_MS;
  const averageWindowMs = options?.averageWindowMs ?? LIVE_AVG_WINDOW_MS;
  const retentionMs = Math.max(windowMs, averageWindowMs);
  const now = options?.now ?? Date.now;
  const window = createLiveRateWindow(windowMs, averageWindowMs);
  const cursors = new Map<string, number>();
  let inflight: Promise<LiveRateSnapshot> | null = null;

  const snapshot = (nowMs: number): LiveRateSnapshot => ({
    tokensPerSecond: window.tokensPerSecond(nowMs),
    averageTokensPerSecond: window.averageTokensPerSecond(nowMs),
    windowMs,
    sampledAt: new Date(nowMs).toISOString(),
  });

  const run = async (nowMs: number): Promise<LiveRateSnapshot> => {
    const threads = await source.listActiveThreads();
    let failedThreads = 0;
    let lastError: unknown = null;

    for (const thread of threads) {
      try {
        const cursor = cursors.get(thread.id);
        if (cursor === undefined) {
          // New to us: read the latest page backwards, keep only events still
          // inside the window, then continue from the newest sequence.
          const recent = await source.listEvents({
            threadId: thread.id,
            order: 'desc',
            limit: EVENT_PAGE_LIMIT,
          });
          let newest = 0;
          for (const row of recent) {
            if (row.seq > newest) newest = row.seq;
            if (row.createdAt > nowMs - retentionMs) {
              window.record(row.createdAt, row.chars, nowMs);
            }
          }
          cursors.set(thread.id, newest);
          continue;
        }

        let nextCursor = cursor;
        // A busy thread can emit more than one page between polls; keep paging
        // until the page is short so no delta is silently left behind.
        while (true) {
          const rows = await source.listEvents({
            threadId: thread.id,
            afterSeq: nextCursor,
            order: 'asc',
            limit: EVENT_PAGE_LIMIT,
          });
          if (rows.length === 0) break;
          let advanced = false;
          for (const row of rows) {
            if (row.seq > nextCursor) {
              nextCursor = row.seq;
              advanced = true;
            }
            if (row.createdAt > nowMs - retentionMs) {
              window.record(row.createdAt, row.chars, nowMs);
            }
          }
          if (!advanced || rows.length < EVENT_PAGE_LIMIT) break;
        }
        cursors.set(thread.id, nextCursor);
      } catch (error) {
        failedThreads += 1;
        lastError = error;
      }
    }

    if (threads.length > 0 && failedThreads === threads.length) {
      throw lastError instanceof Error ? lastError : new Error('Could not read active thread events.');
    }
    return snapshot(nowMs);
  };

  return {
    refresh(): Promise<LiveRateSnapshot> {
      if (inflight !== null) return inflight;
      const runNow = now();
      const pending = run(runNow).finally(() => {
        if (inflight === pending) inflight = null;
      });
      inflight = pending;
      return pending;
    },
    snapshot(): LiveRateSnapshot {
      return snapshot(now());
    },
  };
}

/**
 * The bb SDK adapter. Only threads currently running a turn are polled; their
 * deltas are normalized by bb across providers, which is why no per-provider
 * code appears here.
 */
export function createBbLiveRateSource(bb: BbPluginApi): LiveRateSource {
  return {
    async listActiveThreads() {
      const rows = await bb.sdk.threads.list({ includeHidden: true });
      return rows
        .filter(row => (row.status === 'active' || row.status === 'starting')
          && !row.archivedAt && !row.deletedAt)
        .map(row => ({ id: row.id }));
    },
    async listEvents({ threadId, afterSeq, order, limit }) {
      const rows = await bb.sdk.threads.events.list({
        threadId,
        types: LIVE_DELTA_EVENT_TYPES,
        order,
        limit: String(limit),
        ...(afterSeq === undefined ? {} : { afterSeq: String(afterSeq) }),
      });
      const deltas: LiveDeltaRow[] = [];
      for (const row of rows) {
        const data = row.data as { delta?: unknown };
        deltas.push({
          seq: row.seq,
          createdAt: row.createdAt,
          chars: charsInDelta(data.delta),
        });
      }
      return deltas;
    },
  };
}
