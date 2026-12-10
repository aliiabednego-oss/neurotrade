# ExtraDollar Trader V8.0 — Unified platform foundation

- Added unified navigation for Overview, scanner, analytics, Trade Journal, RiskGuard, AI Assistant, Notifications, Settings, Support Centre and Control Centre.
- Added simulation/live mode selector with Live visibly locked.
- Added server policy endpoint for simulation mode and fail-closed live order routes.
- Added simulation RiskGuard settings for trade count, consecutive losses, daily loss and stake cap, plus manual lockout.
- Added Verified Performance panel that clearly labels local records as simulation and broker-verified figures as unavailable.
- Added educational rule-based assistant, local notifications, local settings and support draft UI.
- Added public Security & Privacy page.
- Added Prisma schema blueprint for users, roles, account modes, simulation accounts, broker connections, trades/events, risk rules, scanner signals, strategies, notes, audit logs and support tickets.
- Preserved the existing 1-second Volatility scanner, three-run paper controls, Deriv OAuth demo-only connection, and light/purple workspace appearance.

Not production-enabled: ExtraDollar Trader user registration/login, cloud sessions, persistent user-scoped database APIs, full admin CRUD, email/push services, support ticket delivery, verified broker reports and live execution. Refer to `V8_IMPLEMENTATION_STATUS.md`.
