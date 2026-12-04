# Subscription Pace

Track several AI subscription allowances in one panel: how much of each you have used, whether
it will last until the reset, and which of them needs attention.

## What it shows

A single chart with every subscription as its own line, plus a filter to look at one, two, or
three at a time. Each row names the number that matters — the percentage used, the day the
current rate runs the allowance out, and when it resets.

**Vercel Token Pass** and **OpenCode Go** are read live. Any of the five slots can take any kind
from the catalogue: Claude Pro / Max, ChatGPT / Codex, GitHub Copilot, Cursor, Gemini, the
Anthropic and OpenAI APIs, or a figure you type in yourself. No slot is fixed to a subscription.

## Why percent of allowance

Providers do not agree on units. Vercel publishes dollars. OpenCode publishes percentages and no
history at all. So every slot is measured the one way they share:

```
usedPercent = spend / that subscription's own allowance × 100
```

That is the chart's axis, fixed at 0 to 110% so the allowance rule stays visible whether a line
sits at 6% or at 100%. Dollars appear only where a provider publishes them — on the row.

**There is no combined percentage.** It was removed rather than fixed, because the arithmetic was
sound but its inputs were not: the figure was weighted by each slot's allowance, and OpenCode's
allowance is a *per-model* monthly limit ($15–$100 depending on model) that the endpoint never
names. The same 27% is $27 on a $100 model and $4.05 on a $15 one, so any weight is a guess.

What replaces it is a **count in the panel's header** — how many readable subscriptions are over
the limit, or on pace to be before the next reset. The second half is what a combined average
could never say: 60% used is fine until you know it took three days.

Nor is there a "closest to its limit". A plan at 95% on day 30 is not worse than one at 60% on
day 3, so ranking by percent would mislead. Each row carries its own verdict.

## Where the numbers come from

| Subscription | Source |
| --- | --- |
| Vercel Token Pass | The AI Gateway spend report, read with the key bb already holds |
| OpenCode Go | Its `/usage` endpoint, sampled hourly to build the trend it does not publish |
| ChatGPT / Codex | BB's own Codex provider, which reads the plan's quota |
| Everything else | A figure you enter, dated to the day you last changed it |

Only two settings are credentials: your Vercel AI Gateway key and your OpenCode key, and only if
you track those providers — Codex uses BB's own provider sign-in, and a plan you enter by hand
needs no key at all. Both keys are stored in BB's own secret files, never returned to the
interface, and never sent anywhere except the provider they belong to. The settings page is told
only whether each one is set, so it can name the one you are missing.

## What it will not do

- **It does not guess.** A provider that cannot be read shows as unreadable, never as zero — a
  subscription with an unknown balance is not a subscription with an empty one.
- **It does not invent history.** OpenCode publishes no series, so the plugin records one sample
  a day and says so. Codex publishes only its current quota, so that row is a marker rather than
  a curve.
- **It does not project a figure that has already run out.** When the allowance is spent before
  the reset, the row names the last day it was spent instead of forecasting a future date.

## Setup

1. Add the key for each provider you track, in the plugin's settings: the AI Gateway key for
   Vercel Token Pass, the OpenCode key for OpenCode Go. You need neither if you track neither — a
   hand-entered plan needs no credential, and Codex reads BB's own provider sign-in.
2. For a Codex slot, enable BB's Codex provider and sign in:
   `bb plugin enable provider-codex`, then complete the sign-in on **Settings → Providers**.
   Without it that slot reads as unreadable rather than 0%.
3. Pick a subscription in a slot. The card then shows only the fields that subscription uses, and
   marks the ones it needs — for a hand-entered plan that is the allowance and the spend, and for
   a live one nothing beyond the picker, since its figures have defaults.
4. Check the allowance on a live slot. It defaults to the vendor's published figure, so correct it
   if your plan differs. The renewal day is only a fallback: a provider that publishes its own
   reset overrides it.
5. Press **Save slots**, then look for a percentage on the row. A row showing a percentage and a
   reset date is a working slot; "Not configured" means a key is missing or was rejected, and the
   summary above the cards names which key.

There are two saves and the page says so: the key fields belong to BB's settings form, while the
slot fields save on **Save slots**.

Allowance defaults, per subscription:

| Subscription | Default allowance | What the figure is |
| --- | --- | --- |
| Vercel Token Pass | $150 per billing period | The pass's credit; both the percentage and the dollars divide by it |
| OpenCode Go | none | The endpoint reports a share of a per-model limit it never names, so any figure here is a guess |
| ChatGPT / Codex | $20 | A nominal scale, not a measurement — the provider reports a share and no price |
| Everything else | the plan's list price | A placeholder; the slot divides your entered spend by it |

Every one of these is editable, and a live slot's row will contradict a stale default.

Every slot is off until you name a subscription, so an empty slot never starts measuring
something you did not choose — and any slot can be emptied again the same way.
