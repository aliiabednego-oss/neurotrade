# Synthetic Bot Lab integration

The Synthetic Bot Lab is included as a page in this project folder and linked from the terminal sidebar. It uses its own synthetic signal and digit stream, not Deriv ticks or the existing broker-connected bots. Forced simulated outcomes in this lab are for software testing only and are clearly segregated from real-feed records.

## Run from CMD
1. Install Node.js if not installed.
2. Open Command Prompt in `NeuroTrade_V7`.
3. Run `cd server` then `npm install` (first run only).
4. If needed, copy `.env.example` to `.env` and follow the main README setup.
5. Run `npm start` from the `server` directory.
6. Open `http://localhost:3000/terminal.html` and select **Synthetic Bot Lab** in the sidebar.

The lab does not control, rewrite, or report outcomes for the genuine Deriv-connected scanner or broker-facing bot controls.
