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
    method: localStorage.getItem(STORAGE_KEYS.method) || "PMC",
    activeTab: "dashboard",
    allocMode: "class", // "class" | "asset"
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
    pendingMovements: [],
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
      const isCustom = localStorage.getItem(STORAGE_KEYS.isCustom) === "1";
      const savedMovements = localStorage.getItem(STORAGE_KEYS.movements);
      if (isCustom && savedMovements) {
        const parsed = JSON.parse(savedMovements);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.movements = parsed;
          state.isCustomData = true;
          setAutoDateRangeFromData();
          return;
        }
      }
    } catch {
      // start empty
    }

    state.movements = [];
    state.isCustomData = false;
    state.startDate = "";
    state.endDate = "";
  }

  function clearLoadedMovements() {
    state.movements = [];
    state.isCustomData = false;
    state.startDate = "";
    state.endDate = "";
    localStorage.removeItem(STORAGE_KEYS.movements);
    localStorage.removeItem(STORAGE_KEYS.isCustom);
  }

  function saveMovements(movements, isCustom) {
    state.movements = movements;
    state.isCustomData = isCustom;
    localStorage.setItem(STORAGE_KEYS.movements, JSON.stringify(movements));
    localStorage.setItem(STORAGE_KEYS.isCustom, isCustom ? "1" : "0");
  }

  function savePrices() {
    localStorage.setItem(STORAGE_KEYS.prices, JSON.stringify(state.customPrices));
  }

  function setAutoDateRangeFromData() {
    if (!state.movements.length) return;
    const dates = state.movements.map((m) => m.date).sort();
    state.startDate = dates[0];
    state.endDate = dates[dates.length - 1];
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
    $("dropOverlayText").textContent = t("dropOverlayText");
    $("btnLangToggle").textContent = TRApp.i18n.getLang().toUpperCase();
    $("searchIsin").placeholder = t("searchPlaceholder");
    $("searchClosed").placeholder = t("searchPlaceholder");
    $("searchLedger").placeholder = t("searchPlaceholder");
    $("csvPasteInput").placeholder = t("pastePlaceholder");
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
    const hasData = state.movements.length > 0;

    // Toggle Welcome screen vs Active Workspace
    $("welcomeScreen").classList.toggle("hidden", hasData);
    $("appWorkspace").classList.toggle("hidden", !hasData);
    $("subbar").classList.toggle("hidden", !hasData);
    $("btnExportCsv").classList.toggle("hidden", !hasData);
    $("btnClearData").classList.toggle("hidden", !hasData);

    if (!hasData) return;

    // Sync date inputs, year selector & cost method pills
    $("inputStartDate").value = state.startDate;
    $("inputEndDate").value = state.endDate;
    renderYearFilterOptions();

    document.querySelectorAll("[data-method]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-method") === state.method);
    });

    const qt = TRApp.quoteTracker;
    const analytics = TRApp.engine.computeAnalytics(state.movements, {
      startDate: state.startDate,
      endDate: state.endDate,
      method: state.method,
      customPrices: state.customPrices,
      livePrices: qt ? qt.getLivePricesMap() : {},
      etfPriceHistory: {},
      etfPriceHistoryByIsin: qt ? qt.getHistoryByIsin() : {},
    });
    state.lastAnalytics = analytics;

    const portBtn = $("btnPortfolioRefreshQuotes");
    if (portBtn && qt) {
      const busy = qt.isLoading();
      portBtn.disabled = busy;
      const ic = portBtn.querySelector(".js-refresh-icon");
      if (ic) ic.classList.toggle("is-spinning", busy);
      const sp = portBtn.querySelector("span");
      if (sp) sp.textContent = busy ? t("quoteRefreshing") : t("quoteRefreshBtn");
    }

    renderDashboard(analytics);
    renderPeriodSummary(analytics);
    renderOpenPortfolio(analytics);
    renderIsinSummary(analytics);
    renderClosedTrades(analytics);
    renderLedger(analytics);
    if (TRApp.extensionsUI && TRApp.extensionsUI.render) {
      TRApp.extensionsUI.render(analytics, state);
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

  /* TAB 1: Dashboard (Customizable Drag-and-Drop KPI & Chart Zones) */
  function renderDashboard(a) {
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
        ? TRApp.tradeCoach.computeHoldingPeriods(state.movements, a.startDate, a.endDate, a.method)
        : [];
    const avgHoldingDays =
      holdingRows.length > 0 ? holdingRows.reduce((s, h) => s + h.holdingDays, 0) / holdingRows.length : 0;
    const dd =
      TRApp.tradeCoach && TRApp.tradeCoach.computeRealizedDrawdown
        ? TRApp.tradeCoach.computeRealizedDrawdown(a.closedInPeriod)
        : { maxDrawdownEur: 0 };

    const kpiDataMap = {
      netGain: {
        primary: true,
        label: t("kpiNetGain"),
        value: i18n.formatCurrency(p.netGainTrading),
        sub: t("kpiNetGainSub"),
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
        sub: t("kpiInvestedSub", {
          stocks: i18n.formatCurrency(p.openStocksInvested),
          etf: i18n.formatCurrency(p.openEtfInvested),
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
      cashEst: {
        label: t("kpiCashEst"),
        value: i18n.formatCurrency(p.estimatedCashBalance),
        sub: t("kpiCashEstSub"),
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

    // Render Zone 1: KPIs
    const kpiZone = $("dashboardKpiZone");
    if (layout.kpis.length === 0) {
      kpiZone.innerHTML = `<div class="zone-empty-placeholder">${lang === "en" ? "No KPI cards selected. Click «+ Add KPI» above." : "Nessun riquadro KPI attivo. Clicca «+ Aggiungi KPI» qui sopra."}</div>`;
    } else {
      kpiZone.innerHTML = layout.kpis
        .map((id, idx) => {
          const c = kpiDataMap[id];
          if (!c) return "";
          const editBar = dl.buildEditControlsHtml("kpi", id, idx, layout.kpis.length);
          const cardCls = c.primary ? "kpi-card" : "kpi-card kpi-card-secondary";
          return `
          <div class="${cardCls}" data-card-id="${id}" style="--accent:${c.accent}">
            ${editBar}
            <div class="kpi-label">${escapeHtml(c.label)}</div>
            <div class="kpi-value ${c.valCls || ""}">${escapeHtml(c.value)}</div>
            <div class="kpi-sub">${escapeHtml(c.sub)}</div>
          </div>`;
        })
        .join("");
    }
    dl.attachZoneDnD(kpiZone, "kpi");

    // Render Zone 2: Charts & Widgets
    const chartZone = $("dashboardChartZone");
    if (layout.charts.length === 0) {
      chartZone.innerHTML = `<div class="zone-empty-placeholder">${lang === "en" ? "No charts selected. Click «+ Add Chart» above." : "Nessun grafico attivo. Clicca «+ Aggiungi Grafico» qui sopra."}</div>`;
      return;
    }

    const chartShellMeta = {
      equity: { title: t("chartEquityTitle"), sub: t("chartEquitySub"), boxCls: "chart-box" },
      returnLine: { title: t("chartReturnTitle"), sub: t("chartReturnSub"), boxCls: "chart-box" },
      monthlyBar: { title: t("chartMonthlyTitle"), sub: t("chartMonthlySub"), boxCls: "chart-box" },
      waterfall: { title: t("chartWaterfallTitle"), sub: t("chartWaterfallSub"), boxCls: "chart-box" },
      allocation: {
        title: t("chartAllocationTitle"),
        sub: t("chartAllocationSub"),
        boxCls: "chart-box chart-box-donut",
        extraHeader: `<div class="seg-group">
          <button type="button" class="seg-btn ${state.allocMode === "class" ? "active" : ""}" data-alloc="class">${escapeHtml(t("allocByClass"))}</button>
          <button type="button" class="seg-btn ${state.allocMode === "asset" ? "active" : ""}" data-alloc="asset">${escapeHtml(t("allocByAsset"))}</button>
        </div>`,
      },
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
      capitalArea: { title: t("chartCapitalTitle"), sub: t("chartCapitalSub"), boxCls: "chart-box" },
    };

    chartZone.innerHTML = layout.charts
      .map((id, idx) => {
        const meta = chartShellMeta[id];
        if (!meta) return "";
        const editBar = dl.buildEditControlsHtml("chart", id, idx, layout.charts.length);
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
    layout.charts.forEach((id) => {
      const el = $(`dashCardBody_${id}`);
      if (!el) return;
      if (id === "equity") TRApp.charts.renderEquityCurveChart(el, a.charts.equityCurve, i18n);
      else if (id === "returnLine") TRApp.charts.renderReturnLineChart(el, a.charts.returnTimeline, i18n);
      else if (id === "monthlyBar") TRApp.charts.renderMonthlyBarChart(el, a.charts.monthlyBars, i18n);
      else if (id === "waterfall") TRApp.charts.renderWaterfallChart(el, a.charts.waterfall, i18n);
      else if (id === "allocation") {
        const allocSlices = state.allocMode === "class" ? a.charts.allocationByClass : a.charts.allocationByAsset;
        TRApp.charts.renderDonutChart(el, allocSlices, i18n);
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
                    <div class="etf-item-isin">${escapeHtml(etf.isin)} · ${i18n.formatNumber(etf.shares, 4)} ${t("colShares").toLowerCase()}</div>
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
        TRApp.charts.renderIsinBarChart(el, a.isinSummary, i18n);
      } else if (id === "tradePl") {
        TRApp.charts.renderTradePlBarChart(el, a.closedInPeriod, i18n);
      } else if (id === "capitalArea") {
        TRApp.charts.renderCapitalAreaChart(el, a.charts.capitalTimeline, i18n);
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

    const interestRows = [
      { label: t("rowInterestGross"), val: p.interestGross, cls: clsPassive(p.interestGross) },
      { label: t("rowInterestTax"), val: p.interestTax, cls: clsCost(p.interestTax) },
      { label: t("rowInterestNet"), val: p.interestNet, cls: clsPassive(p.interestNet), highlight: true },
      ...(p.dividendsNet !== 0 ? [{ label: t("rowDividendsNet"), val: p.dividendsNet, cls: clsPassive(p.dividendsNet) }] : []),
    ];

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

  /* TAB 3: Portafoglio Aperto */
  function renderOpenPortfolio(a) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const list = a.openPositions;

    const cfgHost = $("portfolioQuoteConfig");
    if (cfgHost) {
      const html = buildQuoteConfigPanelHtml();
      cfgHost.innerHTML = html ? `<div style="padding:12px 18px 0">${html}</div>` : "";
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
              <td><strong>${escapeHtml(p.title)}</strong></td>
              <td><span class="badge ${badgeCls}">${p.assetClass === "FUND" ? "ETF" : "STOCK"}</span></td>
              <td class="num">${i18n.formatNumber(p.shares, 4)}</td>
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
  function renderIsinSummary(a) {
    const i18n = TRApp.i18n;
    const t = i18n.t;
    const lang = i18n.getLang();
    const dayUnit = lang === "en" ? "d" : "g";
    const q = state.searchIsin.trim().toLowerCase();

    // Compute per-ISIN holding periods via TradeCoach helper (read-only)
    const holdingList =
      TRApp.tradeCoach && TRApp.tradeCoach.computeHoldingPeriods
        ? TRApp.tradeCoach.computeHoldingPeriods(state.movements, a.startDate, a.endDate, a.method)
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

    if (rows.length === 0) {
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
              <td class="mono">${escapeHtml(r.date)}</td>
              <td><strong>${escapeHtml(r.title)}</strong></td>
              <td class="mono">${escapeHtml(r.isin)}</td>
              <td class="num">${i18n.formatNumber(r.shares, 6)}</td>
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
      if (q && !m.title.toLowerCase().includes(q) && !(m.isin || "").toLowerCase().includes(q) && !m.type.toLowerCase().includes(q)) return false;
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

    const typeBadge = (type) => {
      if (type === "BUY") return `<span class="badge badge-demo">BUY</span>`;
      if (type === "SELL") return `<span class="badge badge-success">SELL</span>`;
      if (type === "INTEREST_PAYMENT") return `<span class="badge badge-purple">INTEREST</span>`;
      if (type === "TRANSFER_INBOUND") return `<span class="badge badge-success">DEPOSIT</span>`;
      if (type === "TRANSFER_OUTBOUND") return `<span class="badge badge-danger">WITHDRAWAL</span>`;
      return `<span class="badge badge-neutral">${escapeHtml(type)}</span>`;
    };

    const th = (key, label, isNum = true) => {
      const arrow = col === key ? (dir === "asc" ? " ▲" : " ▼") : "";
      return `<th class="sortable ${isNum ? "num" : ""}" data-sort-table="ledger" data-sort-col="${key}">${escapeHtml(label)}${arrow}</th>`;
    };

    $("tableLedger").innerHTML = `
      <thead>
        <tr>
          ${th("date", t("colDate"), false)}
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
              <td class="mono">${escapeHtml(m.date)}</td>
              <td><span class="badge badge-neutral">${escapeHtml(m.category)}</span></td>
              <td>${typeBadge(m.type)}</td>
              <td>${escapeHtml(m.assetClass || "—")}</td>
              <td><strong>${escapeHtml(m.title)}</strong></td>
              <td class="mono">${escapeHtml(m.isin || "—")}</td>
              <td class="num">${m.shares ? i18n.formatNumber(m.shares, 4) : "—"}</td>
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

  function renderYearFilterOptions() {
    const sel = $("selectYearFilter");
    if (!sel) return;
    const t = TRApp.i18n.t;
    const years = Array.from(new Set(state.movements.map((m) => m.date.slice(0, 4)))).sort().reverse();
    const dates = state.movements.map((m) => m.date).sort();
    const minDate = dates[0] || "";
    const maxDate = dates[dates.length - 1] || "";

    let currentVal = "custom";
    if (state.startDate === minDate && state.endDate === maxDate) {
      currentVal = "all";
    } else {
      const matchedYear = years.find((yr) => state.startDate === `${yr}-01-01` && state.endDate === `${yr}-12-31`);
      if (matchedYear) currentVal = matchedYear;
    }

    const opts = [
      `<option value="all">${escapeHtml(t("allYears"))}</option>`,
      ...years.map((yr) => `<option value="${yr}">${yr}</option>`),
      ...(currentVal === "custom" ? [`<option value="custom">${escapeHtml(t("customPeriod"))}</option>`] : []),
    ];
    sel.innerHTML = opts.join("");
    sel.value = currentVal;
  }

  /* Import Modal Logic */
  function openImportModal() {
    // If data is already loaded, default to Append & Deduplicate to prevent accidental overwrites
    const targetMode = state.movements.length > 0 ? "append" : "replace";
    const radio = document.querySelector(`input[name="importMode"][value="${targetMode}"]`);
    if (radio) radio.checked = true;
    $("importModal").classList.add("open");
    $("importModal").setAttribute("aria-hidden", "false");
  }

  function closeImportModal() {
    $("importModal").classList.remove("open");
    $("importModal").setAttribute("aria-hidden", "true");
    $("csvFileInput").value = "";
  }

  function processIncomingCsvText(text) {
    const t = TRApp.i18n.t;
    const { rows } = TRApp.parser.parseCSVGrid(text);
    if (!rows || rows.length < 2) {
      showToast(t("toastNoRows"));
      return;
    }
    const headers = rows[0];
    const { mapping, formatName } = TRApp.parser.detectColumns(headers);
    state.pendingGrid = rows;
    state.pendingMapping = mapping;
    state.pendingFormat = formatName;

    buildColumnMapperUI(headers, mapping);
    refreshImportPreview();
    $("importPreviewBox").classList.remove("hidden");
    // Auto-open mapper if essential columns weren't auto-detected
    $("columnMapperDetails").open = mapping.date === undefined || mapping.amount === undefined;
  }

  function buildColumnMapperUI(headers, mapping) {
    const fields = [
      ["date", "Data / Date *"],
      ["type", "Tipo / Type"],
      ["category", "Categoria"],
      ["assetClass", "Asset Class"],
      ["title", "Titolo / Asset"],
      ["isin", "ISIN"],
      ["shares", "Quote / Shares"],
      ["price", "Prezzo / Price"],
      ["amount", "Importo / Amount *"],
      ["commission", "Commissione / Fee"],
      ["tax", "Tassa / Tax"],
      ["cashImpact", "Impatto Cassa"],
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
              <td class="mono">${escapeHtml(m.date)}</td>
              <td>${escapeHtml(m.type)}</td>
              <td>${escapeHtml(m.title)}</td>
              <td class="mono">${escapeHtml(m.isin || "—")}</td>
              <td class="num">${m.shares ? i18n.formatNumber(m.shares, 4) : "—"}</td>
              <td class="num">${i18n.formatCurrency(m.amount)}</td>
              <td class="num">${i18n.formatCurrency(m.commission)}</td>
              <td class="num">${i18n.formatCurrency(m.tax)}</td>
            </tr>`
          )
          .join("")}
      </tbody>`;
  }

  function refreshImportPreview() {
    const t = TRApp.i18n.t;
    const movements = TRApp.parser.mapRowsToMovements(state.pendingGrid, state.pendingMapping, true);
    renderImportPreviewTable(movements, state.pendingFormat, t("rowsDetected", { n: movements.length }));
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(String(e.target.result || ""));
      reader.onerror = () => reject(new Error("Read error"));
      reader.readAsText(file, "utf-8");
    });
  }

  function handleFileList(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    if (files.length === 1) {
      readFileAsText(files[0]).then((text) => {
        openImportModal();
        $("columnMapperDetails").classList.remove("hidden");
        processIncomingCsvText(text);
      });
      return;
    }

    // Multi-file batch import (e.g. 2024.csv + 2025.csv + 2026.csv at once)
    Promise.all(files.map(readFileAsText)).then((texts) => {
      openImportModal();
      let combined = [];
      const formats = new Set();
      texts.forEach((txt) => {
        const { rows } = TRApp.parser.parseCSVGrid(txt);
        if (!rows || rows.length < 2) return;
        const { mapping, formatName } = TRApp.parser.detectColumns(rows[0]);
        formats.add(formatName);
        const parsed = TRApp.parser.mapRowsToMovements(rows, mapping, true);
        combined = TRApp.parser.deduplicateMerge(combined, parsed).merged;
      });
      if (!combined.length) {
        showToast(TRApp.i18n.t("toastNoRows"));
        return;
      }
      $("columnMapperDetails").classList.add("hidden");
      $("importPreviewBox").classList.remove("hidden");
      renderImportPreviewTable(
        combined,
        Array.from(formats).join(" + "),
        TRApp.i18n.t("filesRowsDetected", { f: files.length, n: combined.length })
      );
    });
  }

  /* Event Bindings */
  function bindEvents() {
    // Tabs
    document.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-tab");
        state.activeTab = target;
        document.querySelectorAll(".tab").forEach((b) => {
          const active = b.getAttribute("data-tab") === target;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });
        document.querySelectorAll(".tab-panel").forEach((p) => {
          p.classList.toggle("active", p.id === `tab-${target}`);
        });
      });
    });

    // Dates
    $("inputStartDate").addEventListener("change", (e) => {
      state.startDate = e.target.value || state.startDate;
      renderAll();
    });
    $("inputEndDate").addEventListener("change", (e) => {
      state.endDate = e.target.value || state.endDate;
      renderAll();
    });

    // Year Selector Dropdown
    const yearSel = $("selectYearFilter");
    if (yearSel) {
      yearSel.addEventListener("change", (e) => {
        const val = e.target.value;
        const dates = state.movements.map((m) => m.date).sort();
        if (!dates.length) return;
        if (val === "all") {
          state.startDate = dates[0];
          state.endDate = dates[dates.length - 1];
        } else if (/^\d{4}$/.test(val)) {
          state.startDate = `${val}-01-01`;
          state.endDate = `${val}-12-31`;
        }
        renderAll();
      });
    }

    // Date Presets
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.getAttribute("data-preset");
        const dates = state.movements.map((m) => m.date).sort();
        if (!dates.length) return;
        const maxDate = dates[dates.length - 1];
        const minDate = dates[0];
        const [y, m, d] = maxDate.split("-").map(Number);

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

    // Cost method toggle (PMC / FIFO)
    document.querySelectorAll("[data-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.method = btn.getAttribute("data-method");
        localStorage.setItem(STORAGE_KEYS.method, state.method);
        renderAll();
      });
    });

    // Allocation toggle (delegated so it keeps working after card re-ordering)
    document.addEventListener("click", (e) => {
      const allocBtn = e.target.closest("[data-alloc]");
      if (!allocBtn) return;
      state.allocMode = allocBtn.getAttribute("data-alloc");
      renderAll();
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
      a.download = "trade-republic-template.csv";
      a.click();
      URL.revokeObjectURL(url);
    };

    $("btnExportCsv").addEventListener("click", () => {
      if (!state.movements.length) return;
      const csv = TRApp.parser.exportToCSV(state.movements);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `trade-republic-movimenti-${state.endDate || "export"}.csv`;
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
      if (!state.pendingMovements.length) return;
      const mode = document.querySelector('input[name="importMode"]:checked')?.value || "replace";
      let finalMovements;
      let importedCount = state.pendingMovements.length;

      if (mode === "append" && state.isCustomData) {
        const res = TRApp.parser.deduplicateMerge(state.movements, state.pendingMovements);
        finalMovements = res.merged;
        importedCount = res.added;
      } else {
        finalMovements = state.pendingMovements.slice();
      }

      saveMovements(finalMovements, true);
      setAutoDateRangeFromData();
      closeImportModal();
      renderAll();
      showToast(TRApp.i18n.t("toastImported", { n: importedCount }));
      refreshLiveQuotes({ force: false, silent: true });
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

    // Delegated events: table sorting, ISIN drill-down, price editing
    document.addEventListener("click", (e) => {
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
        const isin = isinRow.getAttribute("data-isin");
        state.searchClosed = isin;
        $("searchClosed").value = isin;
        document.querySelector('.tab[data-tab="closed"]').click();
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
