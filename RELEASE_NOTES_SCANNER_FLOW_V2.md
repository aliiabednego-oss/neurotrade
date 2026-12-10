# ExtraDollar Trader — Market chart and scanner workflow refresh

- Replaced the dashboard's single-line price plot with an always-visible candlestick chart.
- Chart seeds immediately with clearly labelled illustrative synthetic candles, so the workspace is not blank before a market feed is connected.
- Preview candles update automatically; when a public market tick arrives for the selected symbol, the chart clears preview data and switches to live public-feed candles.
- Chart market can be changed from the chart selector or market watch.
- Replaced the six pastel numbered scanner tiles with a compact connected flowchart: Select → Observe → Analyse → Project → Prepare → Record.
- Reduced the oversized scanner idle-state panel into a compact action area; market chips and the scanner launch remain available.
- No synthetic chart values are represented as actual Deriv market data. Scanner trade execution remains paper-only as before.
