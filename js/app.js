/* Trade Republic Analytics — Main Application Controller */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const STORAGE_KEYS = {
    movements: "tr_analytics_movements_v1",
    isCustom: "tr_analytics_is_custom_v1",
    prices: "tr_analytics_prices_v1",
    theme: "tr_analytics_theme_v1",
    method: "tr_analytics_method_v1",
    onboardingDone: "tr_analytics_onboarding_v1_done",
    selectedBrokers: "tr_analytics_selected_brokers_v1",
    officialPnl: "tr_analytics_official_pnl_v1",
    officialTax: "tr_analytics_official_tax_v1",
    accountBalances: "tr_analytics_account_balances_v1",
  };

  const TEMPLATE_CSV_ROWS = [
    {
      date: "2026-01-10",
      category: "CASH",
      type: "TRANSFER_INBOUND",
      assetClass: "",
      title: "Bonifico in entrata",
      isin: "",
      shares: 0,
      price: 0,
      amount: 1000.0,
      commission: 0,
      tax: 0,
      currency: "EUR",
      cashImpact: 1000.0,
    },
    {
      date: "2026-01-12",
      category: "TRADING",
      type: "BUY",
      assetClass: "STOCK",
      title: "Esempio Azione",
      isin: "US0000000001",
      shares: 5.0,
      price: 100.0,
      amount: -500.0,
      commission: -1.0,
      tax: 0,
      currency: "EUR",
      cashImpact: -501.0,
    },
    {
      date: "2026-01-20",
      category: "TRADING",
      type: "SELL",
      assetClass: "STOCK",
      title: "Esempio Azione",
      isin: "US0000000001",
      shares: -5.0,
      price: 110.0,
      amount: 550.0,
      commission: -1.0,
      tax: -12.48,
      currency: "EUR",
      cashImpact: 536.52,
    },
  ];

  const ONBOARDING_STEPS = [
    {
      titleKey: "onb1Title",
      bodyKey: "onb1Body",
      cardsKey: "onb1Cards",
      visual: () => `
        <div class="onb-mini-scene">
          <span class="onb-chip">${TRApp.icons.svg("fileSpreadsheet", 14)} TradeRepublic.csv</span>
          <span style="opacity:0.7">→</span>
          <span class="onb-chip" style="background:rgba(14,157,88,0.38)">${TRApp.icons.svg("shieldCheck", 14)} 100% Locale</span>
        </div>`,
    },
    {
      titleKey: "onb2Title",
      bodyKey: "onb2Body",
      cardsKey: "onb2Cards",
      visual: () => `
        <div class="onb-mini-scene" style="flex-direction:column;gap:8px;padding:10px 18px">
          <svg viewBox="0 0 180 34" width="180" height="34" aria-hidden="true">
            <path d="M4 30 L44 20 L86 14 L132 10 L176 3" fill="none" stroke="#60a5fa" stroke-width="2" stroke-dasharray="4,3"/>
            <path d="M4 30 L44 23 L86 19 L132 17 L176 11" fill="none" stroke="#34d399" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="176" cy="11" r="3.5" fill="#34d399"/>
          </svg>
          <div class="onb-swatch-row">
            <span class="onb-swatch-pill"><span class="onb-swatch-dot" style="background:#22c55e"></span>Netto</span>
            <span class="onb-swatch-pill"><span class="onb-swatch-dot" style="background:#60a5fa"></span>Lordo</span>
            <span class="onb-swatch-pill"><span class="onb-swatch-dot" style="background:#c084fc"></span>ETF</span>
            <span class="onb-swatch-pill"><span class="onb-swatch-dot" style="background:#fbbf24"></span>Costi</span>
          </div>
        </div>`,
    },
    {
      titleKey: "onb3Title",
      bodyKey: "onb3Body",
      cardsKey: "onb3Cards",
      visual: () => `
        <div class="onb-mini-scene">
          <span class="onb-chip">${TRApp.icons.svg("calculator", 14)} PMC / FIFO</span>
          <span class="onb-chip" style="background:rgba(34,197,94,0.3)">${TRApp.icons.svg("award", 14)} Win Rate</span>
          <span class="onb-chip" style="background:rgba(251,191,36,0.28)">Fee / Lordo</span>
        </div>`,
    },
    {
      titleKey: "onb4Title",
      bodyKey: "onb4Body",
      cardsKey: "onb4Cards",
      visual: () => `
        <div class="onb-mini-scene">
          <span class="onb-chip">${TRApp.icons.svg("scale", 14)} Cassetto Fiscale</span>
          <span class="onb-chip" style="background:rgba(192,132,252,0.32)">${TRApp.icons.svg("sparkles", 14)} Trade Coach</span>
        </div>`,
    },
  ];

  const state = {
    movements: [],
    isCustomData: false,
    startDate: "",
    endDate: "",
    selectedMonths: [], // Array of "01".."12" (empty = all months)
    dpOpenFor: null, // "start" | "end" | null
    dpViewYear: new Date().getFullYear(),
    dpViewMonth: new Date().getMonth(),
    method: localStorage.getItem(STORAGE_KEYS.method) || "PMC",
    activeTab: "dashboard",
    navBackStack: [],
    allocMode: "asset", // "asset" (sector-color-coded holdings) | "class" (Stocks vs ETF)
    histAllocMode: "invested", // "invested" (sum of BUY volume in period) | "yearEnd" (open snapshot at endDate)
    customPrices: {},
    searchIsin: "",
    searchClosed: "",
    closedOutcome: "all",
    searchLedger: "",
    ledgerCategory: "all",
    sortState: {
      isin: { col: "netReturnPct", dir: "desc" },
      closed: { col: "date", dir: "desc" },
      ledger: { col: "date", dir: "desc" },
    },
    onboardingStep: 0,
    // Import modal temp state
    pendingGrid: null,
    pendingMapping: null,
    pendingFormat: "",
    pendingPreset: "generic",
    pendingBroker: "Trade Republic",
    pendingBrokerManualOverride: false,
    pendingIsMultiFile: false,
    pendingMovements: [],
    pendingOfficialPnlBundles: [],
    pendingOfficialTaxBundles: [],
    pendingAccountBalances: {},
    officialPnl: { periods: [], trades: [] },
    officialTax: { periods: [], entries: [] },
    accountBalances: {},
    selectedBrokers: [], // [] = All imported banks
    bankMultiSelect: false,
    lastAnalytics: null,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* Semantic Color Helpers (aligned with Color Legend) */
  function clsNet(v) {
    return v > 0.005 ? "text-net" : v < -0.005 ? "text-loss" : "text-zero";
  }
  function clsGross(v) {
    return v > 0.005 ? "text-gross" : v < -0.005 ? "text-loss" : "text-zero";
  }
  function clsEtf(v) {
    return v > 0.005 ? "text-etf-pos" : v < -0.005 ? "text-loss" : "text-zero";
  }
  function clsCost(v) {
    return Math.abs(v) > 0.005 ? "text-cost" : "text-zero";
  }
  function clsPassive(v) {
    return v > 0.005 ? "text-passive" : v < -0.005 ? "text-loss" : "text-zero";
  }

  function renderColorLegend() {
    const list = $("colorLegendList");
    if (!list) return;
    const t = TRApp.i18n.t;
    const items = [
      { color: "var(--emerald)", title: t("legendNetTitle"), desc: t("legendNetDesc") },
      { color: "var(--blue)", title: t("legendGrossTitle"), desc: t("legendGrossDesc") },
      { color: "var(--purple)", title: t("legendEtfPosTitle"), desc: t("legendEtfPosDesc") },
      { color: "var(--crimson)", title: t("legendLossTitle"), desc: t("legendLossDesc") },
      { color: "var(--amber)", title: t("legendCostTitle"), desc: t("legendCostDesc") },
      { color: "var(--teal)", title: t("legendPassiveTitle"), desc: t("legendPassiveDesc") },
      { color: "var(--text-muted)", title: t("legendNeutralTitle"), desc: t("legendNeutralDesc") },
    ];
    list.innerHTML = items
      .map(
        (it) => `<div class="legend-row">
          <span class="legend-dot" style="background:${it.color}"></span>
          <div>
            <div class="legend-label">${escapeHtml(it.title)}</div>
            <div class="legend-desc">${escapeHtml(it.desc)}</div>
          </div>
        </div>`
      )
      .join("");
  }

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("visible");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("visible"), 3200);
  }

  /* Persistence (v1.0.0: no preloaded demo data — loads only user-imported CSVs) */
  function loadState() {
    try {
      const savedPrices = localStorage.getItem(STORAGE_KEYS.prices);
      state.customPrices = savedPrices ? JSON.parse(savedPrices) : {};
    } catch {
      state.customPrices = {};
    }

    try {
      const savedBrokers = localStorage.getItem(STORAGE_KEYS.selectedBrokers);
      const parsedBrokers = savedBrokers ? JSON.parse(savedBrokers) : [];
      const placeholderRe = /^(default|cash|main|principale|securities|titoli|conto|account|none|n\/a|-|—)$/i;
      state.selectedBrokers = Array.isArray(parsedBrokers)
        ? Array.from(new Set(parsedBrokers.map((b) => (placeholderRe.test(String(b || "").trim()) ? "Trade Republic" : b))))
        : [];
    } catch {
      state.selectedBrokers = [];
    }

    try {
      const savedPnl = localStorage.getItem(STORAGE_KEYS.officialPnl);
      const parsedPnl = savedPnl ? JSON.parse(savedPnl) : null;
      if (parsedPnl && Array.isArray(parsedPnl.trades) && Array.isArray(parsedPnl.periods)) {
        state.officialPnl = parsedPnl;
      } else {
        state.officialPnl = { periods: [], trades: [] };
      }
    } catch {
      state.officialPnl = { periods: [], trades: [] };
    }

    try {
      const savedTax = localStorage.getItem(STORAGE_KEYS.officialTax);
      const parsedTax = savedTax ? JSON.parse(savedTax) : null;
      if (parsedTax && Array.isArray(parsedTax.entries) && Array.isArray(parsedTax.periods)) {
        state.officialTax = parsedTax;
      } else {
        state.officialTax = { periods: [], entries: [] };
      }
    } catch {
      state.officialTax = { periods: [], entries: [] };
    }

    try {
      const savedBal = localStorage.getItem(STORAGE_KEYS.accountBalances);
      const parsedBal = savedBal ? JSON.parse(savedBal) : null;
      state.accountBalances = parsedBal && typeof parsedBal === "object" ? parsedBal : {};
    } catch {
      state.accountBalances = {};
    }

    try {
      const isCustom = localStorage.getItem(STORAGE_KEYS.isCustom) === "1";
      const savedMovements = localStorage.getItem(STORAGE_KEYS.movements);
      if (isCustom && savedMovements) {
        const parsed = JSON.parse(savedMovements);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const defBroker = (TRApp.parser && TRApp.parser.DEFAULT_BROKER) || "Trade Republic";
          const placeholderRe = /^(default|cash|main|principale|securities|titoli|conto|account|none|n\/a|-|—)$/i;
          let migrated = false;
          let normalizedList = parsed.map((m) => {
            const rawB = m && m.broker ? String(m.broker).trim() : "";
            let next = m;
            if (!rawB || placeholderRe.test(rawB)) {
              migrated = true;
              next = { ...next, broker: defBroker };
            }
            // Upgrade legacy Fineco Movimenti Conto cash rows parsed before dedicated types existed
            if (next && next.category === "CASH" && String(next.broker || "").toLowerCase().includes("fineco")) {
              const ttlLow = String(next.title || "").toLowerCase();
              if (next.type === "TAX_ADJUSTMENT" && /bollo.*(dossier|titoli|strumenti)/i.test(ttlLow)) {
                migrated = true;
                const tVal = -Math.abs(Number(next.tax) || Number(next.amount) || 0);
                next = { ...next, type: "STAMP_DUTY_DOSSIER", amount: 0, tax: tVal, cashImpact: tVal };
              } else if (next.type === "TAX_ADJUSTMENT" && /bollo.*conto/i.test(ttlLow)) {
                migrated = true;
                const tVal = -Math.abs(Number(next.tax) || Number(next.amount) || 0);
                next = { ...next, type: "STAMP_DUTY_CASH", amount: 0, tax: tVal, cashImpact: tVal };
              } else if (next.type === "TAX_ADJUSTMENT" && /tobin|transazioni\s*finanziari/i.test(ttlLow)) {
                migrated = true;
                const tVal = -Math.abs(Number(next.tax) || Number(next.amount) || 0);
                next = { ...next, type: "TOBIN_TAX", amount: 0, tax: tVal, cashImpact: tVal };
              } else if ((next.type === "TRANSFER_INBOUND" || next.type === "TRANSFER_OUTBOUND") && /canone/i.test(ttlLow)) {
                migrated = true;
                next = { ...next, type: "ACCOUNT_FEE" };
              }
            }
            return next;
          });
          // Drop stale legacy Fineco Conto duplicate rows (e.g. legacy "Dividendo Italia" / "Ritenuta dividendo estero"
          // or duplicate stamp duty/canone created before the fineco_conto upgrade)
          const hasEnrichedFinecoDiv = new Set(
            normalizedList
              .filter(
                (m) =>
                  m &&
                  m.type === "DIVIDEND" &&
                  String(m.broker || "").toLowerCase().includes("fineco") &&
                  Math.abs(Number(m.tax) || 0) >= 0.005
              )
              .map((m) => `${m.broker}|${m.date}`)
          );
          const beforeLen = normalizedList.length;
          normalizedList = normalizedList.filter((m) => {
            if (!m || m.category !== "CASH" || !String(m.broker || "").toLowerCase().includes("fineco")) return true;
            if (
              m.type === "DIVIDEND" &&
              !m.isin &&
              Math.abs(Number(m.tax) || 0) < 0.005 &&
              /^(dividendo\s+(italia|estero)|ritenuta\s+dividendo)/i.test(String(m.title || "").trim()) &&
              hasEnrichedFinecoDiv.has(`${m.broker}|${m.date}`)
            ) {
              return false;
            }
            return true;
          });
          // Deduplicate upgraded Fineco CASH rows on (broker, date, type, amount, tax)
          const seenCashKeys = new Set();
          normalizedList = normalizedList.filter((m) => {
            if (
              !m ||
              m.category !== "CASH" ||
              !String(m.broker || "").toLowerCase().includes("fineco") ||
              !["STAMP_DUTY_DOSSIER", "STAMP_DUTY_CASH", "TOBIN_TAX", "ACCOUNT_FEE"].includes(m.type)
            ) {
              return true;
            }
            const ck = `${m.broker}|${m.date}|${m.type}|${Number(m.amount || 0).toFixed(2)}|${Number(m.tax || 0).toFixed(2)}`;
            if (seenCashKeys.has(ck)) return false;
            seenCashKeys.add(ck);
            return true;
          });
          if (normalizedList.length !== beforeLen) migrated = true;
          state.movements = normalizedList;
          if (migrated) {
            localStorage.setItem(STORAGE_KEYS.movements, JSON.stringify(state.movements));
          }
          state.isCustomData = true;
          syncSelectedBrokersWithData();
          setAutoDateRangeFromData();
          return;
        }
      }
    } catch {
      // start empty
    }

    state.movements = [];
    state.isCustomData = state.officialPnl.trades.length > 0;
    if (state.isCustomData) {
      syncSelectedBrokersWithData();
      setAutoDateRangeFromData();
    } else {
      state.selectedBrokers = [];
      state.startDate = "";
      state.endDate = "";
    }
  }

  function clearLoadedMovements() {
    state.movements = [];
    state.officialPnl = { periods: [], trades: [] };
    state.officialTax = { periods: [], entries: [] };
    state.accountBalances = {};
    state.isCustomData = false;
    state.selectedBrokers = [];
    state.bankMultiSelect = false;
    state.startDate = "";
    state.endDate = "";
    state.selectedMonths = [];
    localStorage.removeItem(STORAGE_KEYS.movements);
    localStorage.removeItem(STORAGE_KEYS.officialPnl);
    localStorage.removeItem(STORAGE_KEYS.officialTax);
    localStorage.removeItem(STORAGE_KEYS.accountBalances);
    localStorage.removeItem(STORAGE_KEYS.isCustom);
    localStorage.removeItem(STORAGE_KEYS.selectedBrokers);
  }

  function saveAccountBalances(map) {
    state.accountBalances = map && typeof map === "object" ? map : {};
    try {
      localStorage.setItem(STORAGE_KEYS.accountBalances, JSON.stringify(state.accountBalances));
    } catch {
      // ignore
    }
  }

  function saveOfficialPnl(store) {
    state.officialPnl = store && store.trades ? store : { periods: [], trades: [] };
    try {
      localStorage.setItem(STORAGE_KEYS.officialPnl, JSON.stringify(state.officialPnl));
    } catch {
      // ignore
    }
  }

  function getFilteredOfficialPnl() {
    const store = state.officialPnl || { periods: [], trades: [] };
    if (!state.selectedBrokers || state.selectedBrokers.length === 0) return store;
    const active = new Set(state.selectedBrokers);
    return {
      periods: (store.periods || []).filter((p) => active.has(p.broker || "Fineco")),
      trades: (store.trades || []).filter((t) => active.has(t.broker || "Fineco")),
    };
  }

  function saveOfficialTax(store) {
    state.officialTax = store && store.entries ? store : { periods: [], entries: [] };
    try {
      localStorage.setItem(STORAGE_KEYS.officialTax, JSON.stringify(state.officialTax));
    } catch {
      // ignore
    }
  }

  function getFilteredOfficialTax() {
    const store = state.officialTax || { periods: [], entries: [] };
    if (!state.selectedBrokers || state.selectedBrokers.length === 0) return store;
    const active = new Set(state.selectedBrokers);
    return {
      periods: (store.periods || []).filter((p) => active.has(p.broker || "Fineco")),
      entries: (store.entries || []).filter((e) => active.has(e.broker || "Fineco")),
    };
  }

  function getAllDatesForScope(activeMovements, activeOfficialPnl) {
    const dates = [];
    (activeMovements || []).forEach((m) => { if (m && m.date) dates.push(m.date); });
    const pnlTrades = (activeOfficialPnl && activeOfficialPnl.trades) || [];
    pnlTrades.forEach((t) => { if (t && t.date) dates.push(t.date); });
    return dates.sort();
  }

  function saveSelectedBrokers() {
    try {
      localStorage.setItem(STORAGE_KEYS.selectedBrokers, JSON.stringify(state.selectedBrokers));
    } catch {
      // ignore
    }
  }

  function getAllBrokers() {
    const defBroker = (TRApp.parser && TRApp.parser.DEFAULT_BROKER) || "Trade Republic";
    const counts = {};
    const pnlCounts = {};
    state.movements.forEach((m) => {
      const b = (m && m.broker) || defBroker;
      counts[b] = (counts[b] || 0) + 1;
    });
    ((state.officialPnl && state.officialPnl.trades) || []).forEach((t) => {
      const b = (t && t.broker) || "Fineco";
      pnlCounts[b] = (pnlCounts[b] || 0) + 1;
      if (counts[b] === undefined) counts[b] = 0;
    });
    return Object.keys(counts)
      .sort((a, b) => {
        if (a === defBroker) return -1;
        if (b === defBroker) return 1;
        return a.localeCompare(b);
      })
      .map((name) => ({ name, count: counts[name] || pnlCounts[name] || 0, hasOfficialPnl: Boolean(pnlCounts[name]) }));
  }

  function syncSelectedBrokersWithData() {
    const existing = new Set(getAllBrokers().map((b) => b.name));
    state.selectedBrokers = state.selectedBrokers.filter((b) => existing.has(b));
    if (state.selectedBrokers.length >= existing.size) {
      state.selectedBrokers = [];
    }
    saveSelectedBrokers();
  }

  function getFilteredMovements() {
    if (!state.selectedBrokers || state.selectedBrokers.length === 0) return state.movements;
    const defBroker = (TRApp.parser && TRApp.parser.DEFAULT_BROKER) || "Trade Republic";
    const active = new Set(state.selectedBrokers);
    return state.movements.filter((m) => active.has((m && m.broker) || defBroker));
  }

  function getBrokerScopeKey() {
    if (!state.selectedBrokers || state.selectedBrokers.length === 0) return "ALL";
    return state.selectedBrokers.slice().sort().join("|");
  }

  function brokerColor(name) {
    const n = String(name || "").toLowerCase();
    if (n.includes("trade republic")) return "#10b981";
    if (n.includes("fineco")) return "#0284c7";
    if (n.includes("directa")) return "#ea580c";
    if (n.includes("degiro")) return "#06b6d4";
    if (n.includes("interactive") || n.includes("ibkr")) return "#dc2626";
    if (n.includes("intesa")) return "#15803d";
    if (n.includes("saxo")) return "#2563eb";
    return "#8b5cf6";
  }

  function brokerBadgeHtml(name) {
    const label = name || "Trade Republic";
    return `<span class="broker-badge" style="--bank-color:${brokerColor(label)}"><span class="broker-badge-dot"></span>${escapeHtml(label)}</span>`;
  }

  function getNextUnknownBankName(extraUsedNames = []) {
    const existing = new Set([
      ...getAllBrokers().map((b) => String(b.name || "").trim().toLowerCase()),
      ...(extraUsedNames || []).map((n) => String(n || "").trim().toLowerCase()),
    ]);
    const prefix = TRApp.i18n ? TRApp.i18n.t("unknownBankPrefix") : "Banca";
    let n = 1;
    while (existing.has(`banca ${n}`) || existing.has(`bank ${n}`) || existing.has(`${prefix.toLowerCase()} ${n}`)) {
      n++;
    }
    return `${prefix} ${n}`;
  }

  function renameBank(oldName, rawNewName) {
    const t = TRApp.i18n.t;
    const trimmed = String(rawNewName || "").trim();
    state.renamingBank = null;
    if (!trimmed || trimmed === oldName) {
      renderBankFilterBar();
      return false;
    }

    const existingBrokers = getAllBrokers().map((b) => b.name);
    const conflict = existingBrokers.find((n) => n !== oldName && n.toLowerCase() === trimmed.toLowerCase());
    let finalName = trimmed;
    if (conflict) {
      if (!confirm(t("bankRenameMergeConfirm", { source: oldName, target: conflict }))) {
        renderBankFilterBar();
        return false;
      }
      finalName = conflict;
    }

    const defBroker = (TRApp.parser && TRApp.parser.DEFAULT_BROKER) || "Trade Republic";
    const updatedMovements = state.movements.map((m) =>
      ((m && m.broker) || defBroker) === oldName ? { ...m, broker: finalName } : m
    );
    saveMovements(updatedMovements, state.isCustomData || updatedMovements.length > 0);

    if (state.officialPnl && (state.officialPnl.periods.length > 0 || state.officialPnl.trades.length > 0)) {
      const updatedPnl = {
        periods: (state.officialPnl.periods || []).map((p) =>
          (p.broker || "Fineco") === oldName ? { ...p, broker: finalName } : p
        ),
        trades: (state.officialPnl.trades || []).map((tr) =>
          (tr.broker || "Fineco") === oldName ? { ...tr, broker: finalName } : tr
        ),
      };
      saveOfficialPnl(updatedPnl);
    }

    if (state.officialTax && (state.officialTax.periods.length > 0 || state.officialTax.entries.length > 0)) {
      const updatedTax = {
        periods: (state.officialTax.periods || []).map((p) =>
          (p.broker || "Fineco") === oldName ? { ...p, broker: finalName } : p
        ),
        entries: (state.officialTax.entries || []).map((en) =>
          (en.broker || "Fineco") === oldName ? { ...en, broker: finalName } : en
        ),
      };
      saveOfficialTax(updatedTax);
    }

    if (state.accountBalances && state.accountBalances[oldName]) {
      const nextBal = { ...state.accountBalances };
      nextBal[finalName] = { ...nextBal[oldName], broker: finalName };
      delete nextBal[oldName];
      saveAccountBalances(nextBal);
    }

    if (Array.isArray(state.selectedBrokers) && state.selectedBrokers.length > 0) {
      state.selectedBrokers = Array.from(
        new Set(state.selectedBrokers.map((b) => (b === oldName ? finalName : b)))
      );
      saveSelectedBrokers();
    }

    if (TRApp.taxBackpack && TRApp.taxBackpack.renameBrokerInReconciliation) {
      TRApp.taxBackpack.renameBrokerInReconciliation(oldName, finalName);
    }

    syncSelectedBrokersWithData();
    renderAll();
    showToast(t("toastBankRenamed", { name: finalName }));
    return true;
  }

  function renderBankFilterBar() {
    const strip = $("bankFilterStrip");
    const chipsEl = $("bankFilterChips");
    const multiWrap = $("bankMultiToggleWrap");
    const multiChk = $("chkBankMultiSelect");
    const healthBtn = $("btnOpenCompleteness");
    if (!strip || !chipsEl) return;
    const brokers = getAllBrokers();
    if (brokers.length === 0) {
      strip.classList.add("hidden");
      return;
    }
    strip.classList.remove("hidden");
    const t = TRApp.i18n.t;
    const isAll = state.selectedBrokers.length === 0;
    const totalCount = brokers.reduce((s, b) => s + b.count, 0);
    const multiOn = state.bankMultiSelect && brokers.length > 1;

    if (multiWrap && multiChk) {
      multiWrap.classList.toggle("hidden", brokers.length <= 1);
      multiWrap.classList.toggle("active", multiOn);
      multiChk.checked = multiOn;
    }

    const allChip =
      brokers.length > 1
        ? `<button type="button" class="bank-chip ${isAll ? "active" : ""} js-bank-chip" data-broker="__ALL__" aria-pressed="${isAll ? "true" : "false"}">
            <span>${escapeHtml(t("bankFilterAll"))}</span>
          </button>`
        : "";

    const editSvg = TRApp.icons ? TRApp.icons.svg("edit", 11) : "✎";
    const checkSvg = TRApp.icons ? TRApp.icons.svg("check", 13) : "✓";

    const bankChips = brokers
      .map((b) => {
        if (state.renamingBank === b.name) {
          return `<span class="bank-rename-wrap" data-rename-old="${escapeHtml(b.name)}">
            <span class="bank-chip-dot" style="background:${brokerColor(b.name)}"></span>
            <input type="text" class="bank-rename-input js-bank-rename-input" value="${escapeHtml(b.name)}" placeholder="${escapeHtml(t("bankRenamePlaceholder"))}" aria-label="${escapeHtml(t("bankRenameTitle"))}" maxlength="40" />
            <button type="button" class="bank-rename-btn bank-rename-btn-save js-bank-rename-save" title="${escapeHtml(t("bankRenameSave"))}" aria-label="${escapeHtml(t("bankRenameSave"))}">${checkSvg}</button>
            <button type="button" class="bank-rename-btn bank-rename-btn-cancel js-bank-rename-cancel" title="${escapeHtml(t("bankRenameCancel"))}" aria-label="${escapeHtml(t("bankRenameCancel"))}">&times;</button>
          </span>`;
        }
        const selected = !isAll && state.selectedBrokers.includes(b.name);
        const onlyBank = brokers.length === 1;
        const checkedInMulti = multiOn && (isAll || selected);
        const activeCls = selected || onlyBank || checkedInMulti ? "active" : "";
        const isPlaceholder = /^(banca|bank)\s+\d+$/i.test(String(b.name || "").trim());
        const prefix = multiOn
          ? `<span class="bank-chip-check" aria-hidden="true">${checkedInMulti ? "✓" : ""}</span>`
          : `<span class="bank-chip-dot"></span>`;
        return `<span class="bank-chip-group">
          <button type="button" class="bank-chip bank-chip-bank ${activeCls} ${isPlaceholder ? "is-placeholder" : ""} js-bank-chip" data-broker="${escapeHtml(b.name)}" style="--bank-color:${brokerColor(b.name)}" aria-pressed="${selected || onlyBank ? "true" : "false"}">
            ${prefix}
            <span>${escapeHtml(b.name)}</span>
            <span class="bank-chip-edit js-bank-edit-btn" role="button" tabindex="0" data-edit-broker="${escapeHtml(b.name)}" title="${escapeHtml(t("bankRenameTitle"))}" aria-label="${escapeHtml(t("bankRenameTitle"))}: ${escapeHtml(b.name)}">${editSvg}</span>
          </button>
        </span>`;
      })
      .join("");

    chipsEl.innerHTML = allChip + bankChips;

    if (state.renamingBank) {
      const inp = chipsEl.querySelector(".js-bank-rename-input");
      if (inp) {
        inp.focus();
        inp.select();
      }
    }

    if (healthBtn) {
      const report = analyzeDataCompleteness();
      const warnCount = report.issues.filter((x) => x.severity === "warn").length;
      healthBtn.classList.remove("hidden", "bank-health-warn", "bank-health-ok");
      if (warnCount > 0) {
        healthBtn.classList.add("bank-health-warn");
        const ic = TRApp.icons ? TRApp.icons.svg("alertTriangle", 14) : "";
        healthBtn.innerHTML = `${ic}<span>${escapeHtml(t("bankHealthWarn", { n: warnCount }))}</span>`;
        healthBtn.title = `${report.scopeLabel}: ${t("bankHealthWarn", { n: warnCount })}`;
      } else {
        healthBtn.classList.add("bank-health-ok");
        const ic = TRApp.icons ? TRApp.icons.svg("shieldCheck", 14) : "";
        healthBtn.innerHTML = `${ic}<span>${escapeHtml(t("bankHealthOk"))}</span>`;
        healthBtn.title = `${report.scopeLabel}: ${t("bankHealthOk")}`;
      }
    }
  }

  function runWithBankSwitchLoader(clickedChip, workFn) {
    const totalRecords =
      state.movements.length + ((state.officialPnl && state.officialPnl.trades && state.officialPnl.trades.length) || 0);
    if (totalRecords < 120) {
      workFn();
      return;
    }
    const bar = $("workspaceLoadingBar");
    const ws = $("appWorkspace");
    if (bar) bar.classList.remove("hidden");
    if (ws) ws.classList.add("is-switching");
    if (clickedChip) {
      clickedChip.setAttribute("aria-busy", "true");
      if (!clickedChip.querySelector(".bank-chip-spinner")) {
        const sp = document.createElement("span");
        sp.className = "bank-chip-spinner";
        sp.setAttribute("aria-hidden", "true");
        clickedChip.appendChild(sp);
      }
    }
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          workFn();
        } finally {
          if (bar) bar.classList.add("hidden");
          if (ws) ws.classList.remove("is-switching");
        }
      }, 16);
    });
  }

  function analyzeDataCompleteness(explicitBrokers) {
    const lang = TRApp.i18n.getLang();
    const allBrokers = getAllBrokers();
    const activeSelection = Array.isArray(explicitBrokers)
      ? explicitBrokers
      : state.selectedBrokers && state.selectedBrokers.length > 0
      ? state.selectedBrokers
      : [];
    const scopedBrokers =
      activeSelection.length > 0
        ? allBrokers.filter((b) => activeSelection.includes(b.name))
        : allBrokers;
    const scopeLabel =
      activeSelection.length > 0
        ? activeSelection.join(", ")
        : lang === "en"
        ? "All banks"
        : "Tutte le banche";

    const issues = [];
    const defBroker = (TRApp.parser && TRApp.parser.DEFAULT_BROKER) || "Trade Republic";
    const allPeriods = (state.officialPnl && state.officialPnl.periods) || [];
    const scopedPeriods =
      activeSelection.length > 0
        ? allPeriods.filter((p) => activeSelection.includes(p.broker))
        : allPeriods;
    const allTaxPeriods = (state.officialTax && state.officialTax.periods) || [];
    const scopedTaxPeriods =
      activeSelection.length > 0
        ? allTaxPeriods.filter((p) => activeSelection.includes(p.broker || "Fineco"))
        : allTaxPeriods;

    scopedBrokers.forEach((b) => {
      const bMoves = state.movements.filter((m) => ((m && m.broker) || defBroker) === b.name);
      const bPeriods = allPeriods.filter((p) => p.broker === b.name);
      const bPnlTrades = ((state.officialPnl && state.officialPnl.trades) || []).filter(
        (t) => (t.broker || "Fineco") === b.name
      );
      const bTaxEntries = ((state.officialTax && state.officialTax.entries) || []).filter(
        (e) => (e.broker || "Fineco") === b.name
      );
      const bPnlScope = { periods: bPeriods, trades: bPnlTrades };
      const bTaxScope = { periods: allTaxPeriods.filter((p) => (p.broker || "Fineco") === b.name), entries: bTaxEntries };
      const isFineco = b.name.toLowerCase().includes("fineco");
      const isTR = b.name.toLowerCase().includes("trade republic");

      const tradingMoves = bMoves.filter((m) => m.category === "TRADING");
      const hasTaxes = bMoves.some((m) => Math.abs(Number(m.tax) || 0) > 0.005) || bTaxEntries.length > 0;
      const hasFees = bMoves.some((m) => Math.abs(Number(m.commission) || 0) > 0.005);
      const hasCashFlows =
        bMoves.some(
          (m) =>
            m.type === "TRANSFER_INBOUND" ||
            m.type === "TRANSFER_OUTBOUND" ||
            m.type === "STAMP_DUTY_DOSSIER" ||
            m.type === "STAMP_DUTY_CASH" ||
            m.type === "TOBIN_TAX" ||
            m.type === "ACCOUNT_FEE"
        ) || Boolean(state.accountBalances && state.accountBalances[b.name]);

      if (bMoves.length > 0) {
        const bAna = TRApp.engine.computeAnalytics(bMoves, {
          startDate: "2000-01-01",
          endDate: "2099-12-31",
          method: state.method,
          officialPnl: bPnlScope,
          officialTax: bTaxScope,
        });

        const unmatched = bAna.unmatchedSells || [];
        if (unmatched.length > 0) {
          const years = Array.from(new Set(unmatched.map((u) => u.date.slice(0, 4)))).sort().join(", ");
          issues.push({
            severity: "warn",
            critical: true,
            broker: b.name,
            title:
              lang === "en"
                ? `${b.name}: ${unmatched.length} unmatched sales without Profit & Loss (${years})`
                : `${b.name}: ${unmatched.length} vendite non abbinate senza Profit & Loss (${years})`,
            body:
              lang === "en"
                ? `Detected sales whose purchase occurred before the imported history or underwent a reverse split / ISIN change. Without importing the official Profit & Loss Excel for ${years}, Net Profit, Charts, Closed Trades, and Tax Drawer calculations will be incomplete.`
                : `Rilevate vendite di titoli acquistati prima dello storico importato oppure interessati da reverse split / cambio ISIN. Senza importare l'Excel Profit & Loss ufficiale per ${years}, Guadagno Netto, Grafici, Operazioni Chiuse e Cassetto Fiscale risultano incompleti.`,
            exportGuide: isFineco
              ? lang === "en"
                ? "Fineco Web → Portfolio → Reporting → Profit & Loss → select year/range → Export Excel (.xls)"
                : "Fineco Web → Portafoglio → Reportistica → Profit & Loss → seleziona anno/periodo → Esporta Excel (.xls)"
              : lang === "en"
              ? `Export the full historical transaction log from ${b.name} including earlier purchase years (.csv / .xlsx).`
              : `Esporta lo storico completo dei movimenti da ${b.name} includendo gli anni di acquisto originali (.csv / .xlsx).`,
            action: "import",
          });
        } else if (isFineco) {
          const tradeYears = Array.from(new Set(tradingMoves.map((m) => m.date.slice(0, 4)))).sort();
          const uncoveredYears = tradeYears.filter(
            (yr) => !bPeriods.some((p) => p.from <= `${yr}-12-31` && p.to >= `${yr}-01-01`)
          );
          if (uncoveredYears.length > 0) {
            issues.push({
              severity: "warn",
              critical: true,
              broker: b.name,
              title:
                lang === "en"
                  ? `Fineco: missing official Profit & Loss Excel (${uncoveredYears.join(", ")})`
                  : `Fineco: manca l'Excel Profit & Loss ufficiale (${uncoveredYears.join(", ")})`,
              body:
                lang === "en"
                  ? `Fineco's "Movimenti Dossier Titoli" export omits short-selling markers and reverse-split ISIN changes. Import Profit & Loss for ${uncoveredYears.join(", ")} to reconcile P&L to the cent.`
                  : `L'export "Movimenti Dossier Titoli" di Fineco non include marcatori short/marginazione né cambi ISIN da reverse split. Importa Profit & Loss per ${uncoveredYears.join(", ")} per far quadrare il P&L al centesimo.`,
              exportGuide:
                lang === "en"
                  ? "Fineco Web → Portfolio → Reporting → Profit & Loss → select each missing year → Export Excel (.xls)"
                  : "Fineco Web → Portafoglio → Reportistica → Profit & Loss → seleziona ciascun anno mancante → Esporta Excel (.xls)",
              action: "import",
            });
          }
        }
      } else if (bPnlTrades.length > 0) {
        issues.push({
          severity: "warn",
          critical: false,
          broker: b.name,
          title:
            lang === "en"
              ? `${b.name}: Official P&L loaded without Securities Movements`
              : `${b.name}: P&L ufficiale caricato senza Movimenti Dossier Titoli`,
          body:
            lang === "en"
              ? `Realized P&L is authoritative, but Open Portfolio, Sector Allocation, and Dividends require the Securities Movements export.`
              : `Il Guadagno Realizzato è ufficiale, ma per calcolare Portafoglio Aperto, Allocazione Settoriale e Dividendi serve anche l'export dei movimenti titoli.`,
          exportGuide: isFineco
            ? lang === "en"
              ? "Fineco Web → Portfolio → Movements → Securities Account (Movimenti Dossier Titoli) → Export Excel (.xlsx)"
              : "Fineco Web → Portafoglio → Movimenti Dossier Titoli → seleziona periodo → Esporta Excel (.xlsx)"
            : "",
          action: "import",
        });
      }

      // Fineco-specific missing data: Taxes (Zainetto Fiscale), Official EUR Commissions, and Optional Account Movements
      if (isFineco && (tradingMoves.length > 0 || bPnlTrades.length > 0)) {
        if (!hasTaxes) {
          issues.push({
            severity: "warn",
            critical: false,
            broker: b.name,
            title:
              lang === "en"
                ? "Fineco: Capital Gain taxes (26%) & Tax Drawer (Zainetto) missing"
                : "Fineco: mancano le imposte Capital Gain (26%) e lo Zainetto Fiscale",
            body:
              lang === "en"
                ? `Neither "Lista_Titoli" nor "Profit & Loss" includes 26% capital gain taxes or carryforward losses. Trading Taxes currently show 0,00 € and Tax Drawer offset estimates are incomplete.`
                : `Né "Lista_Titoli" né "Profit & Loss" contengono le imposte sul capital gain (26%) o le minusvalenze residue: per questo le Tasse Trading appaiono a 0,00 € e lo Zainetto Fiscale non è completo.`,
            exportGuide:
              lang === "en"
                ? "Fineco Web → Portfolio → Reporting → Zainetto Fiscale → Export Excel (or enter prior losses manually in the Tax Drawer tab)"
                : "Fineco Web → Portafoglio → Reportistica → Zainetto Fiscale → Esporta Excel (oppure inserisci le minusvalenze residue nel tab Cassetto Fiscale)",
            action: "tax",
          });
        }

        if (!hasFees) {
          issues.push({
            severity: "warn",
            critical: false,
            broker: b.name,
            title:
              lang === "en"
                ? "Fineco: Commissions column missing (Commissioni amministrato)"
                : "Fineco: manca la colonna Commissioni (Commissioni amministrato)",
            body:
              lang === "en"
                ? `Imported Fineco Dossier rows do not include the "Commissioni amministrato" column, so trading fees cannot be separated in Waterfall, Monthly, and Trade Coach charts.`
                : `I movimenti Dossier Fineco importati non contengono la colonna "Commissioni amministrato": le commissioni non risultano quindi separate in Waterfall, Andamento Mensile e Trade Coach.`,
            exportGuide:
              lang === "en"
                ? "Fineco Web → Portfolio → Reporting → Securities Movements (with Commissioni amministrato) → Export Excel (.xlsx)"
                : "Fineco Web → Portafoglio → Reportistica → Movimenti Dossier Titoli (con colonna Commissioni amministrato) → Esporta Excel (.xlsx)",
            action: "import",
          });
        }

        if (!hasCashFlows) {
          issues.push({
            severity: "optional",
            critical: false,
            broker: b.name,
            title:
              lang === "en"
                ? "Fineco: Bank Account Movements (Tobin Tax, dividend withholding, stamp duty & cash)"
                : "Fineco: Movimenti Conto Corrente (Tobin Tax, ritenute dividendi, bollo e liquidità)",
            body:
              lang === "en"
                ? `Optional export that adds Tobin Tax, dividend withholding taxes, securities stamp duty (imposta di bollo), and enables Estimated Cash balance for Fineco.`
                : `Export opzionale che permette di tracciare Tobin Tax, ritenute sui dividendi, imposta di bollo deposito titoli e abilitare la Liquidità Stimata anche per Fineco.`,
            exportGuide:
              lang === "en"
                ? "Fineco Web → Account & Cards → Movements → select date range (or filter tax descriptions) → Export Excel"
                : "Fineco Web → Conto e Carte → Movimenti → seleziona periodo (o filtra le causali fiscali) → Esporta Excel",
            action: "import",
          });
        }
      } else if (!isTR && tradingMoves.length > 0) {
        if (!hasFees || !hasTaxes) {
          const missingCols = [
            !hasFees ? (lang === "en" ? "commissions" : "commissioni") : "",
            !hasTaxes ? (lang === "en" ? "taxes" : "imposte") : "",
          ]
            .filter(Boolean)
            .join(lang === "en" ? " and " : " e ");
          issues.push({
            severity: "optional",
            critical: false,
            broker: b.name,
            title:
              lang === "en"
                ? `${b.name}: no ${missingCols} columns detected`
                : `${b.name}: nessuna colonna ${missingCols} rilevata`,
            body:
              lang === "en"
                ? `Imported rows for ${b.name} do not include ${missingCols}. Net P&L and cost diagnostics will reflect gross amounts only.`
                : `I movimenti importati per ${b.name} non contengono ${missingCols}: i calcoli di guadagno netto e costi riflettono solo i valori disponibili.`,
            exportGuide:
              lang === "en"
                ? `Export the full transaction CSV/Excel from ${b.name} including fee and tax columns, or map them in the Import column mapper.`
                : `Esporta il file CSV/Excel completo da ${b.name} includendo le colonne commissioni/tasse, oppure mappale nella finestra Importa.`,
            action: "import",
          });
        }
      }
    });

    // Optional Zainetto prior losses hint (only when no manual prior losses AND no official Zainetto Fiscale loaded)
    const priorLosses = TRApp.taxBackpack ? TRApp.taxBackpack.loadPriorLosses() : [];
    if (priorLosses.length === 0 && scopedTaxPeriods.length === 0 && scopedBrokers.length > 0) {
      issues.push({
        severity: "optional",
        critical: false,
        broker: "",
        title:
          lang === "en"
            ? "Tax Drawer (Zainetto Fiscale): no prior carryforward losses entered"
            : "Cassetto Fiscale (Zainetto): nessuna minusvalenza pregressa inserita",
        body:
          lang === "en"
            ? "Optional: if you have certified capital losses from earlier years (within the 4-year Italian window), add them in the Tax Drawer so offsettable gains are accurate."
            : "Opzionale: se hai minusvalenze certificate da anni precedenti (entro i 4 anni fiscali), inseriscile nel Cassetto Fiscale per stimare correttamente le plusvalenze compensabili.",
        exportGuide:
          lang === "en"
            ? "Open the Tax Drawer tab → Prior Losses (Zainetto Manuale) → enter amount and expiry year."
            : "Apri il tab Cassetto Fiscale → Minusvalenze Pregresse (Zainetto Manuale) → inserisci importo e scadenza.",
        action: "tax",
      });
    }

    return { issues, periods: scopedPeriods, taxPeriods: scopedTaxPeriods, scopeLabel, scopedBrokers };
  }

  function renderCompletenessModal() {
    const body = $("completenessBody");
    if (!body) return;
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const lang = i18n.getLang();
    const { issues, periods, taxPeriods, scopeLabel } = analyzeDataCompleteness();
    const warnIssues = issues.filter((x) => x.severity === "warn");
    const optIssues = issues.filter((x) => x.severity !== "warn");

    const blocks = [];
    const svgIcon = (name, size = 18) => (TRApp.icons ? TRApp.icons.svg(name, size) : "");

    // Scope Pill at top of modal
    blocks.push(
      `<div class="comp-scope-pill">${svgIcon("layers", 14)}<span>${escapeHtml(lang === "en" ? "Scope:" : "Banca analizzata:")} <strong>${escapeHtml(scopeLabel)}</strong></span></div>`
    );

    if (warnIssues.length === 0) {
      blocks.push(`
        <div class="comp-card comp-card-ok">
          <div class="icon-badge tone-emerald comp-card-badge" aria-hidden="true">${svgIcon("shieldCheck", 18)}</div>
          <div>
            <div class="comp-card-title">${escapeHtml(lang === "en" ? `${scopeLabel}: all required data is complete` : `${scopeLabel}: tutti i dati principali sono completi`)}</div>
            <div class="comp-card-body">${escapeHtml(lang === "en" ? "Movements, fees, taxes, and realized P&L are consistent for the selected bank scope." : "Movimenti, commissioni, imposte e P&L realizzato risultano completi e coerenti per la banca selezionata.")}</div>
          </div>
        </div>`);
    }

    const renderIssueCard = (it, isOptional) => {
      const cls = isOptional ? "comp-card-info" : "comp-card-warn";
      const badgeTone = isOptional ? "tone-blue" : "tone-amber";
      const iconName = isOptional ? "info" : "alertTriangle";
      const optBadge = isOptional ? `<span class="comp-opt-tag">${escapeHtml(t("compOptionalBadge"))}</span>` : "";
      const guideHtml = it.exportGuide
        ? `<div class="comp-export-guide">${svgIcon("download", 14)}<div><strong>${escapeHtml(t("compExportGuideLabel"))}</strong><span>${escapeHtml(it.exportGuide)}</span></div></div>`
        : "";
      const actionBtn =
        it.action === "tax"
          ? `<div class="comp-card-actions"><button type="button" class="btn btn-secondary btn-sm js-comp-goto-tax">${escapeHtml(t("compOpenTax"))}</button></div>`
          : "";
      return `
        <div class="comp-card ${cls}">
          <div class="icon-badge ${badgeTone} comp-card-badge" aria-hidden="true">${svgIcon(iconName, 18)}</div>
          <div>
            <div class="comp-title-row">
              <div class="comp-card-title">${escapeHtml(it.title)}</div>
              ${optBadge}
            </div>
            <div class="comp-card-body">${escapeHtml(it.body)}</div>
            ${guideHtml}
            ${actionBtn}
          </div>
        </div>`;
    };

    if (warnIssues.length > 0) {
      blocks.push(`<div class="comp-section-label">${escapeHtml(t("compMissingSection"))} (${warnIssues.length})</div>`);
      warnIssues.forEach((it) => blocks.push(renderIssueCard(it, false)));
    }

    if (optIssues.length > 0) {
      blocks.push(`<div class="comp-section-label">${escapeHtml(t("compOptionalSection"))} (${optIssues.length})</div>`);
      optIssues.forEach((it) => blocks.push(renderIssueCard(it, true)));
    }

    if (periods.length > 0) {
      const allPeriods = (state.officialPnl && state.officialPnl.periods) || [];
      const pillsHtml = periods
        .map((p) => {
          const realIdx = allPeriods.indexOf(p);
          return `<span class="comp-pnl-pill">
            <span class="comp-pnl-pill-icon" aria-hidden="true">${svgIcon("fileCheck", 13)}</span>
            <span>${escapeHtml(p.broker)} ${escapeHtml(p.from.slice(0, 4))} (${i18n.formatCurrency(p.totalPlEur, true)} · ${p.tradeCount} trade)</span>
            <button type="button" class="comp-pnl-del js-del-pnl-period" data-pnl-idx="${realIdx}" title="Rimuovi">&times;</button>
          </span>`;
        })
        .join("");
      blocks.push(`
        <div class="comp-card comp-card-ok">
          <div class="icon-badge tone-emerald comp-card-badge" aria-hidden="true">${svgIcon("fileSpreadsheet", 18)}</div>
          <div>
            <div class="comp-card-title">${escapeHtml(lang === "en" ? "Imported Official Profit & Loss Reports" : "Report Profit & Loss Ufficiali Caricati")}</div>
            <div class="comp-pnl-pills">${pillsHtml}</div>
          </div>
        </div>`);
    }

    if (taxPeriods && taxPeriods.length > 0) {
      const allTaxPeriods = (state.officialTax && state.officialTax.periods) || [];
      const taxPillsHtml = taxPeriods
        .map((p) => {
          const realIdx = allTaxPeriods.indexOf(p);
          const spanLabel = p.from && p.to ? `${p.from.slice(0, 4)}–${p.to.slice(0, 4)}` : "";
          return `<span class="comp-pnl-pill">
            <span class="comp-pnl-pill-icon" aria-hidden="true">${svgIcon("scale", 13)}</span>
            <span>${escapeHtml(p.broker || "Fineco")} ${escapeHtml(spanLabel)} (Imposte ${i18n.formatCurrency(p.totalTaxEur || 0)} · Minus residue ${i18n.formatCurrency(p.latestMinusResidue || 0)})</span>
            <button type="button" class="comp-pnl-del js-del-tax-period" data-tax-idx="${realIdx}" title="Rimuovi">&times;</button>
          </span>`;
        })
        .join("");
      blocks.push(`
        <div class="comp-card comp-card-ok">
          <div class="icon-badge tone-emerald comp-card-badge" aria-hidden="true">${svgIcon("scale", 18)}</div>
          <div>
            <div class="comp-card-title">${escapeHtml(lang === "en" ? "Imported Official Tax Drawer (Zainetto Fiscale)" : "Zainetto Fiscale Ufficiale Caricato")}</div>
            <div class="comp-pnl-pills">${taxPillsHtml}</div>
          </div>
        </div>`);
    }

    body.innerHTML = blocks.join("");
  }

  function openCompletenessModal() {
    renderCompletenessModal();
    $("completenessModal").classList.add("open");
    $("completenessModal").setAttribute("aria-hidden", "false");
  }

  function closeCompletenessModal() {
    $("completenessModal").classList.remove("open");
    $("completenessModal").setAttribute("aria-hidden", "true");
  }

  function saveMovements(movements, isCustom) {
    state.movements = movements;
    state.isCustomData = isCustom;
    try {
      localStorage.setItem(STORAGE_KEYS.movements, JSON.stringify(movements));
      localStorage.setItem(STORAGE_KEYS.isCustom, isCustom ? "1" : "0");
    } catch {
      // Data remains active in memory even if browser localStorage quota is exceeded
    }
  }

  function savePrices() {
    localStorage.setItem(STORAGE_KEYS.prices, JSON.stringify(state.customPrices));
  }

  function setAutoDateRangeFromData(sourceMovements) {
    const src = Array.isArray(sourceMovements) && sourceMovements.length ? sourceMovements : getFilteredMovements();
    const pnl = getFilteredOfficialPnl();
    const dates = getAllDatesForScope(src, pnl);
    const fallbackDates = dates.length ? dates : getAllDatesForScope(state.movements, state.officialPnl);
    if (!fallbackDates.length) return;
    const currentYear = String(new Date().getFullYear());
    const years = Array.from(new Set(fallbackDates.map((d) => d.slice(0, 4)))).sort();
    const targetYear = years.includes(currentYear) ? currentYear : years[years.length - 1];
    state.startDate = `${targetYear}-01-01`;
    state.endDate = `${targetYear}-12-31`;
    state.selectedMonths = [];
  }

  /* Date Formatting, Manual Parsing, Custom Date Picker & Month Multi-Select */
  const SHORT_MONTHS_IT = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
  const SHORT_MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const FULL_MONTHS_IT = [
    "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
    "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
  ];
  const FULL_MONTHS_EN = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const WEEKDAYS_IT = ["Lu", "Ma", "Me", "Gi", "Ve", "Sa", "Do"];
  const WEEKDAYS_EN = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

  function formatDateForInput(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
    const lang = TRApp.i18n ? TRApp.i18n.getLang() : "it";
    if (lang === "en") return iso;
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function isValidYmd(y, m, d) {
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
    if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function parseFlexibleDateInput(raw) {
    const s = String(raw || "").trim();
    if (!s) return null;
    let y, m, d;
    // ISO: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
    let match = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
    if (match) {
      y = Number(match[1]);
      m = Number(match[2]);
      d = Number(match[3]);
    } else {
      // European: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
      match = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
      if (match) {
        d = Number(match[1]);
        m = Number(match[2]);
        y = Number(match[3]);
      } else if (/^\d{8}$/.test(s)) {
        const first4 = Number(s.slice(0, 4));
        if (first4 >= 1990 && first4 <= 2100) {
          y = first4;
          m = Number(s.slice(4, 6));
          d = Number(s.slice(6, 8));
        } else {
          d = Number(s.slice(0, 2));
          m = Number(s.slice(2, 4));
          y = Number(s.slice(4, 8));
        }
      } else {
        return null;
      }
    }
    if (!isValidYmd(y, m, d)) return null;
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  function applyManualDateInput(which) {
    const input = $(which === "start" ? "inputStartDate" : "inputEndDate");
    if (!input) return;
    const wrap = input.closest(".date-input-wrap");
    const parsed = parseFlexibleDateInput(input.value);
    if (!parsed) {
      if (wrap) {
        wrap.classList.add("is-invalid");
        setTimeout(() => wrap.classList.remove("is-invalid"), 1500);
      }
      input.value = formatDateForInput(which === "start" ? state.startDate : state.endDate);
      showToast(TRApp.i18n.t("dpInvalidDate"));
      return;
    }
    if (wrap) wrap.classList.remove("is-invalid");
    if (which === "start") {
      state.startDate = parsed;
      if (state.endDate && state.startDate > state.endDate) state.endDate = parsed;
    } else {
      state.endDate = parsed;
      if (state.startDate && state.endDate < state.startDate) state.startDate = parsed;
    }
    state.selectedMonths = [];
    renderAll();
  }

  function closeDatePicker() {
    const pop = $("datePickerPopover");
    if (pop) pop.classList.remove("open");
    state.dpOpenFor = null;
    document.querySelectorAll(".date-picker-btn").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }

  function closeMonthPopover() {
    const pop = $("monthFilterPopover");
    const btn = $("btnMonthFilter");
    if (pop) pop.classList.remove("open");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function closeYearPopover() {
    const pop = $("yearFilterPopover");
    const btn = $("btnYearFilter");
    if (pop) pop.classList.remove("open");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function isHistoricalPeriodRange(endDate) {
    const currentYear = String(new Date().getFullYear());
    return Boolean(endDate && endDate < `${currentYear}-01-01`);
  }

  function renderDatePicker() {
    const pop = $("datePickerPopover");
    if (!pop || !state.dpOpenFor) return;
    const lang = TRApp.i18n.getLang();
    const t = TRApp.i18n.t;
    const monthsFull = lang === "en" ? FULL_MONTHS_EN : FULL_MONTHS_IT;
    const weekdays = lang === "en" ? WEEKDAYS_EN : WEEKDAYS_IT;

    const y = state.dpViewYear;
    const m = state.dpViewMonth; // 0..11
    const activeIso = state.dpOpenFor === "start" ? state.startDate : state.endDate;
    const todayIso = new Date().toISOString().slice(0, 10);

    const allDates = getAllDatesForScope(state.movements, state.officialPnl);
    const curYear = new Date().getFullYear();
    const minYear = Math.min(curYear - 5, allDates.length ? Number(allDates[0].slice(0, 4)) - 1 : curYear - 5);
    const maxYear = Math.max(curYear + 2, allDates.length ? Number(allDates[allDates.length - 1].slice(0, 4)) + 1 : curYear + 2);
    const yearOpts = [];
    for (let yr = maxYear; yr >= minYear; yr--) {
      yearOpts.push(`<option value="${yr}"${yr === y ? " selected" : ""}>${yr}</option>`);
    }
    const monthOpts = monthsFull
      .map((label, idx) => `<option value="${idx}"${idx === m ? " selected" : ""}>${escapeHtml(label)}</option>`)
      .join("");

    // Monday-first grid (0 = Mon .. 6 = Sun)
    const firstDow = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const prevMonthDays = new Date(Date.UTC(y, m, 0)).getUTCDate();

    const cells = [];
    for (let i = 0; i < 42; i++) {
      let cy = y;
      let cm = m;
      let cd;
      let outside = false;
      if (i < firstDow) {
        outside = true;
        cd = prevMonthDays - firstDow + i + 1;
        cm = m - 1;
        if (cm < 0) {
          cm = 11;
          cy--;
        }
      } else if (i >= firstDow + daysInMonth) {
        outside = true;
        cd = i - (firstDow + daysInMonth) + 1;
        cm = m + 1;
        if (cm > 11) {
          cm = 0;
          cy++;
        }
      } else {
        cd = i - firstDow + 1;
      }
      const iso = `${String(cy).padStart(4, "0")}-${String(cm + 1).padStart(2, "0")}-${String(cd).padStart(2, "0")}`;
      const cls = ["dp-day"];
      if (outside) cls.push("is-outside");
      if (iso === todayIso) cls.push("is-today");
      if (state.startDate && state.endDate && iso >= state.startDate && iso <= state.endDate) cls.push("is-in-range");
      if (iso === activeIso) cls.push("is-selected");
      cells.push(`<button type="button" class="${cls.join(" ")}" data-dp-date="${iso}">${cd}</button>`);
    }

    pop.innerHTML = `
      <div class="dp-head">
        <button type="button" class="dp-nav-btn" data-dp-nav="-1" aria-label="Previous month">&lsaquo;</button>
        <div class="dp-selectors">
          <select class="dp-select" id="dpMonthSelect" aria-label="Month">${monthOpts}</select>
          <select class="dp-select" id="dpYearSelect" aria-label="Year">${yearOpts.join("")}</select>
        </div>
        <button type="button" class="dp-nav-btn" data-dp-nav="1" aria-label="Next month">&rsaquo;</button>
      </div>
      <div class="dp-weekdays">${weekdays.map((w) => `<div class="dp-weekday">${w}</div>`).join("")}</div>
      <div class="dp-days">${cells.join("")}</div>
      <div class="dp-foot">
        <button type="button" class="dp-foot-btn" data-dp-today="1">${escapeHtml(t("dpToday"))}</button>
        <button type="button" class="dp-foot-btn dp-foot-btn-muted" data-dp-close="1">${escapeHtml(t("dpClose"))}</button>
      </div>`;
  }

  function openDatePicker(which) {
    const pop = $("datePickerPopover");
    const container = document.querySelector(".date-controls");
    const trigger = document.querySelector(`.date-picker-btn[data-datepicker-for="${which}"]`);
    if (!pop || !container || !trigger) return;

    if (state.dpOpenFor === which && pop.classList.contains("open")) {
      closeDatePicker();
      return;
    }

    closeMonthPopover();
    closeYearPopover();
    state.dpOpenFor = which;
    const baseIso = (which === "start" ? state.startDate : state.endDate) || new Date().toISOString().slice(0, 10);
    const parts = baseIso.split("-").map(Number);
    state.dpViewYear = parts[0] || new Date().getFullYear();
    state.dpViewMonth = (parts[1] || 1) - 1;

    renderDatePicker();
    pop.classList.add("open");

    // Position horizontally under the target input wrap, clamped inside .date-controls
    const wrap = trigger.closest(".date-input-wrap");
    const cRect = container.getBoundingClientRect();
    const wRect = wrap ? wrap.getBoundingClientRect() : trigger.getBoundingClientRect();
    let leftPx = wRect.left - cRect.left;
    const maxLeft = Math.max(0, cRect.width - 268);
    if (leftPx > maxLeft) leftPx = maxLeft;
    if (leftPx < 0) leftPx = 0;
    pop.style.left = `${Math.round(leftPx)}px`;

    document.querySelectorAll(".date-picker-btn").forEach((b) => {
      b.setAttribute("aria-expanded", b.getAttribute("data-datepicker-for") === which ? "true" : "false");
    });
  }

  function renderMonthFilterUI(sourceMovements, sourceOfficialPnl) {
    const btn = $("btnMonthFilter");
    const labelEl = $("monthFilterLabel");
    const gridEl = $("monthGrid");
    if (!btn || !labelEl || !gridEl) return;

    const lang = TRApp.i18n.getLang();
    const t = TRApp.i18n.t;
    const shortMonths = lang === "en" ? SHORT_MONTHS_EN : SHORT_MONTHS_IT;
    const sel = Array.isArray(state.selectedMonths) ? state.selectedMonths : [];
    const selSet = new Set(sel);

    // Update trigger button label
    if (sel.length === 0 || sel.length === 12) {
      labelEl.textContent = t("monthFilterLabelAll");
      btn.classList.remove("has-selection");
    } else if (sel.length <= 3) {
      const names = sel
        .slice()
        .sort()
        .map((mm) => shortMonths[Number(mm) - 1])
        .join(", ");
      labelEl.textContent = t("monthFilterLabelSome", { list: names });
      btn.classList.add("has-selection");
    } else {
      labelEl.textContent = t("monthFilterLabelCount", { n: sel.length });
      btn.classList.add("has-selection");
    }

    // Detect which months have data in the active [startDate, endDate] range
    const datesInRange = getAllDatesForScope(
      sourceMovements || getFilteredMovements(),
      sourceOfficialPnl || getFilteredOfficialPnl()
    ).filter((d) => (!state.startDate || d >= state.startDate) && (!state.endDate || d <= state.endDate));
    const monthsWithData = new Set(datesInRange.map((d) => d.slice(5, 7)));

    gridEl.innerHTML = shortMonths
      .map((name, idx) => {
        const mm = String(idx + 1).padStart(2, "0");
        const isActive = selSet.has(mm);
        const hasData = monthsWithData.has(mm);
        const cls = ["month-cell"];
        if (isActive) cls.push("active");
        if (!hasData && !isActive) cls.push("no-data");
        return `<button type="button" class="${cls.join(" ")}" data-month-val="${mm}" aria-pressed="${isActive ? "true" : "false"}">${escapeHtml(name)}${hasData ? '<span class="month-cell-dot" aria-hidden="true"></span>' : ""}</button>`;
      })
      .join("");

    // Highlight active quarters if all 3 months of that quarter are selected
    const quarters = { Q1: ["01", "02", "03"], Q2: ["04", "05", "06"], Q3: ["07", "08", "09"], Q4: ["10", "11", "12"] };
    document.querySelectorAll(".month-q-btn").forEach((qb) => {
      const q = qb.getAttribute("data-quarter");
      const qm = quarters[q] || [];
      qb.classList.toggle("active", qm.length > 0 && qm.every((mm) => selSet.has(mm)));
    });
  }

  /* Theme & i18n */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    $("btnThemeToggle").innerHTML = TRApp.icons ? TRApp.icons.svg(theme === "dark" ? "sun" : "moon", 16) : theme === "dark" ? "☀️" : "🌙";
  }

  function applyStaticTranslations() {
    const t = TRApp.i18n.t;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      el.textContent = t(key);
    });
    $("appTitle").textContent = t("appTitle");
    $("appSubtitle").textContent = t("appSubtitle");
    document.title = `${t("appTitle")} — ${t("appSubtitle")}`;
    $("dropOverlayText").textContent = t("dropOverlayText");
    $("btnLangToggle").textContent = TRApp.i18n.getLang().toUpperCase();
    updateNavReportsTriggerLabel();
    $("searchIsin").placeholder = t("searchPlaceholder");
    $("searchClosed").placeholder = t("searchPlaceholder");
    $("searchLedger").placeholder = t("searchPlaceholder");
    $("csvPasteInput").placeholder = t("pastePlaceholder");
    if ($("inputStartDate")) $("inputStartDate").placeholder = t("dpPlaceholder");
    if ($("inputEndDate")) $("inputEndDate").placeholder = t("dpPlaceholder");
    renderColorLegend();
    if ($("onboardingModal") && $("onboardingModal").classList.contains("open")) {
      renderOnboardingStep();
    }
  }

  /* Onboarding Tutorial Modal */
  function renderOnboardingStep() {
    const t = TRApp.i18n.t;
    const total = ONBOARDING_STEPS.length;
    const idx = Math.max(0, Math.min(total - 1, state.onboardingStep));
    const step = ONBOARDING_STEPS[idx];

    $("onbStepCounter").textContent = t("onbStepLabel", { cur: idx + 1, tot: total });
    $("onbProgressBar").style.width = `${((idx + 1) / total) * 100}%`;
    $("onbHero").setAttribute("data-theme-step", String(idx));
    $("onbVisual").innerHTML = step.visual();
    $("onbTitle").textContent = t(step.titleKey);
    $("onbBody").textContent = t(step.bodyKey);

    const cards = t(step.cardsKey)
      .split("||")
      .filter(Boolean)
      .map((entry) => {
        const [iconMeta, title, sub] = entry.split("::");
        const [iconName, tone] = (iconMeta || "sparkles|blue").split("|");
        const iconHtml = TRApp.icons ? TRApp.icons.svg(iconName, 19) : "";
        return `<div class="onb-feature-card">
          <div class="icon-badge tone-${escapeHtml(tone || "blue")} onb-card-badge" aria-hidden="true">${iconHtml}</div>
          <div class="onb-feature-text">
            <div class="onb-feature-title">${escapeHtml(title || "")}</div>
            <div class="onb-feature-sub">${escapeHtml(sub || "")}</div>
          </div>
        </div>`;
      })
      .join("");
    $("onbCards").innerHTML = cards;

    $("onbDots").innerHTML = ONBOARDING_STEPS.map(
      (_, i) => `<button type="button" class="onb-dot ${i === idx ? "active" : ""}" data-onb-goto="${i}" aria-label="Step ${i + 1}"></button>`
    ).join("");

    $("btnOnbPrev").style.visibility = idx === 0 ? "hidden" : "visible";
    $("btnOnbNext").textContent = idx === total - 1 ? t("onbFinish") : t("onbNext");
  }

  function openOnboarding(startIndex = 0) {
    state.onboardingStep = startIndex;
    renderOnboardingStep();
    $("onboardingModal").classList.add("open");
    $("onboardingModal").setAttribute("aria-hidden", "false");
  }

  function closeOnboarding(markDone = true) {
    $("onboardingModal").classList.remove("open");
    $("onboardingModal").setAttribute("aria-hidden", "true");
    if (markDone) {
      localStorage.setItem(STORAGE_KEYS.onboardingDone, "1");
    }
  }

  /* Core Render */
  function renderAll() {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const hasData = state.movements.length > 0 || ((state.officialPnl && state.officialPnl.trades.length) || 0) > 0;

    // Toggle Welcome screen vs Active Workspace
    $("welcomeScreen").classList.toggle("hidden", hasData);
    $("appWorkspace").classList.toggle("hidden", !hasData);
    $("subbar").classList.toggle("hidden", !hasData);
    if ($("menuSectionDataWrap")) $("menuSectionDataWrap").classList.toggle("hidden", !hasData);
    $("btnExportCsv").classList.toggle("hidden", !hasData);
    $("btnClearData").classList.toggle("hidden", !hasData);

    if (!hasData) return;

    syncSelectedBrokersWithData();
    renderBankFilterBar();

    const activeMovements = getFilteredMovements();
    const activeOfficialPnl = getFilteredOfficialPnl();
    const activeOfficialTax = getFilteredOfficialTax();
    const activeDates = getAllDatesForScope(activeMovements, activeOfficialPnl);
    if (activeDates.length > 0) {
      if (!state.startDate || !state.endDate || state.endDate < activeDates[0] || state.startDate > activeDates[activeDates.length - 1]) {
        setAutoDateRangeFromData(activeMovements);
      }
    }

    // Sync date inputs, year selector, month multi-select & cost method pills
    $("inputStartDate").value = formatDateForInput(state.startDate);
    $("inputEndDate").value = formatDateForInput(state.endDate);
    renderYearFilterOptions(activeMovements, activeOfficialPnl);
    renderMonthFilterUI(activeMovements, activeOfficialPnl);
    if (state.dpOpenFor) renderDatePicker();

    document.querySelectorAll("[data-method]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-method") === state.method);
    });

    const qt = TRApp.quoteTracker;
    const isHistoricalPeriod = isHistoricalPeriodRange(state.endDate);
    const analytics = TRApp.engine.computeAnalytics(activeMovements, {
      startDate: state.startDate,
      endDate: state.endDate,
      selectedMonths: state.selectedMonths,
      method: state.method,
      customPrices: state.customPrices,
      livePrices: qt ? qt.getLivePricesMap() : {},
      etfPriceHistory: {},
      etfPriceHistoryByIsin: qt ? qt.getHistoryByIsin() : {},
      officialPnl: activeOfficialPnl,
      officialTax: activeOfficialTax,
      accountBalances: state.accountBalances,
    });
    state.lastAnalytics = analytics;

    // Portafoglio Aperto always reflects current live open holdings (even when browsing a past year!)
    const currentOpenAnalytics = isHistoricalPeriod
      ? TRApp.engine.computeAnalytics(activeMovements, {
          startDate: "2000-01-01",
          endDate: "2099-12-31",
          method: state.method,
          customPrices: state.customPrices,
          livePrices: qt ? qt.getLivePricesMap() : {},
          etfPriceHistory: {},
          etfPriceHistoryByIsin: qt ? qt.getHistoryByIsin() : {},
          officialPnl: activeOfficialPnl,
          officialTax: activeOfficialTax,
          accountBalances: state.accountBalances,
        })
      : analytics;

    const portBtn = $("btnPortfolioRefreshQuotes");
    if (portBtn && qt) {
      const busy = qt.isLoading();
      portBtn.disabled = busy;
      const ic = portBtn.querySelector(".js-refresh-icon");
      if (ic) ic.classList.toggle("is-spinning", busy);
      const sp = portBtn.querySelector("span");
      if (sp) sp.textContent = busy ? t("quoteRefreshing") : t("quoteRefreshBtn");
    }

    renderUnmatchedBanner($("dashUnmatchedBanner"), analytics);
    renderUnmatchedBanner($("closedUnmatchedBanner"), analytics);
    renderDashboard(analytics, activeMovements, isHistoricalPeriod);
    renderPeriodSummary(analytics);
    renderOpenPortfolio(currentOpenAnalytics, isHistoricalPeriod);
    renderIsinSummary(analytics, activeMovements);
    renderClosedTrades(analytics);
    renderLedger(analytics);
    if (TRApp.extensionsUI && TRApp.extensionsUI.render) {
      TRApp.extensionsUI.render(analytics, {
        ...state,
        movements: activeMovements,
        officialPnl: activeOfficialPnl,
        officialTax: activeOfficialTax,
        brokerScopeKey: getBrokerScopeKey(),
        isHistoricalPeriod,
      });
    }
  }

  function formatQuoteClock(iso) {
    if (!iso) return "";
    const dt = new Date(iso);
    if (!Number.isFinite(dt.getTime())) return "";
    return dt.toLocaleTimeString(TRApp.i18n.getLang() === "en" ? "en-GB" : "it-IT", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function buildQuoteSourceTag(pos) {
    const t = TRApp.i18n.t;
    const qt = TRApp.quoteTracker;
    if (pos.priceSource === "manual") {
      return `<span class="quote-source-tag quote-source-manual">${escapeHtml(t("quoteSourceManual"))}</span>`;
    }
    if (pos.priceSource === "live") {
      const meta = qt ? qt.getQuoteMeta(pos.isin) : null;
      const sym = meta && meta.symbol ? ` · ${meta.symbol}` : "";
      return `<span class="quote-source-tag quote-source-live" title="${escapeHtml(meta && meta.exchange ? meta.exchange : "Live")}">${escapeHtml(t("quoteSourceLive") + sym)}</span>`;
    }
    return `<span class="quote-source-tag quote-source-csv">${escapeHtml(t("quoteSourceCsv"))}</span>`;
  }

  function buildQuoteConfigPanelHtml() {
    const t = TRApp.i18n.t;
    const qt = TRApp.quoteTracker;
    if (!qt || !qt.isSettingsOpen()) return "";
    const curUrl = qt.getWorkerUrl();
    return `
      <div class="quote-config-panel">
        <label style="font-size:0.78rem;font-weight:700;color:var(--text)">${escapeHtml(t("quoteWorkerLabel"))}</label>
        <div class="quote-config-row">
          <input type="url" class="quote-url-input js-quote-worker-url" placeholder="${escapeHtml(t("quoteWorkerPlaceholder"))}" value="${escapeHtml(curUrl)}" />
          <button type="button" class="btn btn-primary btn-sm js-save-quote-worker">${escapeHtml(t("quoteWorkerSave"))}</button>
        </div>
        <div class="quote-config-hint">${escapeHtml(t("quoteWorkerHint"))}</div>
      </div>`;
  }

  async function refreshLiveQuotes(opts = {}) {
    const qt = TRApp.quoteTracker;
    const t = TRApp.i18n.t;
    if (!qt) return;

    if (!qt.isConfigured()) {
      if (!opts.silent) {
        qt.setSettingsOpen(true);
        renderAll();
        showToast(t("quoteToastNoWorker"));
      }
      return;
    }

    const openPositions = (state.lastAnalytics && state.lastAnalytics.openPositions) || [];
    if (openPositions.length === 0) return;

    const allDates = state.movements.map((m) => m.date).filter(Boolean).sort();
    const todayIso = new Date().toISOString().slice(0, 10);
    const maxEnd = state.endDate && state.endDate > todayIso ? state.endDate : todayIso;
    const dateRange = {
      startDate: allDates[0] || state.startDate || "",
      endDate: maxEnd,
    };

    const res = await qt.fetchQuotesForPositions(openPositions, dateRange, {
      force: Boolean(opts.force),
      onStateChange: () => renderAll(),
    });

    if (opts.silent || (res && res.cached) || (res && res.reason === "BUSY")) return;

    if (res && res.ok) {
      if (res.failedIsins && res.failedIsins.length > 0) {
        showToast(t("quoteToastPartial", { ok: res.resolvedCount, tot: res.totalCount }));
      } else {
        showToast(t("quoteToastSuccess", { ok: res.resolvedCount, tot: res.totalCount }));
      }
    } else if (res && res.error) {
      showToast(t("quoteToastError", { err: res.error }));
    }
  }

  function renderUnmatchedBanner(el, a) {
    if (!el) return;
    const list = (a && a.unmatchedSells) || [];
    if (list.length === 0) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    const tickers = Array.from(new Set(list.map((u) => u.title || u.isin))).slice(0, 5).join(", ");
    const suffix = new Set(list.map((u) => u.title || u.isin)).size > 5 ? "…" : "";
    const msg = TRApp.i18n.t("unmatchedSellsBanner", { n: list.length, tickers: tickers + suffix });
    el.innerHTML = `<span class="unmatched-banner-icon" aria-hidden="true">⚠</span><span>${escapeHtml(msg)}</span>`;
    el.classList.remove("hidden");
  }

  function getBrokerScopeLabel() {
    if (!state.selectedBrokers || state.selectedBrokers.length === 0) {
      return TRApp.i18n ? TRApp.i18n.t("bankFilterAll") : "Tutte";
    }
    return state.selectedBrokers.join(", ");
  }

  /* TAB 1: Dashboard (Customizable Drag-and-Drop KPI & Chart Zones) */
  function renderDashboard(a, activeMovements, isHistoricalPeriod = false) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const lang = i18n.getLang();
    const p = a.periodSummary;
    const dl = TRApp.dashboardLayout;
    const layout = dl.getLayout();
    const editMode = dl.isEditMode();

    // Update toolbar controls visibility
    $("tab-dashboard").classList.toggle("dash-editing", editMode);
    $("dashZoneKpiWrap").classList.toggle("editing", editMode);
    $("dashZoneChartWrap").classList.toggle("editing", editMode);
    $("dashEditHint").classList.toggle("hidden", !editMode);
    $("btnAddKpiCard").classList.toggle("hidden", !editMode);
    $("btnAddChartCard").classList.toggle("hidden", !editMode);
    $("btnResetDashLayout").classList.toggle("hidden", !editMode && dl.isDefaultLayout());
    $("dashEditBtnLabel").textContent = editMode ? t("dashDone") : t("dashCustomize");
    $("btnToggleDashEdit").className = editMode ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
    document.querySelectorAll("[data-dash-zone-label]").forEach((el) => el.classList.toggle("hidden", !editMode));

    // Compute extra metrics needed for optional KPIs
    const openUnrealizedPl = (a.openPositions || []).reduce((s, pos) => s + pos.unrealizedPl, 0);
    const openUnrealizedPct = p.openTotalInvested > 0 ? openUnrealizedPl / p.openTotalInvested : 0;
    const expectancyNet = p.closedCount > 0 ? p.netGainTrading / p.closedCount : 0;
    const holdingRows =
      TRApp.tradeCoach && TRApp.tradeCoach.computeHoldingPeriods
        ? TRApp.tradeCoach.computeHoldingPeriods(activeMovements || getFilteredMovements(), a.startDate, a.endDate, a.method, a.selectedMonths)
        : [];
    const avgHoldingDays =
      holdingRows.length > 0 ? holdingRows.reduce((s, h) => s + h.holdingDays, 0) / holdingRows.length : 0;
    const dd =
      TRApp.tradeCoach && TRApp.tradeCoach.computeRealizedDrawdown
        ? TRApp.tradeCoach.computeRealizedDrawdown(a.closedInPeriod)
        : { maxDrawdownEur: 0 };

    const flags = a.dataFlags || {
      hasInterest: true,
      hasEtf: true,
      hasEtfInReturnChart: true,
      hasEtfInCapitalChart: true,
      hasCashFlows: true,
    };
    const showEtfReturn = flags.hasEtfInReturnChart !== undefined ? flags.hasEtfInReturnChart : flags.hasEtf;
    const showEtfCapital = flags.hasEtfInCapitalChart !== undefined ? flags.hasEtfInCapitalChart : flags.hasEtf;

    const kpiDataMap = {
      netGain: {
        primary: true,
        label: t("kpiNetGain"),
        value: i18n.formatCurrency(p.netGainTrading),
        sub:
          a.officialTaxSummary && a.officialTaxSummary.taxPaidAbs > 0.005
            ? t("kpiNetGainOfficialTaxSub", {
                preTax: i18n.formatCurrency(p.netGainBeforeOfficialTax),
                tax: i18n.formatCurrency(-a.officialTaxSummary.taxPaidAbs),
              })
            : t("kpiNetGainSub"),
        accent: p.netGainTrading > 0.005 ? "var(--emerald)" : p.netGainTrading < -0.005 ? "var(--crimson)" : "var(--text-muted)",
      },
      stockReturn: {
        primary: true,
        label: t("kpiStockReturn"),
        value: i18n.formatPct(p.totalNetReturnPct, 2),
        sub: `${t("kpiStockReturnSub")} (${i18n.formatCurrency(p.totalCostBasisClosed)})`,
        accent: p.totalNetReturnPct > 0.00005 ? "var(--emerald)" : p.totalNetReturnPct < -0.00005 ? "var(--crimson)" : "var(--text-muted)",
      },
      etfReturn: {
        primary: true,
        label: t("kpiEtfReturn"),
        value: i18n.formatPct(p.etfVirtualReturnPct, 2),
        sub: t("kpiEtfReturnSub"),
        accent: p.etfVirtualReturnPct > 0.00005 ? "var(--purple)" : p.etfVirtualReturnPct < -0.00005 ? "var(--crimson)" : "var(--text-muted)",
      },
      winRate: {
        primary: true,
        label: t("kpiWinRate"),
        value: i18n.formatPct(p.winRatePct, 1),
        sub: t("kpiWinRateSub", { wins: p.winningCount, total: p.closedCount }),
        accent: "#3c5f90",
      },
      invested: {
        label: t("kpiInvested"),
        value: i18n.formatCurrency(p.openTotalInvested),
        sub: flags.hasEtf
          ? t("kpiInvestedSub", {
              stocks: i18n.formatCurrency(p.openStocksInvested),
              etf: i18n.formatCurrency(p.openEtfInvested),
            })
          : t("kpiInvestedStocksOnlySub", {
              stocks: i18n.formatCurrency(p.openStocksInvested),
              n: a.openPositions.length,
            }),
        accent: "#3c5f90",
      },
      interest: {
        label: t("kpiInterest"),
        value: i18n.formatCurrency(p.interestNet),
        sub: t("kpiInterestSub", {
          gross: i18n.formatCurrency(p.interestGross),
          tax: i18n.formatCurrency(p.interestTax),
        }),
        accent: "var(--teal)",
        valCls: clsPassive(p.interestNet),
      },
      dividends: {
        label: t("kpiDividends"),
        value: i18n.formatCurrency(p.dividendsNet),
        sub:
          Math.abs(p.dividendsTax || 0) > 0.005
            ? t("kpiDividendsSub", {
                gross: i18n.formatCurrency(p.dividendsGross),
                tax: i18n.formatCurrency(p.dividendsTax),
              })
            : t("kpiDividendsNetOnlySub"),
        accent: "var(--teal)",
        valCls: clsPassive(p.dividendsNet),
      },
      feesTaxes: {
        label: t("kpiFeesTaxes"),
        value: i18n.formatCurrency(p.totalPaidCommissions + p.tradingTaxes),
        sub: t("kpiFeesTaxesSub", {
          fees: i18n.formatCurrency(p.totalPaidCommissions),
          taxes: i18n.formatCurrency(p.tradingTaxes),
        }),
        accent: "var(--amber)",
        valCls: clsCost(p.totalPaidCommissions + p.tradingTaxes),
      },
      otherTaxes: {
        label: t("kpiOtherTaxes"),
        value: i18n.formatCurrency(p.otherTaxesTotal || 0),
        sub: (() => {
          const parts = [];
          if (Math.abs(p.tobinTax || 0) > 0.005) parts.push(`Tobin ${i18n.formatCurrency(p.tobinTax)}`);
          if (Math.abs(p.stampDutyDossier || 0) > 0.005) parts.push(`${lang === "en" ? "Dossier" : "Bollo titoli"} ${i18n.formatCurrency(p.stampDutyDossier)}`);
          if (Math.abs(p.stampDutyCash || 0) > 0.005) parts.push(`${lang === "en" ? "Account" : "Bollo conto"} ${i18n.formatCurrency(p.stampDutyCash)}`);
          return parts.length ? parts.join(" · ") : lang === "en" ? "No Tobin Tax or stamp duty" : "Nessuna Tobin Tax o bollo";
        })(),
        accent: "var(--amber)",
        valCls: clsCost(p.otherTaxesTotal || 0),
      },
      cashEst: {
        label: t("kpiCashEst"),
        value: i18n.formatCurrency(p.estimatedCashBalance),
        sub:
          p.hasOfficialCashBalance && p.officialCashAsOf
            ? t("kpiCashOfficialSub", { date: formatDateForInput(p.officialCashAsOf) })
            : t("kpiCashEstSub"),
        accent: "var(--border-strong)",
      },
      // Extra optional KPIs
      unrealizedPl: {
        label: t("kpiUnrealized"),
        value: i18n.formatCurrency(openUnrealizedPl, true),
        sub: t("kpiUnrealizedSub", { n: a.openPositions.length, pct: i18n.formatPct(openUnrealizedPct, 2, true) }),
        accent: openUnrealizedPl > 0.005 ? "var(--emerald)" : openUnrealizedPl < -0.005 ? "var(--crimson)" : "var(--text-muted)",
        valCls: clsNet(openUnrealizedPl),
      },
      grossGain: {
        label: t("kpiGrossGain"),
        value: i18n.formatCurrency(p.grossGainTrading),
        sub: t("kpiGrossGainSub"),
        accent: p.grossGainTrading > 0.005 ? "var(--blue)" : p.grossGainTrading < -0.005 ? "var(--crimson)" : "var(--text-muted)",
        valCls: clsGross(p.grossGainTrading),
      },
      totalNetAll: {
        label: t("kpiTotalNetAll"),
        value: i18n.formatCurrency(p.netGainTrading + p.interestNet),
        sub: t("kpiTotalNetAllSub", {
          tr: i18n.formatCurrency(p.netGainTrading),
          int: i18n.formatCurrency(p.interestNet),
        }),
        accent: p.netGainTrading + p.interestNet >= 0 ? "var(--emerald)" : "var(--crimson)",
        valCls: clsNet(p.netGainTrading + p.interestNet),
      },
      expectancy: {
        label: t("kpiExpectancy"),
        value: i18n.formatCurrency(expectancyNet, true),
        sub: t("kpiExpectancySub", { n: p.closedCount }),
        accent: expectancyNet >= 0 ? "var(--emerald)" : "var(--crimson)",
        valCls: clsNet(expectancyNet),
      },
      avgHolding: {
        label: t("kpiAvgHolding"),
        value: `${i18n.formatNumber(avgHoldingDays, 1)} ${lang === "en" ? "d" : "g"}`,
        sub: t("kpiAvgHoldingSub"),
        accent: "#3c5f90",
      },
      deposits: {
        label: t("kpiDeposits"),
        value: i18n.formatCurrency(p.inboundTransfers),
        sub: t("kpiDepositsSub"),
        accent: "var(--border-strong)",
      },
      closedCount: {
        label: t("kpiClosedCount"),
        value: String(p.closedCount),
        sub: t("kpiClosedCountSub", { w: p.winningCount, b: p.breakevenCount, l: p.losingCount }),
        accent: "#3c5f90",
      },
      maxDrawdown: {
        label: t("kpiMaxDrawdown"),
        value: i18n.formatCurrency(-dd.maxDrawdownEur),
        sub: t("kpiMaxDrawdownSub"),
        accent: dd.maxDrawdownEur > 0 ? "var(--crimson)" : "var(--emerald)",
        valCls: dd.maxDrawdownEur > 0 ? "text-loss" : "text-zero",
      },
    };

    // Filter out irrelevant KPIs for the currently selected bank(s) or closed historical years when not editing layout
    const visibleKpiIds = layout.kpis.filter((id) => {
      if (editMode) return true;
      if (isHistoricalPeriod && (id === "invested" || id === "unrealizedPl" || id === "etfReturn" || id === "cashEst")) return false;
      if (id === "interest" && !flags.hasInterest) return false;
      if (id === "dividends" && !flags.hasDividends) return false;
      if (id === "otherTaxes" && !flags.hasOtherTaxes) return false;
      if (id === "etfReturn" && !flags.hasEtf) return false;
      if ((id === "cashEst" || id === "deposits") && !flags.hasCashFlows) return false;
      return true;
    });

    // Render Zone 1: KPIs
    const kpiZone = $("dashboardKpiZone");
    const ddApi = TRApp.drilldown;
    const drillOpts = {
      brokerLabel: getBrokerScopeLabel(),
    };
    const brokerMovesAll = activeMovements || getFilteredMovements();
    if (visibleKpiIds.length === 0) {
      kpiZone.innerHTML = `<div class="zone-empty-placeholder">${lang === "en" ? "No KPI cards selected. Click «+ Add KPI» above." : "Nessun riquadro KPI attivo. Clicca «+ Aggiungi KPI» qui sopra."}</div>`;
    } else {
      kpiZone.innerHTML = visibleKpiIds
        .map((id, idx) => {
          const c = kpiDataMap[id];
          if (!c) return "";
          const editBar = dl.buildEditControlsHtml("kpi", id, idx, visibleKpiIds.length);
          const isDrill = Boolean(ddApi && ddApi.isKpiDrillable(id));
          const cardCls = `${c.primary ? "kpi-card" : "kpi-card kpi-card-secondary"}${isDrill ? " kpi-drillable" : ""}`;
          const cueHtml = isDrill
            ? `<span class="kpi-drill-cue" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg></span>`
            : "";
          const titleAttr = isDrill && !editMode ? ` title="${escapeHtml(t("kpiDrillHint"))}"` : "";
          return `
          <div class="${cardCls}" data-card-id="${id}" style="--accent:${c.accent}"${titleAttr}>
            ${editBar}
            ${cueHtml}
            <div class="kpi-label">${escapeHtml(c.label)}</div>
            <div class="kpi-value ${c.valCls || ""}">${escapeHtml(c.value)}</div>
            <div class="kpi-sub">${escapeHtml(c.sub)}</div>
          </div>`;
        })
        .join("");
    }
    dl.attachZoneDnD(kpiZone, "kpi");
    kpiZone.onclick = (e) => {
      if (dl.isEditMode() || !ddApi) return;
      if (e.target.closest("button, a, input")) return;
      const card = e.target.closest(".kpi-card.kpi-drillable");
      if (!card) return;
      const kpiId = card.getAttribute("data-card-id");
      ddApi.openForKpi(kpiId, a, brokerMovesAll, drillOpts);
    };

    // Filter out ETF-only widgets and current-only widgets when viewing past closed years (keep allocation & sectorAllocation reconstructed!)
    const visibleChartIds = layout.charts.filter((id) => {
      if (editMode) return true;
      if (isHistoricalPeriod && (id === "etfQuote" || id === "openTop")) return false;
      if (id === "etfQuote" && !flags.hasEtf) return false;
      return true;
    });

    // Render Zone 2: Charts & Widgets
    const chartZone = $("dashboardChartZone");
    if (visibleChartIds.length === 0) {
      chartZone.innerHTML = `<div class="zone-empty-placeholder">${lang === "en" ? "No charts selected. Click «+ Add Chart» above." : "Nessun grafico attivo. Clicca «+ Aggiungi Grafico» qui sopra."}</div>`;
      return;
    }

    const chartShellMeta = {
      equity: { title: t("chartEquityTitle"), sub: t("chartEquitySub"), boxCls: "chart-box" },
      returnLine: {
        title: showEtfReturn ? t("chartReturnTitle") : t("chartReturnStocksOnlyTitle"),
        sub: showEtfReturn ? t("chartReturnSub") : t("chartReturnStocksOnlySub"),
        boxCls: "chart-box",
      },
      monthlyBar: { title: t("chartMonthlyTitle"), sub: t("chartMonthlySub"), boxCls: "chart-box" },
      waterfall: { title: t("chartWaterfallTitle"), sub: t("chartWaterfallSub"), boxCls: "chart-box" },
      allocation: (() => {
        if (isHistoricalPeriod) {
          const histYr = state.startDate && state.endDate && state.startDate.slice(0, 4) === state.endDate.slice(0, 4)
            ? state.startDate.slice(0, 4)
            : `${i18n.formatDate(state.startDate)}–${i18n.formatDate(state.endDate)}`;
          const isInvMode = state.histAllocMode !== "yearEnd";
          return {
            title: isInvMode
              ? t("chartAllocHistInvestedTitle", { period: histYr })
              : t("chartAllocHistYearEndTitle", { date: i18n.formatDate(a.endDate) }),
            sub: isInvMode ? t("chartAllocHistInvestedSub") : t("chartAllocHistYearEndSub"),
            boxCls: "chart-box chart-box-donut",
            extraHeader: `<div class="seg-group">
              <button type="button" class="seg-btn ${isInvMode ? "active" : ""}" data-hist-alloc="invested">${escapeHtml(t("histAllocInvested"))}</button>
              <button type="button" class="seg-btn ${!isInvMode ? "active" : ""}" data-hist-alloc="yearEnd">${escapeHtml(t("histAllocYearEnd"))}</button>
            </div>`,
          };
        }
        return {
          title: t("chartAllocationTitle"),
          sub: t("chartAllocationSub"),
          boxCls: "chart-box chart-box-donut",
          extraHeader: flags.hasEtf
            ? `<div class="seg-group">
                <button type="button" class="seg-btn ${state.allocMode === "asset" ? "active" : ""}" data-alloc="asset">${escapeHtml(t("allocByAsset"))}</button>
                <button type="button" class="seg-btn ${state.allocMode === "class" ? "active" : ""}" data-alloc="class">${escapeHtml(t("allocByClass"))}</button>
              </div>`
            : "",
        };
      })(),
      sectorAllocation: (() => {
        if (isHistoricalPeriod) {
          const histYr = state.startDate && state.endDate && state.startDate.slice(0, 4) === state.endDate.slice(0, 4)
            ? state.startDate.slice(0, 4)
            : `${i18n.formatDate(state.startDate)}–${i18n.formatDate(state.endDate)}`;
          const isInvMode = state.histAllocMode !== "yearEnd";
          return {
            title: isInvMode
              ? t("chartSectorHistInvestedTitle", { period: histYr })
              : t("chartSectorHistYearEndTitle", { date: i18n.formatDate(a.endDate) }),
            sub: isInvMode ? t("chartSectorHistInvestedSub") : t("chartSectorHistYearEndSub"),
            boxCls: "chart-box chart-box-sector",
          };
        }
        return {
          title: t("chartSectorTitle"),
          sub: t("chartSectorSub"),
          boxCls: "chart-box chart-box-sector",
        };
      })(),
      etfQuote: {
        title: t("etfPriceWidgetTitle"),
        sub: t("etfPriceWidgetSub"),
        boxCls: "etf-widget-body",
        extraHeader: `<div class="quote-toolbar">
          <button type="button" class="btn btn-secondary btn-sm js-refresh-quotes" ${TRApp.quoteTracker && TRApp.quoteTracker.isLoading() ? "disabled" : ""}>
            <svg class="ui-icon ${TRApp.quoteTracker && TRApp.quoteTracker.isLoading() ? "is-spinning" : ""}" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
            <span>${escapeHtml(TRApp.quoteTracker && TRApp.quoteTracker.isLoading() ? t("quoteRefreshing") : t("quoteRefreshBtn"))}</span>
          </button>
          <button type="button" class="btn btn-ghost btn-sm js-toggle-quote-settings">${escapeHtml(t("quoteSettingsBtn"))}</button>
        </div>`,
      },
      isinBar: { title: t("chartIsinBarTitle"), sub: t("chartIsinBarSub"), boxCls: "chart-box" },
      tradePl: { title: t("chartTradePlTitle"), sub: t("chartTradePlSub"), boxCls: "chart-box" },
      openTop: { title: t("widgetOpenTopTitle"), sub: t("widgetOpenTopSub"), boxCls: "table-wrap" },
      capitalArea: {
        title: showEtfCapital ? t("chartCapitalTitle") : t("chartCapitalStocksOnlyTitle"),
        sub: t("chartCapitalSub"),
        boxCls: "chart-box",
      },
    };

    chartZone.innerHTML = visibleChartIds
      .map((id, idx) => {
        const meta = chartShellMeta[id];
        if (!meta) return "";
        const editBar = dl.buildEditControlsHtml("chart", id, idx, visibleChartIds.length);
        return `
        <article class="card chart-card" data-card-id="${id}">
          ${editBar}
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(meta.title)}</h2>
              <p class="card-sub">${escapeHtml(meta.sub)}</p>
            </div>
            ${meta.extraHeader || ""}
          </div>
          <div id="dashCardBody_${id}" class="${meta.boxCls}"></div>
        </article>`;
      })
      .join("");

    // Populate each active chart/widget body
    visibleChartIds.forEach((id) => {
      const el = $(`dashCardBody_${id}`);
      if (!el) return;
      if (id === "equity") TRApp.charts.renderEquityCurveChart(el, a.charts.equityCurve, i18n);
      else if (id === "returnLine") TRApp.charts.renderReturnLineChart(el, a.charts.returnTimeline, i18n, { showEtf: showEtfReturn });
      else if (id === "monthlyBar") {
        TRApp.charts.renderMonthlyBarChart(el, a.charts.monthlyBars, i18n, {
          onSelect: (mRow) => {
            if (!dl.isEditMode() && ddApi) ddApi.openForMonth(mRow, a, brokerMovesAll, drillOpts);
          },
        });
      } else if (id === "waterfall") {
        TRApp.charts.renderWaterfallChart(el, a.charts.waterfall, i18n, {
          onSelect: (stepKey) => {
            if (!dl.isEditMode() && ddApi) ddApi.openForWaterfall(stepKey, a, brokerMovesAll, drillOpts);
          },
        });
      } else if (id === "allocation") {
        if (isHistoricalPeriod && state.histAllocMode !== "yearEnd") {
          const rawHist = (a.charts.investedAllocationByAsset || []).map((sl) => ({
            ...sl,
            label: lang === "en" && sl.labelEn ? sl.labelEn : sl.label,
          }));
          TRApp.charts.renderDonutChart(el, rawHist, i18n, {
            onSelect: (sl) => {
              if (dl.isEditMode() || !ddApi) return;
              if (sl.isOtherBucket) {
                ddApi.openForOtherAssets(sl, a, brokerMovesAll, drillOpts);
              } else {
                ddApi.openForAsset(sl.isin, sl.label, a, brokerMovesAll, { ...drillOpts, preferAllHistory: false });
              }
            },
          });
        } else {
          const isClassMode = !isHistoricalPeriod && flags.hasEtf && state.allocMode === "class";
          const allocSlices = isClassMode ? a.charts.allocationByClass : a.charts.allocationByAsset;
          TRApp.charts.renderDonutChart(el, allocSlices, i18n, {
            onSelect: (sl) => {
              if (dl.isEditMode() || !ddApi) return;
              if (isClassMode || sl.labelKey) {
                ddApi.openForAssetClass(sl.labelKey || sl.label, a, brokerMovesAll, drillOpts);
              } else {
                ddApi.openForAsset(sl.isin, sl.label, a, brokerMovesAll, {
                  ...drillOpts,
                  preferAllHistory: !isHistoricalPeriod,
                });
              }
            },
          });
        }
      } else if (id === "sectorAllocation") {
        const useHistInvested = isHistoricalPeriod && state.histAllocMode !== "yearEnd";
        const secData = useHistInvested ? a.charts.investedAllocationBySector : a.charts.allocationBySector;
        TRApp.charts.renderSectorBarChart(el, secData, i18n, {
          onSelect: (sec) => {
            if (!dl.isEditMode() && ddApi) {
              ddApi.openForSector(sec, a, brokerMovesAll, {
                ...drillOpts,
                historicalInvestedMode: useHistInvested,
              });
            }
          },
        });
      } else if (id === "etfQuote") {
        const etfs = a.openPositions.filter((pos) => pos.assetClass === "FUND");
        const qt = TRApp.quoteTracker;
        const configHtml = buildQuoteConfigPanelHtml();
        const lastIso = qt ? qt.getLastFetchTime() : null;
        const metaLineHtml = lastIso
          ? `<div class="quote-meta-line"><span>${escapeHtml(t("quoteUpdatedAt", { time: formatQuoteClock(lastIso) }))}</span></div>`
          : "";
        if (etfs.length === 0) {
          el.innerHTML = `${configHtml}<div class="chart-empty">${escapeHtml(t("noOpenPositions"))}</div>`;
        } else {
          el.innerHTML =
            configHtml +
            metaLineHtml +
            etfs
              .map((etf) => {
                const plClass = clsEtf(etf.unrealizedPl);
                const badgeClass = etf.unrealizedPl > 0.005 ? "badge-purple" : etf.unrealizedPl < -0.005 ? "badge-danger" : "badge-neutral";
                return `
              <div class="etf-item">
                <div class="etf-item-top">
                  <div>
                    <div class="etf-item-name">${escapeHtml(etf.title)}</div>
                    <div class="etf-item-isin">${escapeHtml(etf.isin)} · ${i18n.formatNumber(etf.shares, 2)} ${t("colShares").toLowerCase()}</div>
                  </div>
                  <span class="badge ${badgeClass}">${i18n.formatPct(etf.unrealizedPct, 2, true)}</span>
                </div>
                <div class="etf-item-controls">
                  <label style="font-size:0.78rem;font-weight:600;color:var(--text-muted)">${escapeHtml(t("etfPriceLabel"))}</label>
                  <input type="number" step="0.01" min="0" class="price-input js-price-input" data-isin="${escapeHtml(etf.isin)}" value="${etf.currentPrice.toFixed(2)}" />
                  <button type="button" class="btn btn-ghost btn-sm js-reset-price" data-isin="${escapeHtml(etf.isin)}">${escapeHtml(t("etfResetPrice"))}</button>
                  ${buildQuoteSourceTag(etf)}
                </div>
                <div class="etf-stats-row">
                  <span>${escapeHtml(t("etfPmcLabel"))} <strong>${i18n.formatCurrency(etf.pmc)}</strong></span>
                  <span>${escapeHtml(t("colMarketValue"))}: <strong>${i18n.formatCurrency(etf.marketValue)}</strong></span>
                  <span class="${plClass}">${i18n.formatCurrency(etf.unrealizedPl, true)}</span>
                </div>
              </div>`;
              })
              .join("");
        }
      } else if (id === "isinBar") {
        TRApp.charts.renderIsinBarChart(el, a.isinSummary, i18n, {
          onSelect: (r) => {
            if (!dl.isEditMode() && ddApi) ddApi.openForAsset(r.isin, r.title, a, brokerMovesAll, { ...drillOpts, preferAllHistory: false });
          },
        });
      } else if (id === "tradePl") {
        TRApp.charts.renderTradePlBarChart(el, a.closedInPeriod, i18n, {
          onSelect: (tr) => {
            if (!dl.isEditMode() && ddApi) ddApi.openForTrade(tr, a, brokerMovesAll, drillOpts);
          },
        });
      } else if (id === "capitalArea") {
        TRApp.charts.renderCapitalAreaChart(el, a.charts.capitalTimeline, i18n, { showEtf: showEtfCapital });
      } else if (id === "openTop") {
        if (!a.openPositions.length) {
          el.innerHTML = `<div class="chart-empty">${escapeHtml(t("noOpenPositions"))}</div>`;
        } else {
          el.innerHTML = `
            <table class="data-table compact">
              <thead>
                <tr>
                  <th>${escapeHtml(t("colAsset"))}</th>
                  <th class="num">${escapeHtml(t("colPmc"))}</th>
                  <th class="num">${escapeHtml(t("colInvested"))}</th>
                  <th class="num">${escapeHtml(t("colUnrealizedPl"))}</th>
                </tr>
              </thead>
              <tbody>
                ${a.openPositions
                  .slice(0, 6)
                  .map((pos) => {
                    const cls = pos.assetClass === "FUND" ? clsEtf(pos.unrealizedPl) : clsNet(pos.unrealizedPl);
                    return `<tr>
                      <td><strong>${escapeHtml(pos.title)}</strong></td>
                      <td class="num">${i18n.formatCurrency(pos.pmc)}</td>
                      <td class="num">${i18n.formatCurrency(pos.invested)}</td>
                      <td class="num ${cls}">${i18n.formatCurrency(pos.unrealizedPl, true)} (${i18n.formatPct(pos.unrealizedPct, 1, true)})</td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>`;
        }
      }
    });

    dl.attachZoneDnD(chartZone, "chart");
  }

  /* TAB 2: Riepilogo Periodo */
  function renderPeriodSummary(a) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const p = a.periodSummary;

    const tradingRows = [
      { label: t("rowGrossGain"), val: p.grossGainTrading, cls: clsGross(p.grossGainTrading) },
      { label: t("rowAllocFees"), val: p.allocatedCommissions, cls: clsCost(p.allocatedCommissions) },
      { label: t("rowTaxes"), val: p.tradingTaxes, cls: clsCost(p.tradingTaxes) },
      { label: t("rowNetGain"), val: p.netGainTrading, cls: clsNet(p.netGainTrading), highlight: true },
      { label: t("rowDeposits"), val: p.inboundTransfers, cls: "" },
      ...(p.outboundTransfers !== 0 ? [{ label: t("rowWithdrawals"), val: p.outboundTransfers, cls: "" }] : []),
      { label: t("rowAllFees"), val: p.totalPaidCommissions, cls: clsCost(p.totalPaidCommissions) },
    ];

    $("tableTradingSummary").innerHTML = `
      <thead><tr><th>${escapeHtml(t("itemCol"))}</th><th class="num">${escapeHtml(t("amountCol"))}</th></tr></thead>
      <tbody>
        ${tradingRows
          .map(
            (r) => `<tr class="${r.highlight ? "row-highlight" : ""}">
              <td>${escapeHtml(r.label)}</td>
              <td class="num ${r.cls}">${i18n.formatCurrency(r.val)}</td>
            </tr>`
          )
          .join("")}
      </tbody>`;

    const flags = a.dataFlags || {};
    const interestRows = [];
    if (flags.hasInterest || p.interestGross !== 0 || (!flags.hasDividends && !flags.hasOtherTaxes)) {
      interestRows.push(
        { label: t("rowInterestGross"), val: p.interestGross, cls: clsPassive(p.interestGross) },
        { label: t("rowInterestTax"), val: p.interestTax, cls: clsCost(p.interestTax) },
        { label: t("rowInterestNet"), val: p.interestNet, cls: clsPassive(p.interestNet), highlight: true }
      );
    }
    if (flags.hasDividends || p.dividendsNet !== 0) {
      if (Math.abs(p.dividendsTax || 0) > 0.005) {
        interestRows.push(
          { label: t("rowDividendsGross"), val: p.dividendsGross, cls: clsPassive(p.dividendsGross) },
          { label: t("rowDividendsTax"), val: p.dividendsTax, cls: clsCost(p.dividendsTax) }
        );
      }
      interestRows.push({
        label: t("rowDividendsNet"),
        val: p.dividendsNet,
        cls: clsPassive(p.dividendsNet),
        highlight: true,
      });
    }
    if (flags.hasOtherTaxes || flags.hasAccountFees) {
      interestRows.push(
        { label: t("rowTobinTax"), val: p.tobinTax || 0, cls: clsCost(p.tobinTax || 0) },
        { label: t("rowStampDossier"), val: p.stampDutyDossier || 0, cls: clsCost(p.stampDutyDossier || 0) },
        { label: t("rowStampCash"), val: p.stampDutyCash || 0, cls: clsCost(p.stampDutyCash || 0) }
      );
      if (flags.hasAccountFees) {
        interestRows.push({ label: t("rowAccountFees"), val: p.accountFeesNet || 0, cls: clsCost(p.accountFeesNet || 0) });
      }
      interestRows.push({
        label: t("rowOtherTaxesTotal"),
        val: p.otherTaxesTotal || 0,
        cls: clsCost(p.otherTaxesTotal || 0),
        highlight: true,
      });
    }

    $("tableInterestSummary").innerHTML = `
      <thead><tr><th>${escapeHtml(t("itemCol"))}</th><th class="num">${escapeHtml(t("amountCol"))}</th></tr></thead>
      <tbody>
        ${interestRows
          .map(
            (r) => `<tr class="${r.highlight ? "row-highlight" : ""}">
              <td>${escapeHtml(r.label)}</td>
              <td class="num ${r.cls}">${i18n.formatCurrency(r.val)}</td>
            </tr>`
          )
          .join("")}
      </tbody>`;

    // Monthly Net/Fees/Tax
    const mt = a.monthlyTotals;
    $("tableMonthlyNet").innerHTML = `
      <thead>
        <tr>
          <th>${escapeHtml(t("colMonth"))}</th>
          <th class="num">${escapeHtml(t("colNetGain"))}</th>
          <th class="num">${escapeHtml(t("colFees"))}</th>
          <th class="num">${escapeHtml(t("colTaxes"))}</th>
        </tr>
      </thead>
      <tbody>
        ${a.monthlySummary
          .map(
            (m) => `<tr>
              <td>${escapeHtml(i18n.formatMonth(m.ym))}</td>
              <td class="num ${clsNet(m.netGain)}">${i18n.formatCurrency(m.netGain)}</td>
              <td class="num ${clsCost(m.commissions)}">${i18n.formatCurrency(m.commissions)}</td>
              <td class="num ${clsCost(m.taxes)}">${i18n.formatCurrency(m.taxes)}</td>
            </tr>`
          )
          .join("")}
      </tbody>
      <tfoot>
        <tr>
          <td>${escapeHtml(t("totalRow"))}</td>
          <td class="num ${clsNet(mt.netGain)}">${i18n.formatCurrency(mt.netGain)}</td>
          <td class="num ${clsCost(mt.commissions)}">${i18n.formatCurrency(mt.commissions)}</td>
          <td class="num ${clsCost(mt.taxes)}">${i18n.formatCurrency(mt.taxes)}</td>
        </tr>
      </tfoot>`;

    // Monthly Ops, Losses & Weighted Returns (matching Riepilogo_Periodo bottom table with conditional loss highlighting)
    $("tableMonthlyOps").innerHTML = `
      <thead>
        <tr>
          <th>${escapeHtml(t("colMonth"))}</th>
          <th class="num">${escapeHtml(t("colOpsExec"))}</th>
          <th class="num">${escapeHtml(t("colOpsClosed"))}</th>
          <th class="num">${escapeHtml(t("colOpsWin"))}</th>
          <th class="num">${escapeHtml(t("colOpsLoss"))}</th>
          <th class="num">${escapeHtml(t("colAvgGainPct"))}</th>
          <th class="num">${escapeHtml(t("colAvgLossPct"))}</th>
          <th class="num">${escapeHtml(t("colTotalGains"))}</th>
          <th class="num">${escapeHtml(t("colTotalLosses"))}</th>
          <th class="num">${escapeHtml(t("colWeightedGainPct"))}</th>
          <th class="num">${escapeHtml(t("colWeightedLossPct"))}</th>
        </tr>
      </thead>
      <tbody>
        ${a.monthlySummary
          .map(
            (m) => `<tr>
              <td>${escapeHtml(i18n.formatMonth(m.ym))}</td>
              <td class="num">${m.opsExecuted}</td>
              <td class="num">${m.opsClosed}</td>
              <td class="num ${m.opsWin > 0 ? "text-pos" : ""}">${m.opsWin}</td>
              <td class="num ${m.opsLoss > 0 ? "cell-alert-loss" : ""}">${m.opsLoss}</td>
              <td class="num">${i18n.formatPct(m.avgGainPct, 2)}</td>
              <td class="num ${m.avgLossPct < 0 ? "cell-alert-loss" : ""}">${i18n.formatPct(m.avgLossPct, 2)}</td>
              <td class="num ${m.totalGains > 0 ? "text-pos" : ""}">${i18n.formatCurrency(m.totalGains)}</td>
              <td class="num ${m.totalLosses < 0 ? "cell-alert-loss" : ""}">${i18n.formatCurrency(m.totalLosses)}</td>
              <td class="num">${i18n.formatPct(m.weightedGainPct, 2)}</td>
              <td class="num ${m.weightedLossPct < 0 ? "cell-alert-loss" : ""}">${i18n.formatPct(m.weightedLossPct, 2)}</td>
            </tr>`
          )
          .join("")}
      </tbody>
      <tfoot>
        <tr>
          <td>${escapeHtml(t("totalRow"))}</td>
          <td class="num">${mt.opsExecuted}</td>
          <td class="num">${mt.opsClosed}</td>
          <td class="num text-pos">${mt.opsWin}</td>
          <td class="num ${mt.opsLoss > 0 ? "cell-alert-loss" : ""}">${mt.opsLoss}</td>
          <td class="num">${i18n.formatPct(mt.avgGainPct, 2)}</td>
          <td class="num ${mt.avgLossPct < 0 ? "cell-alert-loss" : ""}">${i18n.formatPct(mt.avgLossPct, 2)}</td>
          <td class="num text-pos">${i18n.formatCurrency(mt.totalGains)}</td>
          <td class="num ${mt.totalLosses < 0 ? "cell-alert-loss" : ""}">${i18n.formatCurrency(mt.totalLosses)}</td>
          <td class="num">${i18n.formatPct(mt.weightedGainPct, 2)}</td>
          <td class="num ${mt.weightedLossPct < 0 ? "cell-alert-loss" : ""}">${i18n.formatPct(mt.weightedLossPct, 2)}</td>
        </tr>
      </tfoot>`;
  }

  /* TAB 3: Portafoglio Aperto (always displays current live open holdings) */
  function renderOpenPortfolio(a, isHistoricalPeriod = false) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const list = a.openPositions;

    const cfgHost = $("portfolioQuoteConfig");
    if (cfgHost) {
      const html = buildQuoteConfigPanelHtml();
      cfgHost.innerHTML = html ? `<div style="padding:12px 18px 0">${html}</div>` : "";
    }

    const histNote = $("portfolioHistoricalNote");
    if (histNote) {
      if (isHistoricalPeriod && list.length > 0) {
        const ic = TRApp.icons ? TRApp.icons.svg("info", 15) : "";
        histNote.innerHTML = `${ic}<span>${escapeHtml(t("portfolioLiveNote"))}</span>`;
        histNote.classList.remove("hidden");
      } else {
        histNote.classList.add("hidden");
        histNote.innerHTML = "";
      }
    }

    if (list.length === 0) {
      $("tableOpenPositions").innerHTML = `<tbody><tr><td style="text-align:center;padding:30px;color:var(--text-muted)">${escapeHtml(t("noOpenPositions"))}</td></tr></tbody>`;
      return;
    }

    const totInvested = list.reduce((s, p) => s + p.invested, 0);
    const totMkt = list.reduce((s, p) => s + p.marketValue, 0);
    const totPl = totMkt - totInvested;
    const totPct = totInvested > 0 ? totPl / totInvested : 0;

    $("tableOpenPositions").innerHTML = `
      <thead>
        <tr>
          <th>ISIN</th>
          <th>${escapeHtml(t("colAsset"))}</th>
          <th>${escapeHtml(t("colClass"))}</th>
          <th class="num">${escapeHtml(t("colShares"))}</th>
          <th class="num">${escapeHtml(t("colPmc"))}</th>
          <th class="num">${escapeHtml(t("colInvested"))}</th>
          <th class="num">${escapeHtml(t("colCurrentPrice"))}</th>
          <th class="num">${escapeHtml(t("colMarketValue"))}</th>
          <th class="num">${escapeHtml(t("colUnrealizedPl"))}</th>
        </tr>
      </thead>
      <tbody>
        ${list
          .map((p) => {
            const cls = p.assetClass === "FUND" ? clsEtf(p.unrealizedPl) : clsNet(p.unrealizedPl);
            const badgeCls = p.assetClass === "FUND" ? "badge-purple" : "badge-demo";
            return `<tr>
              <td class="mono">${escapeHtml(p.isin)}</td>
              <td><strong>${escapeHtml(p.title)}</strong>${getAllBrokers().length > 1 ? `<div style="margin-top:3px">${brokerBadgeHtml(p.broker)}</div>` : ""}</td>
              <td><span class="badge ${badgeCls}">${p.assetClass === "FUND" ? "ETF" : "STOCK"}</span></td>
              <td class="num">${i18n.formatNumber(p.shares, 2)}</td>
              <td class="num">${i18n.formatCurrency(p.pmc)}</td>
              <td class="num">${i18n.formatCurrency(p.invested)}</td>
              <td class="num">
                <span class="price-cell-wrap">
                  ${buildQuoteSourceTag(p)}
                  <input type="number" step="0.01" min="0" class="price-input js-price-input" data-isin="${escapeHtml(p.isin)}" value="${p.currentPrice.toFixed(2)}" />
                </span>
              </td>
              <td class="num"><strong>${i18n.formatCurrency(p.marketValue)}</strong></td>
              <td class="num ${cls}">${i18n.formatCurrency(p.unrealizedPl, true)} (${i18n.formatPct(p.unrealizedPct, 2, true)})</td>
            </tr>`;
          })
          .join("")}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="5">${escapeHtml(t("totalRow"))}</td>
          <td class="num">${i18n.formatCurrency(totInvested)}</td>
          <td></td>
          <td class="num">${i18n.formatCurrency(totMkt)}</td>
          <td class="num ${totPl >= 0 ? "text-pos" : "text-neg"}">${i18n.formatCurrency(totPl, true)} (${i18n.formatPct(totPct, 2, true)})</td>
        </tr>
      </tfoot>`;
  }

  /* TAB 4: Riepilogo per ISIN */
  function renderIsinSummary(a, activeMovements) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const lang = i18n.getLang();
    const dayUnit = lang === "en" ? "d" : "g";
    const q = state.searchIsin.trim().toLowerCase();

    // Compute per-ISIN holding periods via TradeCoach helper (read-only)
    const holdingList =
      TRApp.tradeCoach && TRApp.tradeCoach.computeHoldingPeriods
        ? TRApp.tradeCoach.computeHoldingPeriods(activeMovements || getFilteredMovements(), a.startDate, a.endDate, a.method, a.selectedMonths)
        : [];
    const holdingByIsin = {};
    holdingList.forEach((h) => {
      const k = h.isin || h.title;
      if (!holdingByIsin[k]) holdingByIsin[k] = [];
      holdingByIsin[k].push(h.holdingDays);
    });

    const winsByIsin = {};
    (a.closedInPeriod || []).forEach((tr) => {
      const k = tr.isin || tr.title;
      if (!winsByIsin[k]) winsByIsin[k] = 0;
      if (tr.netGain > 0.005) winsByIsin[k] += 1;
    });

    let rows = a.isinSummary
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.isin.toLowerCase().includes(q))
      .map((r) => {
        const k = r.isin && r.isin !== "—" ? r.isin : r.title;
        const wins = winsByIsin[k] || 0;
        const winRatePct = r.closedCount > 0 ? wins / r.closedCount : 0;
        const hArr = holdingByIsin[k] || [];
        const avgHoldingDays = hArr.length > 0 ? hArr.reduce((s, d) => s + d, 0) / hArr.length : 0;
        const feeToGrossPct = r.grossGain > 0 ? r.commissions / r.grossGain : r.commissions > 0 ? 9.99 : 0;
        const avgNetPerTrade = r.closedCount > 0 ? r.netGain / r.closedCount : 0;
        return {
          ...r,
          wins,
          winRatePct,
          avgHoldingDays,
          feeToGrossPct,
          avgNetPerTrade,
        };
      });

    const { col, dir } = state.sortState.isin;
    rows = rows.slice().sort((x, y) => {
      const mul = dir === "asc" ? 1 : -1;
      return typeof x[col] === "string" ? x[col].localeCompare(y[col]) * mul : (x[col] - y[col]) * mul;
    });

    if (rows.length === 0) {
      $("tableIsinSummary").innerHTML = `<tbody><tr><td style="text-align:center;padding:30px;color:var(--text-muted)">${escapeHtml(t("noClosedTrades"))}</td></tr></tbody>`;
      return;
    }

    const maxAbsPct = Math.max(0.01, ...rows.map((r) => Math.abs(r.netReturnPct)));
    const tot = {
      count: rows.reduce((s, r) => s + r.closedCount, 0),
      wins: rows.reduce((s, r) => s + r.wins, 0),
      cost: rows.reduce((s, r) => s + r.costBasis, 0),
      gross: rows.reduce((s, r) => s + r.grossGain, 0),
      comm: rows.reduce((s, r) => s + r.commissions, 0),
      tax: rows.reduce((s, r) => s + r.tax, 0),
      net: rows.reduce((s, r) => s + r.netGain, 0),
      weightedHoldingSum: rows.reduce((s, r) => s + r.avgHoldingDays * r.closedCount, 0),
    };
    const totPct = tot.cost > 0 ? tot.net / tot.cost : 0;
    const totWinRate = tot.count > 0 ? tot.wins / tot.count : 0;
    const totAvgHolding = tot.count > 0 ? tot.weightedHoldingSum / tot.count : 0;
    const totFeeToGross = tot.gross > 0 ? tot.comm / tot.gross : tot.comm > 0 ? 9.99 : 0;
    const totAvgNet = tot.count > 0 ? tot.net / tot.count : 0;

    const th = (key, label, isNum = true) => {
      const arrow = col === key ? (dir === "asc" ? " ▲" : " ▼") : "";
      return `<th class="sortable ${isNum ? "num" : ""}" data-sort-table="isin" data-sort-col="${key}">${escapeHtml(label)}${arrow}</th>`;
    };

    $("tableIsinSummary").innerHTML = `
      <thead>
        <tr>
          ${th("isin", "ISIN", false)}
          ${th("title", t("colAsset"), false)}
          ${th("closedCount", t("colClosedCount"))}
          ${th("winRatePct", t("colWinRate"))}
          ${th("avgHoldingDays", t("colAvgHolding"))}
          ${th("grossGain", t("colGross"))}
          ${th("commissions", t("colFees"))}
          ${th("feeToGrossPct", t("colFeeToGross"))}
          ${th("tax", t("colTaxes"))}
          ${th("netGain", t("colNetGain"))}
          ${th("avgNetPerTrade", t("colAvgNetTrade"))}
          ${th("netReturnPct", t("colNetReturnPct"))}
        </tr>
      </thead>
      <tbody>
        ${rows
          .map((r) => {
            const pctCls = clsNet(r.netGain);
            const fillPct = Math.min(100, (Math.abs(r.netReturnPct) / maxAbsPct) * 100);
            const fillColor = r.netGain > 0.005 ? "var(--emerald)" : r.netGain < -0.005 ? "var(--crimson)" : "var(--text-muted)";
            const feeRatioStr = r.feeToGrossPct >= 9 ? ">100%" : i18n.formatPct(r.feeToGrossPct, 1);
            const feeRatioCls = r.feeToGrossPct >= 0.5 ? "cell-alert-loss" : clsCost(r.feeToGrossPct);
            return `<tr class="clickable-row js-isin-row" data-isin="${escapeHtml(r.isin)}" title="Clicca per vedere le operazioni chiuse di ${escapeHtml(r.title)}">
              <td class="mono">${escapeHtml(r.isin)}</td>
              <td><strong>${escapeHtml(r.title)}</strong></td>
              <td class="num">${r.closedCount}</td>
              <td class="num ${r.winRatePct >= 0.5 ? "text-net" : "text-zero"}">${i18n.formatPct(r.winRatePct, 0)} <span class="text-muted">(${r.wins}/${r.closedCount})</span></td>
              <td class="num">${i18n.formatNumber(r.avgHoldingDays, 1)} ${dayUnit}</td>
              <td class="num ${clsGross(r.grossGain)}">${i18n.formatCurrency(r.grossGain)}</td>
              <td class="num ${clsCost(r.commissions)}">${i18n.formatCurrency(r.commissions)}</td>
              <td class="num ${feeRatioCls}">${feeRatioStr}</td>
              <td class="num ${clsCost(r.tax)}">${i18n.formatCurrency(r.tax)}</td>
              <td class="num ${pctCls}">${i18n.formatCurrency(r.netGain)}</td>
              <td class="num ${clsNet(r.avgNetPerTrade)}">${i18n.formatCurrency(r.avgNetPerTrade)}</td>
              <td class="num">
                <div class="return-bar-wrap">
                  <div class="return-bar-bg"><div class="return-bar-fill" style="width:${fillPct}%;background:${fillColor}"></div></div>
                  <span class="${pctCls}">${i18n.formatPct(r.netReturnPct, 2)}</span>
                </div>
              </td>
            </tr>`;
          })
          .join("")}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="2">${escapeHtml(t("totalRow"))}</td>
          <td class="num">${tot.count}</td>
          <td class="num text-net">${i18n.formatPct(totWinRate, 1)} <span class="text-muted">(${tot.wins}/${tot.count})</span></td>
          <td class="num">${i18n.formatNumber(totAvgHolding, 1)} ${dayUnit}</td>
          <td class="num ${clsGross(tot.gross)}">${i18n.formatCurrency(tot.gross)}</td>
          <td class="num ${clsCost(tot.comm)}">${i18n.formatCurrency(tot.comm)}</td>
          <td class="num ${clsCost(totFeeToGross)}">${totFeeToGross >= 9 ? ">100%" : i18n.formatPct(totFeeToGross, 1)}</td>
          <td class="num ${clsCost(tot.tax)}">${i18n.formatCurrency(tot.tax)}</td>
          <td class="num ${clsNet(tot.net)}">${i18n.formatCurrency(tot.net)}</td>
          <td class="num ${clsNet(totAvgNet)}">${i18n.formatCurrency(totAvgNet)}</td>
          <td class="num ${clsNet(totPct)}">${i18n.formatPct(totPct, 2)}</td>
        </tr>
      </tfoot>`;
  }

  /* TAB 5: Operazioni Chiuse */
  function renderClosedTrades(a) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const q = state.searchClosed.trim().toLowerCase();
    let rows = a.closedInPeriod.filter((r) => {
      if (q && !r.title.toLowerCase().includes(q) && !r.isin.toLowerCase().includes(q)) return false;
      if (state.closedOutcome === "profit" && !(r.netGain > 0.005)) return false;
      if (state.closedOutcome === "loss" && !(r.netGain < -0.005)) return false;
      if (state.closedOutcome === "breakeven" && Math.abs(r.netGain) >= 0.005) return false;
      return true;
    });

    const { col, dir } = state.sortState.closed;
    rows = rows.slice().sort((x, y) => {
      const mul = dir === "asc" ? 1 : -1;
      return typeof x[col] === "string" ? x[col].localeCompare(y[col]) * mul : (x[col] - y[col]) * mul;
    });

    const unmatchedRows = (a.unmatchedSells || []).filter((r) => {
      if (q && !r.title.toLowerCase().includes(q) && !r.isin.toLowerCase().includes(q)) return false;
      if (state.closedOutcome !== "all") return false;
      return true;
    });

    if (rows.length === 0 && unmatchedRows.length === 0) {
      $("tableClosedTrades").innerHTML = `<tbody><tr><td style="text-align:center;padding:30px;color:var(--text-muted)">${escapeHtml(t("noClosedTrades"))}</td></tr></tbody>`;
      return;
    }

    const tot = {
      cost: rows.reduce((s, r) => s + r.costBasis, 0),
      proceeds: rows.reduce((s, r) => s + r.proceeds, 0),
      comm: rows.reduce((s, r) => s + r.commissions, 0),
      tax: rows.reduce((s, r) => s + r.tax, 0),
      gross: rows.reduce((s, r) => s + r.grossGain, 0),
      net: rows.reduce((s, r) => s + r.netGain, 0),
    };
    const totPct = tot.cost > 0 ? tot.net / tot.cost : 0;

    const th = (key, label, isNum = true) => {
      const arrow = col === key ? (dir === "asc" ? " ▲" : " ▼") : "";
      return `<th class="sortable ${isNum ? "num" : ""}" data-sort-table="closed" data-sort-col="${key}">${escapeHtml(label)}${arrow}</th>`;
    };

    $("tableClosedTrades").innerHTML = `
      <thead>
        <tr>
          ${th("date", t("colDate"), false)}
          ${th("title", t("colAsset"), false)}
          ${th("isin", "ISIN", false)}
          ${th("shares", t("colShares"))}
          ${th("costBasis", t("colCostBasis"))}
          ${th("proceeds", t("colProceeds"))}
          ${th("commissions", t("colFees"))}
          ${th("tax", t("colTaxes"))}
          ${th("grossGain", t("colGross"))}
          ${th("netGain", t("colNetGain"))}
          ${th("netReturnPct", t("colNetReturnPct"))}
        </tr>
      </thead>
      <tbody>
        ${rows
          .map((r) => {
            const cls = clsNet(r.netGain);
            return `<tr>
              <td class="mono">${escapeHtml(i18n.formatDate(r.date))}</td>
              <td><strong>${escapeHtml(r.title)}</strong>${getAllBrokers().length > 1 ? ` ${brokerBadgeHtml(r.broker)}` : ""}${r.officialPnl ? ` <span class="badge badge-success">${escapeHtml(t("officialPnlBadge"))}</span>` : ""}</td>
              <td class="mono">${escapeHtml(r.isin)}</td>
              <td class="num">${i18n.formatNumber(r.shares, 2)}</td>
              <td class="num">${i18n.formatCurrency(r.costBasis)}</td>
              <td class="num">${i18n.formatCurrency(r.proceeds)}</td>
              <td class="num ${clsCost(r.commissions)}">${i18n.formatCurrency(r.commissions)}</td>
              <td class="num ${clsCost(r.tax)}">${i18n.formatCurrency(r.tax)}</td>
              <td class="num ${clsGross(r.grossGain)}">${i18n.formatCurrency(r.grossGain)}</td>
              <td class="num ${cls}">${i18n.formatCurrency(r.netGain)}</td>
              <td class="num ${cls}">${i18n.formatPct(r.netReturnPct, 2)}</td>
            </tr>`;
          })
          .join("")}
        ${unmatchedRows
          .map(
            (u) => `<tr class="row-unmatched">
              <td class="mono">${escapeHtml(i18n.formatDate(u.date))}</td>
              <td><strong>${escapeHtml(u.title)}</strong>${getAllBrokers().length > 1 ? ` ${brokerBadgeHtml(u.broker)}` : ""} <span class="badge badge-amber">${escapeHtml(t("unmatchedSellBadge"))}</span></td>
              <td class="mono">${escapeHtml(u.isin)}</td>
              <td class="num">${i18n.formatNumber(u.shares, 2)}</td>
              <td class="num text-zero">—</td>
              <td class="num">${i18n.formatCurrency(u.proceeds)}</td>
              <td class="num ${clsCost(u.commissions)}">${i18n.formatCurrency(u.commissions)}</td>
              <td class="num ${clsCost(u.tax)}">${i18n.formatCurrency(u.tax)}</td>
              <td class="num text-zero">—</td>
              <td class="num text-zero">—</td>
              <td class="num text-zero">—</td>
            </tr>`
          )
          .join("")}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="4">${escapeHtml(t("totalRow"))} (${rows.length})</td>
          <td class="num">${i18n.formatCurrency(tot.cost)}</td>
          <td class="num">${i18n.formatCurrency(tot.proceeds)}</td>
          <td class="num ${clsCost(tot.comm)}">${i18n.formatCurrency(tot.comm)}</td>
          <td class="num ${clsCost(tot.tax)}">${i18n.formatCurrency(tot.tax)}</td>
          <td class="num ${clsGross(tot.gross)}">${i18n.formatCurrency(tot.gross)}</td>
          <td class="num ${clsNet(tot.net)}">${i18n.formatCurrency(tot.net)}</td>
          <td class="num ${clsNet(totPct)}">${i18n.formatPct(totPct, 2)}</td>
        </tr>
      </tfoot>`;
  }

  /* TAB 6: Movimenti TR */
  function renderLedger(a) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const q = state.searchLedger.trim().toLowerCase();
    let rows = a.movementsInPeriod.filter((m) => {
      if (state.ledgerCategory !== "all" && m.category !== state.ledgerCategory) return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !(m.isin || "").toLowerCase().includes(q) &&
        !m.type.toLowerCase().includes(q) &&
        !(m.broker || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const { col, dir } = state.sortState.ledger;
    rows = rows.slice().sort((x, y) => {
      const mul = dir === "asc" ? 1 : -1;
      const vx = x[col] ?? "";
      const vy = y[col] ?? "";
      return typeof vx === "string" ? vx.localeCompare(String(vy)) * mul : (vx - vy) * mul;
    });

    $("ledgerCountLabel").textContent = t("movementsCount", { n: rows.length });

    const typeBadge = (type) => TRApp.i18n.renderTypeBadge(type);

    const th = (key, label, isNum = true) => {
      const arrow = col === key ? (dir === "asc" ? " ▲" : " ▼") : "";
      return `<th class="sortable ${isNum ? "num" : ""}" data-sort-table="ledger" data-sort-col="${key}">${escapeHtml(label)}${arrow}</th>`;
    };

    $("tableLedger").innerHTML = `
      <thead>
        <tr>
          ${th("date", t("colDate"), false)}
          ${th("broker", t("colBroker"), false)}
          ${th("category", t("colCategory"), false)}
          ${th("type", t("colType"), false)}
          ${th("assetClass", t("colClass"), false)}
          ${th("title", t("colAsset"), false)}
          ${th("isin", "ISIN", false)}
          ${th("shares", t("colShares"))}
          ${th("price", t("colPrice"))}
          ${th("amount", t("amountCol"))}
          ${th("commission", t("colFees"))}
          ${th("tax", t("colTaxes"))}
          ${th("cashImpact", t("colCashImpact"))}
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (m) => `<tr>
              <td class="mono">${escapeHtml(i18n.formatDate(m.date))}</td>
              <td>${brokerBadgeHtml(m.broker)}</td>
              <td><span class="badge badge-neutral">${escapeHtml(m.category)}</span></td>
              <td>${typeBadge(m.type)}</td>
              <td>${escapeHtml(m.assetClass || "—")}</td>
              <td><strong>${escapeHtml(m.title)}</strong></td>
              <td class="mono">${escapeHtml(m.isin || "—")}</td>
              <td class="num">${m.shares ? i18n.formatNumber(m.shares, 2) : "—"}</td>
              <td class="num">${m.price ? i18n.formatNumber(m.price, 4) : "—"}</td>
              <td class="num ${m.type === "INTEREST_PAYMENT" || m.type === "DIVIDEND" ? clsPassive(m.amount) : ""}">${i18n.formatCurrency(m.amount)}</td>
              <td class="num ${clsCost(m.commission)}">${i18n.formatCurrency(m.commission)}</td>
              <td class="num ${clsCost(m.tax)}">${i18n.formatCurrency(m.tax)}</td>
              <td class="num ${m.type === "INTEREST_PAYMENT" || m.type === "DIVIDEND" ? clsPassive(m.cashImpact) : ""}"><strong>${i18n.formatCurrency(m.cashImpact)}</strong></td>
            </tr>`
          )
          .join("")}
      </tbody>`;
  }

  function renderYearFilterOptions(sourceMovements, sourceOfficialPnl) {
    const btn = $("btnYearFilter");
    const labelEl = $("yearFilterLabel");
    const pop = $("yearFilterPopover");
    if (!btn || !labelEl || !pop) return;
    const t = TRApp.i18n.t;
    const src = Array.isArray(sourceMovements) ? sourceMovements : getFilteredMovements();
    const pnl = sourceOfficialPnl || getFilteredOfficialPnl();
    const dates = getAllDatesForScope(src, pnl);
    const years = Array.from(new Set(dates.map((d) => d.slice(0, 4)))).sort().reverse();
    const currentYear = String(new Date().getFullYear());
    const minDate = dates[0] || "";
    const maxDate = dates[dates.length - 1] || "";

    let currentVal = "custom";
    const matchedYear = years.find((yr) => state.startDate === `${yr}-01-01` && state.endDate === `${yr}-12-31`);
    if (matchedYear) {
      currentVal = matchedYear;
    } else if (state.startDate === minDate && state.endDate === maxDate) {
      currentVal = "all";
    }

    const isCurYrSelected = currentVal === currentYear;
    let triggerText = t("customPeriod");
    if (isCurYrSelected) triggerText = t("currentYearLabel");
    else if (currentVal === "all") triggerText = t("allYears");
    else if (/^\d{4}$/.test(currentVal)) triggerText = currentVal;

    labelEl.textContent = triggerText;
    btn.setAttribute("data-year-value", currentVal);
    btn.classList.toggle("is-current-year", isCurYrSelected);

    const checkSvg = TRApp.icons ? TRApp.icons.svg("check", 14) : "✓";
    const yearItems = years
      .map((yr) => {
        const active = currentVal === yr;
        const isCur = yr === currentYear;
        const primaryLabel = isCur ? t("currentYearLabel") : yr;
        const badgeHtml = isCur ? `<span class="year-option-badge">${yr}</span>` : "";
        return `<button type="button" class="year-option ${active ? "active" : ""}" role="option" aria-selected="${active ? "true" : "false"}" data-year-val="${yr}">
          <span class="year-option-left"><span>${escapeHtml(primaryLabel)}</span>${badgeHtml}</span>
          ${active ? checkSvg : ""}
        </button>`;
      })
      .join("");

    const allActive = currentVal === "all";
    const allItem = `<button type="button" class="year-option ${allActive ? "active" : ""}" role="option" aria-selected="${allActive ? "true" : "false"}" data-year-val="all">
      <span class="year-option-left"><span>${escapeHtml(t("allYears"))}</span></span>
      ${allActive ? checkSvg : ""}
    </button>`;

    pop.innerHTML = yearItems + (years.length > 0 ? `<div class="year-popover-divider"></div>` : "") + allItem;
  }

  /* Import Modal Logic */
  function openImportModal() {
    // If data is already loaded, default to Append & Deduplicate to prevent accidental overwrites
    const hasAny = state.movements.length > 0 || ((state.officialPnl && state.officialPnl.trades.length) || 0) > 0;
    const targetMode = hasAny ? "append" : "replace";
    const radio = document.querySelector(`input[name="importMode"][value="${targetMode}"]`);
    if (radio) radio.checked = true;
    state.pendingOfficialPnlBundles = [];
    $("importModal").classList.add("open");
    $("importModal").setAttribute("aria-hidden", "false");
  }

  function closeImportModal() {
    $("importModal").classList.remove("open");
    $("importModal").setAttribute("aria-hidden", "true");
    $("csvFileInput").value = "";
  }

  function populateImportBrokerSelect(selectedBroker, autoDetected, multiBrokers) {
    const sel = $("importBrokerSelect");
    const customInput = $("importBrokerCustom");
    const hintEl = $("importBrokerAutoHint");
    if (!sel) return;
    const t = TRApp.i18n.t;
    const known = (TRApp.parser && TRApp.parser.KNOWN_BROKERS) || ["Trade Republic", "Fineco", "Directa", "DEGIRO", "Interactive Brokers"];
    const existing = getAllBrokers().map((b) => b.name);
    const list = Array.from(new Set([...known, ...existing]));
    const isMulti = Array.isArray(multiBrokers) && multiBrokers.length > 1;

    const multiOpt = isMulti
      ? `<option value="__AUTO_MULTI__">${escapeHtml(t("importBrokerMultiAuto", { banks: multiBrokers.join(", ") }))}</option>`
      : "";

    sel.innerHTML =
      multiOpt +
      list.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join("") +
      `<option value="__CUSTOM__">${escapeHtml(t("importBrokerOther"))}</option>`;

    if (isMulti) {
      sel.value = "__AUTO_MULTI__";
      if (customInput) customInput.classList.add("hidden");
    } else {
      const target = String(selectedBroker || "Trade Republic").trim();
      if (list.includes(target)) {
        sel.value = target;
        if (customInput) customInput.classList.add("hidden");
      } else {
        sel.value = "__CUSTOM__";
        if (customInput) {
          customInput.classList.remove("hidden");
          customInput.value = target;
          customInput.placeholder = t("importBrokerCustomPlaceholder");
        }
      }
    }
    if (hintEl) {
      if (autoDetected || isMulti) {
        hintEl.textContent = `✓ ${t("importBrokerAuto")}`;
      } else if (/^(banca|bank)\s+\d+$/i.test(String(selectedBroker || "").trim())) {
        hintEl.textContent = t("importBrokerUnknownHint");
      } else {
        hintEl.textContent = "";
      }
    }
  }

  function getSelectedImportBroker() {
    const sel = $("importBrokerSelect");
    const customInput = $("importBrokerCustom");
    if (!sel) return state.pendingBroker || getNextUnknownBankName();
    if (sel.value === "__AUTO_MULTI__") return "__AUTO_MULTI__";
    if (sel.value === "__CUSTOM__") {
      return (customInput && customInput.value.trim()) || state.pendingBroker || getNextUnknownBankName();
    }
    return sel.value || state.pendingBroker || getNextUnknownBankName();
  }

  function processIncomingGrid(rawRows, extraMeta) {
    const t = TRApp.i18n.t;
    const { rows } = TRApp.parser.normalizeGrid(rawRows);
    if (!rows || rows.length < 2) {
      showToast(t("toastNoRows"));
      return;
    }
    const headers = rows[0].map((h) => String(h === null || h === undefined ? "" : h).trim());
    const { mapping, formatName, detectedBroker, brokerAutoDetected, preset } = TRApp.parser.detectColumns(headers, {
      ...(extraMeta || {}),
      sampleRows: rows.slice(1, 13),
    });
    const resolvedBroker = detectedBroker || getNextUnknownBankName();
    state.pendingGrid = rows;
    state.pendingMapping = mapping;
    state.pendingFormat = formatName;
    state.pendingPreset = preset || "generic";
    state.pendingBroker = resolvedBroker;
    state.pendingBrokerManualOverride = !brokerAutoDetected;
    state.pendingIsMultiFile = false;

    populateImportBrokerSelect(state.pendingBroker, Boolean(brokerAutoDetected));
    buildColumnMapperUI(headers, mapping);
    refreshImportPreview();
    $("importPreviewBox").classList.remove("hidden");
    // Auto-open mapper only if essential columns weren't auto-detected
    const hasAmountCol = mapping.amount !== undefined || (mapping.entrate !== undefined && mapping.uscite !== undefined);
    $("columnMapperDetails").open = mapping.date === undefined || !hasAmountCol;
  }

  function processIncomingCsvText(text, extraMeta) {
    const { rows } = TRApp.parser.parseCSVGrid(text);
    processIncomingGrid(rows, extraMeta);
  }

  function buildColumnMapperUI(headers, mapping) {
    const fields = [
      ["date", "Data / Date *"],
      ["type", "Tipo / Segno"],
      ["description", "Descrizione"],
      ["category", "Categoria"],
      ["assetClass", "Asset Class"],
      ["title", "Titolo / Asset"],
      ["isin", "ISIN"],
      ["shares", "Quote / Quantità"],
      ["price", "Prezzo / Price"],
      ["fxRate", "Cambio / FX"],
      ["currency", "Divisa / Currency"],
      ["amount", "Importo / Controvalore *"],
      ["commission", "Commissione / Fee"],
      ["tax", "Tassa / Tax"],
      ["cashImpact", "Impatto Cassa"],
      ["broker", "Banca / Broker"],
    ];

    const opts = `<option value="">— (nessuna)</option>` + headers.map((h, i) => `<option value="${i}">${escapeHtml(h || `Col ${i + 1}`)}</option>`).join("");

    $("columnMapperGrid").innerHTML = fields
      .map(
        ([key, label]) => `
        <label class="mapper-field">
          <span>${escapeHtml(label)}</span>
          <select class="js-col-map" data-field="${key}">${opts}</select>
        </label>`
      )
      .join("");

    $("columnMapperGrid")
      .querySelectorAll(".js-col-map")
      .forEach((sel) => {
        const f = sel.getAttribute("data-field");
        if (mapping[f] !== undefined) sel.value = String(mapping[f]);
        sel.addEventListener("change", () => {
          state.pendingMapping[f] = sel.value === "" ? undefined : Number(sel.value);
          refreshImportPreview();
        });
      });
  }

  function renderImportPreviewTable(movements, formatLabel, countText) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    state.pendingMovements = movements;

    $("previewFormatBadge").textContent = `${t("detectedFormat")} ${formatLabel}`;
    $("previewRowsCount").textContent = countText;
    $("btnConfirmImport").disabled = movements.length === 0;

    const sample = movements.slice(0, 6);
    $("importPreviewTable").innerHTML = `
      <thead>
        <tr>
          <th>${t("colDate")}</th>
          <th>${t("colBroker")}</th>
          <th>${t("colType")}</th>
          <th>${t("colAsset")}</th>
          <th>ISIN</th>
          <th class="num">${t("colShares")}</th>
          <th class="num">${t("amountCol")}</th>
          <th class="num">${t("colFees")}</th>
          <th class="num">${t("colTaxes")}</th>
        </tr>
      </thead>
      <tbody>
        ${sample
          .map(
            (m) => `<tr>
              <td class="mono">${escapeHtml(i18n.formatDate(m.date))}</td>
              <td>${brokerBadgeHtml(m.broker)}</td>
              <td>${i18n.renderTypeBadge(m.type)}</td>
              <td>${escapeHtml(m.title)}</td>
              <td class="mono">${escapeHtml(m.isin || "—")}</td>
              <td class="num">${m.shares ? i18n.formatNumber(m.shares, 2) : "—"}</td>
              <td class="num">${i18n.formatCurrency(m.amount)}</td>
              <td class="num">${i18n.formatCurrency(m.commission)}</td>
              <td class="num">${i18n.formatCurrency(m.tax)}</td>
            </tr>`
          )
          .join("")}
      </tbody>`;
  }

  function renderOfficialPnlPreview(bundles) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    state.pendingOfficialPnlBundles = bundles;
    state.pendingMovements = [];
    const allTrades = bundles.flatMap((b) => b.trades || []);
    const totalPl = bundles.reduce((s, b) => s + (b.totalPlEur || 0), 0);
    const periodsStr = bundles.map((b) => `${b.period.from.slice(0, 4)} (${i18n.formatCurrency(b.totalPlEur, true)})`).join(" · ");

    $("previewFormatBadge").textContent = `${t("detectedFormat")} Fineco — Profit & Loss (Ufficiale)`;
    $("previewRowsCount").textContent = `${allTrades.length} trade · ${periodsStr} · Totale: ${i18n.formatCurrency(totalPl, true)}`;
    $("btnConfirmImport").disabled = allTrades.length === 0;
    $("columnMapperDetails").classList.add("hidden");
    $("importPreviewBox").classList.remove("hidden");

    populateImportBrokerSelect(bundles[0]?.broker || "Fineco", true);

    const sample = allTrades.slice(0, 8);
    $("importPreviewTable").innerHTML = `
      <thead>
        <tr>
          <th>${t("colDate")}</th>
          <th>${t("colBroker")}</th>
          <th>${t("colAsset")}</th>
          <th>Simbolo</th>
          <th class="num">${t("colShares")}</th>
          <th class="num">Valuta</th>
          <th class="num">P&amp;L EUR</th>
        </tr>
      </thead>
      <tbody>
        ${sample
          .map(
            (m) => `<tr>
              <td class="mono">${escapeHtml(i18n.formatDate(m.date))}</td>
              <td>${brokerBadgeHtml(m.broker)}</td>
              <td>${escapeHtml(m.title)}</td>
              <td class="mono">${escapeHtml(m.symbol || "—")}</td>
              <td class="num">${i18n.formatNumber(m.shares, 2)}</td>
              <td class="num">${escapeHtml(m.nativeCurrency || "EUR")}</td>
              <td class="num ${clsNet(m.netGain)}"><strong>${i18n.formatCurrency(m.netGain, true)}</strong></td>
            </tr>`
          )
          .join("")}
      </tbody>`;
  }

  function renderOfficialTaxPreview(bundles) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    state.pendingOfficialTaxBundles = bundles;
    state.pendingOfficialPnlBundles = [];
    state.pendingMovements = [];
    const allEntries = bundles.flatMap((b) => b.entries || []);
    const totalTax = bundles.reduce((s, b) => s + (b.totalTaxEur || 0), 0);
    const latestRes = bundles.length > 0 ? bundles[bundles.length - 1].latestMinusResidue || 0 : 0;

    $("previewFormatBadge").textContent = `${t("detectedFormat")} Fineco — Zainetto Fiscale (Ufficiale)`;
    $("previewRowsCount").textContent = `${allEntries.length} righe · Imposte: ${i18n.formatCurrency(totalTax)} · Minus residue: ${i18n.formatCurrency(latestRes)}`;
    $("btnConfirmImport").disabled = allEntries.length === 0;
    $("columnMapperDetails").classList.add("hidden");
    $("importPreviewBox").classList.remove("hidden");

    populateImportBrokerSelect(bundles[0]?.broker || "Fineco", true);

    const sample = allEntries.slice(-8).reverse();
    $("importPreviewTable").innerHTML = `
      <thead>
        <tr>
          <th>${t("colDate")}</th>
          <th>${t("colBroker")}</th>
          <th class="num">Imponibile EUR</th>
          <th class="num">Minus Recuperate</th>
          <th class="num">Imposta</th>
          <th class="num">Minus Residue</th>
        </tr>
      </thead>
      <tbody>
        ${sample
          .map(
            (e) => `<tr>
              <td class="mono">${escapeHtml(e.date)}</td>
              <td>${brokerBadgeHtml(e.broker || "Fineco")}</td>
              <td class="num ${clsNet(e.imponibileEur)}">${i18n.formatCurrency(e.imponibileEur, true)}</td>
              <td class="num">${i18n.formatCurrency(e.minusRecuperateEur)}</td>
              <td class="num ${clsCost(e.impostaEur)}"><strong>${i18n.formatCurrency(e.impostaEur)}</strong></td>
              <td class="num">${i18n.formatCurrency(e.minusDaRecuperareEur)}</td>
            </tr>`
          )
          .join("")}
      </tbody>`;
  }

  function refreshImportPreview() {
    const t = TRApp.i18n.t;
    const broker = getSelectedImportBroker();
    if (broker === "__AUTO_MULTI__") {
      if (state.pendingMultiOriginalMovements) {
        state.pendingMovements = state.pendingMultiOriginalMovements.slice();
      }
      if (state.pendingMultiOriginalPnlBundles) {
        state.pendingOfficialPnlBundles = state.pendingMultiOriginalPnlBundles.slice();
      }
      if (state.pendingMultiOriginalTaxBundles) {
        state.pendingOfficialTaxBundles = state.pendingMultiOriginalTaxBundles.slice();
      }
      renderImportPreviewTable(
        state.pendingMovements,
        state.pendingFormat,
        state.pendingMultiCountLabel || t("rowsDetected", { n: state.pendingMovements.length })
      );
      return;
    }
    state.pendingBroker = broker;
    if (
      state.pendingOfficialTaxBundles &&
      state.pendingOfficialTaxBundles.length > 0 &&
      state.pendingMovements.length === 0 &&
      (!state.pendingOfficialPnlBundles || state.pendingOfficialPnlBundles.length === 0)
    ) {
      const updatedTax = state.pendingOfficialTaxBundles.map((b) => ({
        ...b,
        broker,
        entries: (b.entries || []).map((en) => ({ ...en, broker })),
      }));
      renderOfficialTaxPreview(updatedTax);
      return;
    }
    if (state.pendingOfficialPnlBundles && state.pendingOfficialPnlBundles.length > 0 && state.pendingMovements.length === 0) {
      const updatedBundles = state.pendingOfficialPnlBundles.map((b) => ({
        ...b,
        broker,
        trades: (b.trades || []).map((tr) => ({ ...tr, broker })),
      }));
      renderOfficialPnlPreview(updatedBundles);
      return;
    }
    if (state.pendingIsMultiFile) {
      const base = state.pendingMultiOriginalMovements || state.pendingMovements;
      const updated = base.map((m) => ({ ...m, broker }));
      if (state.pendingMultiOriginalPnlBundles && state.pendingMultiOriginalPnlBundles.length > 0) {
        state.pendingOfficialPnlBundles = state.pendingMultiOriginalPnlBundles.map((b) => ({
          ...b,
          broker,
          trades: (b.trades || []).map((tr) => ({ ...tr, broker })),
        }));
      }
      if (state.pendingMultiOriginalTaxBundles && state.pendingMultiOriginalTaxBundles.length > 0) {
        state.pendingOfficialTaxBundles = state.pendingMultiOriginalTaxBundles.map((b) => ({
          ...b,
          broker,
          entries: (b.entries || []).map((en) => ({ ...en, broker })),
        }));
      }
      renderImportPreviewTable(updated, state.pendingFormat, state.pendingMultiCountLabel || t("rowsDetected", { n: updated.length }));
      return;
    }
    const movements = TRApp.parser.mapRowsToMovements(state.pendingGrid, state.pendingMapping, true, {
      broker,
      forceBroker: state.pendingBrokerManualOverride,
      preset: state.pendingPreset,
    });
    renderImportPreviewTable(movements, state.pendingFormat, t("rowsDetected", { n: movements.length }));
  }

  function isExcelFile(file) {
    return /\.(xlsx|xls|ods)$/i.test(String((file && file.name) || ""));
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(String(e.target.result || ""));
      reader.onerror = () => reject(new Error("Read error"));
      reader.readAsText(file, "utf-8");
    });
  }

  function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(new Error("Read error"));
      reader.readAsArrayBuffer(file);
    });
  }

  async function readSingleFileToGrid(file) {
    if (isExcelFile(file)) {
      const buf = await readFileAsArrayBuffer(file);
      return TRApp.parser.parseExcelArrayBuffer(buf, file.name);
    }
    const text = await readFileAsText(file);
    const parsed = TRApp.parser.parseCSVGrid(text);
    return { rows: parsed.rows, fileName: file.name, sheetName: "" };
  }

  function setImportLoading(isLoading, message) {
    const btn = $("btnConfirmImport");
    const cancelBtn = $("btnCancelImport");
    const body = document.querySelector("#importModal .modal-body");
    let bar = $("importLoadingBar");
    if (isLoading) {
      if (!bar && body) {
        bar = document.createElement("div");
        bar.id = "importLoadingBar";
        bar.className = "import-loading-bar";
        body.prepend(bar);
      }
      if (bar) {
        bar.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(message || TRApp.i18n.t("importingLabel"))}</span>`;
        bar.classList.remove("hidden");
      }
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> <span>${escapeHtml(TRApp.i18n.t("importingLabel"))}</span>`;
      }
      if (cancelBtn) cancelBtn.disabled = true;
    } else {
      if (bar) bar.classList.add("hidden");
      if (btn) {
        btn.textContent = TRApp.i18n.t("confirmImportBtn");
        btn.disabled =
          state.pendingMovements.length === 0 &&
          !(state.pendingOfficialPnlBundles && state.pendingOfficialPnlBundles.length > 0) &&
          !(state.pendingOfficialTaxBundles && state.pendingOfficialTaxBundles.length > 0);
      }
      if (cancelBtn) cancelBtn.disabled = false;
    }
  }

  function handleFileList(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    openImportModal();
    state.pendingMovements = [];
    state.pendingOfficialPnlBundles = [];
    state.pendingOfficialTaxBundles = [];
    state.pendingAccountBalances = {};
    state.pendingMultiOriginalMovements = null;
    state.pendingMultiOriginalPnlBundles = null;
    state.pendingMultiOriginalTaxBundles = null;
    state.pendingMultiCountLabel = "";
    setImportLoading(true, TRApp.i18n.t("parsingFilesLabel"));

    // Yield a frame so the loading bar paints before SheetJS parses large Excel workbooks
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (files.length === 1) {
          readSingleFileToGrid(files[0])
            .then((grid) => {
              if (grid && grid.isOfficialPnl && grid.officialPnl) {
                renderOfficialPnlPreview([grid.officialPnl]);
                return;
              }
              if (grid && grid.isOfficialTax && grid.officialTax) {
                renderOfficialTaxPreview([grid.officialTax]);
                return;
              }
              if (grid && grid.accountBalance) {
                state.pendingAccountBalances = {
                  [grid.accountBalance.broker || "Fineco"]: grid.accountBalance,
                };
              }
              $("columnMapperDetails").classList.remove("hidden");
              processIncomingGrid(grid.rows, { fileName: grid.fileName, sheetName: grid.sheetName });
            })
            .catch((err) => {
              showToast(
                TRApp.i18n.t("toastPartialFileError", {
                  f: files[0].name,
                  err: (err && err.message) || TRApp.i18n.t("toastNoRows"),
                })
              );
            })
            .finally(() => setImportLoading(false));
          return;
        }

        // Multi-file batch import (supports mixed CSV + Excel Movimenti + Fineco Profit & Loss + Zainetto Fiscale!)
        Promise.allSettled(files.map(readSingleFileToGrid))
          .then((results) => {
            let combined = [];
            const pnlBundles = [];
            const taxBundles = [];
            const foundBalances = {};
            const formats = new Set();
            const detectedBrokers = new Set();
            const assignedUnknownNames = [];
            const failedFiles = [];

            results.forEach((res, idx) => {
              if (res.status !== "fulfilled") {
                failedFiles.push({
                  name: files[idx] ? files[idx].name : `file #${idx + 1}`,
                  err: (res.reason && res.reason.message) || "Parse error",
                });
                return;
              }
              const g = res.value;
              try {
                if (g && g.isOfficialPnl && g.officialPnl) {
                  pnlBundles.push(g.officialPnl);
                  formats.add(g.officialPnl.formatName || "Fineco — Profit & Loss");
                  detectedBrokers.add(g.officialPnl.broker || "Fineco");
                  return;
                }
                if (g && g.isOfficialTax && g.officialTax) {
                  taxBundles.push(g.officialTax);
                  formats.add(g.officialTax.formatName || "Fineco — Zainetto Fiscale");
                  detectedBrokers.add(g.officialTax.broker || "Fineco");
                  return;
                }
                if (g && g.accountBalance) {
                  foundBalances[g.accountBalance.broker || "Fineco"] = g.accountBalance;
                }
                const { rows } = TRApp.parser.normalizeGrid(g.rows);
                if (!rows || rows.length < 2) return;
                const headers = rows[0].map((h) => String(h === null || h === undefined ? "" : h).trim());
                const { mapping, formatName, detectedBroker, preset } = TRApp.parser.detectColumns(headers, {
                  fileName: g.fileName,
                  sheetName: g.sheetName,
                  sampleRows: rows.slice(1, 13),
                });
                let fileBroker = detectedBroker;
                if (!fileBroker) {
                  fileBroker = getNextUnknownBankName(assignedUnknownNames);
                  assignedUnknownNames.push(fileBroker);
                }
                formats.add(formatName);
                detectedBrokers.add(fileBroker);
                const parsed = TRApp.parser.mapRowsToMovements(rows, mapping, true, {
                  broker: fileBroker,
                  forceBroker: !detectedBroker,
                  preset,
                });
                combined = TRApp.parser.deduplicateMerge(combined, parsed).merged;
              } catch (innerErr) {
                failedFiles.push({
                  name: (g && g.fileName) || (files[idx] && files[idx].name) || `file #${idx + 1}`,
                  err: (innerErr && innerErr.message) || "Parse error",
                });
              }
            });

            if (failedFiles.length > 0) {
              const first = failedFiles[0];
              const extra = failedFiles.length > 1 ? ` (+${failedFiles.length - 1})` : "";
              showToast(
                TRApp.i18n.t("toastPartialFileError", {
                  f: `${first.name}${extra}`,
                  err: first.err,
                })
              );
            }

            if (taxBundles.length > 0 && pnlBundles.length === 0 && combined.length === 0) {
              renderOfficialTaxPreview(taxBundles);
              return;
            }
            if (pnlBundles.length > 0 && combined.length === 0 && taxBundles.length === 0) {
              renderOfficialPnlPreview(pnlBundles);
              return;
            }
            if (!combined.length && !pnlBundles.length && !taxBundles.length) {
              if (!failedFiles.length) showToast(TRApp.i18n.t("toastNoRows"));
              return;
            }

            const brokerList = Array.from(detectedBrokers);
            state.pendingOfficialPnlBundles = pnlBundles;
            state.pendingOfficialTaxBundles = taxBundles;
            state.pendingAccountBalances = foundBalances;
            state.pendingMultiOriginalMovements = combined.slice();
            state.pendingMultiOriginalPnlBundles = pnlBundles.slice();
            state.pendingMultiOriginalTaxBundles = taxBundles.slice();
            state.pendingIsMultiFile = true;
            state.pendingFormat = Array.from(formats).join(" + ");
            const firstBroker = brokerList[0] || "Trade Republic";
            state.pendingBroker = firstBroker;
            populateImportBrokerSelect(firstBroker, brokerList.length === 1, brokerList);
            $("columnMapperDetails").classList.add("hidden");
            $("importPreviewBox").classList.remove("hidden");
            const okFilesCount = files.length - failedFiles.length;
            const extras = [];
            if (pnlBundles.length > 0) extras.push(`${pnlBundles.length} P&L`);
            if (taxBundles.length > 0) extras.push(`${taxBundles.length} Zainetto`);
            const baseCount = TRApp.i18n.t("filesRowsDetected", { f: okFilesCount, n: combined.length });
            const countLabel = extras.length > 0 ? `${baseCount} + ${extras.join(" + ")}` : baseCount;
            state.pendingMultiCountLabel = countLabel;
            if (combined.length > 0) {
              renderImportPreviewTable(combined, state.pendingFormat, countLabel);
            } else {
              renderOfficialPnlPreview(pnlBundles);
              state.pendingOfficialTaxBundles = taxBundles;
              $("previewRowsCount").textContent = countLabel;
            }
          })
          .finally(() => setImportLoading(false));
      }, 20);
    });
  }

  function closeNavReportsMenu() {
    const menu = $("navReportsMenu");
    const btn = $("btnNavReports");
    if (menu) menu.classList.remove("open");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function updateNavReportsTriggerLabel() {
    const btn = $("btnNavReports");
    const lbl = $("navReportsLabel");
    if (!btn || !lbl) return;
    const t = TRApp.i18n.t;
    const reportMap = {
      closed: t("tabClosed"),
      isin: t("tabIsin"),
      period: t("tabPeriod"),
      ledger: t("tabLedger"),
    };
    const isReportTab = Boolean(reportMap[state.activeTab]);
    btn.classList.toggle("active", isReportTab);
    lbl.textContent = isReportTab ? reportMap[state.activeTab] : t("navReportsGroup");
  }

  /* Event Bindings */
  function bindEvents() {
    // Tiered Navigation Tabs & Grouped Reports Menu
    const btnNavReports = $("btnNavReports");
    const navReportsMenu = $("navReportsMenu");
    if (btnNavReports && navReportsMenu) {
      btnNavReports.addEventListener("click", (e) => {
        e.stopPropagation();
        closeDatePicker();
        closeMonthPopover();
        closeYearPopover();
        const nextOpen = !navReportsMenu.classList.contains("open");
        navReportsMenu.classList.toggle("open", nextOpen);
        btnNavReports.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      });
      document.addEventListener("click", (e) => {
        if (navReportsMenu.classList.contains("open") && !navReportsMenu.contains(e.target) && !e.target.closest("#btnNavReports")) {
          closeNavReportsMenu();
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeNavReportsMenu();
      });
    }

    function getTabDisplayName(tabId) {
      const t = TRApp.i18n.t;
      const map = {
        dashboard: t("tabDashboard"),
        portfolio: t("tabPortfolioShort"),
        period: t("tabPeriod"),
        isin: t("tabIsin"),
        closed: t("tabClosed"),
        ledger: t("tabLedger"),
        tax: t("tabTax"),
        coach: t("tabCoach"),
        market: t("tabMarket"),
      };
      return map[tabId] || tabId;
    }

    function renderNavBackBar() {
      const bar = $("navBackBar");
      const lbl = $("navBackLabel");
      const ctx = $("navBackContext");
      if (!bar || !lbl) return;
      const top = state.navBackStack[state.navBackStack.length - 1];
      if (!top || top.targetTab !== state.activeTab) {
        bar.classList.add("hidden");
        return;
      }
      const pageName = getTabDisplayName(top.fromTab);
      lbl.textContent = TRApp.i18n.t("navBackTo", { page: pageName });
      if (ctx) {
        if (top.filterDesc) {
          ctx.textContent = TRApp.i18n.t("navFilterActive", { val: top.filterDesc });
          ctx.classList.remove("hidden");
        } else {
          ctx.classList.add("hidden");
        }
      }
      bar.classList.remove("hidden");
    }

    function activateTab(target, { preserveBackStack = false } = {}) {
      if (!target) return;
      if (!preserveBackStack) state.navBackStack = [];
      state.activeTab = target;
      document.querySelectorAll(".tab[data-tab]").forEach((b) => {
        const active = b.getAttribute("data-tab") === target;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll(".tab-panel").forEach((p) => {
        p.classList.toggle("active", p.id === `tab-${target}`);
      });
      updateNavReportsTriggerLabel();
      closeNavReportsMenu();
      renderNavBackBar();
      if (TRApp.extensionsUI && TRApp.extensionsUI.onTabActivated) {
        TRApp.extensionsUI.onTabActivated(target);
      }
    }

    function navigateWithBack(targetTab, { filterDesc = "", onReturn = null } = {}) {
      const fromTab = state.activeTab || "dashboard";
      state.navBackStack.push({ fromTab, targetTab, filterDesc, onReturn });
      activateTab(targetTab, { preserveBackStack: true });
    }

    const btnNavBack = $("btnNavBack");
    if (btnNavBack) {
      btnNavBack.addEventListener("click", () => {
        const entry = state.navBackStack.pop();
        if (!entry) return;
        if (typeof entry.onReturn === "function") entry.onReturn();
        activateTab(entry.fromTab, { preserveBackStack: state.navBackStack.length > 0 });
        renderAll();
      });
    }

    document.querySelectorAll(".tab[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-tab");
        activateTab(target, { preserveBackStack: false });
      });
    });

    // Dates: Manual Text Entry + Custom Calendar Date Picker
    ["start", "end"].forEach((which) => {
      const inp = $(which === "start" ? "inputStartDate" : "inputEndDate");
      if (!inp) return;
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          applyManualDateInput(which);
          inp.blur();
        } else if (e.key === "Escape") {
          inp.value = formatDateForInput(which === "start" ? state.startDate : state.endDate);
          closeDatePicker();
          inp.blur();
        }
      });
      inp.addEventListener("blur", () => {
        const currentFormatted = formatDateForInput(which === "start" ? state.startDate : state.endDate);
        if (inp.value.trim() !== currentFormatted) {
          applyManualDateInput(which);
        }
      });
    });

    document.querySelectorAll(".date-picker-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const target = btn.getAttribute("data-datepicker-for");
        if (target) openDatePicker(target);
      });
    });

    const dpPop = $("datePickerPopover");
    if (dpPop) {
      dpPop.addEventListener("click", (e) => {
        e.stopPropagation();
        const navBtn = e.target.closest("[data-dp-nav]");
        if (navBtn) {
          const delta = Number(navBtn.getAttribute("data-dp-nav"));
          state.dpViewMonth += delta;
          if (state.dpViewMonth < 0) {
            state.dpViewMonth = 11;
            state.dpViewYear--;
          } else if (state.dpViewMonth > 11) {
            state.dpViewMonth = 0;
            state.dpViewYear++;
          }
          renderDatePicker();
          return;
        }
        const dayBtn = e.target.closest("[data-dp-date]");
        if (dayBtn && state.dpOpenFor) {
          const iso = dayBtn.getAttribute("data-dp-date");
          if (state.dpOpenFor === "start") {
            state.startDate = iso;
            if (state.endDate && state.startDate > state.endDate) state.endDate = iso;
          } else {
            state.endDate = iso;
            if (state.startDate && state.endDate < state.startDate) state.startDate = iso;
          }
          state.selectedMonths = [];
          closeDatePicker();
          renderAll();
          return;
        }
        if (e.target.closest("[data-dp-today]") && state.dpOpenFor) {
          const todayIso = new Date().toISOString().slice(0, 10);
          if (state.dpOpenFor === "start") {
            state.startDate = todayIso;
            if (state.endDate && state.startDate > state.endDate) state.endDate = todayIso;
          } else {
            state.endDate = todayIso;
            if (state.startDate && state.endDate < state.startDate) state.startDate = todayIso;
          }
          state.selectedMonths = [];
          closeDatePicker();
          renderAll();
          return;
        }
        if (e.target.closest("[data-dp-close]")) {
          closeDatePicker();
        }
      });
      dpPop.addEventListener("change", (e) => {
        if (e.target.id === "dpMonthSelect") {
          state.dpViewMonth = Number(e.target.value);
          renderDatePicker();
        } else if (e.target.id === "dpYearSelect") {
          state.dpViewYear = Number(e.target.value);
          renderDatePicker();
        }
      });
    }

    // Month Multi-Select Filter Popover
    const btnMonth = $("btnMonthFilter");
    const monthPop = $("monthFilterPopover");
    if (btnMonth && monthPop) {
      btnMonth.addEventListener("click", (e) => {
        e.stopPropagation();
        closeDatePicker();
        closeYearPopover();
        const nextOpen = !monthPop.classList.contains("open");
        monthPop.classList.toggle("open", nextOpen);
        btnMonth.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        if (nextOpen) renderMonthFilterUI();
      });
      monthPop.addEventListener("click", (e) => {
        e.stopPropagation();
        const mBtn = e.target.closest("[data-month-val]");
        if (mBtn) {
          const mm = mBtn.getAttribute("data-month-val");
          const set = new Set(state.selectedMonths || []);
          if (set.has(mm)) set.delete(mm);
          else set.add(mm);
          state.selectedMonths = set.size === 12 ? [] : Array.from(set).sort();
          renderAll();
          return;
        }
        const qBtn = e.target.closest("[data-quarter]");
        if (qBtn) {
          const quarters = { Q1: ["01", "02", "03"], Q2: ["04", "05", "06"], Q3: ["07", "08", "09"], Q4: ["10", "11", "12"] };
          const qm = quarters[qBtn.getAttribute("data-quarter")] || [];
          const set = new Set(state.selectedMonths || []);
          const allIn = qm.every((mm) => set.has(mm));
          if (allIn) qm.forEach((mm) => set.delete(mm));
          else qm.forEach((mm) => set.add(mm));
          state.selectedMonths = set.size === 12 ? [] : Array.from(set).sort();
          renderAll();
          return;
        }
      });
      const btnAllM = $("btnMonthSelectAll");
      if (btnAllM) {
        btnAllM.addEventListener("click", (e) => {
          e.stopPropagation();
          state.selectedMonths = [];
          renderAll();
        });
      }
      const btnClrM = $("btnMonthClear");
      if (btnClrM) {
        btnClrM.addEventListener("click", (e) => {
          e.stopPropagation();
          state.selectedMonths = [];
          renderAll();
        });
      }
    }

    // Close popovers on outside click / Escape
    const yearPop = $("yearFilterPopover");
    const btnYear = $("btnYearFilter");
    if (btnYear && yearPop) {
      btnYear.addEventListener("click", (e) => {
        e.stopPropagation();
        closeDatePicker();
        closeMonthPopover();
        const nextOpen = !yearPop.classList.contains("open");
        yearPop.classList.toggle("open", nextOpen);
        btnYear.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      });
      yearPop.addEventListener("click", (e) => {
        e.stopPropagation();
        const opt = e.target.closest("[data-year-val]");
        if (!opt) return;
        const val = opt.getAttribute("data-year-val");
        closeYearPopover();
        const dates = getAllDatesForScope(getFilteredMovements(), getFilteredOfficialPnl());
        if (!dates.length) return;
        runWithBankSwitchLoader(null, () => {
          if (val === "all") {
            state.startDate = dates[0];
            state.endDate = dates[dates.length - 1];
          } else if (/^\d{4}$/.test(val)) {
            state.startDate = `${val}-01-01`;
            state.endDate = `${val}-12-31`;
          }
          renderAll();
        });
      });
    }

    document.addEventListener("click", (e) => {
      if (dpPop && dpPop.classList.contains("open") && !dpPop.contains(e.target) && !e.target.closest(".date-picker-btn")) {
        closeDatePicker();
      }
      if (monthPop && monthPop.classList.contains("open") && !monthPop.contains(e.target) && !e.target.closest("#btnMonthFilter")) {
        closeMonthPopover();
      }
      if (yearPop && yearPop.classList.contains("open") && !yearPop.contains(e.target) && !e.target.closest("#btnYearFilter")) {
        closeYearPopover();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDatePicker();
        closeMonthPopover();
        closeYearPopover();
      }
    });

    // Date Presets
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.getAttribute("data-preset");
        const dates = getAllDatesForScope(getFilteredMovements(), getFilteredOfficialPnl());
        if (!dates.length) return;
        const maxDate = dates[dates.length - 1];
        const minDate = dates[0];
        const [y, m, d] = maxDate.split("-").map(Number);

        runWithBankSwitchLoader(null, () => {
          state.selectedMonths = [];
          if (preset === "all") {
            state.startDate = minDate;
            state.endDate = maxDate;
          } else if (preset === "30d") {
            const dt = new Date(Date.UTC(y, m - 1, d - 30));
            state.startDate = dt.toISOString().slice(0, 10);
            state.endDate = maxDate;
          } else if (preset === "90d") {
            const dt = new Date(Date.UTC(y, m - 1, d - 90));
            state.startDate = dt.toISOString().slice(0, 10);
            state.endDate = maxDate;
          }
          renderAll();
        });
      });
    });

    // Quick Add Bank & Completeness Advisor & Multi-Select Toggle in Bank Filter Strip
    const quickAddBank = $("btnQuickAddBank");
    if (quickAddBank) {
      quickAddBank.addEventListener("click", openImportModal);
    }
    const chkMulti = $("chkBankMultiSelect");
    if (chkMulti) {
      chkMulti.addEventListener("change", () => {
        state.bankMultiSelect = chkMulti.checked;
        if (!state.bankMultiSelect && state.selectedBrokers.length > 1) {
          state.selectedBrokers = [state.selectedBrokers[0]];
          saveSelectedBrokers();
        }
        runWithBankSwitchLoader(null, () => renderAll());
      });
    }

    // Secondary Data Actions dropdown menu (Export CSV / Clear Data)
    const btnDataActions = $("btnDataActions");
    const dataActionsMenu = $("dataActionsMenu");
    if (btnDataActions && dataActionsMenu) {
      const setDataMenuOpen = (open) => {
        dataActionsMenu.classList.toggle("open", open);
        btnDataActions.setAttribute("aria-expanded", open ? "true" : "false");
      };
      btnDataActions.addEventListener("click", (e) => {
        e.stopPropagation();
        if ($("colorLegendPopover")) $("colorLegendPopover").classList.remove("open");
        setDataMenuOpen(!dataActionsMenu.classList.contains("open"));
      });
      dataActionsMenu.addEventListener("click", () => setDataMenuOpen(false));
      document.addEventListener("click", (e) => {
        if (dataActionsMenu.classList.contains("open") && !dataActionsMenu.contains(e.target) && !e.target.closest("#btnDataActions")) {
          setDataMenuOpen(false);
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") setDataMenuOpen(false);
      });
    }
    const btnComp = $("btnOpenCompleteness");
    if (btnComp) btnComp.addEventListener("click", openCompletenessModal);
    const btnCloseComp = $("btnCloseCompleteness");
    if (btnCloseComp) btnCloseComp.addEventListener("click", closeCompletenessModal);
    const btnCompCont = $("btnCompContinue");
    if (btnCompCont) btnCompCont.addEventListener("click", closeCompletenessModal);
    const btnCompImp = $("btnCompImportNow");
    if (btnCompImp) {
      btnCompImp.addEventListener("click", () => {
        closeCompletenessModal();
        openImportModal();
      });
    }
    const compModal = $("completenessModal");
    if (compModal) {
      compModal.addEventListener("click", (e) => {
        if (e.target === compModal) closeCompletenessModal();
      });
    }

    // Import Modal Broker Selector
    const brokerSel = $("importBrokerSelect");
    const brokerCustom = $("importBrokerCustom");
    if (brokerSel) {
      brokerSel.addEventListener("change", () => {
        state.pendingBrokerManualOverride = true;
        if (brokerCustom) {
          const isCustom = brokerSel.value === "__CUSTOM__";
          brokerCustom.classList.toggle("hidden", !isCustom);
          if (isCustom) {
            brokerCustom.placeholder = TRApp.i18n.t("importBrokerCustomPlaceholder");
            brokerCustom.focus();
          }
        }
        const hintEl = $("importBrokerAutoHint");
        if (hintEl) hintEl.textContent = "";
        refreshImportPreview();
      });
    }
    if (brokerCustom) {
      brokerCustom.addEventListener("input", () => {
        state.pendingBrokerManualOverride = true;
        refreshImportPreview();
      });
    }

    // Cost method toggle (PMC / FIFO)
    document.querySelectorAll("[data-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.method = btn.getAttribute("data-method");
        localStorage.setItem(STORAGE_KEYS.method, state.method);
        renderAll();
      });
    });

    // Allocation toggles (delegated so they keep working after card re-ordering)
    document.addEventListener("click", (e) => {
      const allocBtn = e.target.closest("[data-alloc]");
      if (allocBtn) {
        state.allocMode = allocBtn.getAttribute("data-alloc");
        renderAll();
        return;
      }
      const histBtn = e.target.closest("[data-hist-alloc]");
      if (histBtn) {
        state.histAllocMode = histBtn.getAttribute("data-hist-alloc");
        renderAll();
      }
    });

    // Color Legend popover
    const btnLegend = $("btnColorLegend");
    const popLegend = $("colorLegendPopover");
    if (btnLegend && popLegend) {
      const setLegendOpen = (open) => {
        popLegend.classList.toggle("open", open);
        btnLegend.setAttribute("aria-expanded", open ? "true" : "false");
      };
      btnLegend.addEventListener("click", (e) => {
        e.stopPropagation();
        if ($("dataActionsMenu")) $("dataActionsMenu").classList.remove("open");
        if ($("btnDataActions")) $("btnDataActions").setAttribute("aria-expanded", "false");
        setLegendOpen(!popLegend.classList.contains("open"));
      });
      $("btnCloseLegend").addEventListener("click", () => setLegendOpen(false));
      document.addEventListener("click", (e) => {
        if (popLegend.classList.contains("open") && !popLegend.contains(e.target) && e.target !== btnLegend) {
          setLegendOpen(false);
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") setLegendOpen(false);
      });
    }

    // Theme & Language
    $("btnThemeToggle").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
    $("btnLangToggle").addEventListener("click", () => {
      const next = TRApp.i18n.getLang() === "it" ? "en" : "it";
      TRApp.i18n.setLang(next);
      applyStaticTranslations();
      renderAll();
    });

    // Import / Export / Clear Data / Guide / Welcome Actions
    $("btnOpenImport").addEventListener("click", openImportModal);
    $("btnCloseModal").addEventListener("click", closeImportModal);
    $("btnCancelImport").addEventListener("click", closeImportModal);
    $("importModal").addEventListener("click", (e) => {
      if (e.target === $("importModal")) closeImportModal();
    });

    $("btnClearData").addEventListener("click", () => {
      const allBrokers = getAllBrokers();
      if (state.selectedBrokers.length > 0 && allBrokers.length > state.selectedBrokers.length) {
        const label = state.selectedBrokers.join(", ");
        if (!confirm(TRApp.i18n.t("clearBankConfirm", { banks: label }))) return;
        const defBroker = (TRApp.parser && TRApp.parser.DEFAULT_BROKER) || "Trade Republic";
        const toDrop = new Set(state.selectedBrokers);
        const remaining = state.movements.filter((m) => !toDrop.has((m && m.broker) || defBroker));
        const remPnl = {
          periods: (state.officialPnl.periods || []).filter((p) => !toDrop.has(p.broker || "Fineco")),
          trades: (state.officialPnl.trades || []).filter((t) => !toDrop.has(t.broker || "Fineco")),
        };
        const remTax = {
          periods: ((state.officialTax && state.officialTax.periods) || []).filter((p) => !toDrop.has(p.broker || "Fineco")),
          entries: ((state.officialTax && state.officialTax.entries) || []).filter((e) => !toDrop.has(e.broker || "Fineco")),
        };
        const remBal = { ...(state.accountBalances || {}) };
        toDrop.forEach((b) => { delete remBal[b]; });
        state.selectedBrokers = [];
        saveSelectedBrokers();
        if (remaining.length === 0 && remPnl.trades.length === 0 && remTax.entries.length === 0) {
          clearLoadedMovements();
        } else {
          saveOfficialPnl(remPnl);
          saveOfficialTax(remTax);
          saveAccountBalances(remBal);
          saveMovements(remaining, remaining.length > 0 || remPnl.trades.length > 0);
          setAutoDateRangeFromData(remaining);
        }
        renderAll();
        showToast(TRApp.i18n.t("toastBankRemoved", { banks: label }));
        return;
      }
      if (!confirm(TRApp.i18n.t("clearDataConfirm"))) return;
      clearLoadedMovements();
      renderAll();
      showToast(TRApp.i18n.t("toastCleared"));
    });

    const triggerTemplateDownload = () => {
      const csv = TRApp.parser.exportToCSV(TEMPLATE_CSV_ROWS);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vantage-template.csv";
      a.click();
      URL.revokeObjectURL(url);
    };

    $("btnExportCsv").addEventListener("click", () => {
      const toExport = getFilteredMovements();
      if (!toExport.length) return;
      const csv = TRApp.parser.exportToCSV(toExport);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const scopeSlug =
        state.selectedBrokers.length === 1
          ? state.selectedBrokers[0].toLowerCase().replace(/[^a-z0-9]+/g, "-")
          : "portfolio";
      a.download = `${scopeSlug}-movimenti-${state.endDate || "export"}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(TRApp.i18n.t("toastExported"));
    });

    $("btnDownloadTemplate").addEventListener("click", triggerTemplateDownload);
    $("btnWelcomeTemplate").addEventListener("click", triggerTemplateDownload);
    $("btnWelcomePaste").addEventListener("click", () => {
      openImportModal();
      setTimeout(() => $("csvPasteInput").focus(), 60);
    });
    $("btnOpenGuide").addEventListener("click", () => openOnboarding(0));
    $("btnWelcomeGuide").addEventListener("click", () => openOnboarding(0));

    // Welcome Dropzone
    const wdz = $("welcomeDropzone");
    if (wdz) {
      wdz.addEventListener("click", () => $("csvFileInput").click());
      wdz.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          $("csvFileInput").click();
        }
      });
      wdz.addEventListener("dragover", (e) => {
        e.preventDefault();
        wdz.classList.add("dragover");
      });
      wdz.addEventListener("dragleave", () => wdz.classList.remove("dragover"));
      wdz.addEventListener("drop", (e) => {
        e.preventDefault();
        wdz.classList.remove("dragover");
        if (e.dataTransfer.files && e.dataTransfer.files.length) handleFileList(e.dataTransfer.files);
      });
    }

    // Onboarding Tutorial Controls
    $("btnOnbSkip").addEventListener("click", () => closeOnboarding(true));
    $("btnOnbPrev").addEventListener("click", () => {
      if (state.onboardingStep > 0) {
        state.onboardingStep--;
        renderOnboardingStep();
      }
    });
    $("btnOnbNext").addEventListener("click", () => {
      if (state.onboardingStep < ONBOARDING_STEPS.length - 1) {
        state.onboardingStep++;
        renderOnboardingStep();
      } else {
        closeOnboarding(true);
        if (!state.movements.length) {
          openImportModal();
        }
      }
    });
    $("onbDots").addEventListener("click", (e) => {
      const dot = e.target.closest("[data-onb-goto]");
      if (!dot) return;
      state.onboardingStep = Number(dot.getAttribute("data-onb-goto"));
      renderOnboardingStep();
    });
    $("onboardingModal").addEventListener("click", (e) => {
      if (e.target === $("onboardingModal")) closeOnboarding(true);
    });

    // Dropzone inside modal
    const dz = $("modalDropzone");
    dz.addEventListener("click", () => $("csvFileInput").click());
    $("csvFileInput").addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length) handleFileList(e.target.files);
    });
    dz.addEventListener("dragover", (e) => {
      e.preventDefault();
      dz.classList.add("dragover");
    });
    dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
    dz.addEventListener("drop", (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files.length) handleFileList(e.dataTransfer.files);
    });

    $("btnParsePaste").addEventListener("click", () => {
      const txt = $("csvPasteInput").value.trim();
      if (txt) processIncomingCsvText(txt);
    });

    $("btnConfirmImport").addEventListener("click", () => {
      const hasPendingMoves = state.pendingMovements.length > 0;
      const hasPendingPnl = state.pendingOfficialPnlBundles && state.pendingOfficialPnlBundles.length > 0;
      const hasPendingTax = state.pendingOfficialTaxBundles && state.pendingOfficialTaxBundles.length > 0;
      if (!hasPendingMoves && !hasPendingPnl && !hasPendingTax) return;

      const mode = document.querySelector('input[name="importMode"]:checked')?.value || "replace";
      setImportLoading(true, TRApp.i18n.t("importingLabel"));

      // Yield a paint frame so the spinner is immediately visible during heavy multi-year merges & renders
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            let importedCount = 0;

            if (hasPendingMoves) {
              let finalMovements;
              if (mode === "append" && state.isCustomData) {
                const res = TRApp.parser.deduplicateMerge(state.movements, state.pendingMovements);
                finalMovements = res.merged;
                importedCount = res.added;
                if (state.selectedBrokers.length > 0) {
                  const newBrokers = new Set(state.pendingMovements.map((m) => m.broker || "Trade Republic"));
                  newBrokers.forEach((b) => {
                    if (!state.selectedBrokers.includes(b)) state.selectedBrokers.push(b);
                  });
                  saveSelectedBrokers();
                }
              } else {
                finalMovements = state.pendingMovements.slice();
                importedCount = finalMovements.length;
                state.selectedBrokers = [];
                saveSelectedBrokers();
              }
              saveMovements(finalMovements, true);
              if (state.pendingAccountBalances && Object.keys(state.pendingAccountBalances).length > 0) {
                const nextBal = mode === "replace" ? { ...state.pendingAccountBalances } : { ...(state.accountBalances || {}), ...state.pendingAccountBalances };
                saveAccountBalances(nextBal);
                state.pendingAccountBalances = {};
              }
            }

            let pnlTradesAdded = 0;
            let pnlTotalEur = 0;
            if (hasPendingPnl) {
              let nextStore = mode === "replace" ? { periods: [], trades: [] } : state.officialPnl;
              state.pendingOfficialPnlBundles.forEach((bundle) => {
                const merged = TRApp.parser.deduplicateMergeOfficialPnl(nextStore, bundle);
                nextStore = merged.store;
              });
              pnlTradesAdded = nextStore.trades.length;
              pnlTotalEur = nextStore.periods.reduce((s, p) => s + (p.totalPlEur || 0), 0);
              saveOfficialPnl(nextStore);
              state.isCustomData = true;
              try {
                localStorage.setItem(STORAGE_KEYS.isCustom, "1");
              } catch {
                // ignore
              }
              state.pendingOfficialPnlBundles = [];
            }

            let taxEntriesAdded = 0;
            let taxTotalEur = 0;
            let taxLatestRes = 0;
            if (hasPendingTax) {
              let nextTaxStore = mode === "replace" && hasPendingMoves ? { periods: [], entries: [] } : state.officialTax;
              state.pendingOfficialTaxBundles.forEach((bundle) => {
                const merged = TRApp.parser.deduplicateMergeOfficialTax(nextTaxStore, bundle);
                nextTaxStore = merged.store;
              });
              taxEntriesAdded = nextTaxStore.entries.length;
              taxTotalEur = nextTaxStore.periods.reduce((s, p) => s + (p.totalTaxEur || 0), 0);
              taxLatestRes =
                nextTaxStore.entries.length > 0
                  ? nextTaxStore.entries[nextTaxStore.entries.length - 1].minusDaRecuperareEur || 0
                  : 0;
              saveOfficialTax(nextTaxStore);
              state.pendingOfficialTaxBundles = [];
            }

            syncSelectedBrokersWithData();
            setAutoDateRangeFromData();
            closeImportModal();
            renderAll();

            if (hasPendingTax && !hasPendingMoves && !hasPendingPnl) {
              showToast(
                TRApp.i18n.t("toastOfficialTaxImported", {
                  n: taxEntriesAdded,
                  tax: TRApp.i18n.formatCurrency(taxTotalEur),
                  res: TRApp.i18n.formatCurrency(taxLatestRes),
                })
              );
            } else if (hasPendingPnl && !hasPendingMoves && !hasPendingTax) {
              showToast(
                TRApp.i18n.t("toastOfficialPnlImported", {
                  n: pnlTradesAdded,
                  pl: TRApp.i18n.formatCurrency(pnlTotalEur, true),
                })
              );
            } else if (hasPendingMoves && (hasPendingPnl || hasPendingTax)) {
              const extraParts = [];
              if (hasPendingPnl) extraParts.push(`${pnlTradesAdded} P&L`);
              if (hasPendingTax) extraParts.push(`${taxEntriesAdded} Zainetto`);
              showToast(
                TRApp.i18n.t("toastImportedCombinedReports", {
                  n: importedCount,
                  extra: extraParts.join(" + "),
                })
              );
            } else {
              showToast(TRApp.i18n.t("toastImported", { n: importedCount }));
            }
            refreshLiveQuotes({ force: false, silent: true });

            // Proactively open Data Completeness Advisor if importing movements left warnings
            if (hasPendingMoves) {
              const rep = analyzeDataCompleteness();
              if (rep.issues.some((x) => x.severity === "warn")) {
                openCompletenessModal();
              }
            }
          } finally {
            setImportLoading(false);
          }
        }, 25);
      });
    });

    // Global drag & drop CSV anywhere on page
    let dragCounter = 0;
    window.addEventListener("dragenter", (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
        dragCounter++;
        $("dropOverlay").classList.add("visible");
      }
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("dragleave", () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) $("dropOverlay").classList.remove("visible");
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragCounter = 0;
      $("dropOverlay").classList.remove("visible");
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        handleFileList(e.dataTransfer.files);
      }
    });

    // Searches & filters
    $("searchIsin").addEventListener("input", (e) => {
      state.searchIsin = e.target.value;
      renderAll();
    });
    $("searchClosed").addEventListener("input", (e) => {
      state.searchClosed = e.target.value;
      renderAll();
    });
    $("closedOutcomeFilter").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-outcome]");
      if (!btn) return;
      state.closedOutcome = btn.getAttribute("data-outcome");
      $("closedOutcomeFilter").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderAll();
    });
    $("searchLedger").addEventListener("input", (e) => {
      state.searchLedger = e.target.value;
      renderAll();
    });
    $("ledgerCatFilter").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.ledgerCategory = btn.getAttribute("data-cat");
      $("ledgerCatFilter").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderAll();
    });

    // Inline bank rename: double-click chip & keyboard Enter/Escape
    document.addEventListener("dblclick", (e) => {
      const chip = e.target.closest(".js-bank-chip");
      if (!chip) return;
      const target = chip.getAttribute("data-broker");
      if (!target || target === "__ALL__") return;
      state.renamingBank = target;
      renderBankFilterBar();
    });

    document.addEventListener("keydown", (e) => {
      const inp = e.target && e.target.closest ? e.target.closest(".js-bank-rename-input") : null;
      if (!inp) return;
      const wrap = inp.closest(".bank-rename-wrap");
      const oldName = wrap && wrap.getAttribute("data-rename-old");
      if (e.key === "Enter") {
        e.preventDefault();
        if (oldName) renameBank(oldName, inp.value);
      } else if (e.key === "Escape") {
        e.preventDefault();
        state.renamingBank = null;
        renderBankFilterBar();
      }
    });

    // Delegated events: bank filter chips, completeness dialog actions, table sorting, ISIN drill-down, price editing
    document.addEventListener("click", (e) => {
      const gotoTax = e.target.closest(".js-comp-goto-tax");
      if (gotoTax) {
        closeCompletenessModal();
        navigateWithBack("tax", { filterDesc: TRApp.i18n.t("compTitle") });
        return;
      }

      const delPnl = e.target.closest(".js-del-pnl-period");
      if (delPnl) {
        const idx = Number(delPnl.getAttribute("data-pnl-idx"));
        const periods = (state.officialPnl.periods || []).slice();
        const removed = periods.splice(idx, 1)[0];
        if (removed) {
          const trades = (state.officialPnl.trades || []).filter(
            (t) => !(t.broker === removed.broker && t.date >= removed.from && t.date <= removed.to)
          );
          saveOfficialPnl({ periods, trades });
          renderAll();
          renderCompletenessModal();
        }
        return;
      }

      const delTax = e.target.closest(".js-del-tax-period");
      if (delTax) {
        const idx = Number(delTax.getAttribute("data-tax-idx"));
        const periods = ((state.officialTax && state.officialTax.periods) || []).slice();
        const removed = periods.splice(idx, 1)[0];
        if (removed) {
          const entries = ((state.officialTax && state.officialTax.entries) || []).filter(
            (en) => !((en.broker || "Fineco") === (removed.broker || "Fineco") && en.date >= removed.from && en.date <= removed.to)
          );
          saveOfficialTax({ periods, entries });
          renderAll();
          renderCompletenessModal();
        }
        return;
      }

      const bankEditBtn = e.target.closest(".js-bank-edit-btn");
      if (bankEditBtn) {
        e.stopPropagation();
        const oldName = bankEditBtn.getAttribute("data-edit-broker");
        if (oldName) {
          state.renamingBank = oldName;
          renderBankFilterBar();
        }
        return;
      }

      const bankRenameSave = e.target.closest(".js-bank-rename-save");
      if (bankRenameSave) {
        e.stopPropagation();
        const wrap = bankRenameSave.closest(".bank-rename-wrap");
        const oldName = wrap && wrap.getAttribute("data-rename-old");
        const inp = wrap && wrap.querySelector(".js-bank-rename-input");
        if (oldName && inp) renameBank(oldName, inp.value);
        return;
      }

      const bankRenameCancel = e.target.closest(".js-bank-rename-cancel");
      if (bankRenameCancel) {
        e.stopPropagation();
        state.renamingBank = null;
        renderBankFilterBar();
        return;
      }

      if (state.renamingBank && !e.target.closest(".bank-rename-wrap")) {
        state.renamingBank = null;
        renderBankFilterBar();
      }

      const bankChip = e.target.closest(".js-bank-chip");
      if (bankChip) {
        const target = bankChip.getAttribute("data-broker");
        const allNames = getAllBrokers().map((b) => b.name);
        if (allNames.length <= 1) return;

        runWithBankSwitchLoader(bankChip, () => {
          if (target === "__ALL__") {
            state.selectedBrokers = [];
          } else if (!state.bankMultiSelect) {
            // Single-select mode (default): clicking any bank ALWAYS shows ONLY that single bank
            state.selectedBrokers = [target];
          } else {
            // Multi-select mode: toggle individual bank checkboxes freely
            if (state.selectedBrokers.length === 0) {
              // Starting from "All" checked -> uncheck this bank (keep all others)
              state.selectedBrokers = allNames.filter((n) => n !== target);
            } else if (state.selectedBrokers.includes(target)) {
              state.selectedBrokers = state.selectedBrokers.filter((b) => b !== target);
            } else {
              state.selectedBrokers = [...state.selectedBrokers, target];
              if (state.selectedBrokers.length >= allNames.length) {
                state.selectedBrokers = [];
              }
            }
          }
          saveSelectedBrokers();
          setAutoDateRangeFromData();
          renderAll();
        });
        return;
      }

      const th = e.target.closest("th[data-sort-table]");
      if (th) {
        const tbl = th.getAttribute("data-sort-table");
        const col = th.getAttribute("data-sort-col");
        const cur = state.sortState[tbl];
        if (cur.col === col) cur.dir = cur.dir === "asc" ? "desc" : "asc";
        else {
          cur.col = col;
          cur.dir = "desc";
        }
        renderAll();
        return;
      }

      const isinRow = e.target.closest(".js-isin-row");
      if (isinRow) {
        const isin = isinRow.getAttribute("data-isin") || "";
        const titleCell = isinRow.querySelector("strong");
        const titleTxt = titleCell ? titleCell.textContent.trim() : isin;
        const prevSearch = state.searchClosed;
        const prevOutcome = state.closedOutcome;
        state.searchClosed = isin;
        state.closedOutcome = "all";
        $("searchClosed").value = isin;
        const outcomeBtns = document.querySelectorAll("#closedOutcomeFilter .seg-btn");
        outcomeBtns.forEach((b) => b.classList.toggle("active", b.getAttribute("data-outcome") === "all"));
        navigateWithBack("closed", {
          filterDesc: isin && titleTxt !== isin ? `${titleTxt} (${isin})` : titleTxt,
          onReturn: () => {
            state.searchClosed = prevSearch;
            state.closedOutcome = prevOutcome;
            if ($("searchClosed")) $("searchClosed").value = prevSearch;
            outcomeBtns.forEach((b) => b.classList.toggle("active", b.getAttribute("data-outcome") === prevOutcome));
          },
        });
        renderAll();
        return;
      }

      const resetBtn = e.target.closest(".js-reset-price");
      if (resetBtn) {
        const isin = resetBtn.getAttribute("data-isin");
        delete state.customPrices[isin];
        savePrices();
        renderAll();
        return;
      }

      const refreshBtn = e.target.closest(".js-refresh-quotes");
      if (refreshBtn) {
        refreshLiveQuotes({ force: true, silent: false });
        return;
      }

      const toggleSettingsBtn = e.target.closest(".js-toggle-quote-settings");
      if (toggleSettingsBtn && TRApp.quoteTracker) {
        TRApp.quoteTracker.setSettingsOpen(!TRApp.quoteTracker.isSettingsOpen());
        renderAll();
        return;
      }

      const saveWorkerBtn = e.target.closest(".js-save-quote-worker");
      if (saveWorkerBtn && TRApp.quoteTracker) {
        const panel = saveWorkerBtn.closest(".quote-config-panel");
        const input = panel ? panel.querySelector(".js-quote-worker-url") : null;
        const rawUrl = input ? input.value.trim() : "";
        if (!rawUrl) {
          TRApp.quoteTracker.setWorkerUrl("");
          TRApp.quoteTracker.setSettingsOpen(false);
          renderAll();
          return;
        }
        saveWorkerBtn.disabled = true;
        TRApp.quoteTracker.testWorkerHealth(rawUrl).then((check) => {
          saveWorkerBtn.disabled = false;
          if (check && check.ok) {
            TRApp.quoteTracker.setWorkerUrl(rawUrl);
            TRApp.quoteTracker.setSettingsOpen(false);
            showToast(TRApp.i18n.t("quoteWorkerSaved"));
            renderAll();
            refreshLiveQuotes({ force: true, silent: false });
          } else {
            showToast(TRApp.i18n.t("quoteWorkerTestFailed", { err: (check && check.error) || "error" }));
          }
        });
        return;
      }
    });

    document.addEventListener("change", (e) => {
      const inp = e.target.closest(".js-price-input");
      if (inp) {
        const isin = inp.getAttribute("data-isin");
        const val = parseFloat(inp.value);
        if (Number.isFinite(val) && val > 0) {
          state.customPrices[isin] = val;
        } else {
          delete state.customPrices[isin];
        }
        savePrices();
        renderAll();
      }
    });
  }

  /* Init */
  document.addEventListener("DOMContentLoaded", () => {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) || "light";
    applyTheme(savedTheme);
    loadState();
    applyStaticTranslations();
    bindEvents();
    if (TRApp.dashboardLayout && TRApp.dashboardLayout.init) {
      TRApp.dashboardLayout.init(renderAll);
    }
    if (TRApp.extensionsUI && TRApp.extensionsUI.init) {
      TRApp.extensionsUI.init({
        getState: () => state,
        reRender: renderAll,
        showToast,
      });
    }
    if (TRApp.feedback && TRApp.feedback.init) {
      TRApp.feedback.init({ showToast });
    }
    renderAll();
    if (TRApp.quoteTracker && TRApp.quoteTracker.isConfigured() && state.movements.length > 0) {
      refreshLiveQuotes({ force: false, silent: true });
    }
    if (!localStorage.getItem(STORAGE_KEYS.onboardingDone)) {
      openOnboarding(0);
    }
  });
})(window);
