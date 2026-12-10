# ExtraDollar Trader V8.2 - Digit trading desk with AI market-type signal

Replaces the multi-market scanner grid with a single-market trading desk.

## Flow
1. Select a Volatility (1s) market from the collapsible "Volatility markets" group in the sidebar (or the chips in the panel). Only that market is subscribed.
2. 100 ticks of history load instantly so the chart and digit circles are populated.
3. After 5 live ticks the AI names a digit market type (e.g. OVER 3 / UNDER 6) and forecasts the next 3 ticks.
4. A countdown shows ticks left to the entry tick. The entry point is drawn on the chart as an amber marker that sits 2 ticks ahead of the live dot.
5. At the entry tick the desk shows ENTER NOW (blinking amber banner, AI orb, order button, optional beep/vibration) with the market type and the observed quote.
6. The 3 forecast ticks are scored against the real last digits, then the next forecast is issued.

## Trading desk layout
- Line chart with moving cursor dot, price tag and horizontal lead line.
- Horizontal digit circles 0-9 (last 100 ticks): green ring = most frequent, red ring = least frequent, tinted digits = wins on the AI market type, enlarged circle + red triangle cursor sliding under the live digit.
- Order panel: Manual / Auto tabs, duration (1-5 ticks), barrier grid (AI barrier marked), stake, Over / Under buttons.

## Manual and Auto
- Manual: trader presses Over or Under when the AI calls ENTER NOW. Placing a trade on a different barrier is allowed and is labelled off-signal.
- Auto: arm N runs (3/5/10). The paper trade fires on the entry tick once the AI market type is confirmed, then waits for the next signal. Stops at the run limit or after 3 losses in a row.
- Both modes are PAPER trades only. Stake is limited to the configured demo cap (config.js demoLimits.maxStake). Nothing is sent to Deriv.

## Model note
The market type is chosen by a transparent frequency read: 100-tick digit window blended with the last 5 digits, compared with the fair probability of each Over/Under type (barriers 2-6 Over, 3-7 Under). If nothing stands out the AI shows NO EDGE and does not call an entry. Signal strength is capped at 70% and is not a win probability. Last digits of synthetic indices are random, so the session scorecard (trade W/L and forecast-tick hit rate) shows what actually happened.

Tunable constants are at the top of `integration/ai-market-scanner.js`: ANALYSIS_TICKS, FORECAST_TICKS, ENTRY_LEAD, MAX_STRENGTH, MIN_Z.
