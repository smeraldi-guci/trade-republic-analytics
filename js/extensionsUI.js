/* Vantage — UI Controller for Cassetto Fiscale & Analisi Operatività */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const uiState = {
    coachSortBy: "impact", // "impact" | "saving" | "category"
    swMetric: "eur", // "eur" | "pct"
    swScope: "closed", // "closed" | "combined"
    activeSubtab: "actions", // "actions" | "costs" | "discipline"
    smallTicketThreshold: 500,
    reentryWindowDays: 5,
    lastTaxData: null,
    lastCoachData: null,
    lastAnalytics: null,
    lastAppState: null,
    lastCoachScopeSignature: "",
    coachRenderToken: 0,
    reRenderCallback: null,
    toastCallback: null,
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

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function scopeKeyFor(state) {
    const brokerPart = state.brokerScopeKey && state.brokerScopeKey !== "ALL" ? `__${state.brokerScopeKey}` : "";
    const monthsPart =
      Array.isArray(state.selectedMonths) && state.selectedMonths.length > 0 && state.selectedMonths.length < 12
        ? `__m${state.selectedMonths.slice().sort().join("-")}`
        : "";
    return `${state.startDate}_${state.endDate}${monthsPart}${brokerPart}`;
  }

  function statusBadgeHtml(status, t) {
    if (status === "ok") return `<span class="badge badge-success">✓ ${escapeHtml(t("taxStatusOk"))}</span>`;
    if (status === "minor") return `<span class="badge badge-amber">⚠ ${escapeHtml(t("taxStatusMinor"))}</span>`;
    if (status === "mismatch") return `<span class="badge badge-danger">✕ ${escapeHtml(t("taxStatusMismatch"))}</span>`;
    return `<span class="badge badge-neutral">${escapeHtml(t("taxStatusPending"))}</span>`;
  }

  function renderTaxTab(analytics, appState) {
    const root = $("tab-tax");
    if (!root) return;

    const i18n = TRApp.i18n;
    const t = i18n.t;
    const lang = i18n.getLang();
    const priorLosses = TRApp.taxBackpack.loadPriorLosses();
    const recMap = TRApp.taxBackpack.loadReconciliationMap();
    const sKey = scopeKeyFor(appState);
    const recEntry = recMap[sKey] || {};

    const taxData = TRApp.taxBackpack.computeTaxSummary(appState.movements, {
      startDate: appState.startDate,
      endDate: appState.endDate,
      selectedMonths: appState.selectedMonths || [],
      priorLosses,
      reconciliationEntry: recEntry,
      officialPnl: appState.officialPnl || null,
      officialTax: appState.officialTax || null,
    });
    uiState.lastTaxData = taxData;

    const pmc = taxData.pmc;
    const fifo = taxData.fifo;
    const z = taxData.zainetto;
    const rec = taxData.reconciliation;

    const disclaimerText = lang === "en" ? taxData.disclaimerEn : taxData.disclaimerIt;

    // 1. Disclaimer Banner
    $("taxDisclaimerText").textContent = disclaimerText;

    // 2. KPI Cards
    $("taxKpis").innerHTML = [
      {
        label: t("taxKpiPlus"),
        value: i18n.formatCurrency(pmc.plusvalenze),
        sub: t("taxKpiPlusSub"),
        accent: "var(--emerald)",
      },
      {
        label: t("taxKpiMinus"),
        value: i18n.formatCurrency(pmc.minusvalenze),
        sub: t("taxKpiMinusSub"),
        accent: pmc.minusvalenze > 0 ? "var(--crimson)" : "var(--text-muted)",
      },
      {
        label: z.hasOfficialTax
          ? lang === "en"
            ? "Official Capital Gain Taxes"
            : "Imposte Trading (Zainetto / CSV)"
          : t("taxKpiWithheld"),
        value: i18n.formatCurrency(pmc.tradingTaxWithheld),
        sub: z.hasOfficialTax
          ? lang === "en"
            ? `Official Zainetto Fiscale (${i18n.formatCurrency(z.officialRecoveredPeriod)} losses offset)`
            : `Zainetto Fiscale ufficiale (${i18n.formatCurrency(z.officialRecoveredPeriod)} minus recuperate)`
          : t("taxKpiWithheldSub"),
        accent: "var(--amber)",
      },
      {
        label: t("taxKpiNetTrading"),
        value: i18n.formatCurrency(pmc.netGainTrading),
        sub: t("taxKpiNetTradingSub", {
          gross: i18n.formatCurrency(pmc.grossGain),
          comm: i18n.formatCurrency(-pmc.commissions),
        }),
        accent: pmc.netGainTrading > 0.005 ? "var(--emerald)" : pmc.netGainTrading < -0.005 ? "var(--crimson)" : "var(--text-muted)",
      },
    ]
      .map(
        (c) => `
      <div class="kpi-card" style="--accent:${c.accent}">
        <div class="kpi-label">${escapeHtml(c.label)}</div>
        <div class="kpi-value">${escapeHtml(c.value)}</div>
        <div class="kpi-sub">${escapeHtml(c.sub)}</div>
      </div>`
      )
      .join("");

    // 3. PMC vs FIFO + Zainetto Fiscale Summary
    $("tableTaxPmcFifo").innerHTML = `
      <thead>
        <tr>
          <th>${escapeHtml(t("itemCol"))}</th>
          <th class="num">PMC (${lang === "en" ? "Ref." : "Rif."})</th>
          <th class="num">FIFO</th>
          <th class="num">Δ (PMC − FIFO)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${lang === "en" ? "Realized Gains (after fees)" : "Plusvalenze realizzate (dopo comm.)"}</td>
          <td class="num text-pos">${i18n.formatCurrency(pmc.plusvalenze)}</td>
          <td class="num">${i18n.formatCurrency(fifo.plusvalenze)}</td>
          <td class="num">${i18n.formatCurrency(taxData.pmcVsFifoDiff.plusvalenze, true)}</td>
        </tr>
        <tr>
          <td>${lang === "en" ? "Realized Losses" : "Minusvalenze realizzate"}</td>
          <td class="num ${pmc.minusvalenze > 0 ? "text-neg" : ""}">${i18n.formatCurrency(pmc.minusvalenze)}</td>
          <td class="num">${i18n.formatCurrency(fifo.minusvalenze)}</td>
          <td class="num">${i18n.formatCurrency(taxData.pmcVsFifoDiff.minusvalenze, true)}</td>
        </tr>
        <tr>
          <td>${lang === "en" ? "Theoretical 26% Tax on Net Taxable" : "Imposta teorica 26% su imponibile"}</td>
          <td class="num">${i18n.formatCurrency(pmc.theoreticalTax26)}</td>
          <td class="num">${i18n.formatCurrency(fifo.theoreticalTax26)}</td>
          <td class="num">${i18n.formatCurrency(pmc.theoreticalTax26 - fifo.theoreticalTax26, true)}</td>
        </tr>
        <tr class="row-highlight">
          <td>${
            z.hasOfficialTax
              ? lang === "en"
                ? "Actual Trading Tax Paid (Zainetto / CSV)"
                : "Imposte Trading pagate (Zainetto / CSV)"
              : lang === "en"
              ? "Actual Trading Tax Withheld (CSV)"
              : "Imposte Trading trattenute (CSV)"
          }</td>
          <td class="num text-cost">${i18n.formatCurrency(pmc.tradingTaxWithheld)}</td>
          <td class="num text-cost">${i18n.formatCurrency(fifo.tradingTaxWithheld)}</td>
          <td class="num text-zero">0,00 €</td>
        </tr>
      </tbody>`;

    $("taxZainettoSummary").innerHTML = z.hasOfficialTax
      ? `
      <div class="zainetto-grid">
        <div class="zainetto-stat">
          <span>${lang === "en" ? "Losses Offset in Period (Official)" : "Minusvalenze recuperate nel periodo"}</span>
          <strong class="text-pos">${i18n.formatCurrency(z.officialRecoveredPeriod)}</strong>
        </div>
        <div class="zainetto-stat">
          <span>${lang === "en" ? "Capital Gain Tax Paid (Official)" : "Imposte Capital Gain pagate"}</span>
          <strong class="text-cost">${i18n.formatCurrency(-z.officialTaxPaidAbs)}</strong>
        </div>
        <div class="zainetto-stat">
          <span>${lang === "en" ? "Manual External Losses Added" : "Minusvalenze esterne manuali"}</span>
          <strong>${i18n.formatCurrency(z.activePriorLossesTotal)}</strong>
        </div>
        <div class="zainetto-stat zainetto-stat-highlight">
          <span>${
            lang === "en"
              ? `Official Residual Losses (${formatScopeDate(z.officialLatestDate, lang)})`
              : `Minusvalenze residue ufficiali (${formatScopeDate(z.officialLatestDate, lang)})`
          } <span class="badge badge-success" style="margin-left:4px;font-size:0.68rem">${escapeHtml(t("officialTaxBadge"))}</span></span>
          <strong>${i18n.formatCurrency(z.remainingBackpack)}</strong>
        </div>
      </div>
      <div class="tax-note-muted">${
        lang === "en"
          ? "Values sourced directly from the imported official Zainetto Fiscale statement for the active period."
          : "Dati letti direttamente dallo Zainetto Fiscale ufficiale importato per il periodo selezionato."
      }</div>`
      : `
      <div class="zainetto-grid">
        <div class="zainetto-stat">
          <span>${lang === "en" ? "Active Prior/External Losses" : "Minusvalenze pregresse attive"}</span>
          <strong>${i18n.formatCurrency(z.activePriorLossesTotal)}</strong>
        </div>
        <div class="zainetto-stat">
          <span>${lang === "en" ? "Period Realized Losses" : "Minusvalenze del periodo"}</span>
          <strong>${i18n.formatCurrency(z.periodMinusvalenze)}</strong>
        </div>
        <div class="zainetto-stat">
          <span>${lang === "en" ? "Offsettable vs Stock Gains" : "Compensabili su plusvalenze Azioni"}</span>
          <strong class="text-pos">${i18n.formatCurrency(z.offsettableAmount)}</strong>
        </div>
        <div class="zainetto-stat zainetto-stat-highlight">
          <span>${lang === "en" ? "Estimated Residual Carryforward" : "Zainetto residuo stimato"}</span>
          <strong>${i18n.formatCurrency(z.remainingBackpack)}</strong>
        </div>
      </div>
      ${
        z.expiredPriorLossesTotal > 0
          ? `<div class="tax-note-muted">${
              lang === "en"
                ? `Excluded expired entries: ${i18n.formatCurrency(z.expiredPriorLossesTotal)}.`
                : `Escluse voci scadute: ${i18n.formatCurrency(z.expiredPriorLossesTotal)}.`
            }</div>`
          : ""
      }
      <div class="tax-note-muted">${
        lang === "en"
          ? "Note: Under Italian tax rules, ETF capital gains (redditi di capitale) do not offset capital losses (redditi diversi)."
          : "Nota: nel regime italiano le plusvalenze da ETF armonizzati (redditi di capitale) non compensano le minusvalenze (redditi diversi)."
      }</div>`;

    // 4. Prior / External Manual Losses list
    const plContainer = $("priorLossesList");
    if (taxData.priorLosses.length === 0) {
      plContainer.innerHTML = `<div class="empty-inline">${escapeHtml(t("taxPriorEmpty"))}</div>`;
    } else {
      plContainer.innerHTML = `
        <table class="data-table compact">
          <thead>
            <tr>
              <th class="num">${escapeHtml(t("taxPriorAmount"))}</th>
              <th>${escapeHtml(t("taxPriorExpiry"))}</th>
              <th>${lang === "en" ? "Status" : "Stato"}</th>
              <th>${escapeHtml(t("taxPriorNote"))}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${taxData.priorLosses
              .map((pl) => {
                const stBadge =
                  pl.status === "expired"
                    ? `<span class="badge badge-danger">${lang === "en" ? "Expired" : "Scaduta"}</span>`
                    : pl.status === "expiring"
                    ? `<span class="badge badge-amber">${lang === "en" ? "Expiring" : "In scadenza"}</span>`
                    : `<span class="badge badge-success">${lang === "en" ? "Active" : "Attiva"}</span>`;
                return `<tr>
                  <td class="num"><strong>${i18n.formatCurrency(pl.amount)}</strong></td>
                  <td class="mono">${escapeHtml(i18n.formatDate(pl.expiryDate))}</td>
                  <td>${stBadge}</td>
                  <td>${escapeHtml(pl.note || "—")}</td>
                  <td class="num"><button type="button" class="btn btn-ghost btn-sm js-del-prior-loss" data-id="${escapeHtml(pl.id)}" title="Rimuovi">✕</button></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>`;
    }

    // 5. Reconciliation Form & Discrepancy Table
    $("taxReconcileOverallBadge").innerHTML = statusBadgeHtml(rec.overallStatus, t);
    const valOrEmpty = (v) => (v === null || v === undefined ? "" : String(v));
    $("recOfficialGains").value = valOrEmpty(recEntry.officialGains);
    $("recOfficialLosses").value = valOrEmpty(recEntry.officialLosses);
    $("recOfficialTaxes").value = valOrEmpty(recEntry.officialTaxes);
    $("recOfficialNetTrading").value = valOrEmpty(recEntry.officialNetTrading);
    $("recNote").value = recEntry.note || "";

    const recRows = [
      { label: lang === "en" ? "Realized Gains (€)" : "Plusvalenze Trading (€)", m: rec.gains },
      { label: lang === "en" ? "Realized Losses (€)" : "Minusvalenze Trading (€)", m: rec.losses },
      { label: lang === "en" ? "Trading Taxes Withheld (€)" : "Imposte Trading trattenute (€)", m: rec.taxes },
      { label: lang === "en" ? "Net Trading Profit (€)" : "Guadagno Netto Trading (€)", m: rec.netTrading },
    ];

    $("tableTaxReconcile").innerHTML = `
      <thead>
        <tr>
          <th>${escapeHtml(t("itemCol"))}</th>
          <th class="num">${lang === "en" ? "App Estimate (PMC)" : "Stima App (PMC)"}</th>
          <th class="num">${lang === "en" ? "Official PDF" : "PDF Ufficiale"}</th>
          <th class="num">${lang === "en" ? "Discrepancy" : "Scostamento"}</th>
          <th>${lang === "en" ? "Status" : "Esito"}</th>
        </tr>
      </thead>
      <tbody>
        ${recRows
          .map((r) => {
            const diffStr = r.m.diff === null ? "—" : i18n.formatCurrency(r.m.diff, true);
            const diffCls = r.m.diff === null ? "text-muted" : Math.abs(r.m.diff) <= 0.5 ? "text-pos" : "text-neg";
            return `<tr>
              <td>${escapeHtml(r.label)}</td>
              <td class="num">${i18n.formatCurrency(r.m.estimated)}</td>
              <td class="num">${r.m.official === null ? "—" : i18n.formatCurrency(r.m.official)}</td>
              <td class="num ${diffCls}">${diffStr}</td>
              <td>${statusBadgeHtml(r.m.status, t)}</td>
            </tr>`;
          })
          .join("")}
      </tbody>`;

    // 6. Yearly Breakdown (Trading only — aligned with Riepilogo_Periodo)
    $("tableTaxYearly").innerHTML = `
      <thead>
        <tr>
          <th>${lang === "en" ? "Year" : "Anno"}</th>
          <th class="num">${escapeHtml(t("colOpsClosed"))}</th>
          <th class="num">${escapeHtml(t("colGross"))}</th>
          <th class="num">${escapeHtml(t("colFees"))}</th>
          <th class="num">${lang === "en" ? "Gains (€)" : "Plusvalenze (€)"}</th>
          <th class="num">${lang === "en" ? "Losses (€)" : "Minusvalenze (€)"}</th>
          <th class="num">${lang === "en" ? "Trading Tax (€)" : "Imposte Trading (€)"}</th>
          <th class="num">${escapeHtml(t("colNetGain"))}</th>
        </tr>
      </thead>
      <tbody>
        ${taxData.yearlyBreakdown
          .map(
            (y) => `<tr>
              <td><strong>${escapeHtml(y.year)}</strong></td>
              <td class="num">${y.closedCount}</td>
              <td class="num ${y.grossGain > 0.005 ? "text-gross" : y.grossGain < -0.005 ? "text-loss" : "text-zero"}">${i18n.formatCurrency(y.grossGain)}</td>
              <td class="num ${y.commissions > 0.005 ? "text-cost" : "text-zero"}">${i18n.formatCurrency(-y.commissions)}</td>
              <td class="num ${y.plusvalenze > 0.005 ? "text-net" : "text-zero"}">${i18n.formatCurrency(y.plusvalenze)}</td>
              <td class="num ${y.minusvalenze > 0.005 ? "text-loss" : "text-zero"}">${i18n.formatCurrency(y.minusvalenze)}</td>
              <td class="num ${Math.abs(y.tradingTaxWithheld) > 0.005 ? "text-cost" : "text-zero"}">${i18n.formatCurrency(y.tradingTaxWithheld)}</td>
              <td class="num ${y.netGainTrading > 0.005 ? "text-net" : y.netGainTrading < -0.005 ? "text-loss" : "text-zero"}"><strong>${i18n.formatCurrency(y.netGainTrading)}</strong></td>
            </tr>`
          )
          .join("")}
      </tbody>`;

    // 7. Linked transaction_id Audit Table
    if (taxData.auditTrades.length === 0) {
      $("tableTaxAudit").innerHTML = `<tbody><tr><td style="text-align:center;padding:24px;color:var(--text-muted)">${escapeHtml(t("noClosedTrades"))}</td></tr></tbody>`;
    } else {
      $("tableTaxAudit").innerHTML = `
        <thead>
          <tr>
            <th>transaction_id</th>
            <th>${lang === "en" ? "Linked Buy IDs" : "Buy collegati"}</th>
            <th>${escapeHtml(t("colDate"))}</th>
            <th>${escapeHtml(t("colAsset"))}</th>
            <th>ISIN</th>
            <th class="num">${lang === "en" ? "Taxable (€)" : "Imponibile (€)"}</th>
            <th class="num">${lang === "en" ? "CSV Tax (€)" : "Tassa CSV (€)"}</th>
            <th class="num">${escapeHtml(t("colNetGain"))}</th>
          </tr>
        </thead>
        <tbody>
          ${taxData.auditTrades
            .map(
              (tr) => `<tr>
                <td class="mono">${escapeHtml(tr.transaction_id)}</td>
                <td class="mono text-muted">${escapeHtml(tr.linked_buy_transaction_ids.join(", "))}</td>
                <td class="mono">${escapeHtml(i18n.formatDate(tr.date))}</td>
                <td><strong>${escapeHtml(tr.title)}</strong></td>
                <td class="mono">${escapeHtml(tr.isin)}</td>
                <td class="num ${tr.taxableResult > 0.005 ? "text-net" : tr.taxableResult < -0.005 ? "text-loss" : "text-zero"}">${i18n.formatCurrency(tr.taxableResult)}</td>
                <td class="num ${Math.abs(tr.taxWithheld) > 0.005 ? "text-cost" : "text-zero"}">${i18n.formatCurrency(tr.taxWithheld)}</td>
                <td class="num ${tr.netGain > 0.005 ? "text-net" : tr.netGain < -0.005 ? "text-loss" : "text-zero"}">${i18n.formatCurrency(tr.netGain)}</td>
              </tr>`
            )
            .join("")}
        </tbody>`;
    }
  }

  function formatScopeDate(iso, lang) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
    if (lang === "en") return iso;
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function buildCoachScopeInfo(analytics, appState, lang) {
    const brokers = Array.isArray(appState.selectedBrokers) ? appState.selectedBrokers : [];
    const brokerLabel =
      brokers.length === 0
        ? lang === "en"
          ? "All banks"
          : "Tutte le banche"
        : brokers.join(", ");
    const startFmt = formatScopeDate(analytics.startDate, lang);
    const endFmt = formatScopeDate(analytics.endDate, lang);
    const months = Array.isArray(appState.selectedMonths) ? appState.selectedMonths : [];
    const shortM =
      lang === "en"
        ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        : ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
    const monthsLabel =
      months.length > 0 && months.length < 12
        ? months
            .slice()
            .sort()
            .map((mm) => shortM[Number(mm) - 1])
            .join(", ")
        : "";
    const sig = `${brokerLabel}|${analytics.startDate}|${analytics.endDate}|${months.join(",")}|${analytics.method}|${uiState.coachSortBy}|${uiState.smallTicketThreshold}|${uiState.reentryWindowDays}|${(appState.movements || []).length}`;
    return { brokerLabel, periodLabel: `${startFmt} – ${endFmt}`, monthsLabel, sig };
  }

  function setCoachLoading(isLoading, lang) {
    const tab = $("tab-coach");
    const banner = $("coachLoadingBanner");
    const textEl = $("coachLoadingText");
    if (textEl) {
      textEl.textContent = lang === "en" ? "Recalculating insights..." : "Ricalcolo suggerimenti...";
    }
    if (tab) tab.classList.toggle("is-coach-loading", isLoading);
    if (banner) banner.classList.toggle("hidden", !isLoading);
  }

  function renderCoachTabWithLoader(analytics, appState, forceLoader) {
    if (!analytics || !appState) return;
    const lang = TRApp.i18n ? TRApp.i18n.getLang() : "it";
    const totalRecords =
      ((appState.movements && appState.movements.length) || 0) +
      ((analytics.closedInPeriod && analytics.closedInPeriod.length) || 0);
    const coachTabActive = $("tab-coach") && $("tab-coach").classList.contains("active");
    const shouldShowLoader = coachTabActive && (forceLoader || totalRecords >= 120);

    if (!shouldShowLoader) {
      renderCoachTab(analytics, appState);
      return;
    }

    const token = ++uiState.coachRenderToken;
    setCoachLoading(true, lang);
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (token !== uiState.coachRenderToken) return;
        try {
          renderCoachTab(analytics, appState);
        } finally {
          if (token === uiState.coachRenderToken) {
            setCoachLoading(false, lang);
          }
        }
      }, 18);
    });
  }

  function renderCoachTab(analytics, appState) {
    const root = $("tab-coach");
    if (!root) return;

    const i18n = TRApp.i18n;
    const t = i18n.t;
    const lang = i18n.getLang();

    const scope = buildCoachScopeInfo(analytics, appState, lang);
    uiState.lastCoachScopeSignature = scope.sig;

    const scopeStrip = $("coachScopeStrip");
    if (scopeStrip) {
      scopeStrip.innerHTML = `
        <span class="coach-scope-pill">${lang === "en" ? "Bank" : "Banca"}: <strong>${escapeHtml(scope.brokerLabel)}</strong></span>
        <span class="coach-scope-pill">${lang === "en" ? "Period" : "Periodo"}: <strong>${escapeHtml(scope.periodLabel)}</strong></span>
        ${scope.monthsLabel ? `<span class="coach-scope-pill">${lang === "en" ? "Months" : "Mesi"}: <strong>${escapeHtml(scope.monthsLabel)}</strong></span>` : ""}
        <span class="coach-scope-pill">${lang === "en" ? "Closed" : "Chiuse"}: <strong>${analytics.closedInPeriod.length}</strong></span>`;
    }

    const isHistoricalPeriod = Boolean(appState && appState.isHistoricalPeriod);
    const coach = TRApp.tradeCoach.computeCoachInsights(analytics, appState.movements, {
      smallTicketThreshold: uiState.smallTicketThreshold,
      reentryWindowDays: uiState.reentryWindowDays,
      scopeLabel: `${scope.brokerLabel} · ${scope.periodLabel}`,
      isHistoricalPeriod,
    });
    uiState.lastCoachData = coach;

    const c = coach.costs;
    const m = coach.metrics;
    const sum = coach.summary || {};
    const sw = coach.strengthsWeaknesses || {};

    // 1. Layer 1 — Executive Summary Banner
    const sumEl = $("coachSummaryBanner");
    if (sumEl) {
      const verdictMap = {
        excellent: { cls: "badge-success", it: "Operatività Solida", en: "Strong Execution" },
        good: { cls: "badge-demo", it: "Buon Equilibrio", en: "Good Balance" },
        warning: { cls: "badge-amber", it: "Margini di Miglioramento", en: "Room to Optimize" },
        critical: { cls: "badge-danger", it: "Attenzione a Costi / Rischio", en: "Cost / Risk Alert" },
        empty: { cls: "badge-neutral", it: "Nessuna Attività", en: "No Activity" },
      };
      const vMeta = verdictMap[sum.healthLevel] || verdictMap.empty;
      const scoreDisplay = sum.healthLevel === "empty" ? "—" : String(sum.healthScore);
      const pfText =
        sum.profitFactor >= 99 ? "∞" : sum.profitFactor > 0 ? i18n.formatNumber(sum.profitFactor, 2) : "—";
      const payoffText =
        sum.payoffRatio >= 99 ? "∞" : sum.payoffRatio > 0 ? `${i18n.formatNumber(sum.payoffRatio, 2)}×` : "—";

      sumEl.innerHTML = `
        <div class="coach-summary-inner">
          <div class="coach-score-box">
            <div class="coach-score-ring ${escapeHtml(sum.healthLevel || "empty")}" title="${lang === "en" ? "Execution Efficiency Score" : "Punteggio Efficienza Operativa"}">
              <span class="coach-score-num">${scoreDisplay}</span>
              <span class="coach-score-max">/100</span>
            </div>
          </div>
          <div class="coach-summary-copy">
            <div class="coach-summary-head">
              <h2 class="coach-summary-title">${lang === "en" ? "Trading Performance Summary" : "Riepilogo Operatività"}</h2>
              <span class="badge ${vMeta.cls}">${lang === "en" ? vMeta.en : vMeta.it}</span>
              <span class="badge badge-neutral">Profit Factor: <strong>${pfText}</strong></span>
              <span class="badge badge-neutral">Payoff: <strong>${payoffText}</strong></span>
            </div>
            <p class="coach-summary-text">${escapeHtml(lang === "en" ? sum.narrativeEn : sum.narrativeIt)}</p>
          </div>
        </div>`;
    }

    // 1B. Core KPI Summary Row (4 cards)
    const pfDisplay = m.profitFactor >= 99 ? "∞" : m.profitFactor > 0 ? i18n.formatNumber(m.profitFactor, 2) : "—";
    const payoffDisplay = m.payoffRatio >= 99 ? "∞" : m.payoffRatio > 0 ? `${i18n.formatNumber(m.payoffRatio, 2)}×` : "—";
    $("coachKpis").innerHTML = [
      {
        label: t("coachKpiExpectancy"),
        value: i18n.formatCurrency(m.expectancyNetEur, true),
        sub: t("coachKpiExpectancySub", {
          wr: i18n.formatPct(m.winRatePct, 1),
          pct: i18n.formatPct(m.expectancyPct, 2, true),
        }),
        accent: m.expectancyNetEur >= 0 ? "var(--emerald)" : "var(--crimson)",
      },
      {
        label: lang === "en" ? "Profit Factor & Payoff" : "Profit Factor & Payoff",
        value: pfDisplay,
        sub:
          lang === "en"
            ? `Payoff ${payoffDisplay} · Avg W ${i18n.formatCurrency(m.avgWinEur)} / L ${i18n.formatCurrency(m.avgLossEur)}`
            : `Payoff ${payoffDisplay} · Media +${i18n.formatCurrency(m.avgWinEur)} / ${i18n.formatCurrency(m.avgLossEur)}`,
        accent: m.profitFactor >= 1.2 ? "var(--emerald)" : m.profitFactor >= 1 ? "var(--amber)" : "var(--crimson)",
      },
      {
        label: t("coachKpiFeeVol"),
        value: i18n.formatPct(c.feeIncidenceOnVolumePct, 2),
        sub: t("coachKpiFeeVolSub", {
          fees: i18n.formatCurrency(c.totalPaidFeesAbs),
          vol: i18n.formatCurrency(c.totalTradingVolume),
          grossPct: i18n.formatPct(c.feeShareOfGrossPct, 1),
        }),
        accent: c.feeShareOfGrossPct > 0.1 ? "var(--crimson)" : "var(--amber)",
      },
      {
        label: t("coachKpiHoldingDd"),
        value: `${i18n.formatNumber(m.avgHoldingDays, 1)} ${lang === "en" ? "d" : "g"}`,
        sub: isHistoricalPeriod
          ? t("coachKpiHoldingDdHistoricalSub", { dd: i18n.formatCurrency(m.maxDrawdownEur) })
          : t("coachKpiHoldingDdSub", {
              dd: i18n.formatCurrency(m.maxDrawdownEur),
              openPl: i18n.formatCurrency(m.openUnrealizedPl, true),
            }),
        accent: "var(--blue)",
      },
    ]
      .map(
        (card) => `
      <div class="kpi-card" style="--accent:${card.accent}">
        <div class="kpi-label">${escapeHtml(card.label)}</div>
        <div class="kpi-value">${escapeHtml(card.value)}</div>
        <div class="kpi-sub">${escapeHtml(card.sub)}</div>
      </div>`
      )
      .join("");

    // 2. Layer 2 — Strengths vs Weaknesses (Winners & Losers + Sectors + Behavior)
    renderStrengthsWeaknesses(coach, lang);

    // 3. Layer 3 — Update Sub-tab Counters & Active Panel
    const badgeActions = $("coachBadgeActions");
    const badgeCosts = $("coachBadgeCosts");
    const badgeDisc = $("coachBadgeDiscipline");
    if (badgeActions) badgeActions.textContent = String((coach.recommendations || []).length);
    if (badgeCosts) badgeCosts.textContent = String((coach.diagnostics.smallTickets || []).length + (coach.diagnostics.highFeeIsins || []).length);
    if (badgeDisc) badgeDisc.textContent = String((coach.diagnostics.closeReentries || []).length);
    syncCoachSubtabsUi();

    // Holding comparison card inside Discipline sub-tab
    const holdCard = $("coachHoldingCompareCard");
    if (holdCard) {
      const beh = (sw && sw.behavior) || {};
      const winD = beh.avgWinHoldingDays != null ? `${i18n.formatNumber(beh.avgWinHoldingDays, 1)} ${lang === "en" ? "d" : "g"}` : "—";
      const lossD = beh.avgLossHoldingDays != null ? `${i18n.formatNumber(beh.avgLossHoldingDays, 1)} ${lang === "en" ? "d" : "g"}` : "—";
      const dispWarn =
        beh.avgWinHoldingDays != null && beh.avgLossHoldingDays != null && beh.avgLossHoldingDays > beh.avgWinHoldingDays * 1.5;
      holdCard.innerHTML = `
        <div class="card-header">
          <div>
            <h2 class="card-title">${lang === "en" ? "Holding Duration: Winners vs Losers" : "Durata Posizioni: Vincenti vs Perdenti"}</h2>
            <p class="card-sub">${
              dispWarn
                ? lang === "en"
                  ? "Disposition alert: losing trades are held noticeably longer than winning trades."
                  : "Segnale effetto disposizione: tendi a tenere le posizioni in perdita molto più a lungo di quelle in guadagno."
                : lang === "en"
                ? "Comparison of average holding time on winning vs losing closed trades"
                : "Confronto della permanenza media tra operazioni chiuse in profitto e in perdita"
            }</p>
          </div>
        </div>
        <div class="coach-holding-grid">
          <div class="coach-beh-chip">
            <span class="coach-beh-label">${lang === "en" ? "Avg Holding (All)" : "Holding Medio (Tutte)"}</span>
            <span class="coach-beh-val">${i18n.formatNumber(m.avgHoldingDays, 1)} ${lang === "en" ? "days" : "giorni"}</span>
            <span class="coach-beh-sub">${m.closedCount} ${lang === "en" ? "closed trades" : "operazioni chiuse"}</span>
          </div>
          <div class="coach-beh-chip">
            <span class="coach-beh-label">${lang === "en" ? "Winning Trades" : "Chiusure in Profitto"}</span>
            <span class="coach-beh-val text-net">${winD}</span>
            <span class="coach-beh-sub">${lang === "en" ? "Avg gain" : "Guadagno medio"}: ${i18n.formatCurrency(m.avgWinEur, true)}</span>
          </div>
          <div class="coach-beh-chip">
            <span class="coach-beh-label">${lang === "en" ? "Losing Trades" : "Chiusure in Perdita"}</span>
            <span class="coach-beh-val ${dispWarn ? "text-loss" : ""}">${lossD}</span>
            <span class="coach-beh-sub">${lang === "en" ? "Avg loss" : "Perdita media"}: ${i18n.formatCurrency(m.avgLossEur)}</span>
          </div>
        </div>`;
    }

    // 3A. Actionable Recommendations (sortable by Impact, Saving, Category)
    const sortedRecs = coach.recommendations.slice().sort((a, b) => {
      if (uiState.coachSortBy === "saving") return b.estimatedSavingEur - a.estimatedSavingEur || b.impactScore - a.impactScore;
      if (uiState.coachSortBy === "category") return a.category.localeCompare(b.category) || b.impactScore - a.impactScore;
      return b.impactScore - a.impactScore;
    });

    const catLabels = {
      costs: lang === "en" ? "Costs" : "Costi",
      efficiency: lang === "en" ? "Efficiency" : "Efficienza",
      discipline: lang === "en" ? "Discipline" : "Disciplina",
      risk: lang === "en" ? "Risk" : "Rischio",
      tax: lang === "en" ? "Tax" : "Fiscalità",
    };

    const impactLabels = {
      high: lang === "en" ? "High Impact" : "Impatto Alto",
      medium: lang === "en" ? "Medium Impact" : "Impatto Medio",
      low: lang === "en" ? "Low Impact" : "Impatto Basso",
    };

    $("coachRecsList").innerHTML = sortedRecs
      .map((rec, idx) => {
        const impactCls = rec.impactLevel === "high" ? "badge-danger" : rec.impactLevel === "medium" ? "badge-amber" : "badge-neutral";
        const title = lang === "en" ? rec.titleEn : rec.titleIt;
        const body = lang === "en" ? rec.bodyEn : rec.bodyIt;
        const action = lang === "en" ? rec.actionEn : rec.actionIt;
        return `
        <div class="coach-rec-card">
          <div class="coach-rec-head">
            <div class="coach-rec-badges">
              <span class="coach-rank">#${idx + 1}</span>
              <span class="badge ${impactCls}">${escapeHtml(impactLabels[rec.impactLevel])} (${rec.impactScore}/100)</span>
              <span class="badge badge-demo">${escapeHtml(catLabels[rec.category] || rec.category)}</span>
              <span class="badge badge-neutral">${escapeHtml(rec.metricBadge)}</span>
            </div>
            ${
              rec.estimatedSavingEur > 0
                ? `<span class="badge badge-success">${lang === "en" ? "Est. saving" : "Risparmio stimato"}: ~${i18n.formatCurrency(rec.estimatedSavingEur)}</span>`
                : ""
            }
          </div>
          <h3 class="coach-rec-title">${escapeHtml(title)}</h3>
          <p class="coach-rec-body">${escapeHtml(body)}</p>
          <div class="coach-rec-action"><strong>${lang === "en" ? "Suggested action:" : "Azione pratica:"}</strong> ${escapeHtml(action)}</div>
        </div>`;
      })
      .join("");

    // 3. Small Tickets Table + Break-even Strip
    $("coachBreakevenStrip").innerHTML = c.feeBreakevenCurve
      .map(
        (b) => `<div class="breakeven-chip">
          <span>Ticket ${i18n.formatCurrency(b.ticketEur).replace(/,00\s*€/, " €")}</span>
          <strong>A/R ${i18n.formatPct(b.roundTripPct, 2)}</strong>
        </div>`
      )
      .join("");

    const st = coach.diagnostics.smallTickets;
    if (st.length === 0) {
      $("tableCoachSmallTickets").innerHTML = `<tbody><tr><td style="text-align:center;padding:20px;color:var(--text-muted)">${escapeHtml(t("coachNoSmallTickets"))}</td></tr></tbody>`;
    } else {
      $("tableCoachSmallTickets").innerHTML = `
        <thead>
          <tr>
            <th>${escapeHtml(t("colDate"))}</th>
            <th>${escapeHtml(t("colType"))}</th>
            <th>${escapeHtml(t("colAsset"))}</th>
            <th class="num">${lang === "en" ? "Order (€)" : "Controvalore (€)"}</th>
            <th class="num">${escapeHtml(t("colFees"))}</th>
            <th class="num">${lang === "en" ? "Round-Trip Drag" : "Drag A/R (%)"}</th>
          </tr>
        </thead>
        <tbody>
          ${st
            .slice(0, 12)
            .map(
              (r) => `<tr class="dd-row-clickable" data-coach-isin="${escapeHtml(r.isin || "")}" data-coach-title="${escapeHtml(r.title || "")}">
                <td class="mono">${escapeHtml(i18n.formatDate(r.date))}</td>
                <td>${i18n.renderTypeBadge(r.type)}</td>
                <td><strong>${escapeHtml(r.title)}</strong></td>
                <td class="num">${i18n.formatCurrency(r.notional)}</td>
                <td class="num text-cost">${i18n.formatCurrency(r.fee)}</td>
                <td class="num ${r.roundTripPct >= 0.004 ? "text-cost" : ""}">${i18n.formatPct(r.roundTripPct, 2)}</td>
              </tr>`
            )
            .join("")}
        </tbody>`;
    }

    // 4. ISIN Fee / Profit Ratio Table
    const isinFee = coach.diagnostics.isinFeeAnalysis;
    if (isinFee.length === 0) {
      $("tableCoachIsinFees").innerHTML = `<tbody><tr><td style="text-align:center;padding:20px;color:var(--text-muted)">${escapeHtml(t("noClosedTrades"))}</td></tr></tbody>`;
    } else {
      $("tableCoachIsinFees").innerHTML = `
        <thead>
          <tr>
            <th>${escapeHtml(t("colAsset"))}</th>
            <th>ISIN</th>
            <th class="num">${escapeHtml(t("colGross"))}</th>
            <th class="num">${escapeHtml(t("colFees"))}</th>
            <th class="num">${escapeHtml(t("colNetGain"))}</th>
            <th class="num">Fee / ${lang === "en" ? "Gross" : "Lordo"}</th>
          </tr>
        </thead>
        <tbody>
          ${isinFee
            .map((r) => {
              const ratioStr = r.feeToGrossRatio >= 9 ? ">100%" : i18n.formatPct(r.feeToGrossRatio, 1);
              return `<tr class="dd-row-clickable" data-coach-isin="${escapeHtml(r.isin || "")}" data-coach-title="${escapeHtml(r.title || "")}">
                <td><strong>${escapeHtml(r.title)}</strong></td>
                <td class="mono">${escapeHtml(r.isin)}</td>
                <td class="num ${r.grossGain > 0.005 ? "text-gross" : r.grossGain < -0.005 ? "text-loss" : "text-zero"}">${i18n.formatCurrency(r.grossGain)}</td>
                <td class="num text-cost">${i18n.formatCurrency(r.commissions)}</td>
                <td class="num ${r.netGain > 0.005 ? "text-net" : r.netGain < -0.005 ? "text-loss" : "text-zero"}">${i18n.formatCurrency(r.netGain)}</td>
                <td class="num ${r.isHighDrag ? "cell-alert-loss" : ""}">${ratioStr}</td>
              </tr>`;
            })
            .join("")}
        </tbody>`;
    }

    // 5. Close Re-entries Table
    const re = coach.diagnostics.closeReentries;
    if (re.length === 0) {
      $("tableCoachReentries").innerHTML = `<tbody><tr><td style="text-align:center;padding:20px;color:var(--text-muted)">${escapeHtml(t("coachNoReentries"))}</td></tr></tbody>`;
    } else {
      $("tableCoachReentries").innerHTML = `
        <thead>
          <tr>
            <th>${escapeHtml(t("colAsset"))}</th>
            <th>ISIN</th>
            <th>${lang === "en" ? "Sell Date" : "Vendita"}</th>
            <th>${lang === "en" ? "Re-buy Date" : "Riacquisto"}</th>
            <th class="num">${lang === "en" ? "Gap" : "Giorni"}</th>
            <th class="num">${lang === "en" ? "Sell → Buy Px" : "Prezzo V → A"}</th>
            <th class="num">${lang === "en" ? "Extra Fees" : "Fee Extra"}</th>
          </tr>
        </thead>
        <tbody>
          ${re
            .map(
              (r) => `<tr class="dd-row-clickable" data-coach-isin="${escapeHtml(r.isin || "")}" data-coach-title="${escapeHtml(r.title || "")}">
                <td><strong>${escapeHtml(r.title)}</strong></td>
                <td class="mono">${escapeHtml(r.isin)}</td>
                <td class="mono">${escapeHtml(i18n.formatDate(r.sellDate))}</td>
                <td class="mono">${escapeHtml(i18n.formatDate(r.buyDate))}</td>
                <td class="num"><span class="badge ${r.daysBetween === 0 ? "badge-danger" : "badge-amber"}">${r.daysBetween}${lang === "en" ? "d" : "g"}</span></td>
                <td class="num ${r.reenteredHigher ? "text-neg" : "text-pos"}">${i18n.formatNumber(r.sellPrice, 2)} → ${i18n.formatNumber(r.buyPrice, 2)} (${i18n.formatPct(r.priceDiffPct, 1, true)})</td>
                <td class="num text-cost">${i18n.formatCurrency(r.extraFeesEur)}</td>
              </tr>`
            )
            .join("")}
        </tbody>`;
    }
  }

  function syncCoachSubtabsUi() {
    const bar = $("coachSubtabs");
    if (!bar) return;
    bar.querySelectorAll(".coach-subtab").forEach((btn) => {
      const id = btn.getAttribute("data-coach-subtab");
      const active = id === uiState.activeSubtab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    ["actions", "costs", "discipline"].forEach((id) => {
      const panel = $(`coachSub-${id}`);
      if (panel) panel.classList.toggle("active", id === uiState.activeSubtab);
    });
  }

  function renderStrengthsWeaknesses(coach, lang) {
    const i18n = TRApp.i18n;
    const sw = (coach && coach.strengthsWeaknesses) || {};
    const scopeGroup = $("coachSwScopeGroup");
    const isHist = Boolean(sw.isHistoricalPeriod);
    if (scopeGroup) {
      scopeGroup.classList.toggle("hidden", isHist);
    }
    const effectiveScope = isHist ? "closed" : uiState.swScope;
    const bucket = (effectiveScope === "combined" ? sw.combined : sw.closed) || {};
    const byPct = uiState.swMetric === "pct";
    const winners = (byPct ? bucket.winnersPct : bucket.winnersEur) || [];
    const losers = (byPct ? bucket.losersPct : bucket.losersEur) || [];

    const renderList = (rows, isWin) => {
      if (!rows.length) {
        return `<div class="coach-sw-empty">${escapeHtml(
          isWin
            ? lang === "en"
              ? "No positive performers in this scope."
              : "Nessun titolo in profitto con i filtri selezionati."
            : lang === "en"
            ? "No losing positions in this scope — great discipline!"
            : "Nessun titolo in perdita nel periodo selezionato!"
        )}</div>`;
      }
      return rows
        .map((r, idx) => {
          const secName = lang === "en" ? r.sectorNameEn : r.sectorNameIt;
          const primaryVal = byPct
            ? i18n.formatPct(r.returnPct || 0, 2, true)
            : i18n.formatCurrency(r.netGain || 0, true);
          const secondaryVal = byPct
            ? i18n.formatCurrency(r.netGain || 0, true)
            : i18n.formatPct(r.returnPct || 0, 1, true);
          const metaParts = [];
          if (secName) metaParts.push(`<span style="color:${r.sectorColor}">●</span> ${escapeHtml(secName)}`);
          if (r.closedCount > 0) metaParts.push(`${r.closedCount} ${lang === "en" ? "closed" : "chiuse"}`);
          if (r.hasOpen) metaParts.push(`<span class="badge badge-demo">${lang === "en" ? "Open" : "Aperta"}</span>`);
          return `
            <div class="coach-sw-row" data-coach-isin="${escapeHtml(r.isin || "")}" data-coach-title="${escapeHtml(r.title || "")}" title="${lang === "en" ? "Click to inspect movements" : "Clicca per vedere i movimenti"}">
              <div class="coach-sw-row-left">
                <span class="coach-sw-rank">#${idx + 1}</span>
                <div class="coach-sw-asset">
                  <div class="coach-sw-name">${escapeHtml(r.title)}</div>
                  <div class="coach-sw-meta">${metaParts.join(" · ")}</div>
                </div>
              </div>
              <div class="coach-sw-row-right">
                <div class="coach-sw-val ${isWin ? "text-net" : "text-loss"}">${primaryVal}</div>
                <div class="coach-sw-subval">${secondaryVal}</div>
              </div>
            </div>`;
        })
        .join("");
    };

    const winEl = $("coachWinnersList");
    const lossEl = $("coachLosersList");
    if (winEl) winEl.innerHTML = renderList(winners, true);
    if (lossEl) lossEl.innerHTML = renderList(losers, false);

    // Behavior & Sectors Strip
    const strip = $("coachBehaviorStrip");
    if (strip) {
      const beh = sw.behavior || {};
      const bestSec = sw.bestSector;
      const worstSec = sw.worstSector;
      const bestM = beh.bestMonth;
      const worstM = beh.worstMonth;
      const chips = [];

      chips.push({
        label: lang === "en" ? "Best Sector" : "Miglior Settore",
        val: bestSec ? (lang === "en" ? bestSec.labelEn : bestSec.labelIt) : "—",
        sub: bestSec ? `${i18n.formatCurrency(bestSec.netGain, true)} · ${bestSec.closedCount} ${lang === "en" ? "trades" : "chiuse"}` : lang === "en" ? "No positive sector" : "Nessun settore positivo",
        cls: bestSec ? "text-net" : "",
      });
      chips.push({
        label: lang === "en" ? "Weakest Sector" : "Settore più Critico",
        val: worstSec ? (lang === "en" ? worstSec.labelEn : worstSec.labelIt) : "—",
        sub: worstSec ? `${i18n.formatCurrency(worstSec.netGain, true)} · ${worstSec.closedCount} ${lang === "en" ? "trades" : "chiuse"}` : lang === "en" ? "No negative sector" : "Nessun settore in rosso",
        cls: worstSec ? "text-loss" : "",
      });
      chips.push({
        label: lang === "en" ? "Best / Worst Month" : "Miglior / Peggior Mese",
        val: bestM
          ? `${i18n.formatMonth(bestM.ym || bestM.month)}: ${i18n.formatCurrency(bestM.netGain, true)}`
          : "—",
        sub:
          worstM && (!bestM || (worstM.ym || worstM.month) !== (bestM.ym || bestM.month))
            ? `${lang === "en" ? "Worst" : "Peggiore"}: ${i18n.formatMonth(worstM.ym || worstM.month)} (${i18n.formatCurrency(worstM.netGain, true)})`
            : lang === "en"
            ? "Single active month"
            : "Un solo mese attivo",
        cls: bestM && bestM.netGain >= 0 ? "text-net" : "text-loss",
      });
      const winH = beh.avgWinHoldingDays != null ? `${i18n.formatNumber(beh.avgWinHoldingDays, 1)}${lang === "en" ? "d" : "g"}` : "—";
      const lossH = beh.avgLossHoldingDays != null ? `${i18n.formatNumber(beh.avgLossHoldingDays, 1)}${lang === "en" ? "d" : "g"}` : "—";
      chips.push({
        label: lang === "en" ? "Holding: Wins vs Losses" : "Holding: Vincenti vs Perdenti",
        val: `${winH}  vs  ${lossH}`,
        sub:
          beh.avgWinHoldingDays != null && beh.avgLossHoldingDays != null && beh.avgLossHoldingDays > beh.avgWinHoldingDays * 1.5
            ? lang === "en"
              ? "Losses held longer than winners"
              : "Tieni le perdite più a lungo dei profitti"
            : lang === "en"
            ? "Balanced exit discipline"
            : "Durata equilibrata tra profitto e perdita",
        cls:
          beh.avgWinHoldingDays != null && beh.avgLossHoldingDays != null && beh.avgLossHoldingDays > beh.avgWinHoldingDays * 1.5
            ? "text-cost"
            : "",
      });

      strip.innerHTML = chips
        .map(
          (ch) => `
        <div class="coach-beh-chip">
          <span class="coach-beh-label">${escapeHtml(ch.label)}</span>
          <span class="coach-beh-val ${ch.cls}">${escapeHtml(ch.val)}</span>
          <span class="coach-beh-sub">${escapeHtml(ch.sub)}</span>
        </div>`
        )
        .join("");
    }
  }

  function printAuditReport() {
    const data = uiState.lastTaxData;
    if (!data) return;
    const i18n = TRApp.i18n;
    const w = window.open("", "_blank", "width=980,height=740");
    if (!w) {
      window.print();
      return;
    }
    const rowsHtml = data.auditTrades
      .map(
        (tr) => `<tr>
          <td><code>${escapeHtml(tr.transaction_id)}</code></td>
          <td><code>${escapeHtml(tr.linked_buy_transaction_ids.join(", "))}</code></td>
          <td>${escapeHtml(i18n.formatDate(tr.date))}</td>
          <td>${escapeHtml(tr.title)} (${escapeHtml(tr.isin)})</td>
          <td style="text-align:right">${i18n.formatCurrency(tr.costBasis)}</td>
          <td style="text-align:right">${i18n.formatCurrency(tr.proceeds)}</td>
          <td style="text-align:right">${i18n.formatCurrency(tr.commissions)}</td>
          <td style="text-align:right">${i18n.formatCurrency(tr.taxableResult)}</td>
          <td style="text-align:right">${i18n.formatCurrency(tr.taxWithheld)}</td>
          <td style="text-align:right">${i18n.formatCurrency(tr.netGain)}</td>
        </tr>`
      )
      .join("");

    w.document.write(`<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <title>Audit Cassetto Fiscale — ${escapeHtml(data.startDate)} / ${escapeHtml(data.endDate)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 28px; font-size: 12px; }
    .disclaimer { background: #fff7ed; border: 1px solid #fdba74; border-left: 4px solid #d97706; padding: 10px 14px; border-radius: 6px; margin-bottom: 18px; font-weight: 600; }
    h1 { margin: 0 0 4px; font-size: 18px; }
    .meta { color: #526075; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 22px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #1e3a5f; color: #fff; font-size: 11px; }
    code { font-size: 10px; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <button onclick="window.print()" style="float:right;padding:6px 12px;cursor:pointer">Stampa / Salva PDF</button>
  <h1>Audit Cassetto Fiscale — Vantage</h1>
  <div class="meta">Periodo: ${escapeHtml(data.startDate)} → ${escapeHtml(data.endDate)} · Metodo riferimento: PMC · Generato: ${new Date().toLocaleString("it-IT")}</div>
  <div class="disclaimer">${escapeHtml(data.disclaimerIt)}</div>
  <h3>Riepilogo Fiscale Stimato — Solo Trading (PMC)</h3>
  <table>
    <tr><th>Plusvalenze</th><th>Minusvalenze</th><th>Imposte Trading CSV</th><th>Guadagno Netto Trading</th><th>Minus. Pregresse Attive</th><th>Zainetto Residuo</th></tr>
    <tr>
      <td>${i18n.formatCurrency(data.pmc.plusvalenze)}</td>
      <td>${i18n.formatCurrency(data.pmc.minusvalenze)}</td>
      <td>${i18n.formatCurrency(data.pmc.tradingTaxWithheld)}</td>
      <td>${i18n.formatCurrency(data.pmc.netGainTrading)}</td>
      <td>${i18n.formatCurrency(data.zainetto.activePriorLossesTotal)}</td>
      <td><strong>${i18n.formatCurrency(data.zainetto.remainingBackpack)}</strong></td>
    </tr>
  </table>
  <h3>Dettaglio Operazioni Chiuse con transaction_id</h3>
  <table>
    <thead>
      <tr><th>transaction_id</th><th>Buy collegati</th><th>Data</th><th>Titolo (ISIN)</th><th>Costo</th><th>Ricavo</th><th>Comm.</th><th>Imponibile</th><th>Tassa CSV</th><th>Netto</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`);
    w.document.close();
  }

  function bindExtensionEvents(getState) {
    // Prior loss form submit
    const plForm = $("formPriorLoss");
    if (plForm) {
      plForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const amount = parseFloat($("inputPriorAmount").value);
        const expiryDate = $("inputPriorExpiry").value;
        const note = $("inputPriorNote").value.trim();
        if (!Number.isFinite(amount) || amount <= 0) return;

        const list = TRApp.taxBackpack.loadPriorLosses();
        list.push({
          id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          amount,
          expiryDate,
          note,
        });
        TRApp.taxBackpack.savePriorLosses(list);
        $("inputPriorAmount").value = "";
        $("inputPriorNote").value = "";
        if (uiState.reRenderCallback) uiState.reRenderCallback();
        if (uiState.toastCallback) uiState.toastCallback(TRApp.i18n.t("toastTaxSaved"));
      });
    }

    // Delete prior loss (delegated)
    document.addEventListener("click", (e) => {
      const delBtn = e.target.closest(".js-del-prior-loss");
      if (delBtn) {
        const id = delBtn.getAttribute("data-id");
        const next = TRApp.taxBackpack.loadPriorLosses().filter((x) => x.id !== id);
        TRApp.taxBackpack.savePriorLosses(next);
        if (uiState.reRenderCallback) uiState.reRenderCallback();
        if (uiState.toastCallback) uiState.toastCallback(TRApp.i18n.t("toastTaxSaved"));
      }
    });

    // Reconciliation form save / clear
    const recForm = $("formReconcile");
    if (recForm) {
      recForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const sKey = scopeKeyFor(getState());
        TRApp.taxBackpack.saveReconciliationEntry(sKey, {
          officialGains: $("recOfficialGains").value,
          officialLosses: $("recOfficialLosses").value,
          officialTaxes: $("recOfficialTaxes").value,
          officialNetTrading: $("recOfficialNetTrading").value,
          note: $("recNote").value,
        });
        if (uiState.reRenderCallback) uiState.reRenderCallback();
        if (uiState.toastCallback) uiState.toastCallback(TRApp.i18n.t("toastTaxSaved"));
      });
    }

    const btnRecClear = $("btnClearReconcile");
    if (btnRecClear) {
      btnRecClear.addEventListener("click", () => {
        const sKey = scopeKeyFor(getState());
        TRApp.taxBackpack.saveReconciliationEntry(sKey, {
          officialGains: null,
          officialLosses: null,
          officialTaxes: null,
          officialNetTrading: null,
          note: "",
        });
        if (uiState.reRenderCallback) uiState.reRenderCallback();
      });
    }

    // Audit Exports
    const btnAuditCsv = $("btnTaxExportCsv");
    if (btnAuditCsv) {
      btnAuditCsv.addEventListener("click", () => {
        if (!uiState.lastTaxData) return;
        const csv = TRApp.taxBackpack.exportAuditCSV(uiState.lastTaxData);
        downloadFile(csv, `cassetto-fiscale-audit-${uiState.lastTaxData.endDate}.csv`, "text/csv;charset=utf-8;");
        if (uiState.toastCallback) uiState.toastCallback(TRApp.i18n.t("toastAuditExported"));
      });
    }

    const btnAuditJson = $("btnTaxExportJson");
    if (btnAuditJson) {
      btnAuditJson.addEventListener("click", () => {
        if (!uiState.lastTaxData) return;
        const json = TRApp.taxBackpack.exportAuditJSON(uiState.lastTaxData);
        downloadFile(json, `cassetto-fiscale-audit-${uiState.lastTaxData.endDate}.json`, "application/json;charset=utf-8;");
        if (uiState.toastCallback) uiState.toastCallback(TRApp.i18n.t("toastAuditExported"));
      });
    }

    const btnPrint = $("btnTaxPrint");
    if (btnPrint) {
      btnPrint.addEventListener("click", printAuditReport);
    }

    // Coach sort buttons
    const sortGroup = $("coachSortGroup");
    if (sortGroup) {
      sortGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-coach-sort]");
        if (!btn) return;
        uiState.coachSortBy = btn.getAttribute("data-coach-sort");
        sortGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if (uiState.lastAnalytics && uiState.lastAppState) {
          renderCoachTabWithLoader(uiState.lastAnalytics, uiState.lastAppState, false);
        } else if (uiState.reRenderCallback) {
          uiState.reRenderCallback();
        }
      });
    }

    // Coach threshold pills
    const ticketGroup = $("coachTicketGroup");
    if (ticketGroup) {
      ticketGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-ticket-max]");
        if (!btn) return;
        uiState.smallTicketThreshold = Number(btn.getAttribute("data-ticket-max"));
        ticketGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if (uiState.lastAnalytics && uiState.lastAppState) {
          renderCoachTabWithLoader(uiState.lastAnalytics, uiState.lastAppState, true);
        } else if (uiState.reRenderCallback) {
          uiState.reRenderCallback();
        }
      });
    }

    const reentryGroup = $("coachReentryGroup");
    if (reentryGroup) {
      reentryGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-reentry-days]");
        if (!btn) return;
        uiState.reentryWindowDays = Number(btn.getAttribute("data-reentry-days"));
        reentryGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if (uiState.lastAnalytics && uiState.lastAppState) {
          renderCoachTabWithLoader(uiState.lastAnalytics, uiState.lastAppState, true);
        } else if (uiState.reRenderCallback) {
          uiState.reRenderCallback();
        }
      });
    }

    // Operatività — Strengths/Weaknesses switches (€ vs %, Closed vs Incl. Open)
    const swMetricGroup = $("coachSwMetricGroup");
    if (swMetricGroup) {
      swMetricGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sw-metric]");
        if (!btn) return;
        uiState.swMetric = btn.getAttribute("data-sw-metric");
        swMetricGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if (uiState.lastCoachData) {
          renderStrengthsWeaknesses(uiState.lastCoachData, TRApp.i18n ? TRApp.i18n.getLang() : "it");
        }
      });
    }

    const swScopeGroup = $("coachSwScopeGroup");
    if (swScopeGroup) {
      swScopeGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sw-scope]");
        if (!btn) return;
        uiState.swScope = btn.getAttribute("data-sw-scope");
        swScopeGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if (uiState.lastCoachData) {
          renderStrengthsWeaknesses(uiState.lastCoachData, TRApp.i18n ? TRApp.i18n.getLang() : "it");
        }
      });
    }

    // Operatività — Scalable thematic sub-tabs
    const coachSubtabs = $("coachSubtabs");
    if (coachSubtabs) {
      coachSubtabs.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-coach-subtab]");
        if (!btn) return;
        uiState.activeSubtab = btn.getAttribute("data-coach-subtab");
        syncCoachSubtabsUi();
      });
    }

    // Operatività — Clickable asset rows opening Unified Drill-Down Dialog
    const coachPanel = $("tab-coach");
    if (coachPanel) {
      coachPanel.addEventListener("click", (e) => {
        const row = e.target.closest("[data-coach-isin], [data-coach-title]");
        if (!row || !TRApp.drilldown || !uiState.lastAnalytics || !uiState.lastAppState) return;
        const isin = row.getAttribute("data-coach-isin") || "";
        const title = row.getAttribute("data-coach-title") || "";
        const appSt = uiState.lastAppState;
        const sel = appSt.selectedBrokers || [];
        const brokerMoves =
          sel.length > 0
            ? (appSt.movements || []).filter((m) => sel.includes(m.broker || "Trade Republic"))
            : appSt.movements || [];
        const brokerLabel = sel.length > 0 ? sel.join(", ") : TRApp.i18n ? TRApp.i18n.t("bankFilterAll") : "Tutte";
        TRApp.drilldown.openForAsset(isin, title, uiState.lastAnalytics, brokerMoves, {
          brokerLabel,
          preferAllHistory: false,
        });
      });
    }
  }

  TRApp.extensionsUI = {
    init: ({ getState, reRender, showToast }) => {
      uiState.reRenderCallback = reRender;
      uiState.toastCallback = showToast;
      bindExtensionEvents(getState);
    },
    render: (analytics, appState) => {
      uiState.lastAnalytics = analytics;
      uiState.lastAppState = appState;
      renderTaxTab(analytics, appState);
      const coachActive = $("tab-coach") && $("tab-coach").classList.contains("active");
      if (coachActive) {
        renderCoachTabWithLoader(analytics, appState, false);
      } else {
        // Mark scope dirty so clicking the Suggerimenti tab recalculates smoothly with loader
        uiState.lastCoachScopeSignature = "";
      }
    },
    onTabActivated: (tabName) => {
      if (tabName === "coach" && uiState.lastAnalytics && uiState.lastAppState) {
        const lang = TRApp.i18n ? TRApp.i18n.getLang() : "it";
        const scope = buildCoachScopeInfo(uiState.lastAnalytics, uiState.lastAppState, lang);
        if (scope.sig !== uiState.lastCoachScopeSignature) {
          renderCoachTabWithLoader(uiState.lastAnalytics, uiState.lastAppState, false);
        }
      }
    },
  };
})(window);
