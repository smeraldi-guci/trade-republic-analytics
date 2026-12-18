/* Trade Republic Analytics — Live Quote & Historical ETF Tracker (Cloudflare Worker Client) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  // Default Cloudflare Worker URL for automatic live EUR quotes & daily ETF history
  const DEFAULT_WORKER_URL = "https://trade-republic-quotes.smeraldi-guci.workers.dev";

  const STORAGE_KEYS = {
    workerUrl: "tr_analytics_quote_worker_url_v1",
    cache: "tr_analytics_live_quotes_v1",
  };

  const STALE_MS = 15 * 60 * 1000; // 15 minutes client-side freshness window
  const REQUEST_TIMEOUT_MS = 15000;

  let quoteCache = {};
  let loading = false;
  let lastError = null;
  let settingsOpen = false;

  function normalizeUrl(raw) {
    const trimmed = String(raw || "").trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    if (!/^https?:\/\//i.test(trimmed)) return `https://${trimmed}`;
    return trimmed;
  }

  function loadCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.cache);
      const parsed = raw ? JSON.parse(raw) : {};
      quoteCache = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      quoteCache = {};
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(STORAGE_KEYS.cache, JSON.stringify(quoteCache));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getWorkerUrl() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.workerUrl);
      if (saved && saved.trim()) return normalizeUrl(saved);
    } catch {
      // ignore
    }
    return normalizeUrl(DEFAULT_WORKER_URL);
  }

  function setWorkerUrl(url) {
    const normalized = normalizeUrl(url);
    try {
      if (normalized) localStorage.setItem(STORAGE_KEYS.workerUrl, normalized);
      else localStorage.removeItem(STORAGE_KEYS.workerUrl);
    } catch {
      // ignore
    }
    lastError = null;
    return normalized;
  }

  function isConfigured() {
    return Boolean(getWorkerUrl());
  }

  function getDefaultWorkerUrl() {
    return normalizeUrl(DEFAULT_WORKER_URL);
  }

  function isSettingsOpen() {
    return settingsOpen;
  }

  function setSettingsOpen(open) {
    settingsOpen = Boolean(open);
  }

  function isLoading() {
    return loading;
  }

  function getLastError() {
    return lastError;
  }

  function getLivePricesMap() {
    const out = {};
    Object.keys(quoteCache).forEach((isin) => {
      const entry = quoteCache[isin];
      if (entry && Number.isFinite(Number(entry.price)) && Number(entry.price) > 0) {
        out[isin] = Number(entry.price);
      }
    });
    return out;
  }

  function getHistoryByIsin() {
    const out = {};
    Object.keys(quoteCache).forEach((isin) => {
      const entry = quoteCache[isin];
      if (entry && entry.history && typeof entry.history === "object" && Object.keys(entry.history).length > 0) {
        out[isin] = entry.history;
      }
    });
    return out;
  }

  function getQuoteMeta(isin) {
    if (!isin || !quoteCache[isin]) return null;
    return quoteCache[isin];
  }

  function getLastFetchTime() {
    let latest = 0;
    Object.values(quoteCache).forEach((entry) => {
      if (entry && entry.fetchedAt) {
        const ms = Date.parse(entry.fetchedAt);
        if (Number.isFinite(ms) && ms > latest) latest = ms;
      }
    });
    return latest > 0 ? new Date(latest).toISOString() : null;
  }

  function isStaleForIsins(isins) {
    const now = Date.now();
    for (let i = 0; i < isins.length; i++) {
      const entry = quoteCache[isins[i]];
      if (!entry || !entry.fetchedAt) return true;
      const age = now - Date.parse(entry.fetchedAt);
      if (!Number.isFinite(age) || age > STALE_MS) return true;
    }
    return false;
  }

  async function fetchWithTimeout(url, timeoutMs) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || REQUEST_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, {
        method: "GET",
        mode: "cors",
        signal: ctrl ? ctrl.signal : undefined,
      });
      return res;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function testWorkerHealth(url) {
    const base = normalizeUrl(url || getWorkerUrl());
    if (!base) return { ok: false, error: "Empty Worker URL" };
    try {
      const res = await fetchWithTimeout(`${base}/health`, 8000);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (data && data.ok) return { ok: true, data };
      return { ok: false, error: "Unexpected response from /health" };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  async function fetchQuotesForPositions(positions, dateRange, options = {}) {
    const workerUrl = getWorkerUrl();
    if (!workerUrl) {
      lastError = "NO_WORKER_URL";
      return { ok: false, reason: "NO_WORKER_URL", resolvedCount: 0, totalCount: 0, failedIsins: [] };
    }

    const isins = Array.from(
      new Set(
        (positions || [])
          .map((p) => String((p && p.isin) || "").trim().toUpperCase())
          .filter((isin) => /^[A-Z]{2}[A-Z0-9]{10}$/.test(isin))
      )
    );

    if (isins.length === 0) {
      return { ok: true, resolvedCount: 0, totalCount: 0, failedIsins: [] };
    }

    if (!options.force && !isStaleForIsins(isins)) {
      return { ok: true, cached: true, resolvedCount: isins.length, totalCount: isins.length, failedIsins: [] };
    }

    if (loading) {
      return { ok: false, reason: "BUSY", resolvedCount: 0, totalCount: isins.length, failedIsins: [] };
    }

    loading = true;
    lastError = null;
    if (typeof options.onStateChange === "function") options.onStateChange();

    const params = new URLSearchParams();
    params.set("isins", isins.join(","));
    if (dateRange && dateRange.startDate) params.set("from", dateRange.startDate);
    if (dateRange && dateRange.endDate) params.set("to", dateRange.endDate);

    try {
      const res = await fetchWithTimeout(`${workerUrl}/quotes?${params.toString()}`, REQUEST_TIMEOUT_MS);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      const quotesObj = (data && data.quotes) || {};
      const fetchedAt = (data && data.fetchedAt) || new Date().toISOString();

      let resolvedCount = 0;
      const failedIsins = [];

      isins.forEach((isin) => {
        const q = quotesObj[isin];
        if (q && q.ok && Number.isFinite(Number(q.price)) && Number(q.price) > 0) {
          quoteCache[isin] = {
            isin,
            price: Number(q.price),
            currency: q.currency || "EUR",
            nativeCurrency: q.nativeCurrency || q.currency || "EUR",
            fxConverted: Boolean(q.fxConverted),
            symbol: q.symbol || "",
            name: q.name || "",
            exchange: q.exchange || "",
            source: q.source || "yahoo",
            asOf: q.asOf || fetchedAt,
            fetchedAt,
            history: q.history && typeof q.history === "object" ? q.history : {},
          };
          resolvedCount++;
        } else {
          failedIsins.push(isin);
        }
      });

      saveCache();
      loading = false;
      if (resolvedCount === 0) {
        lastError = "NO_QUOTES_FOUND";
      }
      if (typeof options.onStateChange === "function") options.onStateChange();
      return { ok: resolvedCount > 0, resolvedCount, totalCount: isins.length, failedIsins };
    } catch (err) {
      loading = false;
      lastError = err && err.message ? err.message : String(err);
      if (typeof options.onStateChange === "function") options.onStateChange();
      return { ok: false, error: lastError, resolvedCount: 0, totalCount: isins.length, failedIsins: isins };
    }
  }

  function clearCache() {
    quoteCache = {};
    lastError = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.cache);
    } catch {
      // ignore
    }
  }

  loadCache();

  TRApp.quoteTracker = {
    getWorkerUrl,
    setWorkerUrl,
    getDefaultWorkerUrl,
    isConfigured,
    isSettingsOpen,
    setSettingsOpen,
    isLoading,
    getLastError,
    getLivePricesMap,
    getHistoryByIsin,
    getQuoteMeta,
    getLastFetchTime,
    testWorkerHealth,
    fetchQuotesForPositions,
    clearCache,
  };
})(window);
