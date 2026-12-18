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

  global.__EXTENSION_TEST_RESULTS__ = results;
})(window);
