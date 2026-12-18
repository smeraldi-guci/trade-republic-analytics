/* Trade Republic Analytics — Financial Calculation Engine (PMC & FIFO) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function dateAddDays(iso, days) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }

  function getMonthsBetween(startIso, endIso) {
    if (!startIso || !endIso || startIso > endIso) return [];
    const [sy, sm] = startIso.split("-").map(Number);
    const [ey, em] = endIso.split("-").map(Number);
    const months = [];
    let y = sy;
    let m = sm;
    while (y < ey || (y === ey && m <= em)) {
      months.push(`${y}-${String(m).padStart(2, "0")}`);
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
      if (months.length > 120) break;
    }
    return months;
  }

  /**
   * Computes complete portfolio analytics from raw movements.
   * Replicates Google Sheet logic (PMC weighted average cost basis by default, or FIFO)
   * while supporting arbitrary date ranges and custom current prices.
   */
  function computeAnalytics(allMovements, options = {}) {
    const startDate = options.startDate || "2000-01-01";
    const endDate = options.endDate || "2099-12-31";
    const method = options.method || "PMC"; // "PMC" | "FIFO"
    const customPrices = options.customPrices || {};
    const livePrices = options.livePrices || {};
    const etfPriceHistory = options.etfPriceHistory || {};
    const etfPriceHistoryByIsin = options.etfPriceHistoryByIsin || {};

    // Always process inventory chronologically up to endDate so cost basis is accurate
    const movementsUpToEnd = allMovements
      .map((m, idx) => ({ ...m, _idx: idx }))
      .filter((m) => m.date <= endDate)
      .sort((a, b) => a.date.localeCompare(b.date) || a._idx - b._idx);

    const inventory = {}; // isin -> { title, isin, assetClass, shares, costPool, feePool, lots: [...] }
    const allClosedTrades = [];

    movementsUpToEnd.forEach((m) => {
      if (m.category !== "TRADING") return;
      const key = m.isin || m.title;
      if (!inventory[key]) {
        inventory[key] = {
          isin: m.isin || "",
          title: m.title,
          assetClass: m.assetClass || "STOCK",
          shares: 0,
          costPool: 0,
          feePool: 0,
          lots: [],
          lastPrice: m.price || 0,
        };
      }
      const pos = inventory[key];
      if (m.price > 0) pos.lastPrice = m.price;
      if (m.title && !pos.title) pos.title = m.title;

      const absShares = Math.abs(m.shares);
      const absAmount = Math.abs(m.amount);
      const absFee = Math.abs(m.commission);

      if (m.type === "BUY") {
        pos.shares += absShares;
        pos.costPool += absAmount;
        pos.feePool += absFee;
        pos.lots.push({
          date: m.date,
          shares: absShares,
          cost: absAmount,
          fee: absFee,
          unitCost: absShares > 0 ? absAmount / absShares : 0,
          unitFee: absShares > 0 ? absFee / absShares : 0,
        });
      } else if (m.type === "SELL") {
        let costBasis = 0;
        let allocatedBuyFee = 0;

        if (method === "FIFO") {
          let remaining = absShares;
          while (remaining > 1e-9 && pos.lots.length > 0) {
            const lot = pos.lots[0];
            const take = Math.min(remaining, lot.shares);
            const ratio = lot.shares > 0 ? take / lot.shares : 0;
            costBasis += lot.cost * ratio;
            allocatedBuyFee += lot.fee * ratio;
            lot.shares -= take;
            lot.cost -= lot.cost * ratio;
            lot.fee -= lot.fee * ratio;
            remaining -= take;
            if (lot.shares <= 1e-7) pos.lots.shift();
          }
          pos.shares = Math.max(0, pos.shares - absShares);
          pos.costPool = pos.lots.reduce((s, l) => s + l.cost, 0);
          pos.feePool = pos.lots.reduce((s, l) => s + l.fee, 0);
        } else {
          // PMC — Weighted Average Cost (Italian regime amministrato)
          const ratio = pos.shares > 1e-9 ? Math.min(1, absShares / pos.shares) : 0;
          costBasis = pos.costPool * ratio;
          allocatedBuyFee = pos.feePool * ratio;
          pos.shares = Math.max(0, pos.shares - absShares);
          pos.costPool = Math.max(0, pos.costPool - costBasis);
          pos.feePool = Math.max(0, pos.feePool - allocatedBuyFee);
          if (pos.shares < 1e-6) {
            pos.shares = 0;
            pos.costPool = 0;
            pos.feePool = 0;
          }
        }

        const proceeds = absAmount;
        const costBasisR = round2(costBasis);
        const commissionsR = round2(allocatedBuyFee + absFee);
        const taxR = round2(m.tax); // negative when tax paid
        const grossGainR = round2(proceeds - costBasisR);
        const netGainR = round2(grossGainR - commissionsR + taxR);
        const netReturnPct = costBasisR > 0 ? netGainR / costBasisR : 0;

        allClosedTrades.push({
          date: m.date,
          title: m.title,
          isin: m.isin,
          assetClass: m.assetClass || pos.assetClass || "STOCK",
          shares: absShares,
          costBasis: costBasisR,
          proceeds: round2(proceeds),
          commissions: commissionsR,
          tax: taxR,
          grossGain: grossGainR,
          netGain: netGainR,
          netReturnPct,
          sellPrice: m.price,
          avgBuyPrice: absShares > 0 ? costBasisR / absShares : 0,
        });
      }
    });

    // Filter to active date window [startDate, endDate]
    const movementsInPeriod = movementsUpToEnd.filter((m) => m.date >= startDate && m.date <= endDate);
    const closedInPeriod = allClosedTrades.filter((t) => t.date >= startDate && t.date <= endDate);

    // Open Positions as of endDate
    const openPositions = Object.values(inventory)
      .filter((p) => p.shares > 1e-5 && p.costPool > 0.01)
      .map((p) => {
        const pmc = p.shares > 0 ? p.costPool / p.shares : 0;
        const hasCustom = customPrices[p.isin] !== undefined && Number(customPrices[p.isin]) > 0;
        const hasLive = livePrices[p.isin] !== undefined && Number(livePrices[p.isin]) > 0;
        const currentPrice = hasCustom
          ? Number(customPrices[p.isin])
          : hasLive
          ? Number(livePrices[p.isin])
          : p.lastPrice || pmc;
        const priceSource = hasCustom ? "manual" : hasLive ? "live" : "csv";
        const marketValue = round2(p.shares * currentPrice);
        const invested = round2(p.costPool);
        const unrealizedPl = round2(marketValue - invested);
        const unrealizedPct = invested > 0 ? unrealizedPl / invested : 0;
        return {
          isin: p.isin,
          title: p.title,
          assetClass: p.assetClass,
          shares: p.shares,
          pmc,
          invested,
          paidFees: round2(p.feePool),
          currentPrice,
          marketValue,
          unrealizedPl,
          unrealizedPct,
          hasCustomPrice: hasCustom,
          hasLivePrice: hasLive,
          priceSource,
        };
      })
      .sort((a, b) => b.invested - a.invested);

    // Period Totals
    const grossGainTrading = round2(closedInPeriod.reduce((s, t) => s + t.grossGain, 0));
    const allocatedCommissions = round2(-closedInPeriod.reduce((s, t) => s + t.commissions, 0)); // negative
    const tradingTaxes = round2(closedInPeriod.reduce((s, t) => s + t.tax, 0)); // negative
    const netGainTrading = round2(closedInPeriod.reduce((s, t) => s + t.netGain, 0));
    const totalCostBasisClosed = round2(closedInPeriod.reduce((s, t) => s + t.costBasis, 0));
    const totalProceedsClosed = round2(closedInPeriod.reduce((s, t) => s + t.proceeds, 0));
    const totalNetReturnPct = totalCostBasisClosed > 0 ? netGainTrading / totalCostBasisClosed : 0;

    const inboundTransfers = round2(
      movementsInPeriod.filter((m) => m.type === "TRANSFER_INBOUND").reduce((s, m) => s + m.amount, 0)
    );
    const outboundTransfers = round2(
      movementsInPeriod.filter((m) => m.type === "TRANSFER_OUTBOUND").reduce((s, m) => s + m.amount, 0)
    );
    const totalPaidCommissions = round2(movementsInPeriod.reduce((s, m) => s + m.commission, 0));

    const interestGross = round2(
      movementsInPeriod.filter((m) => m.type === "INTEREST_PAYMENT").reduce((s, m) => s + m.amount, 0)
    );
    const interestTax = round2(
      movementsInPeriod.filter((m) => m.type === "INTEREST_PAYMENT").reduce((s, m) => s + m.tax, 0)
    );
    const interestNet = round2(interestGross + interestTax);

    const dividendsNet = round2(
      movementsInPeriod.filter((m) => m.type === "DIVIDEND").reduce((s, m) => s + m.amount + m.tax, 0)
    );

    const estimatedCashBalance = round2(movementsUpToEnd.reduce((s, m) => s + m.cashImpact, 0));

    // Open Invested Capital by Asset Class
    const openStocksInvested = round2(
      openPositions.filter((p) => p.assetClass !== "FUND").reduce((s, p) => s + p.invested, 0)
    );
    const openEtfInvested = round2(
      openPositions.filter((p) => p.assetClass === "FUND").reduce((s, p) => s + p.invested, 0)
    );
    const openTotalInvested = round2(openStocksInvested + openEtfInvested);

    // ETF Virtual Return (computed from exact shares * price to match Google Sheet)
    const etfPositions = openPositions.filter((p) => p.assetClass === "FUND");
    const etfExactMarketValue = etfPositions.reduce((s, p) => s + p.shares * p.currentPrice, 0);
    const etfVirtualReturnPct = openEtfInvested > 0 ? (etfExactMarketValue - openEtfInvested) / openEtfInvested : 0;

    // Win Rate
    const winningTrades = closedInPeriod.filter((t) => t.netGain > 0);
    const losingTrades = closedInPeriod.filter((t) => t.netGain < 0);
    const breakevenTrades = closedInPeriod.filter((t) => Math.abs(t.netGain) < 0.005);
    const winRatePct = closedInPeriod.length > 0 ? winningTrades.length / closedInPeriod.length : 0;

    // Monthly Summary (mirrors Riepilogo_Periodo)
    const monthsList = getMonthsBetween(startDate, endDate);
    const monthlySummary = monthsList.map((ym) => {
      const mMoves = movementsInPeriod.filter((m) => m.date.startsWith(ym));
      const mTrading = mMoves.filter((m) => m.category === "TRADING");
      const mClosed = closedInPeriod.filter((t) => t.date.startsWith(ym));
      const mWins = mClosed.filter((t) => t.netGain > 0);
      const mLosses = mClosed.filter((t) => t.netGain < 0);

      const netGain = round2(mClosed.reduce((s, t) => s + t.netGain, 0));
      const commissions = round2(-mClosed.reduce((s, t) => s + t.commissions, 0));
      const taxes = round2(mClosed.reduce((s, t) => s + t.tax, 0));
      const totalGains = round2(mWins.reduce((s, t) => s + t.netGain, 0));
      const totalLosses = round2(mLosses.reduce((s, t) => s + t.netGain, 0));
      const avgGainPct = mWins.length > 0 ? mWins.reduce((s, t) => s + t.netReturnPct, 0) / mWins.length : 0;
      const avgLossPct = mLosses.length > 0 ? mLosses.reduce((s, t) => s + t.netReturnPct, 0) / mLosses.length : 0;
      const capitalMoved = round2(mTrading.reduce((s, m) => s + Math.abs(m.amount), 0));
      const weightedGainPct = capitalMoved > 0 ? totalGains / capitalMoved : 0;
      const weightedLossPct = capitalMoved > 0 ? totalLosses / capitalMoved : 0;

      return {
        ym,
        netGain,
        commissions,
        taxes,
        feesAndTaxesAbs: round2(Math.abs(commissions) + Math.abs(taxes)),
        opsExecuted: mTrading.length,
        opsClosed: mClosed.length,
        opsWin: mWins.length,
        opsLoss: mLosses.length,
        avgGainPct,
        avgLossPct,
        totalGains,
        totalLosses,
        capitalMoved,
        weightedGainPct,
        weightedLossPct,
      };
    });

    const totalCapitalMoved = round2(monthlySummary.reduce((s, r) => s + r.capitalMoved, 0));
    const totalGainsEur = round2(winningTrades.reduce((s, t) => s + t.netGain, 0));
    const totalLossesEur = round2(losingTrades.reduce((s, t) => s + t.netGain, 0));
    const monthlyTotals = {
      netGain: netGainTrading,
      commissions: allocatedCommissions,
      taxes: tradingTaxes,
      opsExecuted: monthlySummary.reduce((s, r) => s + r.opsExecuted, 0),
      opsClosed: closedInPeriod.length,
      opsWin: winningTrades.length,
      opsLoss: losingTrades.length,
      avgGainPct:
        winningTrades.length > 0
          ? winningTrades.reduce((s, t) => s + t.netReturnPct, 0) / winningTrades.length
          : 0,
      avgLossPct:
        losingTrades.length > 0
          ? losingTrades.reduce((s, t) => s + t.netReturnPct, 0) / losingTrades.length
          : 0,
      totalGains: totalGainsEur,
      totalLosses: totalLossesEur,
      capitalMoved: totalCapitalMoved,
      weightedGainPct: totalCapitalMoved > 0 ? totalGainsEur / totalCapitalMoved : 0,
      weightedLossPct: totalCapitalMoved > 0 ? totalLossesEur / totalCapitalMoved : 0,
    };

    // Summary by ISIN (mirrors Riepilogo_per_ISIN)
    const isinMap = {};
    closedInPeriod.forEach((t) => {
      const k = t.isin || t.title;
      if (!isinMap[k]) {
        isinMap[k] = {
          isin: t.isin || "—",
          title: t.title,
          closedCount: 0,
          sharesSold: 0,
          costBasis: 0,
          proceeds: 0,
          grossGain: 0,
          commissions: 0,
          tax: 0,
          netGain: 0,
        };
      }
      const g = isinMap[k];
      g.closedCount += 1;
      g.sharesSold += t.shares;
      g.costBasis = round2(g.costBasis + t.costBasis);
      g.proceeds = round2(g.proceeds + t.proceeds);
      g.grossGain = round2(g.grossGain + t.grossGain);
      g.commissions = round2(g.commissions + t.commissions);
      g.tax = round2(g.tax + t.tax);
      g.netGain = round2(g.netGain + t.netGain);
    });
    const isinSummary = Object.values(isinMap)
      .map((g) => ({
        ...g,
        netReturnPct: g.costBasis > 0 ? g.netGain / g.costBasis : 0,
      }))
      .sort((a, b) => b.netReturnPct - a.netReturnPct);

    // Chart Series 1: Invested Capital Over Time (Stocks vs ETF) — matching Dati_Grafici cols A:C
    const uniqueDates = Array.from(new Set(movementsInPeriod.map((m) => m.date))).sort();
    const capitalTimeline = uniqueDates.map((d) => {
      let stockNetFlow = 0;
      let etfNetFlow = 0;
      movementsUpToEnd.forEach((m) => {
        if (m.category === "TRADING" && m.date <= d) {
          if (m.assetClass === "FUND") etfNetFlow += m.amount;
          else stockNetFlow += m.amount;
        }
      });
      return {
        date: d,
        stocks: round2(Math.max(0, -stockNetFlow)),
        etf: round2(Math.max(0, -etfNetFlow)),
      };
    });

    // Chart Series 2: Cumulative Net Stock Return (%) vs Virtual ETF Return (%) — matching Dati_Grafici cols E:G
    const returnTimeline = [];
    if (closedInPeriod.length > 0 || etfPositions.length > 0) {
      const firstDate =
        closedInPeriod.length > 0
          ? closedInPeriod[0].date
          : movementsInPeriod.find((m) => m.category === "TRADING")?.date || startDate;
      const lastMoveDate =
        movementsInPeriod.length > 0 ? movementsInPeriod[movementsInPeriod.length - 1].date : endDate;
      const curveEnd = endDate >= lastMoveDate ? endDate : lastMoveDate;

      // Build daily dates (cap at 366 points by sampling if very long range)
      const days = [];
      let cur = firstDate;
      let guard = 0;
      while (cur <= curveEnd && guard < 1500) {
        days.push(cur);
        cur = dateAddDays(cur, 1);
        guard++;
      }
      const step = days.length > 180 ? Math.ceil(days.length / 180) : 1;
      const sampledDays = days.filter((_, i) => i % step === 0 || i === days.length - 1);

      // Pre-sort historical date keys per ISIN (and flat map) for fast carry-forward on weekends/holidays
      const sortedFlatDates = Object.keys(etfPriceHistory).sort();
      const sortedIsinDates = {};
      Object.keys(etfPriceHistoryByIsin).forEach((k) => {
        if (etfPriceHistoryByIsin[k] && typeof etfPriceHistoryByIsin[k] === "object") {
          sortedIsinDates[k] = Object.keys(etfPriceHistoryByIsin[k]).sort();
        }
      });

      function lookupCarryForward(histObj, sortedKeys, targetDate) {
        if (!histObj || !sortedKeys || sortedKeys.length === 0) return undefined;
        if (histObj[targetDate] !== undefined) return Number(histObj[targetDate]);
        // Binary search for latest date <= targetDate
        let lo = 0;
        let hi = sortedKeys.length - 1;
        let idx = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (sortedKeys[mid] <= targetDate) {
            idx = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        return idx >= 0 ? Number(histObj[sortedKeys[idx]]) : undefined;
      }

      const openPosByIsin = {};
      etfPositions.forEach((pos) => {
        openPosByIsin[pos.isin || pos.title] = pos;
      });
      const lastSampledDay = sampledDays[sampledDays.length - 1];

      sampledDays.forEach((d) => {
        const closedSoFar = closedInPeriod.filter((t) => t.date <= d);
        const netSoFar = closedSoFar.reduce((s, t) => s + t.netGain, 0);
        const costSoFar = closedSoFar.reduce((s, t) => s + t.costBasis, 0);
        const stockReturnPct = costSoFar > 0 ? netSoFar / costSoFar : 0;

        // Portfolio-wide ETF virtual return on date d (supports multiple ETFs & daily carry-forward)
        const etfMovesSoFar = movementsUpToEnd.filter(
          (m) => m.category === "TRADING" && m.assetClass === "FUND" && m.date <= d
        );
        const etfBuckets = {};
        etfMovesSoFar.forEach((m) => {
          const k = m.isin || m.title;
          if (!etfBuckets[k]) {
            etfBuckets[k] = { isin: m.isin || "", shares: 0, cost: 0, lastTradePrice: m.price || 0 };
          }
          const b = etfBuckets[k];
          if (m.price > 0) b.lastTradePrice = m.price;
          const absShares = Math.abs(m.shares);
          const absAmount = Math.abs(m.amount);
          if (m.type === "BUY") {
            b.shares += absShares;
            b.cost += absAmount;
          } else if (m.type === "SELL" && b.shares > 1e-9) {
            const ratio = Math.min(1, absShares / b.shares);
            b.cost = Math.max(0, b.cost - b.cost * ratio);
            b.shares = Math.max(0, b.shares - absShares);
          }
        });

        let totalEtfCost = 0;
        let totalEtfValue = 0;
        Object.keys(etfBuckets).forEach((k) => {
          const b = etfBuckets[k];
          if (b.shares <= 1e-6 || b.cost <= 0) return;
          const isin = b.isin;
          const hasCustom = customPrices[isin] !== undefined && Number(customPrices[isin]) > 0;
          const hasLive = livePrices[isin] !== undefined && Number(livePrices[isin]) > 0;
          const histIsinPrice = lookupCarryForward(etfPriceHistoryByIsin[isin], sortedIsinDates[isin], d);
          const histFlatPrice = lookupCarryForward(etfPriceHistory, sortedFlatDates, d);

          let effectivePrice;
          if (d === lastSampledDay && hasCustom) {
            effectivePrice = Number(customPrices[isin]);
          } else if (histIsinPrice !== undefined && histIsinPrice > 0) {
            effectivePrice = histIsinPrice;
          } else if (histFlatPrice !== undefined && histFlatPrice > 0) {
            effectivePrice = histFlatPrice;
          } else if (hasCustom) {
            effectivePrice = Number(customPrices[isin]);
          } else if (hasLive) {
            effectivePrice = Number(livePrices[isin]);
          } else {
            effectivePrice = openPosByIsin[k]?.currentPrice || b.lastTradePrice || b.cost / b.shares;
          }

          totalEtfCost += b.cost;
          totalEtfValue += b.shares * effectivePrice;
        });

        const etfRet = totalEtfCost > 0 ? (totalEtfValue - totalEtfCost) / totalEtfCost : 0;

        returnTimeline.push({
          date: d,
          stockReturnPct,
          etfReturnPct: etfRet,
        });
      });
    }

    // Chart Series 1b: Cumulative Realized Equity Curve (Gross vs Net EUR, trade-by-trade)
    const equityCurve = [];
    if (closedInPeriod.length > 0) {
      const sortedClosed = closedInPeriod.slice().sort((a, b) => a.date.localeCompare(b.date));
      const firstTradingMove = movementsInPeriod.find((m) => m.category === "TRADING");
      const originDate =
        firstTradingMove && firstTradingMove.date < sortedClosed[0].date
          ? firstTradingMove.date
          : dateAddDays(sortedClosed[0].date, -1);

      equityCurve.push({
        date: originDate,
        title: "",
        tradeGross: 0,
        tradeNet: 0,
        cumGross: 0,
        cumNet: 0,
        cumDrag: 0,
        isOrigin: true,
      });

      let cumGross = 0;
      let cumNet = 0;
      sortedClosed.forEach((tr) => {
        cumGross = round2(cumGross + tr.grossGain);
        cumNet = round2(cumNet + tr.netGain);
        equityCurve.push({
          date: tr.date,
          title: tr.title,
          isin: tr.isin,
          tradeGross: tr.grossGain,
          tradeNet: tr.netGain,
          cumGross,
          cumNet,
          cumDrag: round2(cumNet - cumGross),
          isOrigin: false,
        });
      });
    }

    const avgDailyStockReturnPct =
      returnTimeline.length > 0
        ? returnTimeline.reduce((s, r) => s + r.stockReturnPct, 0) / returnTimeline.length
        : totalNetReturnPct;

    return {
      method,
      startDate,
      endDate,
      movementsInPeriod,
      closedInPeriod,
      openPositions,
      isinSummary,
      monthlySummary,
      monthlyTotals,
      periodSummary: {
        grossGainTrading,
        allocatedCommissions,
        tradingTaxes,
        netGainTrading,
        totalCostBasisClosed,
        totalProceedsClosed,
        totalNetReturnPct,
        avgDailyStockReturnPct,
        etfVirtualReturnPct,
        winRatePct,
        winningCount: winningTrades.length,
        losingCount: losingTrades.length,
        breakevenCount: breakevenTrades.length,
        closedCount: closedInPeriod.length,
        inboundTransfers,
        outboundTransfers,
        totalPaidCommissions,
        interestGross,
        interestTax,
        interestNet,
        dividendsNet,
        estimatedCashBalance,
        openStocksInvested,
        openEtfInvested,
        openTotalInvested,
      },
      charts: {
        capitalTimeline,
        equityCurve,
        returnTimeline,
        monthlyBars: monthlySummary.map((m) => ({
          ym: m.ym,
          netGain: m.netGain,
          feesAndTaxes: m.feesAndTaxesAbs,
        })),
        waterfall: {
          gross: grossGainTrading,
          commissions: allocatedCommissions, // negative
          taxes: tradingTaxes, // negative
          net: netGainTrading,
        },
        allocationByClass: [
          { labelKey: "stocksLabel", value: openStocksInvested, color: "#3c5f90" },
          { labelKey: "etfLabel", value: openEtfInvested, color: "#7c3aed" },
        ].filter((x) => x.value > 0),
        allocationByAsset: openPositions.map((p, idx) => {
          const stockPalette = ["#3c5f90", "#6b8ab8", "#4f46e5", "#94a3b8", "#be185d", "#5276a8"];
          const etfPalette = ["#7c3aed", "#a855f7", "#6366f1"];
          const color =
            p.assetClass === "FUND"
              ? etfPalette[idx % etfPalette.length]
              : stockPalette[idx % stockPalette.length];
          return {
            label: p.title,
            isin: p.isin,
            value: p.invested,
            color,
          };
        }),
      },
    };
  }

  TRApp.engine = {
    computeAnalytics,
    round2,
  };
})(window);
