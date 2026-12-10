# NeuroTrade V8.0 implementation status

## Added to the V7.8 project
- Unified dashboard navigation for Overview, scanner, analytics, journal, RiskGuard, assistant, notifications, settings, support and Control Centre.
- Simulation/Live mode selector; Live is visibly locked.
- Server-side `/api/account-mode` policy rejects Live mode; `/api/live-trading/*` and `/api/orders/live/*` fail closed with HTTP 403.
- Five separate local simulation ledgers retained and shown in the dashboard.
- RiskGuard simulation controls: max trades/day, max consecutive losses, daily loss limit, stake cap and manual session lock. Paper desk checks these local limits before recording.
- Learning Engine journal and synthetic backtest retained; added Verified Performance labels that distinguish local simulation from unavailable broker-verified records.
- Rule-based educational assistant, browser-local notifications, preferences and support-ticket drafts.
- Public Security & Privacy page.
- Prisma/PostgreSQL schema blueprint covering users, roles, account modes, broker links, simulation accounts, trades/events, risk rules, scanner signals, strategies, notes, audit logs and support tickets.

## Explicitly not production-enabled
- NeuroTrade email/password registration and unified identity login.
- Persistent PostgreSQL provisioning, Prisma migrations, cloud sessions and multi-tenant server-side simulation ledgers.
- Live account authorization and real-money order execution.
- Server-backed admin CRUD, ticket delivery, email/push notifications and broker-verified performance reports.

The existing Deriv OAuth connection remains a separate provider authorization flow, not a NeuroTrade account login. The current five simulation accounts and preferences are browser-local. The Prisma schema is a blueprint only until DATABASE_URL is provisioned, migrations are applied, and every API query is scoped to the authenticated user. Do not deploy this prototype as a production financial service without security, legal and compliance review.

## Setup
Existing setup remains in `INTEGRATION.md`. For database preparation after PostgreSQL is provisioned:

```bash
cd server
npm install
npm run db:generate
npm run db:push
```

These commands create Prisma client/schema state only; the current server does not yet wire Prisma into authentication or persistence APIs.
