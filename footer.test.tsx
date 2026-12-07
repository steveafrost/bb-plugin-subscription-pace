// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { loadPluginApp, renderSlot } from '@get-bb/plugin-sdk/testing/app';
import { afterEach, describe, expect, it } from 'vitest';
import type { SlotSnapshot, Snapshot } from './collector.js';

/**
 * The sidebar footer, rendered the way bb renders it — through the real
 * registration, not by mounting `PaceFooter` directly, so the test fails if the
 * registration is dropped rather than if the component merely stops being used.
 *
 * What it has to get right is narrower than the panel's: a ring for every
 * readable subscription, the remaining share of each, and no invented reading
 * for one that could not be read. Everything else belongs in the panel.
 */

afterEach(cleanup);

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

const slot = (over: Partial<SlotSnapshot> & { index: number }): SlotSnapshot => ({
  kind: 'vercel-token-pass',
  label: 'Vercel Token Pass',
  source: 'vercel-gateway',
  status: 'ok',
  allowanceUsd: 150,
  allowanceEntered: false,
  periodWindow: null,
  percentOfAllowance: true,
  usedPercent: 20,
  spentUsd: 30,
  remainingUsd: 120,
  ratePercentPerDay: 1,
  rateBasis: 'recent',
  projectedPercent: 28,
  hitDay: null,
  periodStart: '2026-11-20',
  periodEnd: day(6),
  renewal: '2026-12-20',
  resetsAt: null,
  daily: [{ day: day(6), percent: 20 }],
  windows: [],
  lastSpendDay: day(6),
  staleSince: null,
  historyRefused: false,
  hint: null,
  ...over,
});

const snapshot = (slots: SlotSnapshot[]): Snapshot => {
  const readable = slots.filter(entry => entry.status === 'ok');
  return {
    slots,
    overall: {
      readable: readable.length,
      configured: slots.filter(entry => entry.status !== 'disabled').length,
      attention: readable.filter(entry =>
        entry.usedPercent !== null && (entry.usedPercent >= 100 || entry.hitDay !== null)).length,
    },
    observedAt: 1_800_000_000_000,
  };
};

/**
 * The one disclosure this plugin registers.
 *
 * Narrowed by kind rather than asserted: the collected item is a union of an
 * action (a callback, no component) and a disclosure (a component, no callback),
 * so a test that mounted `.component` off the union would only compile while the
 * registration happened to be the right shape.
 */
const disclosure = async () => {
  const app = await loadPluginApp(() => import('./app.js'));
  const item = app.experimentalSidebarFooterItems[0];
  if (!item) throw new Error('the footer is not registered');
  if (item.kind !== 'disclosure') throw new Error(`expected a disclosure, got ${item.kind}`);
  return item;
};

const footer = async (snap: Snapshot) => {
  const item = await disclosure();
  return renderSlot(
    { component: item.component },
    // The host passes `dismiss` to every disclosure. This widget does not use
    // it — it has no close control of its own — but the prop is required.
    { dismiss: () => {} },
    { settings: {}, rpc: { getSnapshot: () => snap } } as never,
  );
};

describe('the sidebar footer', () => {
  it('is registered as a disclosure named after the plugin', async () => {
    // A disclosure rather than an action: it opens a small panel, and an action
    // registration would need a callback with nothing to do.
    const app = await loadPluginApp(() => import('./app.js'));
    const item = app.experimentalSidebarFooterItems[0];
    expect(item).toBeDefined();
    expect(item!.id).toBe('subscription-pace');
    expect(item!.label).toBe('Subscription Pace');
    // A namespaced declared icon, not a built-in name that would silently fall
    // back to the generic glyph.
    expect(item!.icon).toBe('subscription-pace/pace');
  });

  it('states what is left, per subscription, as a number', async () => {
    // The ring is the glance; the number is there so the arc does not have to be
    // estimated. Remaining, not used: "8% left" is the fact that decides whether
    // to open the panel.
    const view = await footer(snapshot([slot({ index: 0, usedPercent: 92 })]));
    expect(await view.findByText('Vercel Token Pass')).toBeTruthy();
    expect(view.getByText('8% left')).toBeTruthy();
  });

  it('draws the remaining share as the arc, so a fresh allowance is a full ring', async () => {
    // The Fireworks/Token Pass convention. Filling with spend instead would draw
    // a rarely used subscription as an almost-empty circle, which at 18px reads
    // as a broken icon rather than as good news.
    const view = await footer(snapshot([slot({ index: 0, usedPercent: 10 })]));
    await view.findByText('Vercel Token Pass');
    const circles = view.container.querySelectorAll('svg circle');
    // One track plus one arc.
    expect(circles).toHaveLength(2);
    const arc = circles[1]!;
    const [drawn] = (arc.getAttribute('stroke-dasharray') ?? '').split(' ');
    const circumference = 2 * Math.PI * 40;
    // 90% remaining.
    expect(Number(drawn)).toBeCloseTo(circumference * 0.9, 4);
  });

  it('draws no arc at all on a spent allowance', async () => {
    // A zero-length dash with a round cap paints a dot that reads as a tiny
    // amount left. Nothing is drawn instead.
    const view = await footer(snapshot([slot({ index: 0, usedPercent: 100, remainingUsd: 0 })]));
    await view.findByText('Vercel Token Pass');
    expect(view.getByText('0% left')).toBeTruthy();
    expect(view.container.querySelectorAll('svg circle')).toHaveLength(1);
  });

  it('marks a ring in trouble without turning every ring amber', async () => {
    // Amber is the only signal available in a widget that prints no verdict, so
    // it is spent on the slots that are actually in trouble — over the limit, or
    // forecast to hit it before the reset.
    const view = await footer(snapshot([
      slot({ index: 0, usedPercent: 40 }),
      slot({
        index: 1, kind: 'opencode-go', label: 'OpenCode Go', source: 'opencode-usage',
        allowanceUsd: 0, usedPercent: 55, hitDay: day(9), spentUsd: null, remainingUsd: null,
      }),
    ]));
    await view.findByText('OpenCode Go');
    const arcs = Array.from(view.container.querySelectorAll('svg circle'))
      .filter(circle => circle.getAttribute('stroke') !== 'currentColor');
    expect(arcs).toHaveLength(2);
    // The calm one keeps its series colour; the one in trouble takes the warning.
    expect(arcs[0]!.getAttribute('stroke')).toContain('#');
    expect(arcs[1]!.getAttribute('stroke')).toBe('var(--warning)');
  });

  it('names a subscription it cannot read instead of drawing an empty ring', async () => {
    // An empty ring means "spent". Drawing one for a source that failed is the
    // one lie this widget could tell, and it is also invisible: the reader would
    // see a spent subscription rather than a broken one.
    const view = await footer(snapshot([
      slot({ index: 0 }),
      slot({
        index: 2, kind: 'antigravity', label: 'Antigravity (Gemini)', source: 'antigravity-usage',
        status: 'unauthenticated', usedPercent: null, spentUsd: null, remainingUsd: null, daily: [],
      }),
    ]));
    await view.findByText('Vercel Token Pass');
    expect(view.getByText(/No reading: Antigravity \(Gemini\)/)).toBeTruthy();
    // One ring, for the one reader that answered.
    expect(view.container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('omits an untracked slot entirely', async () => {
    // A slot on "Not tracked" is not a subscription that failed; it is one the
    // user does not have. Listing it as unreadable would invent a problem.
    const view = await footer(snapshot([
      slot({ index: 0 }),
      slot({ index: 1, kind: 'none', label: 'Slot 2', status: 'disabled', usedPercent: null, daily: [] }),
    ]));
    await view.findByText('Vercel Token Pass');
    expect(view.queryByText(/No reading/)).toBeNull();
    expect(view.queryByText('Slot 2')).toBeNull();
  });

  it('says so plainly when nothing is tracked, rather than drawing nothing', async () => {
    // An empty footer with no explanation reads as a broken plugin. The panel has
    // the setup steps; this says which state the plugin is in and stops.
    const view = await footer(snapshot([
      slot({ index: 0, kind: 'none', label: 'Slot 1', status: 'disabled', usedPercent: null, daily: [] }),
    ]));
    expect(await view.findByText('No subscription tracked')).toBeTruthy();
    expect(view.container.querySelectorAll('svg')).toHaveLength(0);
  });

  it('carries no second fact per row', async () => {
    // The footer is a glance, so a row is a ring, a name and a share. The reset
    // date was here for one iteration and it turned four glancing lines into a
    // table — which is the panel's job, and the panel already has it.
    const view = await footer(snapshot([slot({ index: 0, renewal: '2026-12-20' })]));
    await view.findByText('Vercel Token Pass');
    expect(view.queryByText('Dec 20')).toBeNull();
    expect(view.queryByText(/Resets|Renews/)).toBeNull();
  });

  it('reports its own failure rather than showing the last good rings', async () => {
    // A stale ring is worse than no ring: it states a level that may have changed
    // with nothing saying it is old.
    const item = await disclosure();
    const view = renderSlot(
      { component: item.component },
      { dismiss: () => {} },
      { settings: {}, rpc: { getSnapshot: () => Promise.reject(new Error('offline')) } } as never,
    );
    expect(await view.findByText(/could not read its state/)).toBeTruthy();
    expect(view.container.querySelectorAll('svg')).toHaveLength(0);
  });
});
