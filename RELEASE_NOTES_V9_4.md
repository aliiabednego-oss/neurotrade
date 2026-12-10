# V9.4.0 Flowchart scanner, always-on live view, Live Trading Signals, Load bot block panel

Built on V9.3 (custom bots, AI Agent, manual trader are untouched).

- Scanner steps are a flowchart: process boxes with connectors, a dashed decision step at Analyse ("edge" to continue, "no clear edge: skip and keep reading ticks" loops back to Observe), and the current stage highlighted. No clipping or side scrolling; it wraps on small screens.
- Live curve and moving digit circles (0-9) start by themselves on Volatility 100 (1s). No scan needed. The old "Find a market" overlay is a slim bar with Vol 10/25/50/75/100 and Open AI Market Scanner. "Stop analysis" is now "Stop auto-trade".
- Live Trading Signals panel on the dashboard (one card per market: Even, Odd, Over 4, Under 5, confidence, Show details, Load Signal).
- Every bot is loaded, not run: cards say Load bot, which opens the block panel (Trade parameters, Purchase conditions, Sell conditions, Restart trading conditions). Under "Run once at start" the trader sets stake, stop loss, take profit and number of runs, then presses Run bot (paper). This covers curated bots, My bots (custom) and signals. The card button becomes Stop bot while a bot runs. "Run all" and "Run these" were hidden so no bot starts without its panel; Stop all remains.
- Signal paper trades are recorded in the same store as the other bots. Cool-down, 5-loss break, stop loss and take profit apply.
- Confidence is the share of recent digits on the leading side, not a win probability. Digits are random.

New: signals.css, integration/live-signals.js. Edited: terminal.html, integration/ai-market-scanner.js, integration/bot-arena.js.
