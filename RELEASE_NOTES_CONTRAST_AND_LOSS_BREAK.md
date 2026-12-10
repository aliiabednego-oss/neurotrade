# Contrast and consecutive-loss safety update

- Increased text contrast for headings, body copy, labels, helper text, flowchart nodes, bot cards, controls and table metadata.
- Bot Arena stops an individual bot after 5 consecutive settled losses; a win resets the streak.
- Deriv demo runner stops placing further demo orders after 5 consecutive settled losses; a win resets the streak.
- Bot Builder random simulations/backtests stop after 5 consecutive losses and report the safety-break reason.
- Existing monetary stop-loss, take-profit and trade-count limits remain active.
