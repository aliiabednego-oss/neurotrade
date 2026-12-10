# ExtraDollar Trader V7.3 — AI Market Scanner

## Added
- User-controlled **Run multi-market scan** control. No scanner subscriptions start until the user presses it.
- One Deriv public WebSocket session subscribes to ten independent Volatility markets: R_10, R_25, R_50, R_75, R_100, 1HZ10V, 1HZ25V, 1HZ50V, 1HZ75V and 1HZ100V.
- Independent rolling analysis per market with selectable 25, 50, 100, 500 and 1,000 tick windows.
- Digit 0–9 occurrence percentages, counts, most/least observed digits, longest overdue gaps and latest-digit highlighting.
- Over 5 / Under 5 and Even / Odd sample tilts, directional quote imbalance, relative rolling volatility, entropy, chi-square and latest-digit streak.
- Cross-market analytical summary with explicit sample-size and non-prediction caveats.
- Responsive scanner cards and green/red latest-quote movement markers.
- Landing page repositioned around binary options and live digit-market intelligence.

## Important scope and safety
- Scanner is public, read-only market data. It does not execute trades.
- The statistical summary is rules-based diagnostics, not a trained machine-learning model or forecast.
- Digit frequencies, streaks and overdue gaps do not change the probability of the next independent tick.
- Existing Deriv OAuth and account discovery remain in place. Existing build still rejects authenticated real-account WebSocket OTPs and does not enable real-money execution.
- Existing five indicator unit tests pass. This does not validate live Deriv streaming or order execution.
