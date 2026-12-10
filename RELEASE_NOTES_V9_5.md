# V9.5.0 Nine new digit bots

Built on V9.4.1. The curated library grows from 10 to 19 bots.

Over / Under
- Barrier Ladder: steps Over 2, 3 or 4 from the average of the last 30 digits (never more than 3 steps).
- Under-Over Pendulum: Under 6 or Over 3, whichever side leads the last 20 digits (12+ needed).
- Digit Gap Sniper: after 4+ digits in a row on one side, one trade on the other side (Over 4 / Under 5), then waits for the run to end.

Even / Odd
- Parity Balance Bot: trades the side that fell behind over 100 ticks. $1 stake, $2 at most when the gap is 12+ points, never doubles after a loss. Live balance gauge.
- Last-Digit Pair Predictor: learns what parity followed each pair in the last 200 ticks. Shows the pair table.
- Streak Fader with a Cooldown: one $1 trade on the new parity when a run of 5+ breaks, then a 6-tick cooldown.

Matches / Differs
- Digit Drought Hunter: Matches on a digit missing 30+ ticks, or Differs on a digit that just broke a 20+ tick drought. Drought heatmap on the card.
- Hot Digit Dodger: Differs on the hottest digit of the last 50 ticks (8+ prints). Tight $5 virtual stop-loss.

Cross-market (new category)
- Multi-Market Consensus: buys Over 4 or Under 5 only when 3 of the 5 markets lean the same way.

Engine: bots can now return a short "why" that shows on the open-trade line, show an optional `extra` panel on the card, and receive other markets' digits as a 4th argument. Per-bot memory lives in `st.mem` and resets when a bot starts. Card stop-loss label now reflects a bot's own default.
Tests: 18 passing. Fixed old test inputs that gave bots too few digits.

All trades are paper trades on random digits. No bot has an edge; the scorecards show this.

New: bots-plus.css. Edited: integration/bot-catalogue.js, integration/bot-arena.js, integration/live-signals.js, terminal.html, home.html, indicators.html, test/bot-catalogue.test.js.
