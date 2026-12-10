# NeuroTrade V7 · Deriv integration and validation

NeuroTrade is an independent third-party interface. A user must already have a Deriv account and authorise NeuroTrade through Deriv OAuth. NeuroTrade does not create brokerage accounts, request Deriv passwords, hold deposits, or act as custodian. Deriv remains the account provider and execution venue.

## Implemented in this build

- OAuth 2.0 Authorization Code + PKCE flow with state validation; access token remains server-side.
- Account list display with demo accounts distinguished from real accounts.
- Server-issued authenticated WebSocket OTP URLs are validated and restricted to Deriv's exact demo WebSocket endpoint. Real-account OTP URLs are rejected.
- Public market-data adapter with historical candles and live ticks.
- Advanced chart with candlesticks, SMA 20, EMA 50 and RSI 14.
- Strategy monitor that detects SMA/EMA crossovers. It is informational only and does not place orders.
- Demo bot runner with explicit confirmation, a user-set maximum stake, session loss limit, trade-count cap, and a stop-after-current-contract control.
- Real-money execution and automatic signal-to-order execution remain disabled.

## Local setup

1. Install Node.js 18 or later.
2. Register an OAuth 2.0 application in the Deriv developer dashboard.
3. Add the exact callback URL `http://localhost:3000/auth/callback` to the app's registered redirect URLs for local development. Use HTTPS for deployed environments.
4. Copy `server/.env.example` to `server/.env` and fill in the OAuth client ID, optional client secret if your registered app requires it, redirect URI, and only the scopes approved for your app. The trade scope is required for trading actions; request account-management access only where needed.
5. From `server/`, run `npm install`, then `npm start`.
6. Open `http://localhost:3000/terminal.html` or `http://localhost:3000/bot-studio.html`, choose **Connect with Deriv**, and authorise the requested access on Deriv's own page.
7. Refresh the account list if needed, choose a demo account in Bot Studio, review the risk limits, and explicitly confirm before starting a demo run.

Never place OAuth client secrets or access tokens in `config.js`, browser JavaScript, source control, or a public static host. Do not ask users to paste Deriv passwords into NeuroTrade.

## Automated checks completed here

- `node --check server/server.js`
- `node --check` for every `integration/*.js` module
- `npm test` — five unit tests for SMA, EMA and RSI calculations

These are local static/unit checks only. They do not establish a successful OAuth handshake, account-list response, authenticated WebSocket connection, proposal, purchase, or settlement against Deriv.

## Required genuine demo validation

A real end-to-end test requires all of the following from the project owner:

- A registered Deriv OAuth app with the callback URL and scopes configured.
- The corresponding client ID and any required server-only client secret, supplied through a secure deployment secret store (not chat or source code).
- An authorised Deriv demo session/account.
- A test window in which a small, explicitly approved virtual-funds trade can be placed and checked in the Deriv account's portfolio/history.

Test, record and verify each step: OAuth callback/state, token expiry handling, account discovery, demo-only OTP URL, authenticated WebSocket, `proposal`, `buy`, contract settlement stream, balance/portfolio reconciliation, stop-after-current-contract behaviour, loss cap and duplicate-order prevention. Deriv's portfolio/history is authoritative for the resulting trade record.

## Before any public release

1. Replace the prototype in-memory session map and rate limiter with a shared, encrypted, production-grade session store; add session rotation, CSRF protection for state-changing routes, secure deployment cookie settings, and operational audit logging that never logs tokens or OTP URLs.
2. Add reconnect/backoff and subscription cleanup for long-running WebSocket sessions.
3. Verify account response schemas and all contract fields against the live demo API; add integration tests with a controlled demo account.
4. Add a durable risk engine with server-side limits, idempotency/order de-duplication, open-position tracking, and a server-side emergency stop. Browser-only controls are not sufficient for production automated trading.
5. Test real-account identification and execution separately in a controlled release process before enabling any real-money path. This V7 build does not enable it.
6. Complete security review, privacy review, legal/compliance review for each launch jurisdiction, and user-facing risk disclosures.

## Current limitations

- The server still uses an in-memory session map and in-memory rate limiter. This is a development prototype, not production-ready multi-instance infrastructure.
- OAuth tokens are held in server memory and are lost on restart; users must reconnect.
- No refresh token flow is assumed. Re-authorisation is required when the access token expires.
- Strategy alerts are monitoring-only. The UI's approval/automatic modes are explanatory controls, not active order routers.
- The demo runner is a manually started bounded sequence, not an always-on unattended bot service.
- No real-account execution, deposits, withdrawals, or NeuroTrade-managed brokerage accounts are implemented.


## NeuroTrade OAuth application configuration (local demo)

The registered OAuth App ID is configured in `server/.env.example` as `354kxBgD84U4DcCmbFca6`. Copy this file to `server/.env` and keep `.env` private. The configured scope is `trade`, and the redirect URI is `http://localhost:3000/auth/callback`; it must exactly match the URL registered in the Deriv dashboard. The app's 3% markup is configured in Deriv's app settings and is not an OAuth scope or a server-side token setting.

The server loads `.env` with `dotenv`. Install dependencies with `npm install`, then run `npm test` and `npm start`. The `/api/config` endpoint reports non-secret configuration only. Do not share OAuth client secrets, access tokens, authorization codes, or OTP WebSocket URLs.
