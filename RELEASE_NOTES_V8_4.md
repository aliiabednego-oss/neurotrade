# ExtraDollar Trader V8.4

## Added
- **Live charts start by themselves.** The digit workspace, the advanced candle chart, the market heat strip and the bots all begin streaming Deriv's public data when the page loads. A shared feed (`integration/tick-hub.js`) carries all five Volatility (1s) markets on one socket and reconnects if the link drops.
- **Bot Arena** (`integration/bot-arena.js`): five paper bots beside the AI Market Scanner, Over/Under and Rise/Fall only: Super Over 3 Bot, Under 7 · Recovery Over 3, Over 2 Guard Bot, Rise Rider Bot and Fall · Recovery Rise Bot. Virtual $1 trades, $10 stop-loss, 200-trade run limit.
- **Strategy Intelligence** (`integration/strategy-intel.js`, `integration/results-store.js`): explains why a strategy won or lost (odds cost vs luck, win rate vs break-even), compares strategies, shows a progress ring, randomness lessons and live risk warnings.
- Public site footer now follows Deriv's partner guidelines (states the Deriv Affiliate partnership, carries Deriv's prescribed risk disclaimer).

## Verified against Deriv's developer documentation
- Public WebSocket: `wss://api.derivws.com/trading/v1/options/ws/public` (no sign-in; ticks, ticks_history).
- OAuth: `https://auth.deriv.com/oauth2/auth` and `/token`; REST base `https://api.derivws.com`.

## Owner checklist
- Confirm you are an approved Deriv Affiliate before keeping the "Deriv Affiliate, in partnership with Deriv" wording.
- Deriv's rules also say: no Deriv logo without "Powered by", do not copy blocks of Deriv content or mention Deriv regulators, avoid Deriv's red colour scheme and names that sound like Deriv, and ask your account manager before running paid ads.
