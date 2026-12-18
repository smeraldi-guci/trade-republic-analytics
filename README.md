# Trade Republic Analytics

**Client-side web app (100% local & private)** for analyzing **Trade Republic** CSV exports with a customizable dashboard, P&L calculation using **Weighted Average Cost (PMC)** and **FIFO**, a **Tax Backpack** for reconciliation, and **Trade Coach**.

> **Privacy-first:** no backend, no external database, no tracking. Your CSV files are processed exclusively in your browser and saved only in `localStorage`.

**Live App:** [https://smeraldi-guci.github.io/trade-republic-analytics/](https://smeraldi-guci.github.io/trade-republic-analytics/)

---

## Key Features (v1.0.0)

- **Multi-file & Multi-year CSV Import:** drag & drop one or more CSV files at once, paste raw text, automatic format detection (`Movimenti_TR`, `pytr` / Trade Republic exports), interactive column mapping, and incremental imports with **automatic deduplication**.
- **Quick Year & Date Range Filters:** dynamic year selector (`All years`, `2026`, `2025`, ...) with consistent cross-year **PMC/FIFO** calculations computed from your full transaction history.
- **Live ETF & Stock Quotes (Cloudflare Worker Proxy):** automatic EUR price & daily historical close fetching by ISIN (Xetra / Borsa Italiana / Euronext + FX conversion + JustETF fallback) with 15-minute caching, weekend carry-forward, and manual price override anytime. Only public ISINs are sent — never CSVs, quantities, or amounts.
- **Customizable Dashboard (Drag & Drop):** two dedicated areas (**KPI Tiles** and **Charts & Widgets**), move/remove cards freely, a catalog of **16 KPIs** and **10 Charts/Widgets** (Gross vs Net Equity Curve, Stocks vs ETFs Performance, Monthly Bars, Cost Waterfall, Portfolio Allocation, P&L by Asset/ISIN, P&L per Trade, live-editable ETF quotes), and one-click reset to defaults.
- **Unified Semantic Color Legend:** Green (Net Profit), Blue (Gross Profit), Purple (Positive ETF Return), Red (Losses & Negative ETF Return), Amber (Fees & Taxes), Cyan (Interest & Dividends), Gray/Neutral (Breakeven & Cash Flows).
- **Period Summary, Open Portfolio, ISIN Summary & Closed Trades:** Win Rate, Average Holding Time, Fees/Gross ratio, Average per Trade, live-editable prices for unrealized P&L, and clean CSV export.
- **Tax Backpack (Estimate & Reconciliation — Trading Only):** capital gains/losses estimation comparing PMC vs FIFO, manual carryforward bucket for prior/external losses, discrepancy reconciliation against official PDF tax statements, and Audit exports (CSV, JSON, Print) linked by `transaction_id`.
- **Insights (Trade Coach & Costs):** fee/tax impact analysis, small-ticket detection, high fee-to-profit ISIN alerts, quick re-entry detection, and recommendations ranked by impact.
- **Zero-backend Feedback & Interactive Tutorial:** guided onboarding on first launch (re-openable anytime from *Guide*), bilingual **IT / EN** interface, and **Light / Dark** mode.

---

## Quick Start (Local)

No Node.js or external dependencies required:

1. **Direct mode (offline):** double-click `index.html`.
2. **Local PowerShell server (Windows):**
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1
   ```
   Then open `http://localhost:8765/`.

---

## Free Hosting on GitHub Pages

1. Upload this folder to a GitHub repository (`main` branch).
2. Go to **Settings → Pages → Build and deployment**.
3. Set **Source** to `Deploy from a branch`, **Branch** to `main`, folder to `/ (root)`, and save.
4. After ~1 minute, the app will be publicly available over HTTPS at `https://<your-username>.github.io/<repo-name>/`.

---

## Unit Tests

Open `tests/test-runner.html` in your browser (or `http://localhost:8765/tests/test-runner.html`) to run the test suite covering the tax modules, Trade Coach, and calculation invariants (based on anonymized synthetic data).

---

## Disclaimer

> *Management and reconciliation estimate only: this application is not affiliated with Trade Republic Bank GmbH and does not replace official tax statements or advice from a qualified tax advisor.*

## License

Distributed under the [MIT](LICENSE) License.
