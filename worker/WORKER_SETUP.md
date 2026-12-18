# Cloudflare Worker — Live ETF & Stock Quote Proxy

This lightweight Cloudflare Worker (~50KB free tier: **100,000 requests/day**) resolves Trade Republic **ISINs** into EUR market prices and daily close histories (Yahoo Finance EUR exchanges + automatic FX conversion + JustETF fallback) with 15-minute edge caching and CORS headers for GitHub Pages.

> **Privacy:** The app only sends public ISINs and date bounds (`from` / `to`). No CSV files, share quantities, or portfolio amounts ever leave your browser.

## Deploy in 2 Minutes (Cloudflare Dashboard — no CLI required)

1. Sign in to [dash.cloudflare.com](https://dash.cloudflare.com/) (free account).
2. Go to **Workers & Pages → Create → Create Worker**.
3. Name it `trade-republic-quotes` and click **Deploy**.
4. Click **Edit code**, replace the template with the full contents of [`cloudflare-worker.js`](./cloudflare-worker.js), and click **Deploy**.
5. Copy your Worker URL (e.g. `https://trade-republic-quotes.<your-subdomain>.workers.dev`).
6. Open your GitHub Pages app, click the gear icon in the **Reference ETF Quote** widget (or **Open Portfolio** tab), paste your Worker URL, and click **Refresh quotes**!
   - *(Optional)* To make it the built-in default for all visitors, set `DEFAULT_WORKER_URL` in `js/quoteTracker.js`.

## Test Endpoints

- Health check: `GET https://<your-worker>.workers.dev/health`
- Single ISIN: `GET https://<your-worker>.workers.dev/quote?isin=IE00B4L5Y983&from=2025-01-01`
- Batch ISINs: `GET https://<your-worker>.workers.dev/quotes?isins=IE00B4L5Y983,IE00BK5BQT80&from=2025-01-01`
