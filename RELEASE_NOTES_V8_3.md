# ExtraDollar Trader V8.3

## Added
- Public site rebuilt in a clean white/black/blue style: `index.html`, `indicators.html`, `learn.html`, `blog.html`, `contact.html`, `risk.html` (shared `clean.css`, `site.js`).
- Risk warning bar on every public page and at the top of the workspace and Bot Studio.
- ExtraDollar Trader indicators (Drift Signals, Gold Method), 3-step forex start, and 4-step "Get started" (Deriv account, workspace, connect demo, practise).
- Desk: Over/Under, Matches/Differs, Even/Odd and Rise/Fall contract types (paper trades).
- Market heat strip (`integration/heat-strip.js`): ranks the five Volatility (1s) markets by digit skew (chi-square), user-started, read-only.
- Safety layer (`integration/safety.js`): cool-down lock after consecutive losses, daily time limit, session reminders. Browser-local and advisory.
- Bot Studio: five strategy templates with a live 200-run backtest and a warning label on each.
- Interactive lessons (3) and blog hub (3 guides).

## Setup (owner)
- `config.js` > `links`: set `contactEmail` to switch the contact form on; fill social links (telegram, whatsapp, x, instagram, youtube, tiktok) and they appear automatically. Empty ones are hidden.
- Replace `assets/desk.png` and `assets/heat.png` with captures from your live Deriv connection (current ones use a simulated tick feed).
- Referral links (Deriv, TradingView) are in the page HTML and `config.js`.
