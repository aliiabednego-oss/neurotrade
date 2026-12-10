# ExtraDollar Trader V7.4 — Additional Modules

## Added
- Portfolio & Risk Manager with five isolated virtual balances and per-account stake/daily-loss settings.
- Paper Trading Desk for binary-options practice (Matches, Differs, Over, Under, Even, Odd, Rise, Fall).
- Synthetic Backtesting Workbench with configurable assumptions and deterministic generated outcomes.
- Trade Journal with win/loss review and CSV export.
- Signal Centre research watchlist.
- Account Centre with explicit live-account execution restrictions.
- Separate server-key-protected, read-only Administrator Console (`admin.html`).

## Important classifications and limitations
- The five simulation ledgers and their history are browser-local and are not cloud multi-user accounts.
- Backtesting is synthetic, not historical Deriv tick replay.
- Paper trade outcomes are manually selected and are not broker execution or live P&L.
- The admin console reports server health only. User-management and database administration are not enabled.
- Deriv OAuth and demo account discovery are retained. Real-money order execution remains disabled.
- The 3% markup remains a configuration/display disclosure; no unverified commission settlement is claimed.

## Production work still required
A production release needs a persistent database, shared identity and verified email/password-reset flow, role-based access control, encrypted session storage, audit logging, backups, deployment secrets, multi-user simulation isolation, compliance review, and an explicitly tested Deriv live-trading permission and execution workflow. Do not deploy this prototype as a multi-tenant service without those controls.
