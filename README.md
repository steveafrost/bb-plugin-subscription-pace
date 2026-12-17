# Subscription Pace

One panel for several AI subscription allowances: how much of each is used, whether it lasts
to its reset, and which of them needs attention — one chart with a filter per subscription.

Five slots, and any one of them can track any of the four subscriptions this plugin can
actually read: **Vercel Token Pass**, **OpenCode Go**, **ChatGPT / Codex** and
**Antigravity (Gemini)**. No slot is fixed to a subscription: nothing here decides what you pay
for, and a provider can be dropped from a slot by setting it back to `Not tracked`.

That is the whole catalogue, and the reason is a decision rather than a gap. An earlier build also
offered Claude, Copilot, Cursor, Gemini, the Anthropic and OpenAI APIs, and a plain "something
else" — and every one of them was a figure you had to look up and type in each period. That is not
tracking: the row was only as current as the last time you remembered, and setting the plugin up
meant knowing which of ten kinds you had before you saw a single number. A kind is listed now only
if picking it produces a percentage with nothing entered. A subscription that is not listed is not
tracked, and the plugin says so rather than asking you to keep it up to date by hand.

## The sidebar strip

A strip at the bottom of BB's sidebar shows one **ring per readable
subscription** and the percentage of that allowance still left. It is always on
screen: an app overlay, not a footer item you have to open. Clicking it opens the
panel.

Each subscription row carries its subscription provider's **live tokens per
second** beside the remaining allowance — Vercel Token Pass, OpenCode Go,
ChatGPT / Codex and Antigravity (Gemini) — attributed from the local Otari
gateway's in-flight requests. With segmented bars, the provider name and live
speed sit above the bar and percentage; with rings they sit on one line. There
is no Live label or dot: `0 tok/s` means idle and is muted, while a positive
value is foreground. Hovering swaps every row's live speed for that provider's
**Average** over up to the last minute. The live figure covers the last two
seconds; the average starts from the observed span and stretches to a minute.
When two providers have requests in flight together, the measured rate is split
by their request counts. The rate reserves three digits so the row does not
shift as it ticks; an untracked provider gets its own rate-only row, and a
stream with no gateway attribution shows **Unattributed**. A failed live read
shows `— tok/s` rather than a misleading zero. Attribution reads the local
Otari gateway at `http://127.0.0.1:8000` and takes its management key from
`~/Docker/infrastructure/otari/.env`; that key only answers a loopback in-flight
request and never leaves the machine.

The arc is the remaining share, so a full ring is an untouched allowance and an
empty one is a spent one — the same convention as the Fireworks and Token Pass
widgets this follows, and the reason it is not the other way round: filling with
spend draws a rarely used subscription as an almost-empty circle, which at this
size reads as a broken icon.

It re-reads every thirty minutes, and immediately when you come back to a window
that has been hidden. Figures are not live to the second, and the strip does not
claim to be: the panel's Refresh button is how you ask for a measurement now.

Every ring uses one green/yellow/red traffic light instead of the provider's
chart colour: green with more than half the allowance left and no forecast
overspend, yellow with 20–50% left or forecast to run out before the reset, and
red with 20% or less left, including spent. A ring is never green when the
panel's header counts that subscription as needing attention. Provider colours
still identify each line in the panel's chart.

Spent allowances (0% left) are hidden from the resting rows; hovering the card
shows a second circular control that reveals or hides them again. If every
allowance is spent the card says so rather than going blank. A subscription that
could not be read is never drawn as an empty ring — an empty ring means "spent",
which would be the one lie this widget could tell — so anything unreadable is
named in a line beneath instead, and an untracked slot is left out entirely.

It carries **no second fact per row**: no reset date, no dollars, no verdict.
Those are the panel's, and adding them turns four glancing lines into a small
table.

### The footer row it replaces

BB's own footer row — the Settings, mobile-app and report-bug buttons and the
other plugins' footer icons — is hidden while this plugin is installed, because
two bottom bars do not fit in one sidebar column. It was a deliberate trade, and
it has a cost worth knowing: those buttons are not in the sidebar any more.
Settings and every plugin panel stay reachable from the command palette. Turning
this plugin off restores the row, because the hiding is a content script and BB
runs its disposer when the plugin stops.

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

Each measured series is continued to its renewal as a straight dashed line to the figure the row
calls "N% projected at renewal". It is the same arithmetic as that row by construction — the chart
reads `projectedPercent` rather than recomputing it — so the line and the number under it cannot
disagree.

The rate behind it is the trailing seven days, except when the provider refuses to publish the
daily history that rate needs. Vercel's `/v1/report` answers **402 insufficient_funds** on every
path — including a single-day window — for as long as the AI Gateway pool balance is negative, so
a Token Pass row can hold an exact balance and an exact period with no history at all. The report
is the only source of a second reading for that slot, and when it refuses, the row falls back to
the period's own average: `usedPercent / days elapsed`. Both figures came from the provider, so it
is real arithmetic, but it is a slower signal — one early burst lifts it for the rest of the month
and a quiet week does not bring it back down. Wherever a line is drawn from it, the row says
`N%/day period average` and the chart caption says the same. Below two elapsed days nothing is
claimed: one day is a single reading divided by one, and a month projected from it is contradicted
as often as not.

A period average is used only for a source that has a history and was refused it. Codex and
Antigravity publish no history endpoint at all, so their single point is permanent and no rate is
invented for them.

It is drawn only where a rate exists. A single reading and a spend that stopped before today both
report `ratePercentPerDay = null`, and each of those would become a *horizontal* line if drawn
flat, which asserts the allowance is being consumed at zero rather than that it cannot be
projected. The caption names the subscriptions in that position and gives each one its own
reason.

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
| `antigravity-usage` | `agy -p /usage --output-format json` | each quota group's `remaining_fraction` and `reset_time`, for the Gemini plan and a Claude/GPT sibling |

Both keys are ones bb already calls these services with (the AI Gateway key and the OpenCode
key); no extra token is needed, and Codex and Antigravity need no key of this plugin's at all.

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

## Setup

One optional paste, then pick a subscription. Three of the four providers need no setup at all.

1. **Vercel Token Pass — paste the `vck_...` AI Gateway key once**, in the plugin's settings. This
   is the only provider that needs anything pasted. The key cannot be discovered: there is no
   local file or environment variable this plugin can read it from, which is why it is asked for
   rather than found.
2. **Codex — nothing to do here.** It reads your plan's quota through BB's own Codex provider. If
   you have not signed that in, do it on BB's **Settings → Providers** page; this plugin takes no
   key for it.
3. **OpenCode Go — nothing to do if OpenCode is signed in on this machine**, because the plugin
   falls back to the credential OpenCode already stores in `~/.local/share/opencode/auth.json`.
   Paste the OpenCode key only if that sign-in is missing.
4. **Antigravity (Gemini) — nothing to do if the `agy` CLI is installed and signed in.** The plugin
   runs `agy -p /usage --output-format json` and reads the quota it prints. It never installs the
   CLI or drives a sign-in; `/usage` spends no tokens, and it refreshes the CLI's own state.
5. **Pick a subscription in a slot.** The row shows a percentage and its reset date as soon as one
   is picked. Nothing in the slot has to be filled in first, and setting it back to `Not tracked`
   empties it again.

A subscription that is not in that list is not tracked. That is the deliberate scope of this
plugin: it measures what it can read, and it does not ask you to maintain a number by hand for
anything else.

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

**Setup is on BB's side, not in this plugin.** The slot reads BB's Codex provider, and that
provider answers through BB's Providers page. Enable it and sign in there:

```
bb plugin enable provider-codex
```

Sign-in then happens on BB's **Settings → Providers** page, which installs the Codex CLI and
starts the flow for you. Nothing has to be entered in this plugin — no OpenAI key, no figure —
which is why Codex is one of the two providers here that need no setup at all. Without that
sign-in the slot reads "Could not be read" rather than 0% — a plan with an unknown balance is not
a plan with an empty one — and the row names which step is missing: CLI not installed, signed out,
sign-in expired, or a CLI too old for BB to drive.

The plugin never installs the CLI or drives a login itself. BB owns provider setup, and a spending
widget should not be managing global packages behind it.

Two things this source cannot do:

- **No history.** The endpoint publishes the current state of each window and nothing else, so the
  chart shows a single marker instead of a curve. A trend needs recorded observations, and this
  provider does not offer one.
- **It reports windows, not a single period.** Codex publishes a five-hour limit and a weekly one.
  The slot reports the window whose reset is furthest out — the one that runs out at renewal —
  while the shorter window is still listed beside it.

## The slot read by a CLI rather than an endpoint

Antigravity's Gemini plan publishes no HTTP usage endpoint that a third party can call: the quota
is behind the OAuth token the `agy` CLI holds in the system keyring. So this slot asks the CLI,
with `agy -p /usage --output-format json`, and reads what it prints:

```json
{"status": "SUCCESS",
 "command": {"name": "usage", "data": {"groups": [{
   "name": "Gemini Models",
   "buckets": [
     {"name": "Weekly Limit Remaining", "window": "weekly",
      "remaining_fraction": 0.963, "reset_time": "2026-12-13T01:37:01Z"},
     {"name": "Five Hour Limit Remaining", "window": "5h",
      "remaining_fraction": 0.862, "reset_time": "2026-12-06T06:37:01Z"}]}]}}}
```

Three things follow, and each one is a decision rather than a detail:

- **The percentage is the provider's own.** `remaining_fraction` is what Google says is left, so
  `usedPercent` is that inverted. Nothing is derived from a token count, and no ceiling is guessed.
- **The weekly window is the headline.** As with Codex, the slot reports the window whose reset is
  furthest out, because that is the one that runs out at renewal; the five-hour window resets
  several times a day and would read as a spike. It is still listed beside the headline bar.
- **No dollars, and no history.** Google publishes a share of a plan and never a price, so the row
  says "no dollar limit set" rather than inventing a denominator. The CLI reports the current state
  of each window and nothing else, so the chart draws a single marker.

The report also carries a `Claude and GPT models` group. On an account that has never called those
models its buckets read `remaining_fraction: 1` at a `1970-01-01` reset — a placeholder, not a
quota — so a bucket with no usable reset is dropped rather than drawn as a permanent 0% window.
That group is measured only if the CLI ever reports a real reset for it.

Two operational notes, because the CLI is a process and not a request:

- **One run a minute, shared.** The answer is cached for sixty seconds and shared by every
  Antigravity slot, matching the collector's own cache window. A panel open and the hourly
  background sample do not each spawn a process.
- **The CLI's own log is redirected.** `agy` writes a log file per run under
  `~/.gemini/antigravity-cli/log` — 91,000 files and 1.3 GB on the machine this was written on — so
  the run passes `--log-file` into the temp directory instead of adding to that.

A CLI that is missing, signed out, or too slow is reported as such: the row names installation or
sign-in, and the slot reads "Not configured" rather than 0%, because a plan with an unknown balance
is not a plan with an empty one.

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
| `A single dot` | That slot has one reading so far, so there is no trend to draw yet. For Codex and Antigravity it is permanent, because neither provider publishes a history. For the Token Pass it means `/v1/report` refused, and the row prints the period average instead — see [the dashed line](#the-dashed-line). |
| Filter buttons | `All subscriptions` or one slot at a time; only readable slots get a button. |

A status is never a dash. `Off` is not tracked, `Not configured` needs a credential, `Unreadable`
failed this time — each says what would fix it, because "—" beside a subscription reads as "you
spent nothing", which is the opposite of "this plugin cannot see your spend". There is no fourth
status for a missing figure, because no kind accepts one any more: a subscription the plugin
cannot read is not offered in the first place.

## Settings

Two credentials, plus per-slot fields that change with the subscription you pick. Setup is close
to nothing: one optional paste, then pick a subscription.

- **Which fields a slot shows depends on what it tracks.** The collector reads different figures
  from each source, so the page shows only the ones that source uses. No slot has a "spend so far
  this period" box any more — it existed for the hand-entered plans the catalogue no longer
  offers, and on a live slot it changed nothing when filled. Each card says in one sentence where
  its figure comes from and what, if anything, you must supply: Vercel reads the AI Gateway
  balance and needs the key above; Codex reads your plan's quota through BB's own provider and
  needs nothing entered; OpenCode reads its usage percentage and works with no key when OpenCode
  is signed in on this machine; Antigravity reads the quota its CLI reports and needs only that
  CLI signed in.
- **The allowance is not offered on Codex or Antigravity.** Both report a share of a plan their
  provider never prices, and both mark every window `percentOfAllowance: false`, so a figure typed
  here cannot move the percentage, the dollars, or the footer ring. The same rule that removed the
  spend box removes this field: a box whose value is unread is worse than no box. Vercel and
  OpenCode keep it, because both genuinely divide by it.
- **A kind that needs a CLI names it inside its own card.** The credentials summary above the cards
  can only speak for keys this plugin stores. Codex and Antigravity need a CLI installed and
  signed in, which is neither a key nor this plugin's to manage, so the card lists whichever of
  those two steps is still outstanding — and nothing at all when both are done.
- **Only the picker is required.** A tracked slot cannot exist without a subscription named, so
  that control is marked. No figure is: every source falls back to a catalogue default, and a
  mark on a field that is already filled teaches you to ignore the mark. Nothing here blocks the
  row from reporting a percentage.
- **The renewal day is a fallback everywhere.** Vercel's `/v1/credits` returns
  `token_pass.resets_at`, OpenCode and Codex publish their own instant, and any of those
  overrides the configured day. The field decides the period only when the provider returns no
  reset — so it is never marked as required, and correcting it will not change a row whose
  provider is answering.
- **The display name is optional**, and defaults to the subscription's own label.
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
npm test          # 235 passing, two screenshot fixtures not in the repo
npx tsc --noEmit
npm run build
bb plugin install . --yes
```
