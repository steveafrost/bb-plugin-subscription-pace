# Subscription Pace

Track several AI subscription allowances in one panel: how much of each you have used, whether
it will last until the reset, and which of them needs attention.

## What it shows

A single chart with every subscription as its own line, plus a filter to look at one, two, or
three at a time. Each row names the number that matters — the percentage used, the day the
current rate runs the allowance out, and when it resets.

**Vercel Token Pass**, **OpenCode Go**, **ChatGPT / Codex** and **Antigravity (Gemini)** are read
live, and those four are the whole catalogue. Any of the five slots can take any of them; no slot
is fixed to a subscription.

An earlier build also listed Claude Pro / Max, GitHub Copilot, Cursor, Gemini, the Anthropic and
OpenAI APIs, and a blank "something else" — and every one of them was a figure you had to type in
per period. That is not measuring anything, and it made setup the hard part: ten kinds to choose
between before a single number appeared. A kind is listed now only if picking it produces a
percentage with nothing entered. Anything else is not tracked, and the panel says so rather than
prompting you to keep it up to date by hand.

A **sidebar strip** adds the glance, always on screen: one ring per readable
subscription, filled with what is left, amber when that plan is over its limit or
on course to be before it resets. Clicking it opens the panel. It re-reads every
thirty minutes and when the window regains focus, and it carries no other number —
no dollars, no reset date, no verdict — because the panel is where things are read
rather than glanced at. A subscription that could not be read is named beneath the
rings rather than drawn as an empty one, since an empty ring means "spent".

Each subscription row also carries its provider's **live token rate** in
estimated output tokens per second, attributed from the local Otari gateway's
in-flight requests. With segmented bars the provider name and live speed sit
above the bar and remaining percentage; with rings they share one line. There is
no Live label or dot: **0 tok/s** means idle. Hovering swaps the rate for that
provider's **Average** over up to the last minute. Unmatched active providers
and a stream with no gateway attribution appear as rate-only rows, and a failed
live read shows `— tok/s`.

The strip is an app overlay, and a content script hides BB's own sidebar footer row
to give it the space. That row holds the built-in Settings / mobile / report-bug
buttons and every other plugin's footer icons; they stay reachable from the command
palette, and the row returns when this plugin is stopped.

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
| Vercel Token Pass | The AI Gateway spend report, read with the key bb already holds. Its balance and reset answer even when `/v1/report` refuses with 402, so the row keeps a live percentage and falls back to the period's average pace instead of losing its forecast |
| OpenCode Go | Its `/usage` endpoint, sampled hourly to build the trend it does not publish |
| ChatGPT / Codex | BB's own Codex provider, which reads the plan's quota |
| Antigravity (Gemini) | The `agy` CLI's own `/usage` report — a remaining fraction and a reset per window |

Only one setting is a credential you must paste: the Vercel AI Gateway key, and only if you track
Vercel Token Pass. Codex uses BB's own provider sign-in, Antigravity uses the sign-in its CLI
already holds, and OpenCode works from the credential it already stores on this machine. The keys are stored in BB's own secret
files, never returned to the interface, and never sent anywhere except the provider they belong
to. The settings page is told only whether each one is set, so it can name the one you are missing.

## What it will not do

- **It does not guess.** A provider that cannot be read shows as unreadable, never as zero — a
  subscription with an unknown balance is not a subscription with an empty one.
- **It does not invent history.** OpenCode publishes no series, so the plugin records one sample
  a day and says so. Codex and Antigravity publish only their current quota, so those rows are
  markers rather than curves.
- **It does not project a figure that has already run out.** When the allowance is spent before
  the reset, the row names the last day it was spent instead of forecasting a future date.

## Setup

1. **Vercel Token Pass: paste the `vck_...` AI Gateway key once**, in the plugin's settings. It is
   the only provider that needs anything pasted — there is no local file or environment variable
   this plugin can read it from.
2. **Codex: nothing to do here.** It reads BB's own Codex provider, so if that provider is not
   signed in, enable it and sign in on BB's **Settings → Providers**. This plugin takes no key for
   it.
3. **OpenCode Go: nothing to do if OpenCode is signed in on this machine**, because the plugin
   falls back to the credential OpenCode stores in `~/.local/share/opencode/auth.json`. Paste the
   OpenCode key only when that sign-in is missing. Without a sign-in and without a key, that slot
   reads as not configured rather than 0%.
4. **Antigravity (Gemini): nothing to do if the `agy` CLI is installed and signed in.** The plugin
   runs its own `/usage` command once a minute at most and reads the quota it prints; it never
   installs the CLI or drives a sign-in, and `/usage` spends no tokens. A missing or signed-out CLI
   is named inside the slot's card.
5. **Pick a subscription in a slot.** The card shows only the fields that subscription uses, and
   nothing in it has to be filled in: the allowance defaults to the vendor's figure and the
   renewal day is a fallback a provider's own reset overrides. Press **Save slots**, and the row
   shows a percentage and a reset date. "Not configured" means a key is missing or was rejected,
   and the summary above the cards names which one.

There are two saves and the page says so: the key fields belong to BB's settings form, while the
slot fields save on **Save slots**.

A subscription that is not in the table above is not tracked. That is the scope of this plugin
rather than an omission: it measures only what it can read.

Allowance defaults, per subscription:

| Subscription | Default allowance | What the figure is |
| --- | --- | --- |
| Vercel Token Pass | $150 per billing period | The pass's credit; both the percentage and the dollars divide by it |
| OpenCode Go | none | The endpoint reports a share of a per-model limit it never names, so any figure here is a guess |
| ChatGPT / Codex | $20 | A nominal scale, not a measurement — the provider reports a share and no price |
| Antigravity (Gemini) | $20 | Also nominal: the CLI reports a share of a Google plan and no price |

Every one of these is editable, and a live slot's row will contradict a stale default.

Every slot is off until you name a subscription, so an empty slot never starts measuring
something you did not choose — and any slot can be emptied again the same way.
