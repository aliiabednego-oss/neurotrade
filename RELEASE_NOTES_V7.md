# ExtraDollar Trader V7 release notes

- Improved Deriv WebSocket adapter request lifecycle, timeouts, error propagation and cleanup.
- Added public historical-candle loading and live tick updates.
- Added canvas candlestick chart with SMA 20, EMA 50 and RSI 14.
- Added SMA/EMA crossover signal monitor with monitoring-only, approval and locked automation modes.
- Added emergency stop for the live market feed and monitoring mode.
- Added configurable demo stake, session loss and trade-count caps; explicit confirmation is required before a run.
- Improved demo account classification and use of the selected account currency.
- Hardened OTP URL validation to accept only Deriv's exact demo WebSocket endpoint.
- Added indicator unit tests and updated integration/release documentation.

## Validation boundary

Local syntax checks and indicator unit tests pass. No live Deriv OAuth, demo WebSocket or demo trade was performed in this environment because the registered OAuth application and an authorised demo session were not available.
