# Vantage

**Client-side web app (100% local & private)** for multi-broker portfolio, tax, and market analytics (**Trade Republic**, **Fineco**, and custom CSV/Excel brokers) with a customizable dashboard, P&L calculation using **Weighted Average Cost (PMC)** and **FIFO**, a **Tax Backpack** for reconciliation, and **Trade Coach**.

> **Privacy-first:** no backend, no external database, no tracking. Your CSV files are processed exclusively in your browser and saved only in `localStorage`.

**Live App:** [https://smeraldi-guci.github.io/vantage/](https://smeraldi-guci.github.io/vantage/)

---

## Key Features (v1.2.0)

- **3-Layer Trading Review (`Operatività`):** executive summary banner with Efficiency Score (0–100), Profit Factor, Payoff Ratio, and contextual narrative; side-by-side **Top 5 Winners vs Top 5 Losers** with `€` / `%` and `Closed Only` / `Incl. Open` switches, sector & monthly highlights, Winners vs Losers holding-time comparison, and scalable thematic sub-tabs (`Priority Actions`, `Costs & Efficiency`, `Discipline & Timing`).
- **Unified Interactive Drill-Down Dialog:** click any of **11 drillable KPIs**, **6 interactive charts** (Portfolio Allocation, Sector Allocation, Monthly/Quarterly Bars, Cost Waterfall, P&L by ISIN, Per-Trade P&L), or *Trading Review* rows to inspect the exact underlying movements or closed trades with summary totals, search, contextual filters, nested back-navigation, and filtered CSV export.
- **Historical Year Allocation:** on prior years (e.g. 2025, 2024, 2023), reconstruct both **Capital Invested** (sum of buys by stock & sector) and **Year-End Portfolio Snapshot (31/12)** directly in the Dashboard with full drill-down support.
- **Streamlined 6-Tab Navigation & Global Back Bar:** direct 1-click access to `Dashboard`, `Portfolio`, `Reports & History ▾`, `Trading Review`, `Market` *(v2.0.0 ready)*, and `Tax Drawer`, plus contextual `← Back to ...` navigation whenever drilling across tabs and unified semantic movement badges (Green `BUY`, Red `SELL`, Teal `DIVIDEND`/`INTEREST`, Amber taxes/duties, Blue/Indigo transfers).
- **Multi-Broker & Multi-Format Import (CSV & Excel `.xlsx`/`.xls`):** drag & drop multiple CSV or Excel files at once, paste raw text, automatic bank & format detection (**Trade Republic** `Movimenti_TR` / `pytr`, **Fineco** *Movimenti Dossier Titoli*, *Profit & Loss* `.xls`, *Zainetto Fiscale* `.xlsx`, and *Movimenti Conto* `.xlsx`, plus Directa, DEGIRO, IBKR, or editable custom bank names), automatic USD→EUR commission conversion, reverse-split / corporate-action cost-basis continuity, interactive column mapping, and idempotent multiset deduplication.
- **Per-Bank Data Completeness & Official Reconciliation:** built-in data-completeness inspector per broker with step-by-step export guides, official Fineco P&L reconciliation, official *Zainetto Fiscale* capital-gain tax & carryforward tracking (Option A fiscally exact waterfall), dividends, Tobin Tax, dossier & cash stamp duties, and official account cash balance extraction.
- **Prominent Multi-Bank Filter Strip & Modern Date Controls:** 1-click single-bank switching plus optional multi-select toggle, inline bank renaming, modern Year dropdown (`Current year` label), multi-select Month popover, hybrid manual/calendar Date Picker, and contextual KPIs that automatically hide irrelevant cards per broker/period.
- **3-Tier Navigation & Sector Allocation:** streamlined header (`Dashboard`, `Portfolio` | `Reports & History ▾` | `Tax Drawer`, `Insights`), consolidated secondary actions menu, automatic sector classification, and a dedicated **Sector Allocation (%)** chart.
- **Live ETF & Stock Quotes (Cloudflare Worker Proxy):** automatic EUR price & daily historical close fetching by ISIN across major EU/US exchanges (Xetra / Borsa Italiana / Euronext / NASDAQ / NYSE + FX conversion + JustETF fallback) with 15-minute caching, weekend carry-forward, and manual price override anytime. Only public ISINs are sent — never CSVs, quantities, or amounts.
- **Customizable Dashboard (Drag & Drop):** two dedicated areas (**KPI Tiles** and **Charts & Widgets**), move/remove cards freely, contextual KPI catalog (including Net Dividends, Tobin Tax & Stamp Duties, Interest, Open Capital, Official/Estimated Cash), interactive SVG charts, and one-click reset to defaults.
- **Unified Semantic Color Legend:** Green (Net Profit), Blue (Gross Profit), Purple (Positive ETF Return), Red (Losses & Negative ETF Return), Amber (Fees & Taxes), Cyan (Interest & Dividends), Gray/Neutral (Breakeven & Cash Flows).
- **Period Summary, Open Portfolio, ISIN Summary & Closed Trades:** Win Rate, Average Holding Time, Fees/Gross ratio, Average per Trade, multi-currency portfolio handling (EUR/USD), live-editable prices for unrealized P&L, and clean CSV export.
- **Tax Backpack (Estimate & Reconciliation — Trading Only):** per-broker *regime amministrato* isolation, capital gains/losses estimation comparing PMC vs FIFO, official *Zainetto Fiscale* & manual carryforward bucket, discrepancy reconciliation, and Audit exports (CSV, JSON, Print) linked by `transaction_id`.
- **Insights (Trade Coach & Costs):** period- and broker-aware fee/tax impact analysis, small-ticket detection, high fee-to-profit ISIN alerts, quick re-entry detection, and recommendations ranked by impact.
- **Zero-backend Feedback & Interactive Tutorial:** guided onboarding on first launch (re-openable anytime from *More → Guide*), bilingual **IT / EN** interface, and **Light / Dark** mode.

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

> *Management and reconciliation estimate only: this application is not affiliated with Trade Republic Bank GmbH, FinecoBank S.p.A., or any other financial institution, and does not replace official tax statements or advice from a qualified tax advisor.*

## License

Distributed under the [MIT](LICENSE) License.
