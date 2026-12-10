# ExtraDollar Trader V8.7: simple and focused on binary options learning

## Simplified workspace
The workspace now has only what a binary options learner needs:
AI Market Scanner (with the floating AI button), Best Bots, Strategy Intelligence, Live digits, Safety & limits, a Learn strip, and an optional Deriv demo connection.
Removed: overview/metrics, random-sample lab, advanced candle chart, strategy monitor, portfolio manager, paper-trade recorder, backtesting workbench, journal, signal centre, account centre, RiskGuard, verified performance, AI assistant, notifications, settings, support, market heat.
Removed files: terminal.js, modules.js, integration/market-dashboard.js, integration/heat-strip.js.

## AI button and scan popup
- Floating AI button opens the popup: trade type (Matches/Differs, Even/Odd, Over/Under, Rise/Fall), Stake, Martingale ×, Take Profit ($), Stop Loss (1–8 losses), Multi-Market Scan.
- Scan Markets reads the last 1,000 ticks of all five Volatility (1s) markets and returns the best pick with its reason and signal strength (or "No clear edge right now").
- Load only: loads the pick on the desk for manual trading. Load & Run: loads it and starts auto-trade with your stake, martingale, take profit and loss limit.
- No default market any more; the desk shows one compact card until you scan or pick a market.

## Other
- Top bar and sidebar simplified; Bot Studio matches. Telegram/WhatsApp buttons appear only when you add links in config.js.
- Cool-down default 2 minutes.
