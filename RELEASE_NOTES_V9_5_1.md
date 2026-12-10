# V9.5.1 Bot 20: Over 1, then Under 8, Over 3 recovery

- New bot "Over 1 → Under 8 · Recovery Over 3" (Over / Under). One trade at a time: it buys Over 1, and after a win switches to Under 8, then back to Over 1. After any loss it buys Over 3 until a win, then returns to the base trade. Stake never doubles.
- Entry filters: Over 1 when digits 0-1 are under 16% of the last 50 ticks, Under 8 when digits 8-9 are under 16%, Over 3 recovery when digits 0-3 are under 32%.
- Library is now 20 bots. Tests: 19 passing.

Edited: integration/bot-catalogue.js, integration/bot-arena.js, terminal.html, home.html, indicators.html, test/bot-catalogue.test.js, VERSION.
