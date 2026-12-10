# ExtraDollar Trader V7.8 — AI Market Scanner completion

## Scanner behaviour
- Scanner universe is restricted to Volatility 10, 25, 50, 75 and 100 (1s) only.
- Each market has its own colour used by the card accent, active digit marker and frequency bars.
- Each market card shows the latest quote, final digit, 0–9 frequency distribution, rolling diagnostics and one-second volatility state.
- Added a per-market Over/Under barrier sample comparison for barriers 0–9. Impossible combinations (Over 9 and Under 0) are excluded/disabled.
- The leading setup is selected by deviation from the uniform-digit reference, with the observed sample frequency and baseline shown explicitly.
- Manual next-tick paper trade settles on the next tick received for that market.
- Auto-run queues three sequential next-tick paper trades for the selected market, then stops. Stopping the scanner cancels any pending paper trade.
- Added clearer per-market status, sample sufficiency messaging and a paper-trade history.

## Visual design
- Retained the white utility header, light-grey page background, white panels/cards, purple navigation and controls, subtle shadows and rounded corners inspired by the supplied screenshots.

## Safety and limitations
- The scanner is a descriptive statistical tool, not a reliable next-tick prediction model.
- Manual and automated scanner trades are paper simulations only. They do not place real-money or demo orders.
- The three-run limit applies independently to each market's paper-trade session.
