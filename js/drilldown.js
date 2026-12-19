/* Vantage — Unified Interactive Drill-Down Dialog for KPIs, Charts & Operatività */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function round2(n) {
    return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
  }

  function normKey(s) {
    return String(s || "").trim().toUpperCase();
  }

  function matchesAsset(row, isin, title) {
    const rIsin = normKey(row.isin);
    const tIsin = normKey(isin);
    if (tIsin && rIsin && rIsin === tIsin) return true;
    const rTitle = normKey(row.title);
    const tTitle = normKey(title);
    if (tTitle && rTitle && rTitle === tTitle) return true;
    return false;
  }

  function getLang() {
    return TRApp.i18n ? TRApp.i18n.getLang() : "it";
  }

  function formatCur(v, signed = false) {
    return TRApp.i18n ? TRApp.i18n.formatCurrency(v, signed) : `${Number(v || 0).toFixed(2)} €`;
  }

  function formatPct(v, dec = 2, signed = false) {
    return TRApp.i18n ? TRApp.i18n.formatPct(v, dec, signed) : `${(Number(v || 0) * 100).toFixed(dec)}%`;
  }

  function formatNum(v, dec = 2) {
    return TRApp.i18n ? TRApp.i18n.formatNumber(v, dec) : String(v);
  }

  function formatDate(iso) {
    return TRApp.i18n && TRApp.i18n.formatDate ? TRApp.i18n.formatDate(iso) : String(iso || "—");
  }

  /* ================= Pure Dataset Builders (Unit-Testable) ================= */

  function buildScopeLabel(analytics, opts = {}) {
    if (opts.scopeLabel) return opts.scopeLabel;
    const lang = getLang();
    const broker = opts.brokerLabel || (lang === "en" ? "Selected banks" : "Banche selezionate");
    const period = analytics ? `${formatDate(analytics.startDate)} → ${formatDate(analytics.endDate)}` : "";
    return period ? `${broker} · ${period}` : broker;
  }

  function buildDatasetForKpi(kpiId, analytics, allBrokerMovements = [], opts = {}) {
    if (!analytics) return null;
    const lang = getLang();
    const p = analytics.periodSummary || {};
    const moves = analytics.movementsInPeriod || [];
    const closed = analytics.closedInPeriod || [];
    const positions = analytics.openPositions || [];
    const scopeLabel = buildScopeLabel(analytics, opts);

    if (kpiId === "netGain" || kpiId === "grossGain" || kpiId === "winRate" || kpiId === "closedCount") {
      const titles = {
        netGain: lang === "en" ? "Realized Net Profit — Closed Trades" : "Guadagno Netto Realizzato — Operazioni Chiuse",
        grossGain: lang === "en" ? "Realized Gross Profit — Closed Trades" : "Guadagno Lordo Realizzato — Operazioni Chiuse",
        winRate: lang === "en" ? "Win Rate — Closed Trades Breakdown" : "% Operazioni in Profitto — Dettaglio Chiusure",
        closedCount: lang === "en" ? "Closed Trades in Period" : "Operazioni Chiuse nel Periodo",
      };
      const defaultFilter = kpiId === "winRate" ? "all" : "all";
      return {
        title: titles[kpiId],
        subtitle: lang === "en" ? "Click any row to inspect the full movement history for that asset" : "Clicca su una riga per vedere tutti i movimenti del titolo",
        scopeLabel,
        mode: "closed",
        rows: closed.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "")),
        defaultFilter,
        quickFilters: [
          { id: "all", label: lang === "en" ? `All (${closed.length})` : `Tutte (${closed.length})` },
          { id: "win", label: lang === "en" ? `Winners (${p.winningCount || 0})` : `In Profitto (${p.winningCount || 0})` },
          { id: "loss", label: lang === "en" ? `Losers (${p.losingCount || 0})` : `In Perdita (${p.losingCount || 0})` },
        ],
        summaryCards: [
          { label: lang === "en" ? "Closed Trades" : "Chiuse", value: String(closed.length) },
          { label: lang === "en" ? "Gross P&L" : "Lordo", value: formatCur(p.grossGainTrading, true), cls: p.grossGainTrading >= 0 ? "text-gross" : "text-loss" },
          { label: lang === "en" ? "Fees + Taxes" : "Comm. + Tasse", value: formatCur((p.totalPaidCommissions || 0) + (p.tradingTaxes || 0)), cls: "text-cost" },
          { label: lang === "en" ? "Net P&L" : "Netto", value: formatCur(p.netGainTrading, true), cls: p.netGainTrading >= 0 ? "text-net" : "text-loss" },
        ],
        exportSlug: `vantage-${kpiId}`,
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (kpiId === "dividends") {
      const rows = moves
        .filter((m) => m.type === "DIVIDEND" || m.type === "DIVIDEND_TAX")
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      return {
        title: lang === "en" ? "Net Dividends — Movements" : "Dividendi Netti — Movimenti",
        subtitle: lang === "en" ? "Credited stock dividends and withholding taxes in the selected period" : "Dividendi azionari accreditati e relative ritenute nel periodo selezionato",
        scopeLabel,
        mode: "movements",
        rows,
        summaryCards: [
          { label: lang === "en" ? "Movements" : "Movimenti", value: String(rows.length) },
          { label: lang === "en" ? "Gross Dividends" : "Dividendi Lordi", value: formatCur(p.dividendsGross || 0), cls: "text-passive" },
          { label: lang === "en" ? "Withholding Tax" : "Ritenute", value: formatCur(p.dividendsTax || 0), cls: "text-cost" },
          { label: lang === "en" ? "Net Dividends" : "Dividendi Netti", value: formatCur(p.dividendsNet || 0), cls: "text-passive" },
        ],
        exportSlug: "vantage-dividendi",
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (kpiId === "interest") {
      const rows = moves
        .filter((m) => m.type === "INTEREST" || m.type === "INTEREST_TAX")
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      return {
        title: lang === "en" ? "Cash Interest — Movements" : "Interessi Liquidità — Movimenti",
        subtitle: lang === "en" ? "Interest payments and withholding taxes in the selected period" : "Interessi accreditati sulla liquidità e ritenute nel periodo selezionato",
        scopeLabel,
        mode: "movements",
        rows,
        summaryCards: [
          { label: lang === "en" ? "Movements" : "Movimenti", value: String(rows.length) },
          { label: lang === "en" ? "Gross Interest" : "Interessi Lordi", value: formatCur(p.interestGross || 0), cls: "text-passive" },
          { label: lang === "en" ? "Withholding Tax" : "Ritenute", value: formatCur(p.interestTax || 0), cls: "text-cost" },
          { label: lang === "en" ? "Net Interest" : "Interessi Netti", value: formatCur(p.interestNet || 0), cls: "text-passive" },
        ],
        exportSlug: "vantage-interessi",
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (kpiId === "feesTaxes") {
      const rows = moves
        .filter(
          (m) =>
            (m.category === "TRADING" && (Math.abs(m.commission || 0) > 0.004 || Math.abs(m.tax || 0) > 0.004)) ||
            m.type === "CAPITAL_GAIN_TAX" ||
            m.type === "TAX_REFUND"
        )
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const hasOfficialTax = analytics.officialTaxSummary && analytics.officialTaxSummary.taxPaidAbs > 0.005;
      const subNote = hasOfficialTax
        ? lang === "en"
          ? `Includes official Zainetto Fiscale capital gain taxes (${formatCur(-analytics.officialTaxSummary.taxPaidAbs)})`
          : `Include le imposte Capital Gain dallo Zainetto Fiscale ufficiale (${formatCur(-analytics.officialTaxSummary.taxPaidAbs)})`
        : lang === "en"
        ? "All trading orders with paid commissions or trading taxes"
        : "Tutti gli ordini con commissioni pagate o imposte di trading";
      return {
        title: lang === "en" ? "Trading Fees & Taxes — Breakdown" : "Commissioni & Tasse Trading — Dettaglio",
        subtitle: subNote,
        scopeLabel,
        mode: "movements",
        rows,
        quickFilters: [
          { id: "all", label: lang === "en" ? `All (${rows.length})` : `Tutti (${rows.length})` },
          { id: "fees", label: lang === "en" ? "With Fees" : "Con Commissioni" },
          { id: "taxes", label: lang === "en" ? "With Taxes" : "Con Tasse" },
        ],
        summaryCards: [
          { label: lang === "en" ? "Orders / Items" : "Movimenti", value: String(rows.length) },
          { label: lang === "en" ? "Paid Commissions" : "Commissioni", value: formatCur(p.totalPaidCommissions || 0), cls: "text-cost" },
          { label: lang === "en" ? "Trading Taxes" : "Tasse Trading", value: formatCur(p.tradingTaxes || 0), cls: "text-cost" },
          { label: lang === "en" ? "Total Impact" : "Impatto Totale", value: formatCur((p.totalPaidCommissions || 0) + (p.tradingTaxes || 0)), cls: "text-cost" },
        ],
        exportSlug: "vantage-commissioni-tasse",
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (kpiId === "otherTaxes") {
      const otherTypes = new Set(["TOBIN_TAX", "STAMP_DUTY_DOSSIER", "STAMP_DUTY_CASH", "ACCOUNT_FEE"]);
      const rows = moves
        .filter((m) => otherTypes.has(m.type))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      return {
        title: lang === "en" ? "Tobin Tax & Stamp Duties — Movements" : "Tobin Tax & Bolli — Movimenti",
        subtitle: lang === "en" ? "Securities stamp duty, account stamp duty, Tobin Tax, and account fees" : "Imposta di bollo dossier titoli, bollo conto, Tobin Tax e canoni conto",
        scopeLabel,
        mode: "movements",
        rows,
        summaryCards: [
          { label: lang === "en" ? "Movements" : "Movimenti", value: String(rows.length) },
          { label: "Tobin Tax", value: formatCur(p.tobinTax || 0), cls: "text-cost" },
          { label: lang === "en" ? "Dossier Stamp" : "Bollo Titoli", value: formatCur(p.stampDutyDossier || 0), cls: "text-cost" },
          { label: lang === "en" ? "Account Stamp" : "Bollo Conto", value: formatCur(p.stampDutyCash || 0), cls: "text-cost" },
        ],
        exportSlug: "vantage-tobin-bolli",
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (kpiId === "deposits") {
      const depTypes = new Set(["DEPOSIT", "WITHDRAWAL", "TRANSFER_IN", "TRANSFER_OUT", "CARD_SPEND"]);
      const rows = moves
        .filter((m) => depTypes.has(m.type))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const inflow = round2(rows.filter((m) => (m.cashImpact || m.amount || 0) > 0).reduce((s, m) => s + (m.cashImpact || m.amount || 0), 0));
      const outflow = round2(rows.filter((m) => (m.cashImpact || m.amount || 0) < 0).reduce((s, m) => s + (m.cashImpact || m.amount || 0), 0));
      return {
        title: lang === "en" ? "Cash Transfers & Deposits" : "Bonifici & Movimenti Cassa",
        subtitle: lang === "en" ? "Inbound deposits and outbound withdrawals in the selected period" : "Versamenti in entrata e prelievi in uscita nel periodo selezionato",
        scopeLabel,
        mode: "movements",
        rows,
        quickFilters: [
          { id: "all", label: lang === "en" ? `All (${rows.length})` : `Tutti (${rows.length})` },
          { id: "inflow", label: lang === "en" ? "Deposits" : "Entrate" },
          { id: "outflow", label: lang === "en" ? "Withdrawals" : "Uscite" },
        ],
        summaryCards: [
          { label: lang === "en" ? "Transfers" : "Movimenti", value: String(rows.length) },
          { label: lang === "en" ? "Inbound" : "Entrate", value: formatCur(inflow), cls: "text-net" },
          { label: lang === "en" ? "Outbound" : "Uscite", value: formatCur(outflow), cls: "text-loss" },
          { label: lang === "en" ? "Net Flow" : "Flusso Netto", value: formatCur(round2(inflow + outflow), true) },
        ],
        exportSlug: "vantage-bonifici",
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (kpiId === "invested" || kpiId === "unrealizedPl") {
      const sortedPos = positions.slice().sort((a, b) =>
        kpiId === "unrealizedPl" ? Math.abs(b.unrealizedPl) - Math.abs(a.unrealizedPl) : b.invested - a.invested
      );
      const totalInv = round2(sortedPos.reduce((s, x) => s + (x.invested || 0), 0));
      const totalMv = round2(sortedPos.reduce((s, x) => s + (x.marketValue || 0), 0));
      const totalUnr = round2(sortedPos.reduce((s, x) => s + (x.unrealizedPl || 0), 0));
      return {
        title:
          kpiId === "unrealizedPl"
            ? lang === "en"
              ? "Open Unrealized P&L — Holdings"
              : "P&L Non Realizzato — Posizioni Aperte"
            : lang === "en"
            ? "Open Invested Capital — Holdings"
            : "Capitale Investito Aperto — Posizioni",
        subtitle: lang === "en" ? "Click any holding to inspect all its historical movements" : "Clicca su un titolo per vedere tutti i suoi movimenti storici",
        scopeLabel,
        mode: "positions",
        rows: sortedPos,
        summaryCards: [
          { label: lang === "en" ? "Open Positions" : "Posizioni Aperte", value: String(sortedPos.length) },
          { label: lang === "en" ? "Invested" : "Capitale Investito", value: formatCur(totalInv) },
          { label: lang === "en" ? "Market Value" : "Valore Attuale", value: formatCur(totalMv) },
          { label: lang === "en" ? "Unrealized P&L" : "P&L Non Realizzato", value: formatCur(totalUnr, true), cls: totalUnr >= 0 ? "text-net" : "text-loss" },
        ],
        exportSlug: `vantage-${kpiId}`,
        context: { analytics, allBrokerMovements, opts },
      };
    }

    return null;
  }

  function buildDatasetForAsset(isin, title, analytics, allBrokerMovements = [], opts = {}) {
    const lang = getLang();
    const preferAllHistory = opts.preferAllHistory !== false;
    const periodMoves = (analytics && analytics.movementsInPeriod ? analytics.movementsInPeriod : []).filter((m) =>
      matchesAsset(m, isin, title)
    );
    const fullMoves = (allBrokerMovements || []).filter((m) => matchesAsset(m, isin, title));
    const baseMoves = (preferAllHistory && fullMoves.length > 0 ? fullMoves : periodMoves.length > 0 ? periodMoves : fullMoves)
      .slice()
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    const totalBuys = round2(baseMoves.filter((m) => m.type === "BUY").reduce((s, m) => s + Math.abs(m.amount || 0), 0));
    const totalSells = round2(baseMoves.filter((m) => m.type === "SELL").reduce((s, m) => s + Math.abs(m.amount || 0), 0));
    const totalFees = round2(baseMoves.reduce((s, m) => s + Math.abs(m.commission || 0), 0));
    const closedForAsset = (analytics && analytics.closedInPeriod ? analytics.closedInPeriod : []).filter((t) =>
      matchesAsset(t, isin, title)
    );
    const realizedPeriodNet = round2(closedForAsset.reduce((s, t) => s + (t.netGain || 0), 0));

    const label = title || isin || (lang === "en" ? "Asset" : "Titolo");
    const periodStart = analytics ? analytics.startDate : "";
    const periodEnd = analytics ? analytics.endDate : "";
    const hasHistoryOutsidePeriod = fullMoves.length > periodMoves.length && periodMoves.length > 0;

    const quickFilters = [
      { id: "all", label: lang === "en" ? `All (${baseMoves.length})` : `Tutti (${baseMoves.length})` },
      { id: "trading", label: "Trading" },
    ];
    if (baseMoves.some((m) => m.type === "DIVIDEND" || m.type === "DIVIDEND_TAX" || m.category === "CORPORATE_ACTION")) {
      quickFilters.push({ id: "other", label: lang === "en" ? "Dividends / Corp." : "Dividendi / Eventi" });
    }
    if (hasHistoryOutsidePeriod && preferAllHistory) {
      quickFilters.push({ id: "inPeriod", label: lang === "en" ? `Selected period (${periodMoves.length})` : `Solo periodo (${periodMoves.length})` });
    }

    return {
      title: isin ? `${label} (${isin})` : label,
      subtitle:
        preferAllHistory && fullMoves.length > periodMoves.length
          ? lang === "en"
            ? `Showing full movement history for this asset across selected bank(s)`
            : `Storico completo dei movimenti sul titolo per le banche selezionate`
          : lang === "en"
          ? `All movements for this asset in the selected period`
          : `Tutti i movimenti sul titolo nel periodo selezionato`,
      scopeLabel: buildScopeLabel(analytics, opts),
      mode: "movements",
      rows: baseMoves,
      periodRange: { start: periodStart, end: periodEnd },
      quickFilters,
      summaryCards: [
        { label: lang === "en" ? "Movements" : "Movimenti", value: String(baseMoves.length) },
        { label: lang === "en" ? "Total Bought" : "Acquisti", value: formatCur(totalBuys) },
        { label: lang === "en" ? "Total Sold" : "Vendite", value: formatCur(totalSells) },
        closedForAsset.length > 0
          ? {
              label: lang === "en" ? "Period Realized Net" : "Netto Chiuso Periodo",
              value: formatCur(realizedPeriodNet, true),
              cls: realizedPeriodNet >= 0 ? "text-net" : "text-loss",
            }
          : { label: lang === "en" ? "Total Fees" : "Commissioni", value: formatCur(-totalFees), cls: "text-cost" },
      ],
      exportSlug: `vantage-${String(isin || label).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      context: { analytics, allBrokerMovements, opts },
    };
  }

  function buildDatasetForSector(sector, analytics, allBrokerMovements = [], opts = {}) {
    if (!sector || !analytics) return null;
    const lang = getLang();
    const secKey = sector.sectorKey;
    const secName = lang === "en" ? sector.labelEn || sector.labelIt : sector.labelIt || sector.labelEn;

    if (opts.historicalInvestedMode) {
      const classifyFn = TRApp.engine && TRApp.engine.classifySector;
      const moves = (analytics.movementsInPeriod || [])
        .filter((m) => m.category === "TRADING" && (classifyFn ? classifyFn(m.isin, m.title, m.assetClass) === secKey : false))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const totalBought = round2(moves.filter((m) => m.type === "BUY").reduce((s, m) => s + Math.abs(m.amount || 0), 0));
      const totalSold = round2(moves.filter((m) => m.type === "SELL").reduce((s, m) => s + Math.abs(m.amount || 0), 0));
      return {
        title: `${lang === "en" ? "Sector Invested" : "Settore Investito"}: ${secName}`,
        subtitle: lang === "en" ? "Trading movements in this sector during the selected period" : "Movimenti di trading in questo settore nel periodo selezionato",
        scopeLabel: buildScopeLabel(analytics, opts),
        mode: "movements",
        rows: moves,
        defaultFilter: "all",
        quickFilters: [
          { id: "all", label: lang === "en" ? `All (${moves.length})` : `Tutti (${moves.length})` },
          { id: "buys", label: lang === "en" ? "Buys only" : "Solo Acquisti" },
          { id: "sells", label: lang === "en" ? "Sells only" : "Solo Vendite" },
        ],
        summaryCards: [
          { label: lang === "en" ? "Assets" : "Titoli", value: String(sector.count || 0) },
          { label: lang === "en" ? "Invested Weight" : "Peso %", value: formatPct(sector.pct || 0, 1) },
          { label: lang === "en" ? "Total Bought" : "Totale Acquistato", value: formatCur(totalBought) },
          { label: lang === "en" ? "Total Sold" : "Totale Venduto", value: formatCur(totalSold) },
        ],
        exportSlug: `vantage-settore-investito-${secKey}`,
        context: { analytics, allBrokerMovements, opts },
      };
    }

    const positions = (analytics.openPositions || []).filter((p) => p.sectorKey === secKey);
    const totalInv = round2(positions.reduce((s, p) => s + (p.invested || 0), 0));
    const totalUnr = round2(positions.reduce((s, p) => s + (p.unrealizedPl || 0), 0));

    return {
      title: `${lang === "en" ? "Sector" : "Settore"}: ${secName}`,
      subtitle: lang === "en" ? "Holdings in this sector — click any row to inspect its movements" : "Posizioni in questo settore — clicca su un titolo per vedere i suoi movimenti",
      scopeLabel: buildScopeLabel(analytics, opts),
      mode: "positions",
      rows: positions.slice().sort((a, b) => b.invested - a.invested),
      summaryCards: [
        { label: lang === "en" ? "Holdings" : "Titoli", value: String(positions.length) },
        { label: lang === "en" ? "Weight" : "Peso %", value: formatPct(sector.pct || 0, 1) },
        { label: lang === "en" ? "Invested" : "Investito", value: formatCur(totalInv) },
        { label: lang === "en" ? "Unrealized P&L" : "P&L Aperto", value: formatCur(totalUnr, true), cls: totalUnr >= 0 ? "text-net" : "text-loss" },
      ],
      exportSlug: `vantage-settore-${secKey}`,
      context: { analytics, allBrokerMovements, opts },
    };
  }

  function buildDatasetForOtherAssets(otherSlice, analytics, allBrokerMovements = [], opts = {}) {
    if (!otherSlice || !analytics) return null;
    const lang = getLang();
    const list = otherSlice.otherAssets || [];
    const keySet = new Set(list.map((x) => normKey(x.isin || x.title)));
    const moves = (analytics.movementsInPeriod || [])
      .filter((m) => m.category === "TRADING" && keySet.has(normKey(m.isin || m.title)))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const totalBought = round2(moves.filter((m) => m.type === "BUY").reduce((s, m) => s + Math.abs(m.amount || 0), 0));
    return {
      title: lang === "en" ? otherSlice.labelEn || otherSlice.label : otherSlice.label,
      subtitle: lang === "en" ? "Trading movements for remaining assets in the selected period" : "Movimenti di trading sui restanti titoli del periodo selezionato",
      scopeLabel: buildScopeLabel(analytics, opts),
      mode: "movements",
      rows: moves,
      quickFilters: [
        { id: "all", label: lang === "en" ? `All (${moves.length})` : `Tutti (${moves.length})` },
        { id: "buys", label: lang === "en" ? "Buys only" : "Solo Acquisti" },
        { id: "sells", label: lang === "en" ? "Sells only" : "Solo Vendite" },
      ],
      summaryCards: [
        { label: lang === "en" ? "Assets" : "Titoli", value: String(list.length) },
        { label: lang === "en" ? "Movements" : "Movimenti", value: String(moves.length) },
        { label: lang === "en" ? "Total Bought" : "Totale Acquistato", value: formatCur(totalBought) },
      ],
      exportSlug: "vantage-altri-titoli",
      context: { analytics, allBrokerMovements, opts },
    };
  }

  function matchesMonthOrQuarter(dateStr, key) {
    const s = String(dateStr || "");
    if (!key) return false;
    const qMatch = /^(\d{4})-Q([1-4])$/.exec(key);
    if (qMatch) {
      const yr = qMatch[1];
      const q = Number(qMatch[2]);
      if (!s.startsWith(yr + "-")) return false;
      const mo = parseInt(s.slice(5, 7), 10);
      return mo >= (q - 1) * 3 + 1 && mo <= q * 3;
    }
    return s.startsWith(key);
  }

  function buildDatasetForMonth(monthRow, analytics, allBrokerMovements = [], opts = {}) {
    if (!monthRow || !analytics) return null;
    const lang = getLang();
    const key = monthRow.key || monthRow.month || monthRow.ym;
    const labelTitle = monthRow.tipTitle || key;
    const closedInMonth = (analytics.closedInPeriod || [])
      .filter((t) => matchesMonthOrQuarter(t.date, key))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const movesInMonth = (analytics.movementsInPeriod || [])
      .filter((m) => matchesMonthOrQuarter(m.date, key))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const costsAbs = Math.abs(monthRow.costsAbs != null ? monthRow.costsAbs : monthRow.feesAndTaxes || 0);

    const useClosed = closedInMonth.length > 0;
    return {
      title: `${lang === "en" ? "Period Breakdown" : "Dettaglio Periodo"} — ${labelTitle}`,
      subtitle: useClosed
        ? lang === "en"
          ? `Closed trades in ${labelTitle} (${movesInMonth.length} total ledger movements)`
          : `Operazioni chiuse in ${labelTitle} (${movesInMonth.length} movimenti totali nel periodo)`
        : lang === "en"
        ? `Ledger movements recorded in ${labelTitle}`
        : `Movimenti registrati in ${labelTitle}`,
      scopeLabel: buildScopeLabel(analytics, opts),
      mode: useClosed ? "closed" : "movements",
      rows: useClosed ? closedInMonth : movesInMonth,
      quickFilters: useClosed
        ? [
            { id: "all", label: lang === "en" ? `All (${closedInMonth.length})` : `Tutte (${closedInMonth.length})` },
            { id: "win", label: lang === "en" ? "Winners" : "In Profitto" },
            { id: "loss", label: lang === "en" ? "Losers" : "In Perdita" },
          ]
        : [],
      summaryCards: [
        { label: lang === "en" ? "Closed" : "Chiuse", value: String(closedInMonth.length) },
        { label: lang === "en" ? "Net P&L" : "Guadagno Netto", value: formatCur(monthRow.netGain || 0, true), cls: (monthRow.netGain || 0) >= 0 ? "text-net" : "text-loss" },
        { label: lang === "en" ? "Fees + Taxes" : "Comm. + Tasse", value: formatCur(-costsAbs), cls: "text-cost" },
        { label: lang === "en" ? "All Movements" : "Movimenti", value: String(movesInMonth.length) },
      ],
      exportSlug: `vantage-periodo-${String(key).toLowerCase()}`,
      context: { analytics, allBrokerMovements, opts },
    };
  }

  function buildDatasetForAssetClass(assetClassKey, analytics, allBrokerMovements = [], opts = {}) {
    if (!analytics) return null;
    const lang = getLang();
    const isEtf = assetClassKey === "etfLabel" || assetClassKey === "FUND";
    const positions = (analytics.openPositions || []).filter((p) => (isEtf ? p.assetClass === "FUND" : p.assetClass !== "FUND"));
    const totalInv = round2(positions.reduce((s, p) => s + (p.invested || 0), 0));
    const totalMv = round2(positions.reduce((s, p) => s + (p.marketValue || 0), 0));
    const totalUnr = round2(positions.reduce((s, p) => s + (p.unrealizedPl || 0), 0));
    const title = isEtf ? "ETF" : lang === "en" ? "Stocks" : "Azioni";
    return {
      title: `${lang === "en" ? "Open Allocation" : "Allocazione Aperta"} — ${title}`,
      subtitle: lang === "en" ? "Click any holding to inspect all its movements" : "Clicca su un titolo per vedere tutti i suoi movimenti",
      scopeLabel: buildScopeLabel(analytics, opts),
      mode: "positions",
      rows: positions.slice().sort((a, b) => b.invested - a.invested),
      summaryCards: [
        { label: lang === "en" ? "Holdings" : "Posizioni", value: String(positions.length) },
        { label: lang === "en" ? "Invested" : "Investito", value: formatCur(totalInv) },
        { label: lang === "en" ? "Market Value" : "Valore Attuale", value: formatCur(totalMv) },
        { label: lang === "en" ? "Unrealized P&L" : "P&L Aperto", value: formatCur(totalUnr, true), cls: totalUnr >= 0 ? "text-net" : "text-loss" },
      ],
      exportSlug: `vantage-alloc-${isEtf ? "etf" : "azioni"}`,
      context: { analytics, allBrokerMovements, opts },
    };
  }

  function buildDatasetForWaterfall(stepKey, analytics, allBrokerMovements = [], opts = {}) {
    if (!analytics) return null;
    if (stepKey === "gross") return buildDatasetForKpi("grossGain", analytics, allBrokerMovements, opts);
    if (stepKey === "net") return buildDatasetForKpi("netGain", analytics, allBrokerMovements, opts);
    const lang = getLang();
    const moves = analytics.movementsInPeriod || [];
    const p = analytics.periodSummary || {};
    const scopeLabel = buildScopeLabel(analytics, opts);

    if (stepKey === "commissions") {
      const rows = moves
        .filter((m) => Math.abs(m.commission || 0) > 0.004)
        .sort((a, b) => Math.abs(b.commission || 0) - Math.abs(a.commission || 0));
      return {
        title: lang === "en" ? "Paid Commissions — Orders" : "Commissioni Pagate — Ordini",
        subtitle: lang === "en" ? "All trading orders sorted by commission amount" : "Tutti gli ordini con commissioni pagate, ordinati per importo",
        scopeLabel,
        mode: "movements",
        rows,
        summaryCards: [
          { label: lang === "en" ? "Paid Orders" : "Ordini con Fee", value: String(rows.length) },
          { label: lang === "en" ? "Total Commissions" : "Totale Commissioni", value: formatCur(p.totalPaidCommissions || 0), cls: "text-cost" },
          {
            label: lang === "en" ? "Avg / Order" : "Media / Ordine",
            value: formatCur(rows.length ? Math.abs(p.totalPaidCommissions || 0) / rows.length : 0),
          },
        ],
        exportSlug: "vantage-commissioni",
        context: { analytics, allBrokerMovements, opts },
      };
    }

    if (stepKey === "taxes") {
      const rows = moves
        .filter((m) => Math.abs(m.tax || 0) > 0.004 || m.type === "CAPITAL_GAIN_TAX" || m.type === "TAX_REFUND")
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const hasOffTax = analytics.officialTaxSummary && analytics.officialTaxSummary.taxPaidAbs > 0.005;
      return {
        title: lang === "en" ? "Trading Taxes — Breakdown" : "Imposte Trading — Dettaglio",
        subtitle: hasOffTax
          ? lang === "en"
            ? `Official Zainetto Fiscale tax total: ${formatCur(-analytics.officialTaxSummary.taxPaidAbs)} (${rows.length} ledger tax rows)`
            : `Totale imposte dallo Zainetto Fiscale ufficiale: ${formatCur(-analytics.officialTaxSummary.taxPaidAbs)} (${rows.length} righe imposte nel registro)`
          : lang === "en"
          ? "Trading taxes withheld on closed trades"
          : "Imposte trattenute sulle operazioni chiuse",
        scopeLabel,
        mode: "movements",
        rows,
        summaryCards: [
          { label: lang === "en" ? "Tax Rows" : "Righe Imposte", value: String(rows.length) },
          { label: lang === "en" ? "Total Trading Taxes" : "Totale Imposte", value: formatCur(p.tradingTaxes || 0), cls: "text-cost" },
        ],
        exportSlug: "vantage-imposte-trading",
        context: { analytics, allBrokerMovements, opts },
      };
    }
    return null;
  }

  function buildDatasetForTrade(trade, analytics, allBrokerMovements = [], opts = {}) {
    if (!trade) return null;
    const lang = getLang();
    const fullMoves = (allBrokerMovements || [])
      .filter((m) => matchesAsset(m, trade.isin, trade.title) && (!trade.date || m.date <= trade.date))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return {
      title: `${trade.title} (${formatDate(trade.date)})`,
      subtitle: lang === "en" ? `Closed trade detail & preceding movements for ${trade.isin || trade.title}` : `Dettaglio chiusura e movimenti collegati per ${trade.isin || trade.title}`,
      scopeLabel: buildScopeLabel(analytics, opts),
      mode: "movements",
      rows: fullMoves,
      summaryCards: [
        { label: lang === "en" ? "Closed Shares" : "Quote Chiuse", value: formatNum(trade.shares, 2) },
        { label: lang === "en" ? "Cost Basis" : "Costo Carico", value: formatCur(trade.costBasis) },
        { label: lang === "en" ? "Proceeds" : "Ricavo", value: formatCur(trade.proceeds) },
        { label: lang === "en" ? "Net P&L" : "Guadagno Netto", value: formatCur(trade.netGain, true), cls: trade.netGain >= 0 ? "text-net" : "text-loss" },
      ],
      exportSlug: `vantage-trade-${trade.date}-${String(trade.isin || trade.title).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      context: { analytics, allBrokerMovements, opts },
    };
  }

  /* ================= Modal UI State & Rendering ================= */

  let activeSpec = null;
  let historyStack = [];
  let activeQuickFilter = "all";
  let searchQuery = "";
  let sortState = { key: null, dir: "desc" };
  let isBound = false;

  function applyFiltersAndSort(spec) {
    let rows = (spec.rows || []).slice();
    const q = searchQuery.trim().toLowerCase();

    if (activeQuickFilter && activeQuickFilter !== "all") {
      if (spec.mode === "closed") {
        if (activeQuickFilter === "win") rows = rows.filter((r) => (r.netGain || 0) > 0.005);
        else if (activeQuickFilter === "loss") rows = rows.filter((r) => (r.netGain || 0) < -0.005);
      } else if (spec.mode === "movements") {
        if (activeQuickFilter === "trading") rows = rows.filter((r) => r.category === "TRADING");
        else if (activeQuickFilter === "buys") rows = rows.filter((r) => r.type === "BUY");
        else if (activeQuickFilter === "sells") rows = rows.filter((r) => r.type === "SELL");
        else if (activeQuickFilter === "other") rows = rows.filter((r) => r.category !== "TRADING");
        else if (activeQuickFilter === "fees") rows = rows.filter((r) => Math.abs(r.commission || 0) > 0.004);
        else if (activeQuickFilter === "taxes") rows = rows.filter((r) => Math.abs(r.tax || 0) > 0.004 || mIsTaxType(r.type));
        else if (activeQuickFilter === "inflow") rows = rows.filter((r) => (r.cashImpact || r.amount || 0) > 0);
        else if (activeQuickFilter === "outflow") rows = rows.filter((r) => (r.cashImpact || r.amount || 0) < 0);
        else if (activeQuickFilter === "inPeriod" && spec.periodRange) {
          rows = rows.filter((r) => r.date >= spec.periodRange.start && r.date <= spec.periodRange.end);
        }
      }
    }

    if (q) {
      rows = rows.filter((r) =>
        [r.date, r.title, r.isin, r.broker, r.type, r.category, r.notes]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }

    if (sortState.key) {
      const k = sortState.key;
      const mult = sortState.dir === "asc" ? 1 : -1;
      rows.sort((a, b) => {
        const va = a[k];
        const vb = b[k];
        if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
        return String(va || "").localeCompare(String(vb || "")) * mult;
      });
    }

    return rows;
  }

  function mIsTaxType(type) {
    return type === "CAPITAL_GAIN_TAX" || type === "TAX_REFUND" || type === "DIVIDEND_TAX" || type === "INTEREST_TAX";
  }

  function renderModalContent() {
    if (!activeSpec) return;
    const lang = getLang();
    const spec = activeSpec;

    $("drilldownTitle").textContent = spec.title || "";
    $("drilldownSub").textContent = spec.subtitle || "";
    $("drilldownScope").textContent = spec.scopeLabel || "";
    const backBtn = $("btnDrilldownBack");
    if (backBtn) {
      backBtn.classList.toggle("hidden", historyStack.length === 0);
      if (historyStack.length > 0) {
        const prevTitle = (historyStack[historyStack.length - 1].spec && historyStack[historyStack.length - 1].spec.title) || "";
        const shortPrev = prevTitle.length > 26 ? prevTitle.slice(0, 25) + "…" : prevTitle;
        backBtn.textContent = shortPrev
          ? lang === "en"
            ? `← Back to ${shortPrev}`
            : `← Torna a ${shortPrev}`
          : lang === "en"
          ? "← Back"
          : "← Indietro";
      }
    }

    // Summary strip
    const sumEl = $("drilldownSummary");
    sumEl.innerHTML = (spec.summaryCards || [])
      .map(
        (c) => `
      <div class="dd-summary-item">
        <span class="dd-summary-label">${escapeHtml(c.label)}</span>
        <strong class="dd-summary-val ${c.cls || ""}">${escapeHtml(c.value)}</strong>
      </div>`
      )
      .join("");

    // Quick filters
    const qfWrap = $("drilldownQuickFilters");
    const qfs = spec.quickFilters || [];
    if (qfs.length > 1) {
      qfWrap.classList.remove("hidden");
      qfWrap.innerHTML = qfs
        .map(
          (f) => `<button type="button" class="seg-btn ${activeQuickFilter === f.id ? "active" : ""}" data-dd-filter="${escapeHtml(f.id)}">${escapeHtml(f.label)}</button>`
        )
        .join("");
    } else {
      qfWrap.classList.add("hidden");
      qfWrap.innerHTML = "";
    }

    // Filtered rows
    const rows = applyFiltersAndSort(spec);
    $("drilldownRowCount").textContent =
      lang === "en" ? `${rows.length} items shown` : `${rows.length} ${rows.length === 1 ? "elemento" : "elementi"}`;

    const table = $("drilldownTable");
    if (rows.length === 0) {
      table.innerHTML = `<tbody><tr><td style="text-align:center;padding:28px;color:var(--text-muted)">${escapeHtml(
        lang === "en" ? "No matching records for the current filter." : "Nessun movimento trovato con i filtri attuali."
      )}</td></tr></tbody>`;
      return;
    }

    const th = (key, label, isNum = false) => {
      const arrow = sortState.key === key ? (sortState.dir === "asc" ? " ↑" : " ↓") : "";
      return `<th class="${isNum ? "num " : ""}sortable" data-dd-sort="${key}">${escapeHtml(label)}${arrow}</th>`;
    };

    const distinctBrokers = new Set(rows.map((r) => r.broker || "").filter(Boolean));
    const showBankCol = distinctBrokers.size > 1;

    if (spec.mode === "closed") {
      const showCommCol = rows.some((r) => Math.abs(r.commissions || 0) > 0.004);
      table.innerHTML = `
        <thead>
          <tr>
            ${th("date", lang === "en" ? "Date" : "Data")}
            ${th("title", lang === "en" ? "Asset" : "Titolo")}
            ${showBankCol ? th("broker", lang === "en" ? "Bank" : "Banca") : ""}
            ${th("shares", lang === "en" ? "Shares" : "Quote", true)}
            ${th("costBasis", lang === "en" ? "Cost" : "Costo", true)}
            ${th("proceeds", lang === "en" ? "Proceeds" : "Ricavo", true)}
            ${showCommCol ? th("commissions", lang === "en" ? "Fees" : "Comm.", true) : ""}
            ${th("netGain", lang === "en" ? "Net P&L" : "Netto", true)}
            ${th("netReturnPct", lang === "en" ? "Ret. %" : "Rend. %", true)}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              const cls = r.netGain > 0.005 ? "text-net" : r.netGain < -0.005 ? "text-loss" : "text-zero";
              return `<tr class="dd-row-clickable" data-dd-isin="${escapeHtml(r.isin || "")}" data-dd-title="${escapeHtml(r.title || "")}">
                <td class="mono">${escapeHtml(formatDate(r.date))}</td>
                <td class="dd-title-cell"><strong>${escapeHtml(r.title)}</strong>${r.isin ? `<div class="dd-sub-isin">${escapeHtml(r.isin)}</div>` : ""}</td>
                ${showBankCol ? `<td><span class="dd-bank-tag">${escapeHtml(r.broker || "—")}</span></td>` : ""}
                <td class="num mono">${formatNum(r.shares, 2)}</td>
                <td class="num">${formatCur(r.costBasis)}</td>
                <td class="num">${formatCur(r.proceeds)}</td>
                ${showCommCol ? `<td class="num text-cost">${formatCur(-Math.abs(r.commissions || 0))}</td>` : ""}
                <td class="num ${cls}"><strong>${formatCur(r.netGain, true)}</strong></td>
                <td class="num ${cls}">${formatPct(r.netReturnPct || 0, 2, true)}</td>
              </tr>`;
            })
            .join("")}
        </tbody>`;
    } else if (spec.mode === "positions") {
      table.innerHTML = `
        <thead>
          <tr>
            ${th("title", lang === "en" ? "Asset" : "Titolo")}
            ${showBankCol ? th("broker", lang === "en" ? "Bank" : "Banca") : ""}
            ${th("shares", lang === "en" ? "Shares" : "Quote", true)}
            ${th("pmc", "PMC", true)}
            ${th("currentPrice", lang === "en" ? "Price" : "Prezzo", true)}
            ${th("invested", lang === "en" ? "Invested" : "Investito", true)}
            ${th("marketValue", lang === "en" ? "Value" : "Valore", true)}
            ${th("unrealizedPl", lang === "en" ? "Unrealized P&L" : "P&L Aperto", true)}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              const cls = r.unrealizedPl > 0.005 ? "text-net" : r.unrealizedPl < -0.005 ? "text-loss" : "text-zero";
              return `<tr class="dd-row-clickable" data-dd-isin="${escapeHtml(r.isin || "")}" data-dd-title="${escapeHtml(r.title || "")}">
                <td class="dd-title-cell"><strong>${escapeHtml(r.title)}</strong>${r.isin ? `<div class="dd-sub-isin">${escapeHtml(r.isin)}</div>` : ""}</td>
                ${showBankCol ? `<td><span class="dd-bank-tag">${escapeHtml(r.broker || "—")}</span></td>` : ""}
                <td class="num mono">${formatNum(r.shares, 2)}</td>
                <td class="num">${formatCur(r.pmc)}</td>
                <td class="num">${formatCur(r.currentPrice)}</td>
                <td class="num">${formatCur(r.invested)}</td>
                <td class="num">${formatCur(r.marketValue)}</td>
                <td class="num ${cls}"><strong>${formatCur(r.unrealizedPl, true)}</strong> <span class="dd-pct">(${formatPct(r.unrealizedPct || 0, 1, true)})</span></td>
              </tr>`;
            })
            .join("")}
        </tbody>`;
    } else {
      // movements mode — dynamically hide empty optional columns so detail dialogs never need horizontal scroll
      const showSharesCol = rows.some((r) => Math.abs(r.shares || 0) > 1e-6);
      const showPriceCol = rows.some((r) => Math.abs(r.price || 0) > 1e-6);
      const showCommCol = rows.some((r) => Math.abs(r.commission || 0) > 0.004);
      const showTaxCol = rows.some((r) => Math.abs(r.tax || 0) > 0.004);
      table.innerHTML = `
        <thead>
          <tr>
            ${th("date", lang === "en" ? "Date" : "Data")}
            ${th("type", lang === "en" ? "Type" : "Tipo")}
            ${th("title", lang === "en" ? "Description / Asset" : "Titolo / Descrizione")}
            ${showBankCol ? th("broker", lang === "en" ? "Bank" : "Banca") : ""}
            ${showSharesCol ? th("shares", lang === "en" ? "Shares" : "Quote", true) : ""}
            ${showPriceCol ? th("price", lang === "en" ? "Price" : "Prezzo", true) : ""}
            ${th("amount", lang === "en" ? "Amount" : "Importo", true)}
            ${showCommCol ? th("commission", lang === "en" ? "Fees" : "Comm.", true) : ""}
            ${showTaxCol ? th("tax", lang === "en" ? "Tax" : "Tasse", true) : ""}
            ${th("cashImpact", lang === "en" ? "Cash Impact" : "Impatto Cassa", true)}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              const typeBadgeHtml =
                TRApp.i18n && TRApp.i18n.renderTypeBadge
                  ? TRApp.i18n.renderTypeBadge(r.type || r.category)
                  : `<span class="badge badge-neutral">${escapeHtml(r.type || r.category || "—")}</span>`;
              const cashVal = r.cashImpact != null ? r.cashImpact : r.amount || 0;
              const cashCls = cashVal > 0.005 ? "text-net" : cashVal < -0.005 ? "text-loss" : "";
              return `<tr>
                <td class="mono">${escapeHtml(formatDate(r.date))}</td>
                <td>${typeBadgeHtml}</td>
                <td class="dd-title-cell"><strong>${escapeHtml(r.title || r.notes || "—")}</strong>${r.isin ? `<div class="dd-sub-isin">${escapeHtml(r.isin)}</div>` : ""}</td>
                ${showBankCol ? `<td><span class="dd-bank-tag">${escapeHtml(r.broker || "—")}</span></td>` : ""}
                ${showSharesCol ? `<td class="num mono">${r.shares ? formatNum(r.shares, 2) : "—"}</td>` : ""}
                ${showPriceCol ? `<td class="num">${r.price ? formatCur(r.price) : "—"}</td>` : ""}
                <td class="num">${formatCur(r.amount || 0)}</td>
                ${showCommCol ? `<td class="num ${Math.abs(r.commission || 0) > 0.004 ? "text-cost" : ""}">${Math.abs(r.commission || 0) > 0.004 ? formatCur(r.commission) : "—"}</td>` : ""}
                ${showTaxCol ? `<td class="num ${Math.abs(r.tax || 0) > 0.004 ? "text-cost" : ""}">${Math.abs(r.tax || 0) > 0.004 ? formatCur(r.tax) : "—"}</td>` : ""}
                <td class="num ${cashCls}"><strong>${formatCur(cashVal, true)}</strong></td>
              </tr>`;
            })
            .join("")}
        </tbody>`;
    }
  }

  function exportActiveCsv() {
    if (!activeSpec) return;
    const rows = applyFiltersAndSort(activeSpec);
    if (!rows.length) return;

    let headers;
    let lines;
    if (activeSpec.mode === "closed") {
      headers = ["Date", "Broker", "Title", "ISIN", "Shares", "CostBasis", "Proceeds", "Commissions", "Taxes", "NetGain", "ReturnPct"];
      lines = rows.map((r) => [
        r.date,
        r.broker || "",
        r.title || "",
        r.isin || "",
        r.shares,
        r.costBasis,
        r.proceeds,
        r.commissions,
        r.taxes || 0,
        r.netGain,
        ((r.netReturnPct || 0) * 100).toFixed(2) + "%",
      ]);
    } else if (activeSpec.mode === "positions") {
      headers = ["Broker", "Title", "ISIN", "Shares", "PMC", "CurrentPrice", "Invested", "MarketValue", "UnrealizedPL", "UnrealizedPct"];
      lines = rows.map((r) => [
        r.broker || "",
        r.title || "",
        r.isin || "",
        r.shares,
        r.pmc,
        r.currentPrice,
        r.invested,
        r.marketValue,
        r.unrealizedPl,
        ((r.unrealizedPct || 0) * 100).toFixed(2) + "%",
      ]);
    } else {
      headers = ["Date", "Broker", "Category", "Type", "Title", "ISIN", "Shares", "Price", "Amount", "Commission", "Tax", "CashImpact"];
      lines = rows.map((r) => [
        r.date,
        r.broker || "",
        r.category || "",
        r.type || "",
        r.title || "",
        r.isin || "",
        r.shares || 0,
        r.price || 0,
        r.amount || 0,
        r.commission || 0,
        r.tax || 0,
        r.cashImpact != null ? r.cashImpact : r.amount || 0,
      ]);
    }

    const esc = (v) => {
      const s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers.join(","), ...lines.map((l) => l.map(esc).join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSpec.exportSlug || "vantage-drilldown"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function bindEventsOnce() {
    if (isBound) return;
    const modal = $("drilldownModal");
    if (!modal) return;
    isBound = true;

    const closeModal = () => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
      historyStack = [];
      activeSpec = null;
    };

    $("btnCloseDrilldown").addEventListener("click", closeModal);
    $("btnDoneDrilldown").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("open")) closeModal();
    });

    $("btnDrilldownBack").addEventListener("click", () => {
      if (!historyStack.length) return;
      const prev = historyStack.pop();
      activeSpec = prev.spec;
      activeQuickFilter = prev.filter || "all";
      searchQuery = prev.search || "";
      sortState = prev.sort || { key: null, dir: "desc" };
      $("drilldownSearch").value = searchQuery;
      renderModalContent();
    });

    $("drilldownSearch").addEventListener("input", (e) => {
      searchQuery = e.target.value || "";
      renderModalContent();
    });

    $("drilldownQuickFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dd-filter]");
      if (!btn) return;
      activeQuickFilter = btn.getAttribute("data-dd-filter");
      renderModalContent();
    });

    $("drilldownTable").addEventListener("click", (e) => {
      const thEl = e.target.closest("[data-dd-sort]");
      if (thEl) {
        const key = thEl.getAttribute("data-dd-sort");
        if (sortState.key === key) {
          sortState.dir = sortState.dir === "desc" ? "asc" : "desc";
        } else {
          sortState = { key, dir: "desc" };
        }
        renderModalContent();
        return;
      }

      const rowEl = e.target.closest(".dd-row-clickable");
      if (rowEl && activeSpec && activeSpec.context) {
        const isin = rowEl.getAttribute("data-dd-isin");
        const title = rowEl.getAttribute("data-dd-title");
        const ctx = activeSpec.context;
        const nextSpec = buildDatasetForAsset(isin, title, ctx.analytics, ctx.allBrokerMovements, {
          ...(ctx.opts || {}),
          preferAllHistory: true,
        });
        if (nextSpec) {
          historyStack.push({
            spec: activeSpec,
            filter: activeQuickFilter,
            search: searchQuery,
            sort: { ...sortState },
          });
          activeSpec = nextSpec;
          activeQuickFilter = "all";
          searchQuery = "";
          sortState = { key: "date", dir: "desc" };
          $("drilldownSearch").value = "";
          renderModalContent();
        }
      }
    });

    $("btnDrilldownExport").addEventListener("click", exportActiveCsv);
  }

  function open(spec) {
    if (!spec) return;
    bindEventsOnce();
    const modal = $("drilldownModal");
    if (!modal) return;
    historyStack = [];
    activeSpec = spec;
    activeQuickFilter = spec.defaultFilter || "all";
    searchQuery = "";
    sortState = { key: null, dir: "desc" };
    if ($("drilldownSearch")) $("drilldownSearch").value = "";
    renderModalContent();
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  const DRILLABLE_KPIS = new Set([
    "netGain",
    "grossGain",
    "winRate",
    "closedCount",
    "dividends",
    "interest",
    "feesTaxes",
    "otherTaxes",
    "deposits",
    "invested",
    "unrealizedPl",
  ]);

  TRApp.drilldown = {
    DRILLABLE_KPIS,
    isKpiDrillable: (id) => DRILLABLE_KPIS.has(id),
    open,
    openForKpi: (kpiId, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForKpi(kpiId, analytics, allBrokerMovements, opts)),
    openForAsset: (isin, title, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForAsset(isin, title, analytics, allBrokerMovements, opts)),
    openForSector: (sector, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForSector(sector, analytics, allBrokerMovements, opts)),
    openForMonth: (monthRow, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForMonth(monthRow, analytics, allBrokerMovements, opts)),
    openForWaterfall: (stepKey, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForWaterfall(stepKey, analytics, allBrokerMovements, opts)),
    openForTrade: (trade, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForTrade(trade, analytics, allBrokerMovements, opts)),
    openForAssetClass: (assetClassKey, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForAssetClass(assetClassKey, analytics, allBrokerMovements, opts)),
    openForOtherAssets: (otherSlice, analytics, allBrokerMovements, opts) =>
      open(buildDatasetForOtherAssets(otherSlice, analytics, allBrokerMovements, opts)),
    // Export pure builders for unit tests
    buildDatasetForKpi,
    buildDatasetForAsset,
    buildDatasetForSector,
    buildDatasetForMonth,
    buildDatasetForWaterfall,
    buildDatasetForTrade,
    buildDatasetForAssetClass,
    buildDatasetForOtherAssets,
  };
})(window);
