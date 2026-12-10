# V9.4.1 Cashier bar

- New slim Cashier bar under the top bar on the trading desk and Bot Studio: payment icons, Cashier label, purple Deposit button and a KES balance with a dropdown.
- The balance is a practice balance stored in the browser (starts at 10,000 KES). Deposit adds practice funds; the dropdown resets it. No payment is taken and no real money moves.
- Other scripts can read `window.NeuroTradeCashier.balance` or listen for the `neurotrade:balance` event.

New: cashier.css, integration/cashier-bar.js. Edited: terminal.html, bot-studio.html, VERSION.
