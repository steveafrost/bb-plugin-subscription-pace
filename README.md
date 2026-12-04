# Subscription Pace

One panel for several AI subscription allowances: how much of each is used, whether it lasts
to its reset, and which of them needs attention — one chart with a filter per subscription.

Five slots, and any one of them can track any kind from the catalogue (Vercel Token Pass,
OpenCode Go, Claude Pro/Max, ChatGPT/Codex, GitHub Copilot, Cursor, Gemini, the Anthropic and
OpenAI APIs, or a plain figure you type in). No slot is fixed to a subscription: nothing here
decides what you pay for, and a provider can be dropped from a slot by setting it back to
`Not tracked`.

## The one axis: percent of allowance

Providers do not agree on units. Vercel publishes dollars; OpenCode publishes percentages and
no history at all. So every slot is measured the same way:

```
usedPercent = spend / that subscription's own allowance × 100
```

That is the only unit they share, and it is the chart's y-axis (fixed at 0–110% so the
allowance rule stays visible whether a line is at 6% or at 100%). Dollars still appear where a
provider publishes them — on the row, and only on the row.

**There is no combined percentage.** There used to be: a mean of the per-slot percentages,
weighted by each slot's allowance. It was removed because the weights are not all real.
Weighting requires knowing what each allowance *is*, and OpenCode reports a percentage of a
**per-model** monthly limit that it never names — $100 on DeepSeek V4.1 Flash, $15 on DeepSeek
V4 Pro, different again per model. The same 27% reading is therefore $27 or $4.05 depending on
which model you called, and any headline built on that weight inherits the error.

What replaces it needs no weights: a **count of subscriptions in trouble**, where "in trouble"
means over the limit *or* on pace to run out before the next reset. That second clause is the
part a combined average could never express — 60% used is unremarkable until you learn it
happened in three days.

## The dashed line

Each measured series is continued to its renewal as a straight dashed line, from the trailing
rate over the last seven days to the figure the row calls "N% projected at renewal". It is the
same arithmetic as that row by construction — the chart reads `projectedPercent` rather than
recomputing it — so the line and the number under it cannot disagree.

It is drawn only where a rate exists. A single reading, a spend that stopped before today, and a
figure carried over from a finished period all report `ratePercentPerDay = null`, and each of
those would become a *horizontal* line if drawn flat, which asserts the allowance is being
consumed at zero rather than that it cannot be projected. The caption names the subscriptions
in that position and gives each one its own reason.

The y-axis stays pinned at 0–110% while this line is drawn, so an honest projection can leave
the top: live data had the Token Pass trending to 234%. It is truncated where it crosses the
frame and marked with an arrow, and its label keeps the real figure. Rescaling the axis to fit
the worst forecast would squash a 26% line to nothing, which costs more than a line running off
the top with an arrow saying so.

## Where the numbers come from

| Source | Endpoint | What it returns |
| --- | --- | --- |
| `vercel-gateway` | `GET ai-gateway.vercel.sh/v1/credits` | `{balance, total_used, token_pass}` — the pass's own balance and reset, and the pool figures beside them |
| `vercel-gateway` | `GET ai-gateway.vercel.sh/v1/report?group_by=day&provider=token-pass` | per-day `total_cost`, for the shape of the curve |
| `opencode-usage` | `GET opencode.ai/zen/go/v1/usage` | `usage.{rolling,weekly,monthly}.{percent, resetsAt}` |
| `codex-usage` | `bb.sdk.system.usageLimits()` → BB's `provider-codex` | the plan's own `usedPercent` and reset, with no spend figure to report |
| `manual` | — | a figure you type in; the plugin dates it to the day that period first saw it |

Both live sources use credentials bb already calls them with (the AI Gateway key and the
OpenCode key); no extra token is needed.

Three consequences worth knowing:

- **The pass balance is the authority.** `token_pass.remaining` subtracted from the slot's own
  allowance is the live figure, with no window arithmetic at all. The per-day report supplies the
  *shape* of the curve and nothing else: it lags by days, so a report that falls behind reads as
  untouched spend. Where the endpoint omits `token_pass` — older deployments do — the pool's
  `total_used` stands in, clamped to the allowance.
- **The pass publishes its own reset**, as `token_pass.resets_at`, and it overrides the configured
  renewal day. An endpoint that omits the object falls back to the day in settings, which is why
  that field exists at all.
- **OpenCode publishes no history**, only a current percentage and the instant it resets. The
  plugin samples that percentage once a day and keeps the samples, so the line is a single marker
  on the first day and a real trend from the second. Nothing is interpolated between samples.
- **OpenCode's percentage has no dollar limit behind it that the plugin can see.** The usage
  endpoint reports three windows and no model, while the docs define each window as a share of a
  *per-model* monthly dollar limit ($15–$100 depending on model). The plugin therefore holds no
  default allowance for this slot and prints no dollars for it. The alternative was the
  subscription price ($10) standing in for the limit, which is how "$7.30 left" once appeared on
  a plan with $73 left.
- **The weekly window drives the headline, and it is not a share of the monthly allowance.** The
  row reads `weekly`, falls back to `monthly` if the endpoint stops publishing it, and never
  treats `rolling` as a headline: a five-hour sub-window says nothing about a week or a month.
  This is why entering a monthly limit no longer produces a `≈` dollar estimate — a weekly
  percentage times a monthly limit is wrong by the ratio between the windows, so the row shows
  the share alone. Each percentage is of **its own** cap, not of the monthly one: live readings
  showed `weekly 36` beside `monthly 32`, which is only possible if the two are measured against
  different denominators.
- **The three windows are nested, not parallel.** Per OpenCode's docs the 5-hour cap is 20% of the
  monthly limit and the weekly cap 50%, so the monthly figure already contains the other two. The
  row draws each one against its own cap — "9 of 20", not "rolling 9%" — because three
  percentages side by side read as three independent meters.
- **A provider's `resetsAt` beats the configured renewal day.** OpenCode's month resets on
  `2026-12-06T14:22Z` for this account, which no configured day-of-month could have guessed.

## The one slot measured by the provider itself

ChatGPT / Codex reports a share of your plan and no price, so there is no spend figure to divide.
Rather than count tokens and guess a ceiling, this slot asks BB: `bb.sdk.system.usageLimits()`
returns every registered provider's own quota, and `provider-codex` answers it from
`chatgpt.com/backend-api/wham/usage` — the same endpoint the Codex client reads. The percentage is
the plan's own number.

That has one consequence worth stating: **the number is plan-authoritative, not derived.** No
allowance is guessed, and no token count is converted into a percentage. The slot's allowance
figure is nominal and exists only so the slot can be described in the same unit as the others;
the row never prints it as money, because none was measured. It shows "no dollar limit set"
instead.

**Setup, and it is not zero-config.** The slot reads BB's Codex provider, so that provider has to
be enabled and signed in:

```
bb plugin enable provider-codex
```

Then sign in through BB's **Settings → Providers** page, which installs the Codex CLI and starts the
sign-in for you. Without that setup the slot reads "Could not be read" rather than 0% — a plan with
an unknown balance is not a plan with an empty one — and the row names which step is missing:
CLI not installed, signed out, sign-in expired, or a CLI too old for BB to drive.

The plugin never installs the CLI or drives a login itself. BB owns provider setup, and a spending
widget should not be managing global packages behind it.

Two things this source cannot do:

- **No history.** The endpoint publishes the current state of each window and nothing else, so the
  chart shows a single marker instead of a curve. A trend needs recorded observations, and this
  provider does not offer one.
- **It reports windows, not a single period.** Codex publishes a five-hour limit and a weekly one.
  The slot reports the window whose reset is furthest out — the one that runs out at renewal —
  while the shorter window is still listed beside it.

## When spend stops

Token Pass stops reporting cost the moment the credit is gone, which looks identical to a
subscription nobody used. So the collector reports `lastSpendDay`, and when it falls before
today no rate is claimed and nothing is projected forward — the row says "No spend since Nov 3"
instead of projecting a hit day off six dead days.

A limit already reached is the one case that still names a day: `hitDay` is today, because the
limit was reached rather than forecast.

## Reading the panel

| Mark | Meaning |
| --- | --- |
| The header count | How many readable subscriptions are over their limit or on pace to be before they reset. |
| `Resets Nov 20` | The provider's reset, when it publishes one, else the configured day. |
| `A single dot` | That slot has one reading so far, so there is no trend to draw yet. |
| Filter buttons | `All subscriptions` or one slot at a time; only readable slots get a button. |

A status is never a dash. `Off` is not tracked, `No figure yet` needs a number, `Not configured`
needs a credential, `Unreadable` failed this time — each says what would fix it, because "—"
beside a subscription reads as "you spent nothing", which is the opposite of "this plugin cannot
see your spend". A hand-entered figure is never withheld: one carried over from a finished period
is still counted, with a note saying it has not changed since that period began, because a
subscription that costs the same every month is the normal case and blanking it would hide real
spend. Nothing is projected from a carried figure, though — its rate would measure how long ago
you last typed the number, not how fast you are spending, so the row reports the figure without
extrapolating a hit day from it.

## Settings

Two credentials, plus per-slot fields that change with the subscription you pick.

- **Which fields a slot shows depends on what it tracks.** The collector reads different figures
  from each source, so the page shows only the ones that source uses. A live slot (Vercel,
  OpenCode, Codex) has no "spend so far this period" box at all, because that figure is ignored
  for it; a hand-entered plan has one and requires it. Each card says in a sentence where its
  figure comes from and whether it needs a key.
- **Required fields are marked.** The picker is required for any tracked slot, and a manual slot
  also requires both the allowance and the spend — those two are the whole measurement. A live
  source divides by its allowance too but carries a catalogue default, so nothing there is
  marked: the row can produce a number without you touching it.
- **The renewal day is a fallback everywhere.** Vercel's `/v1/credits` returns
  `token_pass.resets_at`, OpenCode and Codex publish their own instant, and any of those
  overrides the configured day. The field decides the period only when the provider returns no
  reset — so it is never marked as required, and correcting it will not change a row whose
  provider is answering.
- **The display name is optional**, and defaults to the subscription's own label. That figure's
  date is not a setting: the plugin stamps a hand-entered spend with the day it last changed.
- There is no on/off switch. Picking a subscription turns the slot on and `Not tracked` turns it
  off, so "tracked" and "chosen" cannot disagree — and removing a provider is one control, not
  two. An `Enabled` row left in the host database by an earlier build is ignored, because nothing
  in this UI could show or change it.

Each slot is its own collapsible card, collapsed until you open it. The two live credentials stay
in the host's settings form above them, as secrets stored `0600` under the plugin's data directory.

**There are two saves.** The key fields belong to BB's settings form, which stores them in its own
secret files; the slot fields below the section save on **Save slots**. Pasting a key and changing
an allowance is two saves on two controls, and the page says so.

Above the cards, a summary names each credential the tracked slots depend on and whether it is
set. It can only report that much: the host never returns a secret to the interface, so the page
is told a boolean and never a value. A slot that reads "Not configured" is the failure this
summary exists to explain, because the row alone cannot say which key is missing.

Slots 3–5 start on `Not tracked` and borrow nothing: an untracked slot has no subscription name
and none of its figures. Once you pick one, its allowance and renewal day default to that
subscription's guess — confirm them before trusting the line.

## Development

```sh
npm test          # 212 passing, two screenshot fixtures not in the repo
npx tsc --noEmit
npm run build
bb plugin install . --yes
```
