/* Unit Tests for Cassetto Fiscale (taxBackpack) & Suggerimenti (tradeCoach) */
(function (global) {
  const results = [];

  function assert(cond, message) {
    if (!cond) throw new Error(message || "Assertion failed");
  }

  function assertClose(actual, expected, eps, label) {
    const diff = Math.abs(Number(actual) - Number(expected));
    if (!Number.isFinite(diff) || diff > (eps || 0.011)) {
      throw new Error(`${label || "Value"}: expected ${expected}, got ${actual} (diff ${diff})`);
    }
  }

  function test(name, fn) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (err) {
      results.push({ name, passed: false, error: err && err.message ? err.message : String(err) });
    }
  }

  const engine = global.TRApp.engine;
  const tax = global.TRApp.taxBackpack;
  const coach = global.TRApp.tradeCoach;
  const sample = global.TRApp.SAMPLE_MOVEMENTS;
  const meta = global.TRApp.SAMPLE_META;

  /* === 1. Cassetto Fiscale Tests === */
  test("TaxBackpack: exact PMC trading-only figures on synthetic fixture (excludes cash interest)", () => {
    const res = tax.computeTaxSummary(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
    });
    assertClose(res.pmc.plusvalenze, 104.0, 0.01, "PMC plusvalenze");
    assertClose(res.pmc.minusvalenze, 0.0, 0.01, "PMC minusvalenze");
    assertClose(res.pmc.tradingTaxWithheld, -27.04, 0.01, "Trading tax withheld (excludes interest tax)");
    assertClose(res.pmc.netGainTrading, 76.96, 0.01, "Net trading gain matches Dashboard/Riepilogo_Periodo");
    assert(res.pmc.interestNet === undefined, "Cash interest must not be included in Cassetto Fiscale");
    assert(res.yearlyBreakdown.length === 1 && res.yearlyBreakdown[0].year === "2026", "Yearly breakdown should contain 2026");
  });

  test("TaxBackpack: preserves existing transaction_id and links buy IDs", () => {
    const custom = [
      { transaction_id: "TX-BUY-1", date: "2026-05-01", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "DemoCo", isin: "IT0000000001", shares: 10, price: 100, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001 },
      { transaction_id: "TX-SELL-1", date: "2026-05-10", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "DemoCo", isin: "IT0000000001", shares: -10, price: 90, amount: 900, commission: -1, tax: 0, currency: "EUR", cashImpact: 899 },
    ];
    const res = tax.computeTaxSummary(custom, { startDate: "2026-01-01", endDate: "2026-12-31" });
    assert(res.auditTrades.length === 1, "Should have 1 closed audit trade");
    assert(res.auditTrades[0].transaction_id === "TX-SELL-1", "Should preserve sell transaction_id");
    assert(res.auditTrades[0].linked_buy_transaction_ids.includes("TX-BUY-1"), "Should link buy transaction_id");
    assertClose(res.pmc.minusvalenze, 102.0, 0.01, "Loss including 2 EUR commissions should be 102 EUR");
    assertClose(res.pmc.plusvalenze, 0.0, 0.01, "Plusvalenze should be 0");
  });

  test("TaxBackpack: prior manual losses, expiry exclusion, and Zainetto offset", () => {
    const res = tax.computeTaxSummary(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      referenceDate: "2026-10-31",
      priorLosses: [
        { id: "p1", amount: 200, expiryDate: "2029-12-31", note: "Broker A 2025" },
        { id: "p2", amount: 500, expiryDate: "2025-12-31", note: "Expired 2021" },
      ],
    });
    assertClose(res.zainetto.activePriorLossesTotal, 200.0, 0.01, "Active prior losses");
    assertClose(res.zainetto.expiredPriorLossesTotal, 500.0, 0.01, "Expired prior losses excluded");
    assertClose(res.zainetto.offsettableAmount, 104.0, 0.01, "Offsettable against 104.00 stock gains");
    assertClose(res.zainetto.remainingBackpack, 96.0, 0.01, "Remaining backpack");
  });

  test("TaxBackpack: reconciliation statuses (ok, minor, mismatch, pending)", () => {
    const resOk = tax.computeTaxSummary(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      reconciliationEntry: { officialGains: 104.0, officialLosses: 0, officialTaxes: 27.04, officialNetTrading: 76.96 },
    });
    assert(resOk.reconciliation.overallStatus === "ok", "Exact match should be ok");

    const resMinor = tax.computeTaxSummary(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      reconciliationEntry: { officialGains: 101.0 },
    });
    assert(resMinor.reconciliation.overallStatus === "minor", "3.00 EUR diff should be minor");

    const resMismatch = tax.computeTaxSummary(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      reconciliationEntry: { officialGains: 60.0 },
    });
    assert(resMismatch.reconciliation.overallStatus === "mismatch", "44.00 EUR diff should be mismatch");
  });

  test("TaxBackpack: audit CSV and JSON exports include disclaimer and transaction_ids", () => {
    const res = tax.computeTaxSummary(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
    });
    const csv = tax.exportAuditCSV(res);
    assert(csv.includes("Stima gestionale e di riconciliazione"), "CSV must include disclaimer");
    assert(csv.includes("transaction_id"), "CSV must include transaction_id header");
    assert(csv.includes("TR-20261008-US0000000001-SELL"), "CSV must contain linked sell transaction_id");

    const json = JSON.parse(tax.exportAuditJSON(res));
    assert(json.auditTrades.length === 4, "JSON audit should include 4 closed trades");
    assert(json.disclaimer.includes("commercialista"), "JSON must include disclaimer");
  });

  /* === 2. Trade Coach Tests === */
  test("TradeCoach: fee/volume and tax/gross incidence on synthetic fixture", () => {
    const analytics = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      customPrices: meta.defaultPrices,
    });
    const res = coach.computeCoachInsights(analytics, sample, {
      smallTicketThreshold: 500,
      reentryWindowDays: 5,
    });

    assertClose(res.costs.totalTradingVolume, 5032.0, 0.01, "Total trading volume");
    assertClose(res.costs.feeIncidenceOnVolumePct, 10 / 5032.0, 0.0005, "Fee incidence on volume");
    assertClose(res.costs.feeShareOfGrossPct, 8 / 112.0, 0.001, "Fee share of gross profit");
    assertClose(res.costs.taxIncidenceOnGrossPct, 27.04 / 112.0, 0.001, "Tax incidence on gross profit");
    assert(res.diagnostics.smallTickets.length >= 8, "Should detect orders <= 500 EUR");
  });

  test("TradeCoach: detects high fee/profit ISIN (EuroMotors) and close re-entries", () => {
    const analytics = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      customPrices: meta.defaultPrices,
    });
    const res = coach.computeCoachInsights(analytics, sample, {
      smallTicketThreshold: 500,
      reentryWindowDays: 5,
    });

    const euroMotors = res.diagnostics.highFeeIsins.find((x) => x.isin === "EU0000000003");
    assert(!!euroMotors, "EuroMotors should be flagged for high fee/profit ratio");
    assertClose(euroMotors.feeToGrossRatio, 1.0, 0.01, "EuroMotors fee/gross should be 100%");

    assert(res.diagnostics.closeReentries.length === 2, `Expected 2 close re-entries within 5d, got ${res.diagnostics.closeReentries.length}`);
    const sameDay = res.diagnostics.closeReentries.filter((r) => r.daysBetween === 0);
    assert(sameDay.length === 2, `Expected 2 same-day re-entries, got ${sameDay.length}`);
  });

  test("TradeCoach: holding time, expectancy, drawdown & 3-5 sorted recommendations", () => {
    const analytics = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      customPrices: meta.defaultPrices,
    });
    const res = coach.computeCoachInsights(analytics, sample);

    assertClose(res.metrics.expectancyNetEur, 76.96 / 4, 0.02, "Net expectancy per trade");
    assert(res.metrics.avgHoldingDays > 0 && res.metrics.avgHoldingDays < 10, "Avg holding days should be realistic (~3.25d)");
    assertClose(res.metrics.maxDrawdownEur, 0, 0.01, "Realized drawdown on 0-loss dataset should be 0");
    assert(res.recommendations.length >= 3 && res.recommendations.length <= 5, "Should generate 3-5 recommendations");
    for (let i = 1; i < res.recommendations.length; i++) {
      assert(res.recommendations[i - 1].impactScore >= res.recommendations[i].impactScore, "Recommendations must be sorted by impactScore desc");
    }

    const dd = coach.computeRealizedDrawdown([
      { date: "2026-01-01", costBasis: 500, netGain: 50 },
      { date: "2026-01-05", costBasis: 500, netGain: -30 },
      { date: "2026-01-10", costBasis: 500, netGain: -10 },
      { date: "2026-01-15", costBasis: 500, netGain: 60 },
    ]);
    assertClose(dd.maxDrawdownEur, 40, 0.01, "Synthetic peak-to-trough drawdown should be 40 EUR");
  });

  /* === 3. Regression Guard === */
  test("Invariant: new modules never mutate Riepilogo_Periodo or Riepilogo_per_ISIN totals", () => {
    const before = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      customPrices: meta.defaultPrices,
    });
    const beforePeriodJson = JSON.stringify(before.periodSummary);
    const beforeIsinJson = JSON.stringify(before.isinSummary);

    tax.computeTaxSummary(sample, { startDate: meta.defaultStartDate, endDate: meta.defaultEndDate });
    coach.computeCoachInsights(before, sample);

    const after = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      customPrices: meta.defaultPrices,
    });
    assert(JSON.stringify(after.periodSummary) === beforePeriodJson, "periodSummary must remain byte-identical");
    assert(JSON.stringify(after.isinSummary) === beforeIsinJson, "isinSummary must remain byte-identical");
  });

  /* === 4. Live Quotes & Per-ISIN ETF History Carry-Forward === */
  test("Engine: livePrices precedence and per-ISIN ETF history carry-forward across weekends", () => {
    const withLive = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      livePrices: { IE0000000004: 168.0 },
      etfPriceHistoryByIsin: {
        IE0000000004: {
          "2026-10-26": 160.0,
          "2026-10-28": 164.0,
          "2026-10-30": 168.0,
        },
      },
    });
    const etfPos = withLive.openPositions.find((p) => p.isin === "IE0000000004");
    assert(etfPos && etfPos.priceSource === "live", "ETF should use live price when no manual override");
    assertClose(etfPos.currentPrice, 168.0, 0.001, "ETF live price");
    assertClose(withLive.periodSummary.etfVirtualReturnPct, 0.05, 0.0005, "ETF virtual return (+5%)");

    // Weekend 2026-10-31 should carry forward Friday 2026-10-30 close (168.0 => +5%)
    const oct29 = withLive.charts.returnTimeline.find((r) => r.date === "2026-10-29");
    const oct31 = withLive.charts.returnTimeline.find((r) => r.date === "2026-10-31");
    assert(oct29 && oct31, "Timeline should contain Oct 29 and Oct 31");
    assertClose(oct29.etfReturnPct, 0.025, 0.0005, "Oct 29 should carry forward Oct 28 close (164/160 - 1 = 2.5%)");
    assertClose(oct31.etfReturnPct, 0.05, 0.0005, "Oct 31 should carry forward Oct 30 close (168/160 - 1 = 5.0%)");

    // Manual override must beat livePrices
    const withOverride = engine.computeAnalytics(sample, {
      startDate: meta.defaultStartDate,
      endDate: meta.defaultEndDate,
      method: "PMC",
      customPrices: { IE0000000004: 176.0 },
      livePrices: { IE0000000004: 168.0 },
    });
    const etfOver = withOverride.openPositions.find((p) => p.isin === "IE0000000004");
    assert(etfOver && etfOver.priceSource === "manual", "Manual customPrices must take precedence over livePrices");
    assertClose(withOverride.periodSummary.etfVirtualReturnPct, 0.1, 0.0005, "Manual override return (+10%)");
  });

  /* === 5. Fineco Dossier Titoli Parser & Multi-Broker Isolation === */
  test("Parser: Fineco Movimenti Dossier Titoli preamble skip, FX EUR price, dividend & same-day BUY/SELL order", () => {
    const parser = global.TRApp.parser;
    assert(!!parser, "TRApp.parser should be loaded");

    const finecoGrid = [
      ["Dossier n.: 0000001"],
      ["Intestazione Dossier: SYNTH USER"],
      ["RISULTATO RICERCA MOVIMENTI TITOLI"],
      ["Operazione", "Data valuta", "Descrizione", "Titolo", "Isin", "Segno", "Quantita", "Divisa", "Prezzo", "Cambio", "Controvalore", "Commissioni amministrato"],
      ["13/10/2026", "15/10/2026", "Compravendita titoli", "SYNTH SEMI", "NL0000000010", "V", 72, "EUR", 43.54, 1, 3134.88, 0],
      ["13/10/2026", "15/10/2026", "Compravendita titoli", "SYNTH SEMI", "NL0000000010", "V", 8, "EUR", 41.165, 1, 329.32, 19],
      ["13/10/2026", "15/10/2026", "Compravendita titoli", "SYNTH SEMI", "NL0000000010", "A", 80, "EUR", 43.2375, 1, 3459, 19],
      ["02/10/2026", "05/10/2026", "Compravendita titoli", "SYNTH US CO", "US0000000020", "A", 100, "USD", 11.2, 1.12, 1000, 12.95],
      ["23/09/2026", "23/09/2026", "Dividendo", "SYNTH SEMI", "NL0000000010", "", 80, "EUR", 0, 1, 3.97, 0],
    ];

    const norm = parser.normalizeGrid(finecoGrid);
    assert(norm.headerRowIndex === 3, `Expected Fineco header at row 3, got ${norm.headerRowIndex}`);

    const det = parser.detectColumns(norm.rows[0]);
    assert(det.detectedBroker === "Fineco", `Expected detectedBroker Fineco, got ${det.detectedBroker}`);
    assert(det.preset === "fineco_dossier", `Expected preset fineco_dossier, got ${det.preset}`);

    const moves = parser.mapRowsToMovements(norm.rows, det.mapping, true, {
      broker: det.detectedBroker,
      preset: det.preset,
    });
    assert(moves.length === 5, `Expected 5 parsed Fineco movements, got ${moves.length}`);

    // Dividend row (2026-09-23) must be CASH / DIVIDEND with 0 shares
    assert(moves[0].type === "DIVIDEND" && moves[0].category === "CASH" && moves[0].shares === 0, "Fineco dividend row should be CASH/DIVIDEND with 0 shares");
    assertClose(moves[0].amount, 3.97, 0.01, "Dividend amount");

    // USD Buy row (2026-10-02): price 11.20 USD / 1.12 FX = 10.00 EUR, amount -1000 EUR, commission 12.95 USD / 1.12 = -11.56 EUR
    const usdBuy = moves[1];
    assert(usdBuy.type === "BUY" && usdBuy.broker === "Fineco" && usdBuy.currency === "EUR", "USD buy should normalize to EUR on Fineco");
    assertClose(usdBuy.price, 10.0, 0.001, "USD unit price converted to EUR via Cambio");
    assertClose(usdBuy.amount, -1000.0, 0.01, "Controvalore BUY negative");
    assertClose(usdBuy.commission, -11.56, 0.01, "Commissioni amministrato converted from USD to EUR negative");

    // Same-day 2026-10-13: BUY 80 must precede SELL 72 & SELL 8 -> 0 open shares on NL0000000010
    const oct13 = moves.filter((m) => m.date === "2026-10-13");
    assert(oct13[0].type === "BUY", "Intraday BUY must be sorted before SELL");
    const ana = engine.computeAnalytics(moves, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });
    const semiOpen = ana.openPositions.find((p) => p.isin === "NL0000000010");
    assert(!semiOpen, "SYNTH SEMI position should be completely closed (80 bought, 72+8 sold)");
    assert(ana.closedInPeriod.length === 2, "Should have 2 closed trades on SYNTH SEMI");
    assertClose(ana.periodSummary.grossGainTrading, 5.2, 0.02, "Gross gain on SYNTH SEMI (3134.88 + 329.32 - 3459.00 = 5.20)");
  });

  test("Engine: isolates PMC inventory per broker when same ISIN is held on Trade Republic and Fineco", () => {
    const multi = [
      { date: "2026-01-10", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "DualStock", isin: "EU0000000099", shares: 10, price: 100, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001, broker: "Trade Republic" },
      { date: "2026-01-15", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "DualStock", isin: "EU0000000099", shares: 10, price: 200, amount: -2000, commission: -19, tax: 0, currency: "EUR", cashImpact: -2019, broker: "Fineco" },
      { date: "2026-01-20", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "DualStock", isin: "EU0000000099", shares: -10, price: 210, amount: 2100, commission: -19, tax: 0, currency: "EUR", cashImpact: 2081, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(multi, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });
    assert(ana.closedInPeriod.length === 1 && ana.closedInPeriod[0].broker === "Fineco", "Only Fineco trade closed");
    // Fineco cost basis must be 2000 EUR (not blended 1500 EUR with Trade Republic!) -> gross gain = 100 EUR
    assertClose(ana.closedInPeriod[0].costBasis, 2000.0, 0.01, "Fineco PMC cost basis isolated from Trade Republic");
    assertClose(ana.closedInPeriod[0].grossGain, 100.0, 0.01, "Fineco gross gain = 2100 - 2000 = 100 EUR");
    assert(ana.openPositions.length === 1 && ana.openPositions[0].broker === "Trade Republic", "Trade Republic position stays open");
    assertClose(ana.openPositions[0].pmc, 100.0, 0.01, "Trade Republic PMC remains 100 EUR");
  });

  test("Engine & TaxBackpack: unmatched sells (bought prior to export) never fabricate phantom profits, and Account=default never overrides Trade Republic", () => {
    const parser = global.TRApp.parser;
    // CSV with Account="default" should auto-detect Trade Republic, NOT "default"
    const trGrid = [
      ["Date", "Account", "Type", "Value", "Note", "ISIN", "Shares", "Fees", "Taxes"],
      ["2026-01-10", "default", "BUY", "-500.00", "Buy Sample", "US0000000001", "5", "-1.00", "0"],
    ];
    const det = parser.detectColumns(trGrid[0], { sampleRows: trGrid.slice(1) });
    assert(det.detectedBroker === "Trade Republic", `Expected Trade Republic, got ${det.detectedBroker}`);
    const parsedTr = parser.mapRowsToMovements(trGrid, det.mapping, true, { broker: det.detectedBroker });
    assert(parsedTr[0].broker === "Trade Republic", `Broker must be Trade Republic, not ${parsedTr[0].broker}`);

    // Partial 1-year export: SELL 80 bought earlier (unmatched) + matched BUY 90 -> SELL 90 at a loss
    const partialYear = [
      { date: "2026-09-22", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "SynthSemi", isin: "NL0000000010", shares: -80, price: 45.14, amount: 3611.4, commission: -19, tax: 0, currency: "EUR", cashImpact: 3592.4, broker: "Fineco" },
      { date: "2026-11-23", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "SynthSemi", isin: "NL0000000010", shares: 90, price: 40.426, amount: -3638.35, commission: -19, tax: 0, currency: "EUR", cashImpact: -3657.35, broker: "Fineco" },
      { date: "2026-11-24", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "SynthSemi", isin: "NL0000000010", shares: -90, price: 37.824, amount: 3404.15, commission: -19, tax: 0, currency: "EUR", cashImpact: 3385.15, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(partialYear, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });
    assert(ana.unmatchedSells.length === 1, `Expected 1 unmatched sell, got ${ana.unmatchedSells.length}`);
    assert(ana.closedInPeriod.length === 1, `Expected 1 matched closed trade, got ${ana.closedInPeriod.length}`);
    assertClose(ana.periodSummary.netGainTrading, -272.2, 0.02, "Real net gain must be -272.20 EUR loss (no +3611 phantom profit)");

    const taxRes = tax.computeTaxSummary(partialYear, { startDate: "2026-01-01", endDate: "2026-12-31" });
    assertClose(taxRes.pmc.plusvalenze, 0, 0.01, "TaxBackpack must report 0 plusvalenze on unmatched sell + matched loss");
    assertClose(taxRes.pmc.minusvalenze, 272.2, 0.02, "TaxBackpack minusvalenze must be 272.20 EUR");
  });

  test("Fineco Profit & Loss: reconciles Posizioni (P&L EUR) + Dettagli (USD/EUR + Quantittà typo) to the exact cent in Engine & TaxBackpack", () => {
    const parser = global.TRApp.parser;
    const posRows = [
      ["Dettaglio P&L dal 01/01/2025 al 31/12/2025"],
      ["Simbolo", "Descrizione", "Mercato", "Quantità", "Valuta", "P&L EUR"],
      ["SYNUSD", "SYNTH US CORP", "NASDAQ", 19, "USD", -111.97],
      ["SYNEUR", "SYNTH EU CORP", "ITALIA", 100, "EUR", 224.1],
    ];
    const detRows = [
      ["Dettaglio P&L dal 01/01/2025 al 31/12/2025"],
      ["Descrizione", "Simbolo", "Data operazione", "Segno", "P.zo medio apertura", "P.zo medio chiusura", "Mercato", "Quantittà", "Valuta", "P&L"],
      ["SYNTH US CORP", "SYNUSD", "12/9/2025", "S", 345.95, 388.14, "NASDAQ", 7, "USD", 295.33],
      ["SYNTH US CORP", "SYNUSD", "27/5/2025", "S", 345.95, 354.37, "NASDAQ", 7, "USD", 58.94],
      ["SYNTH US CORP", "SYNUSD", "30/1/2025", "S", 395.1, 408.39, "NASDAQ", 5, "USD", 66.45],
      ["SYNTH EU CORP", "SYNEUR", "14/2/2025", "S", 1.55, 3.791, "ITALIA", 100, "EUR", 224.1],
    ];

    const bundle = parser.parseFinecoProfitLossWorkbook(posRows, detRows, { broker: "Fineco" });
    assert(bundle.isOfficialPnl === true, "Must flag isOfficialPnl");
    assert(bundle.period.from === "2025-01-01" && bundle.period.to === "2025-12-31", "Must extract 2025 period");
    assert(bundle.trades.length === 4, `Expected 4 reconciled trades, got ${bundle.trades.length}`);
    // Exact sum: -111.97 + 224.10 = +112.13 EUR (zero rounding drift despite USD FX sign flip!)
    assertClose(bundle.totalPlEur, 112.13, 0.001, "Total official P&L EUR must match Posizioni to the cent");

    const merged = parser.deduplicateMergeOfficialPnl({ periods: [], trades: [] }, bundle);
    // Re-importing the exact same year must be idempotent (no double counting!)
    const reimported = parser.deduplicateMergeOfficialPnl(merged.store, bundle);
    assert(reimported.store.trades.length === 4, "Re-importing same P&L period must not duplicate trades");

    // Engine & TaxBackpack must use official P&L for covered Fineco 2025 period and clear unmatched sells!
    const fakeUnmatchedMove = [
      { date: "2025-10-09", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "SYNTH SPLIT", isin: "US0000000088", shares: -1, price: 3.04, amount: 3.04, commission: 0, tax: 0, currency: "EUR", cashImpact: 3.04, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(fakeUnmatchedMove, {
      startDate: "2025-01-01",
      endDate: "2025-12-31",
      method: "PMC",
      officialPnl: reimported.store,
    });
    assert(ana.unmatchedSells.length === 0, "Official P&L for Fineco 2025 must suppress unmatched sells in covered period");
    assertClose(ana.periodSummary.netGainTrading, 112.13, 0.001, "Engine netGainTrading must equal exact official P&L EUR");

    const taxRes = tax.computeTaxSummary(fakeUnmatchedMove, {
      startDate: "2025-01-01",
      endDate: "2025-12-31",
      officialPnl: reimported.store,
    });
    assertClose(taxRes.pmc.netGainTrading, 112.13, 0.001, "TaxBackpack netGainTrading must equal exact official P&L EUR");
  });

  test("SheetJS Full Build: parses legacy binary .xls (BIFF8 / CFB) Fineco Profit & Loss ArrayBuffer without parse_xlscfb error", () => {
    assert(global.XLSX && typeof global.XLSX.read === "function", "XLSX library must be loaded");
    const parser = global.TRApp.parser;
    const wb = global.XLSX.utils.book_new();
    const wsPos = global.XLSX.utils.aoa_to_sheet([
      ["Dettaglio P&L dal 01/01/2026 al 31/12/2026"],
      [],
      ["Simbolo", "Descrizione", "Mercato", "Quantità", "Valuta", "P&L EUR"],
      ["SYN1", "SYNTH BIFF CORP", "NASDAQ", 10, "USD", -250.5],
    ]);
    const wsDet = global.XLSX.utils.aoa_to_sheet([
      ["Dettaglio P&L dal 01/01/2026 al 31/12/2026"],
      [],
      ["Descrizione", "Simbolo", "Data operazione", "Segno", "P.zo medio apertura", "P.zo medio chiusura", "Mercato", "Quantittà", "Valuta", "P&L"],
      ["SYNTH BIFF CORP", "SYN1", "15/03/2026", "S", 100.0, 72.95, "NASDAQ", 10, "USD", -270.5],
    ]);
    global.XLSX.utils.book_append_sheet(wb, wsPos, "Posizioni");
    global.XLSX.utils.book_append_sheet(wb, wsDet, "Dettagli");
    const biff8Bytes = global.XLSX.write(wb, { type: "array", bookType: "biff8" });
    const parsed = parser.parseExcelArrayBuffer(biff8Bytes, "profitloss-export.xls");
    assert(parsed && parsed.isOfficialPnl === true, "BIFF8 .xls must be parsed as Fineco Official P&L");
    assertClose(parsed.officialPnl.totalPlEur, -250.5, 0.001, "BIFF8 .xls totalPlEur must equal -250.50");
    assert(parsed.officialPnl.trades.length === 1, "BIFF8 .xls must produce 1 trade");
  });

  test("Multi-month filter: non-contiguous selectedMonths (Jan + Mar) filters P&L & Tax while preserving Feb inventory cost basis", () => {
    const moves = [
      // Jan buy + sell (+100 gross, -2 fee = +98 net)
      { date: "2026-01-05", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "Alpha", isin: "US00000000A1", shares: 10, price: 100, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001, broker: "Trade Republic" },
      { date: "2026-01-20", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "Alpha", isin: "US00000000A1", shares: -10, price: 110, amount: 1100, commission: -1, tax: 0, currency: "EUR", cashImpact: 1099, broker: "Trade Republic" },
      // Feb buy (held into March) + Feb closed trade (+500 gross, must be EXCLUDED when selecting Jan+Mar)
      { date: "2026-02-02", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "Beta", isin: "US00000000B2", shares: 10, price: 50, amount: -500, commission: -1, tax: 0, currency: "EUR", cashImpact: -501, broker: "Trade Republic" },
      { date: "2026-02-10", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "Gamma", isin: "US00000000G3", shares: 10, price: 100, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001, broker: "Trade Republic" },
      { date: "2026-02-18", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "Gamma", isin: "US00000000G3", shares: -10, price: 150, amount: 1500, commission: -1, tax: 0, currency: "EUR", cashImpact: 1499, broker: "Trade Republic" },
      // Mar sell of Beta bought in Feb (+200 gross, -2 fee = +198 net)
      { date: "2026-03-15", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "Beta", isin: "US00000000B2", shares: -10, price: 70, amount: 700, commission: -1, tax: 0, currency: "EUR", cashImpact: 699, broker: "Trade Republic" },
    ];

    const ana = engine.computeAnalytics(moves, {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      selectedMonths: ["01", "03"],
      method: "PMC",
    });
    assert(ana.closedInPeriod.length === 2, `Expected 2 closed trades (Jan+Mar), got ${ana.closedInPeriod.length}`);
    assert(ana.unmatchedSells.length === 0, "Mar sell of Feb buy must NOT be unmatched");
    assertClose(ana.periodSummary.netGainTrading, 296.0, 0.01, "Net gain for Jan (98) + Mar (198) must be 296.00 EUR (excluding Feb +498)");
    assert(ana.monthlySummary.length === 2 && ana.monthlySummary[0].ym === "2026-01" && ana.monthlySummary[1].ym === "2026-03", "monthlySummary must contain only 2026-01 and 2026-03");

    const taxRes = tax.computeTaxSummary(moves, {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      selectedMonths: ["01", "03"],
    });
    assertClose(taxRes.pmc.netGainTrading, 296.0, 0.01, "TaxBackpack must respect selectedMonths (296.00 EUR)");
  });

  test("Open Portfolio integrity: closes short-covered & reverse-split liquidated positions, preserves same-day partial fills, and sets dataFlags", () => {
    const parser = global.TRApp.parser;
    // 1. Multiset deduplicateMerge preserves 2 identical same-day partial fills in a single file,
    //    yet deduplicates overlapping re-imports cleanly
    const dayFills = [
      { date: "2025-05-02", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "SplitFill", isin: "US00000000S1", shares: 100, price: 10, amount: -1000, commission: -5, tax: 0, currency: "EUR", cashImpact: -1005, broker: "Fineco" },
      { date: "2025-05-02", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "SplitFill", isin: "US00000000S1", shares: 100, price: 10, amount: -1000, commission: -5, tax: 0, currency: "EUR", cashImpact: -1005, broker: "Fineco" },
    ];
    const m1 = parser.deduplicateMerge([], dayFills);
    assert(m1.merged.length === 2, `Expected 2 identical same-day fills preserved, got ${m1.merged.length}`);
    const m2 = parser.deduplicateMerge(m1.merged, [dayFills[0]]);
    assert(m2.merged.length === 2 && m2.added === 0, "Overlapping re-import of 1 fill must add 0 rows");

    // 2. Short-sell + cover (net 0) and reverse-split sold under new ISIN must NOT appear in openPositions
    const moves = [
      // Short trade: SELL 500 then BUY 500 cover -> must close cleanly (0 open)
      { date: "2024-05-10", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "SHORTED CORP", isin: "IT0000000099", shares: -500, price: 12, amount: 6000, commission: -10, tax: 0, currency: "EUR", cashImpact: 5990, broker: "Fineco" },
      { date: "2024-05-13", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "SHORTED CORP", isin: "IT0000000099", shares: 500, price: 11, amount: -5500, commission: -10, tax: 0, currency: "EUR", cashImpact: -5510, broker: "Fineco" },
      // Reverse split & liquidated under new ISIN -> must close cleanly (0 open)
      { date: "2024-12-10", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "REVSPLIT BIO", isin: "US000000OLD1", shares: 300, price: 2, amount: -600, commission: -5, tax: 0, currency: "EUR", cashImpact: -605, broker: "Fineco" },
      { date: "2026-06-10", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "REVSPLIT BIO", isin: "US000000NEW2", shares: -30, price: 5, amount: 150, commission: -5, tax: 0, currency: "EUR", cashImpact: 145, broker: "Fineco" },
      // Real open long position (must stay open!)
      { date: "2025-02-11", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "REAL OPEN CO", isin: "IT0000000051", shares: 200, price: 3, amount: -600, commission: -5, tax: 0, currency: "EUR", cashImpact: -605, broker: "Fineco" },
    ];
    const officialPnl = {
      periods: [{ broker: "Fineco", from: "2024-01-01", to: "2024-12-31", totalPlEur: 480 }],
      trades: [{ date: "2024-05-13", broker: "Fineco", title: "SHORTED CORP", symbol: "SHRT", side: "B", shares: 500, netGain: 480, costBasis: 5500, proceeds: 5980 }],
    };

    const ana = engine.computeAnalytics(moves, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC", officialPnl });
    assert(ana.openPositions.length === 1, `Expected exactly 1 real open position, got ${ana.openPositions.length}`);
    assert(ana.openPositions[0].isin === "IT0000000051" && ana.openPositions[0].shares === 200, "Only REAL OPEN CO (200 shares) must remain open");
    assert(ana.dataFlags.hasInterest === false, "Fineco moves have no interest -> hasInterest must be false");
    assert(ana.dataFlags.hasEtf === false, "Fineco moves have no ETF -> hasEtf must be false");
    assert(ana.dataFlags.hasCashFlows === false, "Fineco Dossier moves have no bank transfers -> hasCashFlows must be false");
  });

  test("Trade Coach: recalculates dynamically per selected bank, fee schedule, date range & months, isolating cross-broker re-entries", () => {
    const mixed = [
      // Fineco: 19 EUR commission per order, closed in Jan 2026
      { date: "2026-01-05", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "Stellantis", isin: "NL00150001Q9", shares: 100, price: 4, amount: -400, commission: -19, tax: 0, currency: "EUR", cashImpact: -419, broker: "Fineco" },
      { date: "2026-01-10", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "Stellantis", isin: "NL00150001Q9", shares: -100, price: 4.5, amount: 450, commission: -19, tax: 0, currency: "EUR", cashImpact: 431, broker: "Fineco" },
      // Trade Republic: 1 EUR commission, bought Stellantis on Jan 11 (different broker -> must NOT trigger re-entry with Fineco!)
      { date: "2026-01-11", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "Stellantis", isin: "NL00150001Q9", shares: 100, price: 4.4, amount: -440, commission: -1, tax: 0, currency: "EUR", cashImpact: -441, broker: "Trade Republic" },
      { date: "2026-06-15", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "Stellantis", isin: "NL00150001Q9", shares: -100, price: 5.0, amount: 500, commission: -1, tax: -15, currency: "EUR", cashImpact: 484, broker: "Trade Republic" },
    ];

    // 1. All banks: cross-broker SELL (Fineco Jan 10) -> BUY (TR Jan 11) must NOT count as a re-entry
    const anaAll = engine.computeAnalytics(mixed, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });
    const coachAll = coach.computeCoachInsights(anaAll, mixed, { smallTicketThreshold: 500, reentryWindowDays: 5 });
    assert(coachAll.diagnostics.closeReentries.length === 0, `Cross-broker buy/sell must not trigger re-entry, got ${coachAll.diagnostics.closeReentries.length}`);

    // 2. Fineco only (2026): avgFeePerOrder must be 19 EUR (NOT hardcoded 1 EUR!)
    const finecoOnly = mixed.filter((m) => m.broker === "Fineco");
    const anaFineco = engine.computeAnalytics(finecoOnly, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });
    const coachFineco = coach.computeCoachInsights(anaFineco, finecoOnly, { smallTicketThreshold: 500, reentryWindowDays: 5 });
    assertClose(coachFineco.costs.avgFeePerOrder, 19.0, 0.01, "Fineco avgFeePerOrder must be 19.00 EUR");
    assert(coachFineco.costs.feeBreakevenCurve[0].roundTripFeeEur === 38, "Fineco round-trip fee curve must use 38 EUR");

    // 3. Fineco only with selectedMonths=["06"] (no Fineco trades in June!) -> must emit empty-scope recommendation
    const anaFinecoJun = engine.computeAnalytics(finecoOnly, { startDate: "2026-01-01", endDate: "2026-12-31", selectedMonths: ["06"], method: "PMC" });
    const coachFinecoJun = coach.computeCoachInsights(anaFinecoJun, finecoOnly, { smallTicketThreshold: 500, reentryWindowDays: 5 });
    assert(coachFinecoJun.recommendations.length === 1 && coachFinecoJun.recommendations[0].id === "rec_empty_scope", "Empty month slice must produce rec_empty_scope");
  });

  test("Sector Allocation: classifies holdings into sectors with distinct sector-family shades and sums to 100%", () => {
    const moves = [
      { date: "2026-01-10", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "STELLANTIS", isin: "NL00150001Q9", shares: 100, price: 10, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001, broker: "Fineco" },
      { date: "2026-01-11", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "NIO SP ADS-A", isin: "US62914V1061", shares: 100, price: 5, amount: -500, commission: -1, tax: 0, currency: "EUR", cashImpact: -501, broker: "Fineco" },
      { date: "2026-01-12", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "SOFI TECH", isin: "US83406F1021", shares: 100, price: 5, amount: -500, commission: -1, tax: 0, currency: "EUR", cashImpact: -501, broker: "Fineco" },
      { date: "2026-01-13", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "FUSION FUEL GR RG-A", isin: "IE00BNC17X36", shares: 100, price: 5, amount: -500, commission: -1, tax: 0, currency: "EUR", cashImpact: -501, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(moves, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });
    const assets = ana.charts.allocationByAsset;
    const sectors = ana.charts.allocationBySector;

    assert(assets.length === 4, `Expected 4 asset slices, got ${assets.length}`);
    const stla = assets.find((a) => a.isin === "NL00150001Q9");
    const nio = assets.find((a) => a.isin === "US62914V1061");
    assert(stla.sectorKey === "automotive" && nio.sectorKey === "automotive", "Both Stellantis and NIO must be classified as automotive");
    assert(stla.color !== nio.color, "Two holdings in the same sector must receive distinct shades of the sector color family");

    assert(sectors.length === 3, `Expected 3 sectors (automotive, finance, energy), got ${sectors.length}`);
    assert(sectors[0].sectorKey === "automotive" && sectors[0].count === 2, "Automotive must be top sector with 2 holdings");
    assertClose(sectors[0].pct, 0.6, 0.001, "Automotive must represent 60% (1500/2500)");
    const totalPct = sectors.reduce((s, x) => s + x.pct, 0);
    assertClose(totalPct, 1.0, 0.001, "Sector allocation percentages must sum to 100%");
  });

  test("Unknown bank detection: generic CSV returns empty detectedBroker (not Trade Republic) so UI assigns Banca 1 / Banca 2", () => {
    const parser = global.TRApp.parser;
    const genericHeaders = ["Data", "Tipo", "Titolo", "ISIN", "Quantita", "Importo"];
    const genericSample = [["2026-03-10", "BUY", "ACME CORP", "US0000000099", "10", "-500.00"]];
    const detUnknown = parser.detectColumns(genericHeaders, { fileName: "movimenti_custom.csv", sampleRows: genericSample });
    assert(detUnknown.detectedBroker === "" && detUnknown.brokerAutoDetected === false, `Expected empty broker for unknown CSV, got '${detUnknown.detectedBroker}'`);

    // Explicit Banca column must still auto-detect cleanly
    const explicitHeaders = ["Data", "Tipo", "Titolo", "ISIN", "Importo", "Banca"];
    const explicitSample = [["2026-03-10", "BUY", "ACME CORP", "US0000000099", "-500.00", "Mediobanca"]];
    const detExplicit = parser.detectColumns(explicitHeaders, { fileName: "export.csv", sampleRows: explicitSample });
    assert(detExplicit.detectedBroker === "Mediobanca" && detExplicit.brokerAutoDetected === true, `Expected Mediobanca, got '${detExplicit.detectedBroker}'`);
  });

  test("Fineco Zainetto Fiscale, USD commission EUR conversion, Lending skip, and two-step Conversione split", () => {
    const parser = global.TRApp.parser;
    // 1. Parse Fineco Dossier with USD commission (12.95 USD / 1.1208 = 11.55 EUR), Lending online skip, and two-step Fusion Fuel reverse split
    const hdrWithComm = ["Operazione", "Data valuta", "Descrizione", "Titolo", "Isin", "Segno", "Quantita", "Divisa", "Prezzo", "Cambio", "Controvalore", "Commissioni amministrato"];
    const detA = parser.detectColumns(hdrWithComm, { fileName: "Lista_Titoli_5.xlsx" });
    const rowsA = [
      hdrWithComm,
      ["15/10/2026", "16/10/2026", "Compravendita titoli", "CLEANSPARK", "US18452B2097", "A", 100, "USD", 8.91945, 1.1208, 795.82, 12.95],
      ["09/10/2025", "10/10/2025", "Compravendita titoli", "**FUSION FUEL FITT", "IE00045C7B38", "V", 0.714, "USD", 4.96111, 1.1627, 3.04, 0],
      ["10/01/2025", "13/01/2025", "Compravendita titoli", "FUSION FUEL GR RG-A", "IE00BNC17X36", "A", 3000, "USD", 0.50721, 1.063323, 1430.94, 12.95],
    ];
    const movesA = parser.mapRowsToMovements(rowsA, detA.mapping, true, { broker: "Fineco", preset: detA.preset });
    const clsk = movesA.find((m) => m.isin === "US18452B2097");
    assertClose(clsk.commission, -11.55, 0.01, `USD commission must convert 12.95/1.1208 = -11.55 EUR, got ${clsk.commission}`);

    // 2. Second Fineco Dossier export WITHOUT Commissioni column, with 0.01 EUR FX rounding diff, Lending online, and Conversione rows
    const hdrNoComm = ["Operazione", "Data valuta", "Descrizione", "Titolo", "Isin", "Segno", "Quantita", "Divisa", "Prezzo", "Cambio", "Controvalore"];
    const detB = parser.detectColumns(hdrNoComm, { fileName: "Lista_Titoli_6.xlsx" });
    const rowsB = [
      hdrNoComm,
      ["15/10/2026", "16/10/2026", "Compravendita Titoli", "CLEANSPARK", "US18452B2097", "A", 100, "USD", 8.79, 1.1208, 795.81],
      ["12/08/2026", "12/08/2026", "Lending online", "STMICROELECTRONICS", "NL0000226223", "V", 90, "EUR", 30, 1, 2700],
      ["17/07/2025", "17/07/2025", "Conversione", "**FUSION FUEL FITT", "IE00045C7B38", "A", 0.714, "USD", 17.75238, 1.063323, 0],
      ["17/07/2025", "17/07/2025", "Conversione", "**FUSION FUEL FITT", "IE00BNC17X36", "V", 0.714, "USD", 17.75239, 1.063323, 0],
      ["17/07/2025", "18/07/2025", "Conversione", "FUSION FUEL RG-A", "IE00045C7B38", "A", 85, "USD", 17.7524, 1.063323, 0],
      ["17/07/2025", "18/07/2025", "Conversione", "**FUSION FUEL GREEN PLC", "IE00BNC17X36", "V", 85, "USD", 17.7524, 1.063323, 0],
      ["14/07/2025", "15/07/2025", "Conversione", "**FUSION FUEL FITT", "IE00BNC17X36", "A", 0.714, "USD", 17.7524, 1.063323, 0],
      ["14/07/2025", "15/07/2025", "Conversione", "**FUSION FUEL GREEN PLC", "IE00BNC17X36", "A", 85, "USD", 17.7524, 1.063323, 0],
      ["14/07/2025", "15/07/2025", "Conversione", "**FUSION FUEL GR RG-A", "IE00BNC17X36", "V", 3000, "USD", 0.50721, 1.063323, 0],
    ];
    const movesB = parser.mapRowsToMovements(rowsB, detB.mapping, true, { broker: "Fineco", preset: detB.preset });
    assert(!movesB.some((m) => m.isin === "NL0000226223"), "Lending online rows must be skipped");

    // Merge in reverse order (no-comm first, then with-comm): must deduplicate CLEANSPARK and upgrade its commission to -11.55!
    const mergedRes = parser.deduplicateMerge(movesB, movesA);
    const clskList = mergedRes.merged.filter((m) => m.isin === "US18452B2097");
    assert(clskList.length === 1, `Overlapping CLEANSPARK must deduplicate to 1 row, got ${clskList.length}`);
    assertClose(clskList[0].commission, -11.55, 0.01, "Merged CLEANSPARK must retain non-zero EUR commission");

    // 3. Parse Zainetto Fiscale and verify engine Waterfall + Fusion Fuel 85 shares + Tax Drawer official residue
    const zRows = [
      ["Data valuta", "Data di competenza", "Imponibile EUR", "Minus recuperate", "Imposta", "Minus da recuperare"],
      ["29/01/2026", "29/01/2026", 84.69, 0, 22.02, 0],
      ["01/12/2026", "01/12/2026", 120.67, 120.67, 0, 1698.78],
    ];
    const zBundle = parser.parseFinecoZainettoWorkbook(zRows, { broker: "Fineco" });
    assert(zBundle && zBundle.isOfficialTax === true, "Zainetto Fiscale must be parsed as isOfficialTax");
    assertClose(zBundle.totalTaxEur, 22.02, 0.01, "Zainetto totalTaxEur must be 22.02");
    assertClose(zBundle.latestMinusResidue, 1698.78, 0.01, "Zainetto latestMinusResidue must be 1698.78");

    const taxStore = parser.deduplicateMergeOfficialTax({ periods: [], entries: [] }, zBundle).store;
    const pnlStore = {
      periods: [{ broker: "Fineco", from: "2026-01-01", to: "2026-12-31", totalPlEur: -2022.82, tradeCount: 1 }],
      trades: [{ date: "2026-10-20", broker: "Fineco", title: "TEST", isin: "IT0000000001", assetClass: "STOCK", shares: 10, costBasis: 3000, proceeds: 977.18, commissions: 0, tax: 0, grossGain: -2022.82, netGain: -2022.82, netReturnPct: -0.674, officialPnl: true }],
    };

    const ana = engine.computeAnalytics(mergedRes.merged, {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      method: "PMC",
      officialPnl: pnlStore,
      officialTax: taxStore,
    });
    const ff = ana.openPositions.find((p) => p.isin === "IE00045C7B38");
    assert(ff && Math.abs(ff.shares - 85) < 1e-4, `Fusion Fuel post-split open shares must be 85, got ${ff && ff.shares}`);
    assert(!ana.openPositions.some((p) => p.isin === "IE00BNC17X36"), "Old pre-split Fusion Fuel ISIN must have 0 open shares");
    assertClose(ana.periodSummary.allocatedCommissions, -11.55, 0.01, "Fineco 2026 allocatedCommissions must surface real EUR fee");
    assertClose(ana.periodSummary.tradingTaxes, -22.02, 0.01, "Fineco 2026 tradingTaxes must surface Zainetto tax");
    assertClose(ana.periodSummary.grossGainTrading, -2011.27, 0.01, "Option A: Gross = P&L + |comm| (-2022.82 + 11.55 = -2011.27, never inflated by tax)");
    assertClose(ana.periodSummary.netGainBeforeOfficialTax, -2022.82, 0.01, "Pre-tax P&L must match Fineco Excel (-2022.82)");
    assertClose(ana.periodSummary.netGainTrading, -2044.84, 0.01, "Option A: True Net = P&L - |Zainetto tax| (-2022.82 - 22.02 = -2044.84)");
    assertClose(
      ana.charts.waterfall.gross + ana.charts.waterfall.commissions + ana.charts.waterfall.taxes,
      ana.charts.waterfall.net,
      0.01,
      "Waterfall gross + commissions + taxes must equal true net"
    );

    const taxSum = tax.computeTaxSummary(mergedRes.merged, {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      officialPnl: pnlStore,
      officialTax: taxStore,
    });
    assert(taxSum.zainetto.hasOfficialTax === true, "Tax Drawer must flag hasOfficialTax");
    assertClose(taxSum.pmc.tradingTaxWithheld, -22.02, 0.01, "Tax Drawer withheld tax must equal -22.02");
    assertClose(taxSum.pmc.netGainTrading, -2044.84, 0.01, "Tax Drawer netGainTrading must equal -2044.84 (after Zainetto tax)");
    assertClose(taxSum.zainetto.remainingBackpack, 1698.78, 0.01, "Tax Drawer remainingBackpack must equal 1698.78");
  });

  test("Fineco Movimenti Conto: extracts Saldo Finale, pairs dividend+withholding without duplicating Dossier dividends, and tracks Tobin Tax & stamp duties", () => {
    const parser = global.TRApp.parser;
    const contoGrid = [
      ["Conto Corrente: 6355561"],
      ["Periodo Dal: 20/09/2026 Al: 19/12/2026"],
      ["Saldo Finale: 75,95"],
      ["Data_Operazione", "Data_Valuta", "Entrate", "Uscite", "Descrizione", "Descrizione_Completa", "Stato"],
      ["07/12/2026", "30/11/2026", "", -6.95, "Canone Mensile Conto", "Canone Mensile Conto Novembre 2026", "Contabilizzato"],
      ["07/12/2026", "30/11/2026", 6.95, "", "Sconto Canone Mensile", "Sconto Canone Mensile Novembre 2026", "Contabilizzato"],
      ["07/10/2026", "30/09/2026", "", -8.2, "Imposta bollo dossier titoli", "Addebito imposta di bollo Dossier: 6355561", "Contabilizzato"],
      ["01/10/2026", "30/09/2026", "", -8.62, "Imposta bollo conto corrente", "Imposta di bollo di conto corrente del 30.09.2026", "Contabilizzato"],
      ["25/09/2026", "25/09/2026", "", -4.5, "Tobin Tax", "Imposta transazioni finanziarie (Tobin Tax)", "Contabilizzato"],
      ["23/09/2026", "23/09/2026", "", -1.39, "Ritenuta dividendo estero", "Rit.div.su 80,000 STMICROELECTRONICS", "Contabilizzato"],
      ["23/09/2026", "23/09/2026", 5.36, "", "Dividendo Italia", "Div.su 80,000 STMICROELECTRONICS", "Contabilizzato"],
    ];

    const bal = parser.extractFinecoAccountBalanceFromRows(contoGrid);
    assert(bal && bal.balance === 75.95 && bal.asOf === "2026-12-19", "Must extract Saldo Finale 75.95 as of 2026-12-19");

    const norm = parser.normalizeGrid(contoGrid);
    const det = parser.detectColumns(norm.rows[0]);
    assert(det.preset === "fineco_conto" && det.detectedBroker === "Fineco", `Expected fineco_conto preset, got ${det.preset}`);
    const contoMoves = parser.mapRowsToMovements(norm.rows, det.mapping, true, { broker: "Fineco", preset: det.preset });

    // Existing Dossier Titoli net dividend for the same STMicroelectronics payout (3.97 EUR net, ISIN NL0000226223)
    const dossierDiv = [
      { date: "2026-09-23", category: "CASH", type: "DIVIDEND", assetClass: "", title: "STMICROELECTRONICS", isin: "NL0000226223", shares: 0, price: 0, amount: 3.97, commission: 0, tax: 0, currency: "EUR", cashImpact: 3.97, broker: "Fineco" },
    ];
    const merged = parser.deduplicateMerge(dossierDiv, contoMoves).merged;
    const stmDivs = merged.filter((m) => m.type === "DIVIDEND" && m.date === "2026-09-23");
    assert(stmDivs.length === 1, `Same-day Dossier + Conto dividend must merge into 1 row without double-counting, got ${stmDivs.length}`);
    assert(stmDivs[0].isin === "NL0000226223", "Merged dividend must retain ISIN from Dossier Titoli");
    assertClose(stmDivs[0].amount, 5.36, 0.01, "Merged dividend must retain gross 5.36 from Conto");
    assertClose(stmDivs[0].tax, -1.39, 0.01, "Merged dividend must retain withholding -1.39 from Conto");

    const ana = engine.computeAnalytics(merged, {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      method: "PMC",
      accountBalances: { Fineco: bal },
    });
    assertClose(ana.periodSummary.dividendsGross, 5.36, 0.01, "dividendsGross");
    assertClose(ana.periodSummary.dividendsTax, -1.39, 0.01, "dividendsTax");
    assertClose(ana.periodSummary.dividendsNet, 3.97, 0.01, "dividendsNet");
    assertClose(ana.periodSummary.tobinTax, -4.5, 0.01, "tobinTax");
    assertClose(ana.periodSummary.stampDutyDossier, -8.2, 0.01, "stampDutyDossier");
    assertClose(ana.periodSummary.stampDutyCash, -8.62, 0.01, "stampDutyCash");
    assertClose(ana.periodSummary.otherTaxesTotal, -21.32, 0.01, "otherTaxesTotal");
    assertClose(ana.periodSummary.accountFeesNet, 0, 0.01, "Canone + Sconto must net to 0.00");
    assertClose(ana.periodSummary.estimatedCashBalance, 75.95, 0.01, "Must use official Saldo Finale 75.95");
    assert(ana.periodSummary.hasOfficialCashBalance === true, "hasOfficialCashBalance must be true");
  });

  // 23. Operatività Overhaul: Executive Summary, Health Score, Profit Factor, Strengths/Weaknesses & Open Positions
  test("Operatività: Executive Summary, Profit Factor, Top/Flop Winners & Open Positions", () => {
    const movs = [
      // Winner closed: AAPL +200 gross, -2 fees = +198 net (held 4 days)
      { date: "2026-02-01", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "APPLE INC", isin: "US0378331005", shares: 10, price: 100, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001, broker: "Fineco" },
      { date: "2026-02-05", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "APPLE INC", isin: "US0378331005", shares: 10, price: 120, amount: 1200, commission: -1, tax: 0, currency: "EUR", cashImpact: 1199, broker: "Fineco" },
      // Loser closed: STM -100 gross, -2 fees = -102 net (held 20 days)
      { date: "2026-03-01", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "STMICROELECTRONICS", isin: "NL0000226223", shares: 10, price: 50, amount: -500, commission: -1, tax: 0, currency: "EUR", cashImpact: -501, broker: "Fineco" },
      { date: "2026-03-21", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "STMICROELECTRONICS", isin: "NL0000226223", shares: 10, price: 40, amount: 400, commission: -1, tax: 0, currency: "EUR", cashImpact: 399, broker: "Fineco" },
      // Open position with unrealized gain (price override 150 vs 100 PMC -> +500 unrealized)
      { date: "2026-04-01", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "NVIDIA CORP", isin: "US67066G1040", shares: 10, price: 100, amount: -1000, commission: -1, tax: 0, currency: "EUR", cashImpact: -1001, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(movs, {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      method: "PMC",
      customPrices: { US67066G1040: 150 },
    });
    const insights = coach.computeCoachInsights(ana, movs, { isHistoricalPeriod: false });
    assert(insights.summary && insights.summary.healthScore >= 15 && insights.summary.healthScore <= 98, "healthScore in valid range");
    assert(insights.summary.profitFactor > 1.5, `Expected Profit Factor > 1.5, got ${insights.summary.profitFactor}`);
    assert(insights.summary.narrativeIt.includes("APPLE INC"), "Italian narrative mentions top winner");
    assert(insights.strengthsWeaknesses.closed.winnersEur[0].isin === "US0378331005", "Closed top winner must be AAPL");
    assert(insights.strengthsWeaknesses.closed.losersEur[0].isin === "NL0000226223", "Closed top loser must be STM");
    assert(insights.strengthsWeaknesses.combined.winnersEur[0].isin === "US67066G1040", "Combined top winner including open must be NVDA (+500)");
    assert(insights.strengthsWeaknesses.combined.winnersEur[0].hasOpen === true, "Open winner must carry hasOpen flag");
    assertClose(insights.strengthsWeaknesses.behavior.avgWinHoldingDays, 4, 0.2, "avgWinHoldingDays should be ~4d");
    assertClose(insights.strengthsWeaknesses.behavior.avgLossHoldingDays, 20, 0.2, "avgLossHoldingDays should be ~20d");
    assert(insights.strengthsWeaknesses.sectorRanking.length >= 1, "sectorRanking populated");
    assert(insights.strengthsWeaknesses.behavior.bestMonth && insights.strengthsWeaknesses.behavior.bestMonth.ym === "2026-02", "bestMonth should be 2026-02");
    assert(insights.strengthsWeaknesses.behavior.worstMonth && insights.strengthsWeaknesses.behavior.worstMonth.ym === "2026-03", "worstMonth should be 2026-03");
  });

  // 24. Unified Drill-Down Dialog: KPI Matrix & Pure Dataset Builders (Dividends, Taxes, Asset, Month/Quarter, Waterfall)
  test("Drill-Down: KPI Matrix & Pure Dataset Builders", () => {
    const dd = TRApp.drilldown;
    assert(dd, "TRApp.drilldown module loaded");
    assert(dd.isKpiDrillable("dividends") === true, "dividends KPI must be drillable");
    assert(dd.isKpiDrillable("netGain") === true, "netGain KPI must be drillable");
    assert(dd.isKpiDrillable("otherTaxes") === true, "otherTaxes KPI must be drillable");
    assert(dd.isKpiDrillable("stockReturn") === false, "stockReturn KPI must remain non-drillable");
    assert(dd.isKpiDrillable("cashEst") === false, "cashEst KPI must remain non-drillable");

    const movs = [
      { date: "2025-11-10", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "ENEL", isin: "IT0003128367", shares: 100, price: 6.5, amount: -650, commission: -2.95, tax: 0, currency: "EUR", cashImpact: -652.95, broker: "Fineco" },
      { date: "2026-02-15", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "ENEL", isin: "IT0003128367", shares: 50, price: 7.5, amount: 375, commission: -2.95, tax: -10, currency: "EUR", cashImpact: 362.05, broker: "Fineco" },
      { date: "2026-03-10", category: "CASH", type: "DIVIDEND", assetClass: "", title: "ENEL", isin: "IT0003128367", shares: 0, price: 0, amount: 25, commission: 0, tax: -6.5, currency: "EUR", cashImpact: 18.5, broker: "Fineco" },
      { date: "2026-03-31", category: "CASH", type: "STAMP_DUTY_DOSSIER", assetClass: "", title: "Imposta bollo titoli", isin: "", shares: 0, price: 0, amount: -8.2, commission: 0, tax: 0, currency: "EUR", cashImpact: -8.2, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(movs, { startDate: "2026-01-01", endDate: "2026-12-31", method: "PMC" });

    const divSpec = dd.buildDatasetForKpi("dividends", ana, movs);
    assert(divSpec.mode === "movements" && divSpec.rows.length === 1, `Expected 1 dividend movement, got ${divSpec.rows.length}`);

    const otherTaxSpec = dd.buildDatasetForKpi("otherTaxes", ana, movs);
    assert(otherTaxSpec.rows.length === 1 && otherTaxSpec.rows[0].type === "STAMP_DUTY_DOSSIER", "otherTaxes builder isolates stamp duty");

    const assetSpec = dd.buildDatasetForAsset("IT0003128367", "ENEL", ana, movs, { preferAllHistory: true });
    assert(assetSpec.rows.length === 3, `Open asset drill-down must include prior-year BUY + 2026 SELL + 2026 DIVIDEND (3 rows), got ${assetSpec.rows.length}`);

    const monthSpec = dd.buildDatasetForMonth({ key: "2026-02", netGain: 37.05, feesAndTaxes: -12.95 }, ana, movs);
    assert(monthSpec.mode === "closed" && monthSpec.rows.length === 1, "Monthly drill-down returns closed trade in 2026-02");

    const qSpec = dd.buildDatasetForMonth({ key: "2026-Q1", netGain: 37.05, feesAndTaxes: -12.95 }, ana, movs);
    assert(qSpec.mode === "closed" && qSpec.rows.length === 1, "Quarterly drill-down returns closed trade in 2026-Q1");

    const wfCommSpec = dd.buildDatasetForWaterfall("commissions", ana, movs);
    assert(wfCommSpec.rows.length === 1 && Math.abs(wfCommSpec.rows[0].commission) > 2, "Waterfall commissions returns fee-bearing orders in period");
  });

  // 25. Historical Year Allocation: Invested Capital by Asset & Sector + Sector Drill-Down
  test("Historical Year Allocation: Invested by Asset/Sector & Drill-Down", () => {
    const movs = [
      { date: "2025-02-10", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "APPLE INC", isin: "US0378331005", shares: 10, price: 200, amount: -2000, commission: -2, tax: 0, currency: "EUR", cashImpact: -2002, broker: "Fineco" },
      { date: "2025-04-12", category: "TRADING", type: "SELL", assetClass: "STOCK", title: "APPLE INC", isin: "US0378331005", shares: 10, price: 220, amount: 2200, commission: -2, tax: 0, currency: "EUR", cashImpact: 2198, broker: "Fineco" },
      { date: "2025-06-15", category: "TRADING", type: "BUY", assetClass: "STOCK", title: "UNICREDIT", isin: "IT0005239360", shares: 100, price: 30, amount: -3000, commission: -2, tax: 0, currency: "EUR", cashImpact: -3002, broker: "Fineco" },
    ];
    const ana = engine.computeAnalytics(movs, { startDate: "2025-01-01", endDate: "2025-12-31", method: "PMC" });
    const byAsset = ana.charts.investedAllocationByAsset;
    const bySec = ana.charts.investedAllocationBySector;
    assert(byAsset.length === 2, `Expected 2 invested assets in 2025, got ${byAsset.length}`);
    assert(byAsset[0].isin === "IT0005239360" && byAsset[0].value === 3000, "Top invested asset in 2025 must be UNICREDIT (3000 EUR)");
    assert(byAsset[1].isin === "US0378331005" && byAsset[1].value === 2000, "Closed trade AAPL (2000 EUR bought) must still appear in 2025 invested allocation");
    const pctSum = bySec.reduce((s, x) => s + x.pct, 0);
    assertClose(pctSum, 1.0, 0.001, "Sector invested pct must sum to 100%");
    const secDd = TRApp.drilldown.buildDatasetForSector(bySec[0], ana, movs, { historicalInvestedMode: true });
    assert(secDd.mode === "movements" && secDd.rows.length === 1, "Historical sector drill-down returns trading movements in that sector");
  });

  global.__EXTENSION_TEST_RESULTS__ = results;
})(window);
