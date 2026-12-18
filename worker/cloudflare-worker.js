/**
 * Trade Republic Analytics — Cloudflare Worker Live Quote & History Proxy
 *
 * Read-only, privacy-first proxy that accepts only public ISINs (never user CSVs,
 * share counts, or portfolio amounts) and returns EUR market prices + daily close
 * history for Trade Republic ETFs and stocks.
 *
 * Endpoints:
 *   GET /health
 *   GET /quote?isin=IE00B4L5Y983[&from=YYYY-MM-DD][&to=YYYY-MM-DD][&symbol=EUNL.DE]
 *   GET /quotes?isins=IE00B4L5Y983,US0378331005[&from=YYYY-MM-DD][&to=YYYY-MM-DD]
 *
 * Optional Environment Variable:
 *   ALLOWED_ORIGINS — comma-separated list of allowed Origin values (defaults to "*")
 */

const CACHE_TTL_SECONDS = 900; // 15 minutes edge cache
const MAX_BATCH_ISINS = 25;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const EUR_EXCHANGE_PRIORITY = [
  ".DE", // XETRA (closest to Trade Republic / Lang & Schwarz EUR pricing)
  ".MI", // Borsa Italiana
  ".AS", // Euronext Amsterdam
  ".PA", // Euronext Paris
  ".F",  // Frankfurt
  ".MU", // Munich
  ".DU", // Dusseldorf
  ".SG", // Stuttgart
  ".BE", // Berlin
  ".HM", // Hamburg
  ".BR", // Brussels
  ".MC", // Madrid
  ".VI", // Vienna
];

function buildCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowedRaw = (env && env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS) : "").trim();
  let allowOrigin = "*";

  if (allowedRaw && allowedRaw !== "*") {
    const allowed = allowedRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.includes(origin)) {
      allowOrigin = origin;
    } else if (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) {
      allowOrigin = origin;
    } else {
      allowOrigin = allowed[0] || "*";
    }
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(payload, status, corsHeaders, cacheSeconds = 0) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders,
  };
  if (cacheSeconds > 0) {
    headers["Cache-Control"] = `public, max-age=${cacheSeconds}`;
  } else {
    headers["Cache-Control"] = "no-store";
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function parseIsoDateToUnix(iso, fallbackUnix, endOfDay = false) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return fallbackUnix;
  const suffix = endOfDay ? "T23:59:59Z" : "T00:00:00Z";
  const ms = Date.parse(iso + suffix);
  if (!Number.isFinite(ms)) return fallbackUnix;
  return Math.floor(ms / 1000);
}

function unixToIsoDate(tsSeconds) {
  return new Date(tsSeconds * 1000).toISOString().slice(0, 10);
}

function roundPrice(n) {
  return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
}

async function fetchJsonWithFallback(urls) {
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": UA,
          Accept: "application/json,text/plain,*/*",
        },
        cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status} from ${url}`);
        continue;
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Upstream fetch failed");
}

function rankYahooQuote(q, isin) {
  if (!q || !q.symbol) return -1;
  const sym = String(q.symbol).toUpperCase();
  const qType = String(q.quoteType || "").toUpperCase();
  if (qType && !["ETF", "EQUITY", "MUTUALFUND", "INDEX"].includes(qType)) {
    return 0;
  }

  let score = qType === "ETF" ? 50 : 40;
  // Penalize raw ISIN-based regional tickers (e.g. IE00BK5BQT80.SG) which often lack daily history
  const baseSym = sym.split(".")[0];
  if (isin && baseSym === String(isin).toUpperCase()) {
    score -= 120;
  }
  for (let i = 0; i < EUR_EXCHANGE_PRIORITY.length; i++) {
    if (sym.endsWith(EUR_EXCHANGE_PRIORITY[i])) {
      score += 200 - i * 10;
      return score;
    }
  }
  if (sym.endsWith(".L") || sym.endsWith(".SW")) score += 30;
  if (!sym.includes(".")) score += 20; // US primary ticker (will be FX-converted to EUR)
  return score;
}

async function resolveIsinToYahooCandidates(isin) {
  const q = encodeURIComponent(isin);
  const data = await fetchJsonWithFallback([
    `https://query1.finance.yahoo.com/v1/finance/search?q=${q}&quotesCount=12&newsCount=0&enableFuzzyQuery=false`,
    `https://query2.finance.yahoo.com/v1/finance/search?q=${q}&quotesCount=12&newsCount=0&enableFuzzyQuery=false`,
  ]);

  const quotes = Array.isArray(data && data.quotes) ? data.quotes : [];
  const ranked = quotes
    .map((item) => ({ item, score: rankYahooQuote(item, isin) }))
    .filter((x) => x.score > -100)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return ranked.map(({ item }) => ({
    symbol: item.symbol,
    name: item.shortname || item.longname || "",
    exchange: item.exchDisp || item.exchange || "",
    quoteType: item.quoteType || "",
  }));
}

async function fetchYahooChart(symbol, period1, period2) {
  const enc = encodeURIComponent(symbol);
  const qs = `period1=${period1}&period2=${period2}&interval=1d&includePrePost=false&events=history`;
  const data = await fetchJsonWithFallback([
    `https://query2.finance.yahoo.com/v8/finance/chart/${enc}?${qs}`,
    `https://query1.finance.yahoo.com/v8/finance/chart/${enc}?${qs}`,
  ]);

  const result = data && data.chart && Array.isArray(data.chart.result) ? data.chart.result[0] : null;
  if (!result || !result.meta) {
    throw new Error(`No chart data returned for ${symbol}`);
  }

  const meta = result.meta;
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quoteObj =
    result.indicators && Array.isArray(result.indicators.quote) ? result.indicators.quote[0] : null;
  const closes = quoteObj && Array.isArray(quoteObj.close) ? quoteObj.close : [];

  const history = {};
  let latestClose = null;
  for (let i = 0; i < timestamps.length; i++) {
    const val = closes[i];
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      const iso = unixToIsoDate(timestamps[i]);
      history[iso] = roundPrice(val);
      latestClose = val;
    }
  }

  const rawPrice =
    typeof meta.regularMarketPrice === "number" && Number.isFinite(meta.regularMarketPrice) && meta.regularMarketPrice > 0
      ? meta.regularMarketPrice
      : latestClose;

  if (!rawPrice || !Number.isFinite(rawPrice)) {
    throw new Error(`No valid price for ${symbol}`);
  }

  const currency = String(meta.currency || "EUR").toUpperCase();
  const asOf =
    typeof meta.regularMarketTime === "number" && meta.regularMarketTime > 0
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : new Date().toISOString();

  return {
    symbol: meta.symbol || symbol,
    name: meta.shortName || meta.longName || "",
    exchange: meta.exchangeName || "",
    currency,
    price: roundPrice(rawPrice),
    asOf,
    history,
  };
}

async function fetchFxRatesToEur(currency, period1, period2) {
  const ccy = String(currency || "EUR").toUpperCase();
  if (ccy === "EUR") return { spot: 1, history: {} };

  // Handle GBp / GBX (pence) -> GBP first
  let scale = 1;
  let pairCcy = ccy;
  if (currency === "GBp" || ccy === "GBX") {
    scale = 0.01;
    pairCcy = "GBP";
  }

  // Yahoo pair EURUSD=X gives units of CCY per 1 EUR -> divide price by rate
  const pair = `EUR${pairCcy}=X`;
  const fx = await fetchYahooChart(pair, period1, period2);
  const spot = fx.price > 0 ? scale / fx.price : null;
  const history = {};
  for (const [d, rate] of Object.entries(fx.history)) {
    if (rate > 0) history[d] = scale / rate;
  }
  return { spot, history };
}

function findLastFxFactor(fxHistory, dateIso, fallbackSpot) {
  if (fxHistory[dateIso]) return fxHistory[dateIso];
  const keys = Object.keys(fxHistory).sort();
  let best = fallbackSpot;
  for (let i = 0; i < keys.length; i++) {
    if (keys[i] <= dateIso) best = fxHistory[keys[i]];
    else break;
  }
  return best;
}

async function fetchJustEtfFallback(isin) {
  const url = `https://www.justetf.com/api/etfs/${encodeURIComponent(isin)}/quote?locale=en&currency=EUR`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
    },
    cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
  });
  if (!res.ok) throw new Error(`JustETF HTTP ${res.status}`);
  const data = await res.json();
  const raw = data && data.latestQuote && Number(data.latestQuote.raw);
  if (!Number.isFinite(raw) || raw <= 0) {
    throw new Error("JustETF quote missing");
  }
  return {
    isin,
    symbol: isin,
    name: "",
    exchange: data.quoteExchange || "JustETF",
    currency: "EUR",
    nativeCurrency: "EUR",
    price: roundPrice(raw),
    asOf: data.latestQuoteDate ? `${data.latestQuoteDate}T00:00:00Z` : new Date().toISOString(),
    source: "justetf",
    history: {},
  };
}

async function resolveQuoteForIsin(isin, fromIso, toIso, explicitSymbol) {
  const nowUnix = Math.floor(Date.now() / 1000);
  const oneYearAgo = nowUnix - 365 * 86400;
  const fiveYearsAgo = nowUnix - 5 * 365 * 86400;

  let period1 = parseIsoDateToUnix(fromIso, oneYearAgo, false);
  let period2 = parseIsoDateToUnix(toIso, nowUnix, true);
  if (period1 < fiveYearsAgo) period1 = fiveYearsAgo;
  if (period2 > nowUnix) period2 = nowUnix;
  if (period1 >= period2) period1 = Math.max(fiveYearsAgo, period2 - 30 * 86400);

  // Give Yahoo a 7-day lookback buffer before `from` so carry-forward has an anchor on day 1
  const queryPeriod1 = Math.max(fiveYearsAgo, period1 - 7 * 86400);

  const candidates = explicitSymbol
    ? [{ symbol: explicitSymbol, name: "", exchange: "" }]
    : await resolveIsinToYahooCandidates(isin).catch(() => []);

  let fallbackNoHistory = null;
  let lastYahooErr = null;

  for (const cand of candidates) {
    try {
      const chart = await fetchYahooChart(cand.symbol, queryPeriod1, period2);
      const histCount = Object.keys(chart.history).length;
      let priceEur = chart.price;
      let historyEur = chart.history;
      let fxConverted = false;

      if (chart.currency !== "EUR") {
        try {
          const fx = await fetchFxRatesToEur(chart.currency, queryPeriod1, period2);
          if (fx.spot && Number.isFinite(fx.spot)) {
            priceEur = roundPrice(chart.price * fx.spot);
            const convHist = {};
            for (const [d, p] of Object.entries(chart.history)) {
              const factor = findLastFxFactor(fx.history, d, fx.spot);
              convHist[d] = roundPrice(p * factor);
            }
            historyEur = convHist;
            fxConverted = true;
          }
        } catch {
          // Keep native currency if FX lookup fails
        }
      }

      const built = {
        ok: true,
        isin,
        symbol: chart.symbol,
        name: chart.name || cand.name || "",
        exchange: chart.exchange || cand.exchange || "",
        currency: fxConverted || chart.currency === "EUR" ? "EUR" : chart.currency,
        nativeCurrency: chart.currency,
        fxConverted,
        price: priceEur,
        asOf: chart.asOf,
        source: "yahoo",
        history: historyEur,
      };
      if (histCount > 0) return built;
      if (!fallbackNoHistory) fallbackNoHistory = built;
    } catch (err) {
      lastYahooErr = err;
    }
  }

  if (fallbackNoHistory) return fallbackNoHistory;

  // Yahoo failed or returned no symbols -> try JustETF for European UCITS ETFs
  if (/^(IE|LU|DE|FR|NL|AT|CH)/i.test(isin)) {
    try {
      const jf = await fetchJustEtfFallback(isin);
      return { ok: true, ...jf };
    } catch {
      // Fall through
    }
  }

  return {
    ok: false,
    isin,
    error: lastYahooErr && lastYahooErr.message ? lastYahooErr.message : "No matching ticker found for ISIN",
  };
}

export default {
  async fetch(request, env, ctx) {
    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "GET") {
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/" || path === "/health") {
      return jsonResponse(
        {
          ok: true,
          service: "trade-republic-quotes-worker",
          version: "1.0.0",
          endpoints: ["/health", "/quote?isin=...&from=...&to=...", "/quotes?isins=...&from=...&to=..."],
        },
        200,
        corsHeaders,
        60
      );
    }

    // Check Cloudflare Edge Cache first
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    const cached = await cache.match(cacheKey);
    if (cached) {
      const res = new Response(cached.body, cached);
      Object.entries(corsHeaders).forEach(([k, v]) => res.headers.set(k, v));
      res.headers.set("X-Quote-Cache", "HIT");
      return res;
    }

    const fromIso = url.searchParams.get("from") || "";
    const toIso = url.searchParams.get("to") || "";

    if (path === "/quote") {
      const isin = (url.searchParams.get("isin") || "").trim().toUpperCase();
      const symbol = (url.searchParams.get("symbol") || "").trim();
      if (!isin && !symbol) {
        return jsonResponse({ ok: false, error: "Missing required query parameter: isin" }, 400, corsHeaders);
      }
      if (isin && !/^[A-Z]{2}[A-Z0-9]{10}$/.test(isin)) {
        return jsonResponse({ ok: false, error: "Invalid ISIN format" }, 400, corsHeaders);
      }

      const quote = await resolveQuoteForIsin(isin || symbol, fromIso, toIso, symbol || null);
      const status = quote.ok ? 200 : 404;
      const response = jsonResponse(quote, status, corsHeaders, quote.ok ? CACHE_TTL_SECONDS : 60);
      if (quote.ok && ctx && ctx.waitUntil) {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
      }
      return response;
    }

    if (path === "/quotes") {
      const raw = (url.searchParams.get("isins") || "").trim();
      if (!raw) {
        return jsonResponse({ ok: false, error: "Missing required query parameter: isins" }, 400, corsHeaders);
      }
      const isins = Array.from(
        new Set(
          raw
            .split(",")
            .map((s) => s.trim().toUpperCase())
            .filter((s) => /^[A-Z]{2}[A-Z0-9]{10}$/.test(s))
        )
      ).slice(0, MAX_BATCH_ISINS);

      if (isins.length === 0) {
        return jsonResponse({ ok: false, error: "No valid ISINs provided" }, 400, corsHeaders);
      }

      const settled = await Promise.all(isins.map((isin) => resolveQuoteForIsin(isin, fromIso, toIso, null)));
      const quotes = {};
      let okCount = 0;
      settled.forEach((item) => {
        quotes[item.isin] = item;
        if (item.ok) okCount++;
      });

      const payload = {
        ok: okCount > 0,
        fetchedAt: new Date().toISOString(),
        count: isins.length,
        resolvedCount: okCount,
        quotes,
      };
      const response = jsonResponse(payload, 200, corsHeaders, okCount > 0 ? CACHE_TTL_SECONDS : 60);
      if (okCount > 0 && ctx && ctx.waitUntil) {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
      }
      return response;
    }

    return jsonResponse({ ok: false, error: "Not found" }, 404, corsHeaders);
  },
};
