# ExtraDollar Trader / ExtraDollar Trader V7.1

- Configured the registered Deriv OAuth App ID supplied by the owner.
- Set the minimum approved OAuth scope to `trade`.
- Set the local callback to `http://localhost:3000/auth/callback`.
- Added dotenv loading so `server/.env` is actually read at startup.
- Added a non-secret `/api/config` diagnostic endpoint.
- Kept demo-only authenticated WebSocket enforcement and real-account execution disabled.
- The 3% markup remains configured in the Deriv developer dashboard; it is not an OAuth permission.

Genuine Deriv demo validation still requires the owner to sign in and approve the OAuth consent screen.
