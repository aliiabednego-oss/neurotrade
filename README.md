# NeuroTrade V7

Independent third-party Deriv interface prototype. Users connect an existing Deriv account through OAuth; Deriv remains the account provider and custodian.

## Features

- Deriv OAuth 2.0 + PKCE connection flow.
- Demo account discovery and demo-only authenticated WebSocket connection.
- Public Deriv market data: historical candles, live ticks and digit observations.
- Candlestick chart with SMA 20, EMA 50 and RSI 14.
- SMA/EMA crossover strategy monitoring (signals only; no automatic orders).
- Manually started demo bot runs with configurable maximum stake, session loss limit and trade count.
- Local strategy library and statistical backtesting workspace.

## Quick start

See [INTEGRATION.md](INTEGRATION.md) for Deriv OAuth registration, environment setup, test commands and release validation requirements.

```bash
cd server
# If you already have a working server/.env, keep a backup and preserve it.
# Otherwise copy server/.env.example to server/.env.
# Confirm the redirect URI matches your Deriv dashboard exactly.
npm install
npm test
npm start
```

Then visit `http://localhost:3000/terminal.html`.

## Safety status

Real-money execution is disabled. Strategy signal-to-order automation is disabled. The Deriv OTP endpoint rejects non-demo WebSocket URLs. Local unit tests are not genuine Deriv integration tests; the OAuth app and authorised demo account are required for that validation. This prototype is not production-ready for unattended trading.

## V7.3 AI Market Scanner

Open `terminal.html` and choose **Run multi-market scan** in the AI Market Scanner panel. This user-controlled action starts subscriptions for all ten requested Volatility indices. Each card independently reports its own selected rolling window, digit percentages, Over/Under and Even/Odd sample tilts, directional imbalance, relative volatility, entropy, chi-square, streak and overdue gaps.

The scanner uses public read-only Deriv ticks and keeps up to 1,000 recent observations per market in browser memory. It stops when the user presses Stop. It does not place orders. The cross-market assistant is a transparent rules-based diagnostic summary, not a trained predictive model. Read `RELEASE_NOTES_V7_3.md` for details.


## V7.4 additional modules
See `RELEASE_NOTES_V7_4.md`. Open `admin.html` for the separate read-only server administrator console. Configure `EXTRADOLLAR_TRADER_ADMIN_KEY` in the server environment before using it. The new simulation ledgers and journal are browser-local; this build is not a production multi-tenant account platform.


## V7.6 — Volatility (1s) scanner and paper-trade controls

- AI Market Scanner is restricted to Volatility 10, 25, 50, 75 and 100 (1s).
- Each market has its own accent colour and independent digit/volatility diagnostics.
- Each market card includes Over/Under barrier selectors, a manual next-tick paper trade, and an auto-run capped at three completed paper trades.
- Paper outcomes are evaluated against the next live tick received for that market and are recorded in a local session history.
- The scanner does not submit orders. These controls are simulation-only; next-tick outcomes are not reliably predictable.
- The terminal uses a light workspace palette with a purple sidebar/navigation and white cards, based on the supplied visual reference.

## V8.0 — Unified platform foundation

V8 adds a unified dashboard navigation for the five proposed product systems, RiskGuard simulation limits, a browser-local educational assistant, local notifications and support drafts, settings, a public security/privacy page, and a Prisma/PostgreSQL schema blueprint. The five simulation accounts remain local to the browser in this prototype.

The account-mode API permits simulation only. Live mode selection and all `/api/live-trading/*` and `/api/orders/live/*` requests are rejected by the server. The existing Deriv OAuth connection remains a separate Deriv authorization flow, not a NeuroTrade user login.

**Important deployment gap:** NeuroTrade email/password login, persistent multi-user identity, PostgreSQL-backed ledgers, server-side role administration, ticket delivery and broker-verified performance are not yet wired. See `V8_IMPLEMENTATION_STATUS.md` and `server/prisma/schema.prisma`. Do not describe this prototype as a production multi-user trading platform.
