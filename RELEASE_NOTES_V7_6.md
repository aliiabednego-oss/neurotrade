# ExtraDollar Trader V7.6

## AI Market Scanner
- Restricted scanner universe to Volatility 10 (1s), 25 (1s), 50 (1s), 75 (1s), and 100 (1s).
- Added a distinct colour identity to each market and its digit-distribution bars.
- Added per-market Over/Under barrier controls for digits 0–9.
- Added manual next-tick paper-trade entry and an auto-run capped at three completed paper trades.
- Paper outcomes are evaluated against the next received tick for the selected market. Results are local simulation records only.
- Added a paper-trade history panel and clear simulation-only labels.
- Updated terminal workspace styling to a light background with purple navigation and white cards.

## Safety and scope
- No live or demo order endpoint is called by the scanner trade controls.
- These controls are paper-trading simulations only.
- Statistical sample imbalances are descriptive, not reliable next-tick predictions.
