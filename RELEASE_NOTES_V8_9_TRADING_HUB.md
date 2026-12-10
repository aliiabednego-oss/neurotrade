# V8.9 Trading Hub visual refresh and synthetic trigger update

- Restyled terminal and synthetic lab with dark green/black trading-hub palette, brighter cyan/green text and subtle animated synthetic chart/coin motifs.
- Replaced the workspace side navigation with a horizontal top navigation strip.
- Synthetic digit generator enforces a rolling 1,000-tick window with a configurable maximum frequency ceiling (default 11.5%; maximum setting 11.5%, equivalent to 115 occurrences per digit in 1,000 ticks).
- Trigger rule: two consecutive synthetic ticks strictly above or below a configurable predicted digit.
- Single mode records one independent entry; bulk mode records up to four independent entries for each trigger.
- All behavior is isolated synthetic simulation; no broker feed, live account or live order execution is modified.

## V8.9.1
- Homepage and workspace: large logo, ten-link top navigation, animated decorative backdrop (chart lines, floating coins, respects reduced motion).
- Dashboard: live candlesticks built from Deriv's public tick feed, with hover readout and an honest error state if the feed is unreachable.
- Synthetic Lab: stays random and unforced, labelled as not representing results. No outcome conditioning to a target win rate.

## V8.9.2
- Homepage opens on a live backdrop (rising candlesticks, ticker, gold coins) with greeting and quick-action cards; the big logo is removed from this page.
- Black-green palette applied site-wide with lifted text contrast.
- Audit: the AI scanner settles on real incoming ticks and scores every forecast honestly. No outcome-steering logic exists in the scanner, bots or demo runner.

## V8.9.3
- White layout across the site with dark, high-contrast text; live backdrop redrawn on a light base.
- Flipping gold coins now carry a $ sign.

## V8.9.4
- Light blue layout: pale blue page and backdrop, navy text, blue accents; candles in the backdrop are blue and coral. Gold $ coins unchanged.

## V8.9.5
- Back to the white layout. Added contrast safeguards: secondary text, labels, notes, table text and placeholders are forced to dark colours on every page.

## V8.9.6
- Removed the hard-coded "29 paper bots" claim from the homepage (stale; the catalogue holds 10).
- Added an automatic contrast fixer: text that would be hard to read against its background is switched to dark or light so it stays readable, including text added later by scripts.

## V8.9.7
- Removed the colour-flip filter and the script that changed text colours on the fly. App pages now use dark panels with fixed white text; win/pass is green, loss/miss is red, skipped/waiting is amber. Nothing changes colour while you use the page.

## V8.9.8
- Every bot now trades only when its entry rule is met. Over 2 Guard, Under 7 Recovery and Differs Guard used to trade on a timer or on every tick; they now have entry filters. The other seven already waited for their rule.
- Clicking a bot card (or "Customize in Bot Builder") opens bot-studio.html?bot=<id>: the bot's entry rule is shown as fixed, and the client edits stake, take-profit, stop-loss and number of runs. Saved settings apply when the bot runs in the Arena, and each card shows its current settings.
- The Arena halts a bot at take-profit as well as at stop-loss, the run limit, and the 5-consecutive-loss safety break.

## V8.9.9
- Fixed unreadable text (white text on white cards, e.g. Strategy templates). Cause: a blanket white-text rule and a dark-green page override clashing with the app's white cards.
- App pages (dashboard, Bot Builder, Synthetic Lab) now use a plain white page with fixed dark text; no scripts or filters change colours.
- contrast-fix.css: static colour corrections generated from measured contrast in a headless browser (all pages checked at WCAG AA 4.5:1 on load content).

## V9.0 (shell redesign)
- index.html is now a splash screen: blurred neural-brain background, falling dollar bills, an animated neural brain, and a progress bar, then it opens app.html. "Skip" jumps straight in. The old marketing homepage is home.html.
- app.html: dark navy top bar (Dashboard, Bot Builder, Trading Bots, Bulk Trader, Pro AI, Analysis Tool, Charts, Risk Calculator, Manual Trader, TradingView), white workspace, and a right-hand Summary / Transactions / Journal panel that totals every paper trade. Existing pages load inside it with ?embed=1.
- New paper-trading pages: Bulk Trader, Pro AI (six streak strategies with stake, take-profit, stop-loss and run limits), Risk Calculator, TradingView.
- Not built: Copy Trading and Dual Edge (they need live-account execution, which this project keeps disabled).

## V9.0.1
- Site renamed to NeuroTrade everywhere (pages, titles, labels, README, server text). New NeuroTrade logo, icon and favicon (SVG) replace the old ones.
- Admin key variable is now NEUROTRADE_ADMIN_KEY; the old EXTRADOLLAR_TRADER_ADMIN_KEY and TRADEVANTA_ADMIN_KEY names still work.

## V9.1.0
- Randomness Inspector (inspector.html): per-market digit shares for the last 1,000 live ticks, a dashed 11.5% line, chi-square p-value, longest same-digit run, and a running count of how often windows pass 11.5%, compared with a simulation of truly random digits.
- Proof Cards (proof.html): every strategy's tracked paper record with a 95% win-rate range, the break-even win rate its contracts need, a luck verdict (within normal luck / unusually lucky / unusually unlucky), and a fan chart comparing it with 200 simulated random bots.
- Both are in the top navigation of the app shell.

## V9.2.0
- AI Agent (agent.html, top-bar tab): describe a bot by voice or text and it builds a rule-based paper bot. Supports Over/Under/Even/Odd/Matches/Differs, triggered by a digit streak, a rare/common digit share, a repeated digit, or a run of even/odd. Optional stake, take-profit, stop-loss, runs, cooldown and name.
- Every bot must wait for its rule (no timer or every-tick bots). Limits are clamped (stake 0.35-50, runs up to 2000); requests for guaranteed wins or real-money trading get an honest refusal.
- Draft card with editable fields, win chance and break-even; Save puts the bot under "My bots" in Trading Bots, and it can be customised in the Bot Builder. Export/import backup as JSON. Up to 20 saved bots, stored in this browser.
- integration/custom-bots.js holds the interpreter and compiler; the Arena and Bot Builder load saved bots from it.

## V9.3.0
- Manual Trader (manual.html) rebuilt as a live tick-curve trader: smooth moving cursor with price pill, a shaded Trade Zone beside the cursor with the two trade buttons (stake and win amount shown), entry and result markers on the curve, and ten digit-share rings below (most frequent green, least frequent red, current digit enlarged with a pointer, digits that win on the hovered contract in lavender, clickable barrier, 50/100/200/500-tick window). Paper trades only, recorded in the Summary panel.
