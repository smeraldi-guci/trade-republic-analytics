/* Trade Republic Analytics — Module 1: Cassetto Fiscale (Stima & Riconciliazione — Non ufficiale) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const STORAGE_KEYS = {
    backpack: "tr_analytics_tax_backpack_v1",
    reconcile: "tr_analytics_tax_reconcile_v1",
  };

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  /**
   * Resolves an existing transaction_id or creates a deterministic fallback ID
   * without mutating the original movement object.
   */
  function resolveTransactionId(m, index) {
    if (m && (m.transaction_id || m.transactionId || m.id)) {
      return String(m.transaction_id || m.transactionId || m.id);
    }
    const dateCompact = String((m && m.date) || "0000-00-00").replace(/-/g, "");
    const isinPart = (m && m.isin ? m.isin : (m && m.category) || "GEN").replace(/[^A-Z0-9]/gi, "").slice(0, 12);
    const typePart = String((m && m.type) || "TX").replace(/[^A-Z0-9]/gi, "").slice(0, 8);
    const seq = String((index || 0) + 1).padStart(3, "0");
    return `TR-${dateCompact}-${isinPart}-${typePart}-${seq}`;
  }

  /* Safe localStorage persistence with optional schema migration */
  function loadPriorLosses() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.backpack);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      // Support both versioned object { version: 1, priorLosses: [...] } and raw array
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.priorLosses) ? parsed.priorLosses : [];
      return list
        .filter((x) => x && Number(x.amount) > 0)
        .map((x, idx) => ({
          id: x.id || `pl_${idx}_${Date.now()}`,
          amount: round2(Math.abs(Number(x.amount) || 0)),
          originDate: x.originDate || "",
          expiryDate: x.expiryDate || "",
          note: String(x.note || ""),
        }));
    } catch {
      return [];
    }
  }

  function savePriorLosses(list) {
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      priorLosses: list.map((x) => ({
        id: x.id,
        amount: round2(Math.abs(Number(x.amount) || 0)),
        originDate: x.originDate || "",
        expiryDate: x.expiryDate || "",
        note: String(x.note || ""),
      })),
    };
    localStorage.setItem(STORAGE_KEYS.backpack, JSON.stringify(payload));
  }

  function loadReconciliationMap() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.reconcile);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed.scopes && typeof parsed.scopes === "object" ? parsed.scopes : parsed;
      }
      return {};
    } catch {
      return {};
    }
  }

  function saveReconciliationEntry(scopeKey, entry) {
    const map = loadReconciliationMap();
    map[scopeKey] = {
      officialGains: entry.officialGains === "" || entry.officialGains === null || entry.officialGains === undefined ? null : round2(Number(entry.officialGains)),
      officialLosses: entry.officialLosses === "" || entry.officialLosses === null || entry.officialLosses === undefined ? null : round2(Math.abs(Number(entry.officialLosses))),
      officialTaxes: entry.officialTaxes === "" || entry.officialTaxes === null || entry.officialTaxes === undefined ? null : round2(Math.abs(Number(entry.officialTaxes))),
      officialNetTrading: entry.officialNetTrading === "" || entry.officialNetTrading === null || entry.officialNetTrading === undefined ? null : round2(Number(entry.officialNetTrading)),
      note: String(entry.note || ""),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEYS.reconcile, JSON.stringify({ version: 1, scopes: map }));
  }

  function renameBrokerInReconciliation(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return;
    try {
      const map = loadReconciliationMap();
      let changed = false;
      const next = {};
      Object.keys(map).forEach((k) => {
        const parts = k.split("__");
        if (parts.length === 2) {
          const brokers = parts[1].split("|").map((b) => (b === oldName ? newName : b));
          const nk = `${parts[0]}__${Array.from(new Set(brokers)).sort().join("|")}`;
          if (nk !== k) changed = true;
          next[nk] = map[k];
        } else {
          next[k] = map[k];
        }
      });
      if (changed) {
        localStorage.setItem(STORAGE_KEYS.reconcile, JSON.stringify({ version: 1, scopes: next }));
      }
    } catch {
      // ignore
    }
  }

  /**
   * Traces closed trades with linked transaction_ids (sell tx + contributing buy txs)
   * using the same PMC / FIFO semantics as TRApp.engine without altering TRApp.engine.
   */
  function buildLinkedClosedAudit(allMovements, endDate, method, officialPnl) {
    const ordered = allMovements
      .map((m, idx) => ({
        ...m,
        _idx: idx,
        transaction_id: resolveTransactionId(m, idx),
      }))
      .filter((m) => m.date <= endDate)
      .sort((a, b) => a.date.localeCompare(b.date) || a._idx - b._idx);

    const inventory = {};
    const auditTrades = [];

    ordered.forEach((m) => {
      if (m.category !== "TRADING") return;
      const broker = m.broker || "Trade Republic";
      const key = `${broker}::${m.isin || m.title}`;
      if (!inventory[key]) {
        inventory[key] = {
          shares: 0,
          costPool: 0,
          feePool: 0,
          lots: [],
          activeBuyIds: [],
        };
      }
      const pos = inventory[key];
      const absShares = Math.abs(m.shares);
      const absAmount = Math.abs(m.amount);
      const absFee = Math.abs(m.commission);

      if (m.type === "BUY") {
        pos.shares += absShares;
        pos.costPool += absAmount;
        pos.feePool += absFee;
        pos.lots.push({
          txId: m.transaction_id,
          date: m.date,
          shares: absShares,
          cost: absAmount,
          fee: absFee,
        });
        pos.activeBuyIds.push(m.transaction_id);
      } else if (m.type === "SELL") {
        // Skip unmatched sell portions (bought before imported history) so missing cost basis never inflates plusvalenze
        const matchedShares = Math.min(absShares, pos.shares);
        if (matchedShares <= 1e-7) return;
        const matchFrac = absShares > 1e-9 ? matchedShares / absShares : 1;

        let costBasis = 0;
        let allocatedBuyFee = 0;
        let linkedBuyIds = [];

        if (method === "FIFO") {
          let remaining = matchedShares;
          while (remaining > 1e-9 && pos.lots.length > 0) {
            const lot = pos.lots[0];
            const take = Math.min(remaining, lot.shares);
            const ratio = lot.shares > 0 ? take / lot.shares : 0;
            costBasis += lot.cost * ratio;
            allocatedBuyFee += lot.fee * ratio;
            linkedBuyIds.push(lot.txId);
            lot.shares -= take;
            lot.cost -= lot.cost * ratio;
            lot.fee -= lot.fee * ratio;
            remaining -= take;
            if (lot.shares <= 1e-7) pos.lots.shift();
          }
          pos.shares = Math.max(0, pos.shares - matchedShares);
          pos.costPool = pos.lots.reduce((s, l) => s + l.cost, 0);
          pos.feePool = pos.lots.reduce((s, l) => s + l.fee, 0);
        } else {
          const ratio = pos.shares > 1e-9 ? Math.min(1, matchedShares / pos.shares) : 0;
          costBasis = pos.costPool * ratio;
          allocatedBuyFee = pos.feePool * ratio;
          linkedBuyIds = Array.from(new Set(pos.activeBuyIds));
          pos.shares = Math.max(0, pos.shares - matchedShares);
          pos.costPool = Math.max(0, pos.costPool - costBasis);
          pos.feePool = Math.max(0, pos.feePool - allocatedBuyFee);
          if (pos.shares < 1e-6) {
            pos.shares = 0;
            pos.costPool = 0;
            pos.feePool = 0;
            pos.activeBuyIds = [];
          }
        }

        const proceeds = round2(absAmount * matchFrac);
        const costBasisR = round2(costBasis);
        const commissionsR = round2(allocatedBuyFee + absFee * matchFrac);
        const taxR = round2(m.tax * matchFrac);
        const grossGainR = round2(proceeds - costBasisR);
        const taxableResult = round2(grossGainR - commissionsR);
        const netGainR = round2(grossGainR - commissionsR + taxR);

        auditTrades.push({
          transaction_id: m.transaction_id,
          linked_buy_transaction_ids: linkedBuyIds,
          date: m.date,
          year: m.date.slice(0, 4),
          broker,
          title: m.title,
          isin: m.isin,
          assetClass: m.assetClass || "STOCK",
          shares: matchedShares,
          costBasis: costBasisR,
          proceeds,
          commissions: commissionsR,
          grossGain: grossGainR,
          taxableResult,
          plusvalenza: taxableResult > 0 ? taxableResult : 0,
          minusvalenza: taxableResult < 0 ? round2(Math.abs(taxableResult)) : 0,
          taxWithheld: taxR,
          netGain: netGainR,
        });
      }
    });

    // Replace covered (broker, period) ranges with authoritative Official P&L trades when imported
    const officialPeriods = officialPnl && Array.isArray(officialPnl.periods) ? officialPnl.periods : [];
    const officialTradesRaw = officialPnl && Array.isArray(officialPnl.trades) ? officialPnl.trades : [];
    let finalAuditTrades = auditTrades;

    if (officialPeriods.length > 0 && officialTradesRaw.length > 0) {
      const isCovered = (broker, date) =>
        officialPeriods.some((p) => p.broker === broker && date >= p.from && date <= p.to);
      const titleToIsin = {};
      allMovements.forEach((m) => {
        if (m && m.title && m.isin) titleToIsin[String(m.title).trim().toUpperCase()] = m.isin;
      });
      const kept = auditTrades.filter((t) => !isCovered(t.broker || "Trade Republic", t.date));
      const officialMapped = officialTradesRaw
        .filter((t) => t.date <= endDate)
        .map((t, idx) => {
          const net = round2(t.netGain);
          const isin =
            (t.isin && /^[A-Z]{2}[A-Z0-9]{10}$/.test(t.isin) ? t.isin : "") ||
            titleToIsin[String(t.title || "").trim().toUpperCase()] ||
            t.symbol ||
            "—";
          return {
            transaction_id: `PNL-${String(t.date || "").replace(/-/g, "")}-${String(isin).slice(0, 12)}-${String(idx + 1).padStart(3, "0")}`,
            linked_buy_transaction_ids: [],
            date: t.date,
            year: String(t.date || "").slice(0, 4),
            broker: t.broker || "Fineco",
            title: t.title,
            isin,
            assetClass: t.assetClass || "STOCK",
            shares: t.shares || 0,
            costBasis: round2(t.costBasis || 0),
            proceeds: round2(t.proceeds || 0),
            commissions: 0,
            grossGain: net,
            taxableResult: net,
            plusvalenza: net > 0 ? net : 0,
            minusvalenza: net < 0 ? round2(Math.abs(net)) : 0,
            taxWithheld: 0,
            netGain: net,
            officialPnl: true,
          };
        });
      finalAuditTrades = [...kept, ...officialMapped].sort((a, b) => a.date.localeCompare(b.date));
    }

    return { ordered, auditTrades: finalAuditTrades };
  }

  function classifyLossStatus(loss, referenceDate) {
    if (!loss.expiryDate) return "active";
    if (loss.expiryDate < referenceDate) return "expired";
    const [ry, rm, rd] = referenceDate.split("-").map(Number);
    const [ey, em, ed] = loss.expiryDate.split("-").map(Number);
    const refMs = Date.UTC(ry, rm - 1, rd);
    const expMs = Date.UTC(ey, em - 1, ed);
    const daysLeft = Math.round((expMs - refMs) / 86400000);
    if (daysLeft <= 180) return "expiring";
    return "active";
  }

  function evaluateReconciliationMetric(estimatedVal, officialVal) {
    if (officialVal === null || officialVal === undefined || Number.isNaN(Number(officialVal))) {
      return {
        estimated: round2(estimatedVal),
        official: null,
        diff: null,
        diffPct: null,
        status: "pending",
      };
    }
    const est = round2(estimatedVal);
    const off = round2(officialVal);
    const diff = round2(est - off);
    const absDiff = Math.abs(diff);
    const diffPct = Math.abs(off) > 0.01 ? diff / Math.abs(off) : absDiff < 0.01 ? 0 : 1;
    let status = "ok";
    if (absDiff > 10) status = "mismatch";
    else if (absDiff > 0.5) status = "minor";
    return {
      estimated: est,
      official: off,
      diff,
      diffPct,
      status,
    };
  }

  function summarizeTrading(closedTrades) {
    const plusvalenze = round2(closedTrades.reduce((s, t) => s + t.plusvalenza, 0));
    const minusvalenze = round2(closedTrades.reduce((s, t) => s + t.minusvalenza, 0));
    const grossGain = round2(closedTrades.reduce((s, t) => s + t.grossGain, 0));
    const commissions = round2(closedTrades.reduce((s, t) => s + t.commissions, 0));
    const netTaxable = round2(plusvalenze - minusvalenze);
    const tradingTaxWithheld = round2(closedTrades.reduce((s, t) => s + t.taxWithheld, 0)); // negative
    const theoreticalTax26 = round2(Math.max(0, netTaxable) * 0.26);
    const netGainTrading = round2(closedTrades.reduce((s, t) => s + t.netGain, 0));

    return {
      closedCount: closedTrades.length,
      grossGain,
      commissions,
      plusvalenze,
      minusvalenze,
      netTaxable,
      tradingTaxWithheld,
      tradingTaxWithheldAbs: round2(Math.abs(tradingTaxWithheld)),
      theoreticalTax26,
      netGainTrading,
    };
  }

  /**
   * Main calculation entry point for Cassetto Fiscale.
   * Reuses TRApp.engine.computeAnalytics (for PMC & optional FIFO comparison)
   * and attaches transaction_ids, prior manual losses, yearly buckets & reconciliation.
   */
  function computeTaxSummary(allMovements, options = {}) {
    const startDate = options.startDate || "2000-01-01";
    const endDate = options.endDate || "2099-12-31";
    const priorLosses = Array.isArray(options.priorLosses) ? options.priorLosses : [];
    const reconciliationEntry = options.reconciliationEntry || {};
    const referenceDate = options.referenceDate || endDate;

    const officialPnl = options.officialPnl || null;
    const officialTax = options.officialTax || null;
    const selectedMonths = Array.isArray(options.selectedMonths)
      ? options.selectedMonths.map((m) => String(m).padStart(2, "0")).filter((m) => /^(0[1-9]|1[0-2])$/.test(m))
      : [];
    const monthSet = selectedMonths.length > 0 && selectedMonths.length < 12 ? new Set(selectedMonths) : null;
    const inPeriod = (d) => d >= startDate && d <= endDate && (!monthSet || monthSet.has(String(d).slice(5, 7)));

    // Reference PMC + optional FIFO comparison via existing engine
    const pmcEngine = TRApp.engine.computeAnalytics(allMovements, { startDate, endDate, method: "PMC", officialPnl, officialTax, selectedMonths });
    const fifoEngine = TRApp.engine.computeAnalytics(allMovements, { startDate, endDate, method: "FIFO", officialPnl, officialTax, selectedMonths });

    // Linked audit trails for PMC (reference) and FIFO (comparison)
    const pmcAudit = buildLinkedClosedAudit(allMovements, endDate, "PMC", officialPnl);
    const fifoAudit = buildLinkedClosedAudit(allMovements, endDate, "FIFO", officialPnl);

    const periodMovements = pmcAudit.ordered.filter((m) => m.category === "TRADING" && inPeriod(m.date));
    const periodClosedPmc = pmcAudit.auditTrades.filter((t) => inPeriod(t.date));
    const periodClosedFifo = fifoAudit.auditTrades.filter((t) => inPeriod(t.date));

    const officialPeriods = officialPnl && Array.isArray(officialPnl.periods) ? officialPnl.periods : [];
    const isPnlCovered = (broker, date) =>
      officialPeriods.some((p) => p.broker === broker && date >= p.from && date <= p.to);

    const officialTaxEntriesAll =
      officialTax && Array.isArray(officialTax.entries) ? officialTax.entries : [];
    const officialTaxEntriesUpToEnd = officialTaxEntriesAll.filter((e) => e && e.date && e.date <= endDate);
    const officialTaxEntriesInPeriod = officialTaxEntriesUpToEnd.filter((e) => inPeriod(e.date));
    const hasOfficialTax = officialTaxEntriesUpToEnd.length > 0;
    const officialTaxPaidPeriodAbs = round2(
      officialTaxEntriesInPeriod.reduce((s, e) => s + Math.abs(Number(e.impostaEur) || 0), 0)
    );
    const officialTaxRecoveredPeriod = round2(
      officialTaxEntriesInPeriod.reduce((s, e) => s + Math.abs(Number(e.minusRecuperateEur) || 0), 0)
    );
    const officialMinusResidue = hasOfficialTax
      ? round2(Number(officialTaxEntriesUpToEnd[officialTaxEntriesUpToEnd.length - 1].minusDaRecuperareEur) || 0)
      : null;
    const officialLatestDate = hasOfficialTax
      ? officialTaxEntriesUpToEnd[officialTaxEntriesUpToEnd.length - 1].date
      : "";

    const periodCoveredCommAbs =
      officialPeriods.length > 0
        ? round2(
            Math.abs(
              periodMovements
                .filter((m) => isPnlCovered(m.broker || "Trade Republic", m.date))
                .reduce((s, m) => s + (Number(m.commission) || 0), 0)
            )
          )
        : 0;

    const enrichSummaryWithOfficial = (base, commAbsExtra, taxPaidAbsExtra) => {
      const tradingTaxWithheld = round2(base.tradingTaxWithheld - taxPaidAbsExtra);
      const commissions = round2(base.commissions + commAbsExtra);
      const grossGain = round2(base.grossGain + commAbsExtra);
      const netGainTrading = round2(base.netGainTrading - taxPaidAbsExtra);
      return {
        ...base,
        grossGain,
        commissions,
        tradingTaxWithheld,
        tradingTaxWithheldAbs: round2(Math.abs(tradingTaxWithheld)),
        netGainTrading,
      };
    };

    const pmcSummary = enrichSummaryWithOfficial(
      summarizeTrading(periodClosedPmc),
      periodCoveredCommAbs,
      officialTaxPaidPeriodAbs
    );
    const fifoSummary = enrichSummaryWithOfficial(
      summarizeTrading(periodClosedFifo),
      periodCoveredCommAbs,
      officialTaxPaidPeriodAbs
    );

    // Per-year breakdown across trading movements, official P&L & official Zainetto up to endDate
    const yearsSet = new Set();
    pmcAudit.ordered.filter((m) => m.category === "TRADING").forEach((m) => yearsSet.add(m.date.slice(0, 4)));
    pmcAudit.auditTrades.forEach((t) => { if (t.year) yearsSet.add(t.year); });
    officialTaxEntriesUpToEnd.forEach((e) => { if (e.date) yearsSet.add(e.date.slice(0, 4)); });
    const years = Array.from(yearsSet).sort().reverse();

    const yearlyBreakdown = years.map((yr) => {
      const yTrades = pmcAudit.auditTrades.filter((t) => t.year === yr);
      const yCoveredCommAbs =
        officialPeriods.length > 0
          ? round2(
              Math.abs(
                pmcAudit.ordered
                  .filter(
                    (m) =>
                      m.category === "TRADING" &&
                      m.date.startsWith(yr) &&
                      isPnlCovered(m.broker || "Trade Republic", m.date)
                  )
                  .reduce((s, m) => s + (Number(m.commission) || 0), 0)
              )
            )
          : 0;
      const yTaxEntries = officialTaxEntriesUpToEnd.filter((e) => e.date.startsWith(yr));
      const yTaxAbs = round2(yTaxEntries.reduce((s, e) => s + Math.abs(Number(e.impostaEur) || 0), 0));
      const yResidue = yTaxEntries.length > 0 ? round2(Number(yTaxEntries[yTaxEntries.length - 1].minusDaRecuperareEur) || 0) : null;
      return {
        year: yr,
        ...enrichSummaryWithOfficial(summarizeTrading(yTrades), yCoveredCommAbs, yTaxAbs),
        officialMinusResidue: yResidue,
      };
    });

    // Prior / external manual capital losses (Zainetto Fiscale)
    const evaluatedPriorLosses = priorLosses.map((pl) => ({
      ...pl,
      status: classifyLossStatus(pl, referenceDate),
    }));
    const activePriorLossesTotal = round2(
      evaluatedPriorLosses.filter((pl) => pl.status !== "expired").reduce((s, pl) => s + pl.amount, 0)
    );
    const expiredPriorLossesTotal = round2(
      evaluatedPriorLosses.filter((pl) => pl.status === "expired").reduce((s, pl) => s + pl.amount, 0)
    );

    // Estimated loss carryforward backpack (Zainetto)
    // Only non-ETF ("STOCK") plusvalenze offset minusvalenze under Italian rules (redditi diversi)
    const stockPlusvalenze = round2(
      periodClosedPmc.filter((t) => t.assetClass !== "FUND").reduce((s, t) => s + t.plusvalenza, 0)
    );
    const etfPlusvalenze = round2(
      periodClosedPmc.filter((t) => t.assetClass === "FUND").reduce((s, t) => s + t.plusvalenza, 0)
    );
    const totalAvailableMinus = round2(activePriorLossesTotal + pmcSummary.minusvalenze);
    const offsettableAmount = round2(Math.min(totalAvailableMinus, stockPlusvalenze));
    const remainingBackpack = hasOfficialTax
      ? round2((officialMinusResidue || 0) + activePriorLossesTotal)
      : round2(Math.max(0, totalAvailableMinus - offsettableAmount));

    // Reconciliation against official PDF totals (trading only)
    const rec = {
      gains: evaluateReconciliationMetric(pmcSummary.plusvalenze, reconciliationEntry.officialGains),
      losses: evaluateReconciliationMetric(pmcSummary.minusvalenze, reconciliationEntry.officialLosses),
      taxes: evaluateReconciliationMetric(pmcSummary.tradingTaxWithheldAbs, reconciliationEntry.officialTaxes),
      netTrading: evaluateReconciliationMetric(pmcSummary.netGainTrading, reconciliationEntry.officialNetTrading),
      note: reconciliationEntry.note || "",
    };

    const recStatuses = [rec.gains.status, rec.losses.status, rec.taxes.status, rec.netTrading.status];
    let overallReconcileStatus = "pending";
    if (recStatuses.some((s) => s === "mismatch")) overallReconcileStatus = "mismatch";
    else if (recStatuses.some((s) => s === "minor")) overallReconcileStatus = "minor";
    else if (recStatuses.some((s) => s === "ok")) overallReconcileStatus = "ok";

    return {
      disclaimerIt:
        "Stima gestionale e di riconciliazione: non sostituisce il prospetto fiscale ufficiale o il commercialista.",
      disclaimerEn:
        "Management & reconciliation estimate only: does not replace the official tax report or a certified accountant.",
      startDate,
      endDate,
      pmc: pmcSummary,
      fifo: fifoSummary,
      pmcVsFifoDiff: {
        plusvalenze: round2(pmcSummary.plusvalenze - fifoSummary.plusvalenze),
        minusvalenze: round2(pmcSummary.minusvalenze - fifoSummary.minusvalenze),
        netGainTrading: round2(pmcEngine.periodSummary.netGainTrading - fifoEngine.periodSummary.netGainTrading),
      },
      yearlyBreakdown,
      priorLosses: evaluatedPriorLosses,
      zainetto: {
        activePriorLossesTotal,
        expiredPriorLossesTotal,
        periodMinusvalenze: pmcSummary.minusvalenze,
        totalAvailableMinus,
        stockPlusvalenze,
        etfPlusvalenze,
        offsettableAmount,
        remainingBackpack,
        hasOfficialTax,
        officialMinusResidue,
        officialRecoveredPeriod: officialTaxRecoveredPeriod,
        officialTaxPaidAbs: officialTaxPaidPeriodAbs,
        officialLatestDate,
      },
      reconciliation: {
        ...rec,
        overallStatus: overallReconcileStatus,
      },
      auditTrades: periodClosedPmc,
      auditMovements: periodMovements,
    };
  }

  function exportAuditCSV(taxData) {
    const headers = [
      "transaction_id",
      "linked_buy_transaction_ids",
      "data",
      "anno",
      "titolo",
      "isin",
      "asset_class",
      "quote",
      "costo_carico_pmc_eur",
      "ricavo_vendita_eur",
      "commissioni_allocate_eur",
      "guadagno_lordo_eur",
      "imponibile_stimato_eur",
      "plusvalenza_eur",
      "minusvalenza_eur",
      "imposta_trattenuta_csv_eur",
      "guadagno_netto_eur",
    ];
    const esc = (v) => {
      const s = String(v === null || v === undefined ? "" : v);
      return s.includes(",") || s.includes('"') || s.includes("\n") ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [
      `# ${taxData.disclaimerIt}`,
      `# Periodo: ${taxData.startDate} -> ${taxData.endDate} | Metodo riferimento: PMC`,
      headers.join(","),
    ];
    taxData.auditTrades.forEach((t) => {
      lines.push(
        [
          t.transaction_id,
          t.linked_buy_transaction_ids.join(";"),
          t.date,
          t.year,
          t.title,
          t.isin,
          t.assetClass,
          t.shares.toFixed(6),
          t.costBasis.toFixed(2),
          t.proceeds.toFixed(2),
          t.commissions.toFixed(2),
          t.grossGain.toFixed(2),
          t.taxableResult.toFixed(2),
          t.plusvalenza.toFixed(2),
          t.minusvalenza.toFixed(2),
          t.taxWithheld.toFixed(2),
          t.netGain.toFixed(2),
        ]
          .map(esc)
          .join(",")
      );
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  function exportAuditJSON(taxData) {
    return JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        disclaimer: taxData.disclaimerIt,
        period: { startDate: taxData.startDate, endDate: taxData.endDate },
        referenceMethod: "PMC",
        summaryPMC: taxData.pmc,
        summaryFIFO: taxData.fifo,
        zainettoFiscale: taxData.zainetto,
        priorLossesManual: taxData.priorLosses,
        reconciliation: taxData.reconciliation,
        yearlyBreakdown: taxData.yearlyBreakdown,
        auditTrades: taxData.auditTrades,
      },
      null,
      2
    );
  }

  TRApp.taxBackpack = {
    STORAGE_KEYS,
    resolveTransactionId,
    loadPriorLosses,
    savePriorLosses,
    loadReconciliationMap,
    saveReconciliationEntry,
    renameBrokerInReconciliation,
    computeTaxSummary,
    exportAuditCSV,
    exportAuditJSON,
  };
})(window);
