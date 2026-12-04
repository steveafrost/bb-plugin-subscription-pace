// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { renderSlot } from '@get-bb/plugin-sdk/testing/app';
import { afterEach, describe, expect, it } from 'vitest';
import { SlotSettingsSection } from './components/SlotSettings.js';
import { slotFieldSpecs, type FieldApplicability } from './server.js';
import { KIND_META, NO_KIND, type SubscriptionKind } from './config.js';
import type { SlotValues } from './slots-store.js';

/**
 * Which fields the settings page shows, and what it says about them.
 *
 * The page used to show all five fields for every slot. That is how a slot
 * tracking Vercel came to offer "Spend so far this period" — a box the collector
 * never reads for a live source — and why filling every field still produced no
 * number with nothing on screen to say which one mattered. These tests pin the
 * per-kind rules rather than the markup: the rule is what the reader depends on,
 * and it is decided on the server so the app cannot grow its own copy.
 */

afterEach(cleanup);

const specs = (values: Record<string, string | number>) =>
  slotFieldSpecs(values as unknown as SlotValues);

/** One field's rule for one slot, by its bare name. */
const ruleFor = (kind: string, field: 'Kind' | 'Label' | 'Allowance' | 'RenewalDay' | 'ManualSpend') => {
  const spec = specs({ slot1Kind: kind }).find(entry => entry.key === `slot1${field}`);
  if (!spec) throw new Error(`no ${field} field for ${kind}`);
  return spec;
};

const VIEWS: { kind: string; field: 'Kind' | 'Label' | 'Allowance' | 'RenewalDay' | 'ManualSpend' }[] = [
  { kind: 'vercel-token-pass', field: 'Kind' },
  { kind: 'vercel-token-pass', field: 'Label' },
  { kind: 'vercel-token-pass', field: 'Allowance' },
  { kind: 'vercel-token-pass', field: 'RenewalDay' },
  { kind: 'vercel-token-pass', field: 'ManualSpend' },
  { kind: 'opencode-go', field: 'Allowance' },
  { kind: 'opencode-go', field: 'ManualSpend' },
  { kind: 'codex', field: 'Allowance' },
  { kind: 'codex', field: 'ManualSpend' },
  { kind: 'claude', field: 'Allowance' },
  { kind: 'claude', field: 'ManualSpend' },
  { kind: NO_KIND, field: 'Kind' },
  { kind: NO_KIND, field: 'Allowance' },
];

describe('per-kind field rules', () => {
  it('hides the spend box for every live source and requires it for a manual one', () => {
    // The single concrete complaint: "Spend so far this period" beside a Vercel
    // slot, which the collector discards. It has to be hidden for all three live
    // sources, not just the one that was reported.
    for (const kind of Object.keys(KIND_META).filter(isLive)) {
      const spec = ruleFor(kind, 'ManualSpend');
      expect(spec.applies, `${kind} should not offer a spend box`).toBe(false);
      expect(spec.required).toBe(false);
    }
    for (const kind of Object.keys(KIND_META).filter(name => KIND_META[name as SubscriptionKind].source === 'manual')) {
      const spec = ruleFor(kind, 'ManualSpend');
      expect(spec.applies, `${kind} needs a spend box`).toBe(true);
      expect(spec.required).toBe(true);
    }
  });

  it('requires an allowance only where the row cannot work one out', () => {
    // A manual plan divides the figure you type by an allowance you type; there
    // is no default to fall back on, so the field is required. A live source
    // carries a catalogue figure (or, for OpenCode, deliberately none), so
    // marking it required would teach the reader to ignore the mark.
    expect(ruleFor('claude', 'Allowance')).toMatchObject({ applies: true, required: true });
    for (const kind of isLiveKinds()) {
      expect(ruleFor(kind, 'Allowance')).toMatchObject({ applies: true, required: false });
    }
  });

  it('keeps the picker as the one required control for a live kind', () => {
    // "Kind" is the slot's on switch, so it is required for anything tracked —
    // the row cannot exist without a subscription named. For an untracked slot
    // it is not required: "Not tracked" is a finished answer, not an omission.
    for (const kind of [...isLiveKinds(), 'claude']) {
      expect(ruleFor(kind, 'Kind')).toMatchObject({ applies: true, required: true });
    }
    expect(ruleFor(NO_KIND, 'Kind')).toMatchObject({ applies: true, required: false });
  });

  it('shows only the picker on an untracked slot', () => {
    const applied = specs({ slot1Kind: NO_KIND })
      .filter(spec => spec.key.startsWith('slot1'))
      .filter(spec => spec.applies)
      .map(spec => spec.key.replace(/^slot1/, ''));
    expect(applied).toEqual(['Kind']);
  });

  it('never marks the renewal day as required', () => {
    // Every source falls back to the catalogue day, and all three live sources
    // publish a reset that overrides the field outright. Requiring it would
    // claim the row needs it, which is false for every kind in the catalogue.
    for (const kind of [...Object.keys(KIND_META), NO_KIND]) {
      expect(ruleFor(kind, 'RenewalDay').required, kind).toBe(false);
    }
  });

  it('describes the renewal day as a fallback rather than Vercel’s only source', () => {
    // It used to read "Vercel does not [publish a reset], so its day comes from
    // here". `/v1/credits` now returns `token_pass.resets_at`, and the source
    // prefers it, so that sentence sent the reader to correct a field the
    // collector had stopped reading.
    for (const kind of ['vercel-token-pass', 'opencode-go', 'codex', 'claude']) {
      const text = ruleFor(kind, 'RenewalDay').description;
      expect(text, kind).toMatch(/fallback/i);
      expect(text, kind).not.toMatch(/Vercel does not/);
    }
  });

  it('calls the Codex allowance a scale rather than a measurement', () => {
    // The provider reports a share of a plan and no price, so this figure is
    // what the percentage is drawn against — never what a spend is derived from
    // unless the user supplied it. The row enforces that; the field must not
    // contradict it by promising dollars.
    const text = ruleFor('codex', 'Allowance').description;
    expect(text).toMatch(/scale, not a measurement/i);
  });

  it('reads the Vercel allowance default from the catalogue rather than a literal', () => {
    // $80 → $150 happened once already, and a hardcoded figure here would have
    // survived it. Whatever KIND_META says is what this field must advertise.
    const { allowanceUsd } = KIND_META['vercel-token-pass'];
    const spec = ruleFor('vercel-token-pass', 'Allowance');
    expect(spec.placeholder).toBe(allowanceUsd);
    expect(spec.description).toContain(`$${allowanceUsd}`);
  });

  it('sends the rule for every option the picker offers, so a switch redraws at once', () => {
    // The page reads `conditions` while the picker is unsaved. A kind missing
    // from that map would fall back to the stored kind's rule and keep showing a
    // field the new choice does not use — the same confusion, one save later.
    const spec = ruleFor('vercel-token-pass', 'ManualSpend');
    const options = ruleFor('vercel-token-pass', 'Kind').options ?? [];
    expect(options.length).toBeGreaterThan(1);
    for (const option of options) {
      const rule: FieldApplicability | undefined = spec.conditions[option.value];
      expect(rule, `no rule for ${option.value}`).toBeDefined();
      expect(rule!.applies).toBe(KIND_META[option.value as SubscriptionKind]?.source === 'manual'
        || option.value === 'none'
          ? option.value !== 'none' && KIND_META[option.value as SubscriptionKind].source === 'manual'
          : false);
    }
  });

  it('keeps the wire keys the app already reads', () => {
    // Backward compatibility: the rule fields are additions, and a field object
    // that lost `value` or `placeholder` would break the inputs silently.
    const spec = ruleFor('vercel-token-pass', 'Allowance');
    expect(Object.keys(spec)).toEqual(expect.arrayContaining([
      'key', 'kind', 'label', 'description', 'value', 'placeholder', 'applies', 'required', 'conditions',
    ]));
  });

  it('agrees with the collector about which kind reads which source', () => {
    // The rules are keyed off `KIND_META[kind].source`, so this asserts the
    // mapping a reader would infer from the catalogue rather than restating the
    // switch: a manual source is the only one with a spend box.
    for (const [kind, meta] of Object.entries(KIND_META)) {
      const applies = ruleFor(kind, 'ManualSpend').applies;
      expect(applies, kind).toBe(meta.source === 'manual');
    }
  });
});

describe('the settings page renders the rules', () => {
  /** The section payload the host would serve for these slot values. */
  const section = (values: Record<string, string | number>) => {
    const fields = specs(values);
    const byIndex = new Map<number, typeof fields>();
    for (const field of fields) {
      const n = Number(/^slot(\d+)/.exec(field.key)?.[1] ?? 1) - 1;
      byIndex.set(n, [...(byIndex.get(n) ?? []), field]);
    }
    return {
      slots: Array.from({ length: 5 }, (_, index) => ({ index, fields: byIndex.get(index) ?? [] })),
      credentials: {
        gatewayApiKey: { label: 'Vercel AI Gateway API key', isSet: Boolean(values.gatewaySet) },
        opencodeApiKey: { label: 'OpenCode API key', isSet: Boolean(values.opencodeSet) },
      },
    };
  };

  const mount = async (values: Record<string, string | number>) => {
    const payload = section(values);
    const view = renderSlot(
      { component: SlotSettingsSection },
      { id: 'slots' } as never,
      { settings: {}, rpc: { getSlotSettings: async () => payload } } as never,
    );
    await view.findByRole('button', { name: 'Save slots' });
    return { view, payload };
  };

  /** Expand one slot's card so its fields mount. */
  const expand = async (view: Awaited<ReturnType<typeof mount>>['view'], name: string) => {
    const button = await view.findByRole('button', { name: new RegExp(name) });
    button.click();
    return button;
  };

  it('hides the spend box on a live slot and shows it on a manual one', async () => {
    const { view } = await mount({ slot1Kind: 'vercel-token-pass', slot2Kind: 'claude' });
    await expand(view, 'Vercel Token Pass');
    // The Vercel card is open; the Claude card is still collapsed and is not in
    // the document at all, which is why this asserts on the expanded card only.
    expect(view.queryByLabelText(/Spend so far this period/)).toBeNull();
    expect(view.getByLabelText(/Allowance per period/)).toBeTruthy();
    await expand(view, 'Claude Pro / Max');
    // Now two cards are open: the manual one offers the spend box, and the live
    // one still does not — the rule follows each slot's own kind.
    expect(view.getAllByLabelText(/Spend so far this period/).length).toBe(1);
    expect(view.getAllByLabelText(/Allowance per period/).length).toBe(2);
  });

  it('marks the required fields and says what the slot needs', async () => {
    const { view } = await mount({ slot1Kind: 'claude' });
    await expand(view, 'Claude Pro / Max');
    expect(view.getAllByText('(required)').length).toBeGreaterThanOrEqual(2);
    expect(view.getByText(/Nothing can read this plan, so enter the spend yourself/)).toBeTruthy();
  });

  it('names the key a live slot needs and says when it is missing', async () => {
    // The unconfigured-install case: one Vercel slot, no key pasted. The page
    // has to name the key, because the row it produces says only "Not
    // configured" — which does not say which of the two keys is outstanding.
    const { view } = await mount({ slot1Kind: 'vercel-token-pass' });
    expect(view.getByText('Vercel AI Gateway API key')).toBeTruthy();
    expect(view.getByText(/One key is still needed/)).toBeTruthy();
    expect(view.getByText(/needed by Vercel Token Pass/)).toBeTruthy();
  });

  it('says nothing about keys when no tracked slot needs one', async () => {
    // A manual plan needs no credential, and an untracked install needs none at
    // all. The summary is absent rather than claiming "all keys set", which reads
    // as a check the reader has to pass.
    const { view } = await mount({ slot1Kind: 'claude' });
    expect(view.queryByText(/still needed/)).toBeNull();
    expect(view.queryByText(/have the keys they need/)).toBeNull();
  });

  it('says the keys and the slots save separately', async () => {
    // The other half of the reported confusion: two save paths with nothing
    // saying which one covers what. Both the section and the first-run steps
    // carry it now.
    const { view } = await mount({ slot1Kind: 'vercel-token-pass' });
    expect(view.getByText(/Two saves/)).toBeTruthy();
    expect(view.getByText(/Save slots” below does not cover them/)).toBeTruthy();
  });

  it('says nothing once every key it needs is set', async () => {
    // A tick box the reader has to pass is noise: the row showing a percentage is
    // the confirmation. The summary only appears when something is missing.
    const { view } = await mount({ slot1Kind: 'vercel-token-pass', gatewaySet: 1 });
    expect(view.queryByText(/still needed/)).toBeNull();
    expect(view.queryByText(/Vercel AI Gateway API key/)).toBeNull();
  });
});

function isLive(name: string): boolean {
  return name !== 'manual' && KIND_META[name as SubscriptionKind].source !== 'manual';
}

function isLiveKinds(): SubscriptionKind[] {
  return (Object.keys(KIND_META) as SubscriptionKind[]).filter(kind => KIND_META[kind].source !== 'manual');
}
