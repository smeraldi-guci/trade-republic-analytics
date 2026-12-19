/* Trade Republic Analytics — Module 2: Suggerimenti (Trade Coach & Costi) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function daysBetweenIso(d1, d2) {
    const [y1, m1, day1] = d1.split("-").map(Number);
    const [y2, m2, day2] = d2.split("-").map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, day2) - Date.UTC(y1, m1 - 1, day1)) / 86400000);
  }

  /**
   * Computes holding duration (days) for each closed trade via read-only inventory simulation.
   */
  function computeHoldingPeriods(allMovements, startDate, endDate, method, selectedMonths) {
    const monthSet =
      Array.isArray(selectedMonths) && selectedMonths.length > 0 && selectedMonths.length < 12
        ? new Set(selectedMonths.map((m) => String(m).padStart(2, "0")))
        : null;
    const ordered = allMovements
      .map((m, idx) => ({ ...m, _idx: idx }))
      .filter((m) => m.category === "TRADING" && m.date <= endDate)
      .sort((a, b) => a.date.localeCompare(b.date) || a._idx - b._idx);

    const inv = {};
    const holdings = [];

    ordered.forEach((m) => {
      const broker = m.broker || "Trade Republic";
      const key = `${broker}::${m.isin || m.title}`;
      if (!inv[key]) {
        inv[key] = { shares: 0, lots: [] };
      }
      const pos = inv[key];
      const absShares = Math.abs(m.shares);

      if (m.type === "BUY") {
        pos.shares += absShares;
        pos.lots.push({ date: m.date, shares: absShares });
      } else if (m.type === "SELL") {
        let weightedDays = 0;
        let matchedShares = 0;

        if (method === "FIFO") {
          let rem = absShares;
          while (rem > 1e-9 && pos.lots.length > 0) {
            const lot = pos.lots[0];
            const take = Math.min(rem, lot.shares);
            weightedDays += Math.max(0, daysBetweenIso(lot.date, m.date)) * take;
            matchedShares += take;
            lot.shares -= take;
            rem -= take;
            if (lot.shares <= 1e-7) pos.lots.shift();
          }
          pos.shares = Math.max(0, pos.shares - absShares);
        } else {
          // PMC: proportional slice of all open lots
          const totalOpen = pos.lots.reduce((s, l) => s + l.shares, 0);
          const ratio = totalOpen > 1e-9 ? Math.min(1, absShares / totalOpen) : 0;
          pos.lots.forEach((lot) => {
            const take = lot.shares * ratio;
            weightedDays += Math.max(0, daysBetweenIso(lot.date, m.date)) * take;
            matchedShares += take;
            lot.shares -= take;
          });
          pos.lots = pos.lots.filter((l) => l.shares > 1e-7);
          pos.shares = Math.max(0, pos.shares - absShares);
        }

        const avgDays = matchedShares > 0 ? weightedDays / matchedShares : 0;
        if (m.date >= startDate && m.date <= endDate && (!monthSet || monthSet.has(m.date.slice(5, 7)))) {
          holdings.push({
            date: m.date,
            isin: m.isin,
            title: m.title,
            holdingDays: Math.round(avgDays * 10) / 10,
          });
        }
      }
    });

    return holdings;
  }

  /**
   * Computes realized max drawdown (EUR & %) from chronological closed trades.
   */
  function computeRealizedDrawdown(closedTrades) {
    if (!closedTrades || closedTrades.length === 0) {
      return { maxDrawdownEur: 0, maxDrawdownPct: 0, peakEquityEur: 0 };
    }
    const sorted = closedTrades.slice().sort((a, b) => a.date.localeCompare(b.date));
    let equity = 0;
    let peak = 0;
    let maxDdEur = 0;
    let maxDdPct = 0;
    let maxCostRef = 0;

    sorted.forEach((t) => {
      equity = round2(equity + t.netGain);
      maxCostRef = Math.max(maxCostRef, t.costBasis);
      if (equity > peak) peak = equity;
      const dd = round2(peak - equity);
      if (dd > maxDdEur) {
        maxDdEur = dd;
        const denom = peak > 0 ? peak : maxCostRef || 1;
        maxDdPct = dd / denom;
      }
    });

    return {
      maxDrawdownEur: round2(maxDdEur),
      maxDrawdownPct: maxDdPct,
      peakEquityEur: round2(peak),
    };
  }

  /**
   * Detects close re-entries: BUY on the same (broker, ISIN) within `windowDays` after a SELL.
   */
  function detectCloseReentries(movementsInPeriod, windowDays) {
    const trading = movementsInPeriod
      .filter((m) => m.category === "TRADING" && m.isin)
      .map((m, idx) => ({ ...m, _idx: idx }))
      .sort((a, b) => a.date.localeCompare(b.date) || a._idx - b._idx);

    const lastSellByKey = {};
    const reentries = [];

    trading.forEach((m) => {
      const broker = m.broker || "Trade Republic";
      const k = `${broker}::${m.isin}`;
      if (m.type === "SELL") {
        lastSellByKey[k] = m;
      } else if (m.type === "BUY" && lastSellByKey[k]) {
        const prevSell = lastSellByKey[k];
        const gap = daysBetweenIso(prevSell.date, m.date);
        if (gap >= 0 && gap <= windowDays) {
          const sellPx = prevSell.price || 0;
          const buyPx = m.price || 0;
          const priceDiffPct = sellPx > 0 && buyPx > 0 ? (buyPx - sellPx) / sellPx : 0;
          reentries.push({
            broker,
            isin: m.isin,
            title: m.title,
            sellDate: prevSell.date,
            buyDate: m.date,
            daysBetween: gap,
            sellPrice: sellPx,
            buyPrice: buyPx,
            priceDiffPct,
            extraFeesEur: round2(Math.abs(prevSell.commission) + Math.abs(m.commission)),
            reenteredHigher: buyPx > sellPx,
          });
        }
        // Clear so multiple buys don't duplicate the same sell trigger
        delete lastSellByKey[k];
      }
    });

    return reentries;
  }

  /**
   * Main Trade Coach & Cost Analysis computation (pure, read-only, strictly scoped to selected broker(s) & period).
   */
  function computeCoachInsights(analytics, allMovements, options = {}) {
    const smallTicketThreshold = Number(options.smallTicketThreshold) > 0 ? Number(options.smallTicketThreshold) : 500;
    const reentryWindowDays = Number(options.reentryWindowDays) >= 0 ? Number(options.reentryWindowDays) : 5;
    const scopeLabel = options.scopeLabel || "";
    const isHistoricalPeriod = Boolean(options.isHistoricalPeriod);

    const p = analytics.periodSummary;
    const closed = analytics.closedInPeriod || [];
    const moves = analytics.movementsInPeriod || [];
    const tradingMoves = moves.filter((m) => m.category === "TRADING");

    // 1. Fee & Tax Incidence (honors Official P&L where closed.commissions === 0 by using actual paid fees in period)
    const totalTradingVolume = round2(tradingMoves.reduce((s, m) => s + Math.abs(m.amount), 0));
    const totalPaidFeesAbs = round2(Math.abs(p.totalPaidCommissions));
    const closedFeesAbs = round2(Math.abs(p.allocatedCommissions));
    const effectiveFeesAbs = closedFeesAbs > 0 ? closedFeesAbs : totalPaidFeesAbs;
    const closedTurnover = round2(p.totalCostBasisClosed + p.totalProceedsClosed);

    const feeIncidenceOnVolumePct = totalTradingVolume > 0 ? totalPaidFeesAbs / totalTradingVolume : 0;
    const closedFeeIncidenceOnVolumePct = closedTurnover > 0 ? effectiveFeesAbs / closedTurnover : 0;
    const grossBeforeFees = p.grossGainTrading > 0 ? p.grossGainTrading : p.netGainTrading + effectiveFeesAbs;
    const feeShareOfGrossPct = grossBeforeFees > 0 ? effectiveFeesAbs / grossBeforeFees : 0;
    const taxIncidenceOnGrossPct = p.grossGainTrading > 0 ? Math.abs(p.tradingTaxes) / p.grossGainTrading : 0;

    const paidFeeOrders = tradingMoves.filter((m) => Math.abs(m.commission) > 0);
    const avgTicketEur =
      tradingMoves.length > 0 ? round2(totalTradingVolume / tradingMoves.length) : 0;
    const avgFeePerOrder =
      paidFeeOrders.length > 0
        ? round2(paidFeeOrders.reduce((s, m) => s + Math.abs(m.commission), 0) / paidFeeOrders.length)
        : 1.0;
    const roundTripFeeEur = round2(avgFeePerOrder * 2);

    // 2. Small Tickets Detection
    const smallTickets = paidFeeOrders
      .filter((m) => Math.abs(m.amount) <= smallTicketThreshold)
      .map((m) => {
        const notional = round2(Math.abs(m.amount));
        const fee = round2(Math.abs(m.commission));
        const oneWayPct = notional > 0 ? fee / notional : 0;
        const roundTripPct = oneWayPct * 2;
        return {
          broker: m.broker || "Trade Republic",
          date: m.date,
          type: m.type,
          title: m.title,
          isin: m.isin,
          notional,
          fee,
          oneWayPct,
          roundTripPct,
        };
      })
      .sort((a, b) => b.oneWayPct - a.oneWayPct);

    const ticketTiers = avgFeePerOrder >= 5 ? [500, 1000, 2500, 5000] : [250, 500, 1000, 2000];
    const feeBreakevenCurve = ticketTiers.map((ticket) => ({
      ticketEur: ticket,
      roundTripFeeEur,
      roundTripPct: ticket > 0 ? roundTripFeeEur / ticket : 0,
    }));

    // 3. ISINs with high fee/profit ratio (enrich with period paid fees per ISIN when Official P&L zeroes trade commissions)
    const paidFeesByIsin = {};
    const paidFeesByTitle = {};
    tradingMoves.forEach((m) => {
      const fee = Math.abs(Number(m.commission) || 0);
      if (fee <= 0) return;
      if (m.isin) paidFeesByIsin[m.isin] = round2((paidFeesByIsin[m.isin] || 0) + fee);
      if (m.title) {
        const tk = String(m.title).trim().toUpperCase();
        paidFeesByTitle[tk] = round2((paidFeesByTitle[tk] || 0) + fee);
      }
    });

    const isinFeeAnalysis = (analytics.isinSummary || [])
      .map((r) => {
        const feeVal =
          r.commissions > 0
            ? r.commissions
            : paidFeesByIsin[r.isin] || paidFeesByTitle[String(r.title || "").trim().toUpperCase()] || 0;
        const grossRef = r.commissions > 0 ? r.grossGain : round2(r.netGain + feeVal);
        const feeToGross = grossRef > 0 ? feeVal / grossRef : feeVal > 0 ? 9.99 : 0;
        const feeToNet = r.netGain > 0 ? feeVal / r.netGain : feeVal > 0 ? 9.99 : 0;
        const isHighDrag = feeVal > 0 && (feeToGross >= 0.08 || r.netGain <= 0);
        return {
          isin: r.isin,
          title: r.title,
          closedCount: r.closedCount,
          grossGain: grossRef,
          commissions: feeVal,
          netGain: r.netGain,
          feeToGrossRatio: feeToGross,
          feeToNetRatio: feeToNet,
          isHighDrag,
        };
      })
      .sort((a, b) => b.feeToGrossRatio - a.feeToGrossRatio || b.commissions - a.commissions);

    const highFeeIsins = isinFeeAnalysis.filter((x) => x.isHighDrag);

    // 4. Close Re-entries
    const closeReentries = detectCloseReentries(moves, reentryWindowDays);

    // 5. Synthetic Metrics (Win Rate, Net Expectancy, Avg Holding Time, Drawdown)
    const winRatePct = p.winRatePct;
    const wins = closed.filter((t) => t.netGain > 0.005);
    const losses = closed.filter((t) => t.netGain < -0.005);
    const avgWinEur = wins.length > 0 ? round2(wins.reduce((s, t) => s + t.netGain, 0) / wins.length) : 0;
    const avgLossEur = losses.length > 0 ? round2(losses.reduce((s, t) => s + t.netGain, 0) / losses.length) : 0;
    const avgWinPct = wins.length > 0 ? wins.reduce((s, t) => s + t.netReturnPct, 0) / wins.length : 0;
    const avgLossPct = losses.length > 0 ? losses.reduce((s, t) => s + t.netReturnPct, 0) / losses.length : 0;

    const expectancyNetEur = closed.length > 0 ? round2(p.netGainTrading / closed.length) : 0;
    const lossRatePct = closed.length > 0 ? losses.length / closed.length : 0;
    const expectancyPct = winRatePct * avgWinPct + lossRatePct * avgLossPct;

    const holdingRows = computeHoldingPeriods(allMovements, analytics.startDate, analytics.endDate, analytics.method, analytics.selectedMonths);
    const avgHoldingDays =
      holdingRows.length > 0
        ? Math.round((holdingRows.reduce((s, h) => s + h.holdingDays, 0) / holdingRows.length) * 10) / 10
        : 0;

    const dd = computeRealizedDrawdown(closed);
    const openUnrealizedPl = round2(
      (analytics.openPositions || []).reduce((s, pos) => s + pos.unrealizedPl, 0)
    );
    const openInvested = p.openTotalInvested || 0;
    const openUnrealizedPct = openInvested > 0 ? openUnrealizedPl / openInvested : 0;

    // 6. Generate 3–5 Practical, Impact-Sortable Recommendations tailored to selected broker(s) & period
    const recs = [];

    if (closed.length === 0 && tradingMoves.length === 0) {
      recs.push({
        id: "rec_empty_scope",
        category: "efficiency",
        impactScore: 50,
        impactLevel: "low",
        estimatedSavingEur: 0,
        metricBadge: scopeLabel || `${analytics.startDate} → ${analytics.endDate}`,
        titleIt: "Nessuna operazione di trading nel periodo/banca selezionati",
        titleEn: "No trading activity in the selected bank & date range",
        bodyIt: "Con i filtri attuali (banca, anno o mesi selezionati) non risultano ordini o operazioni chiuse da analizzare.",
        bodyEn: "No orders or closed trades match the currently active bank, year, or month filters.",
        actionIt: "Allarga l'intervallo di date, azzera il filtro mesi o seleziona un'altra banca per generare suggerimenti operativi.",
        actionEn: "Widen the date range, reset the month filter, or select another bank to generate actionable insights.",
      });
    } else {
      // Rec A: Small ticket / commission dilution (dynamic per broker fee structure)
      if (smallTickets.length > 0) {
        const potentialSaving = round2(Math.max(roundTripFeeEur, smallTickets.length * avgFeePerOrder * 0.5));
        const worst = smallTickets[0];
        const dragPct = (worst.roundTripPct * 100).toFixed(2);
        const targetTicketIt = avgFeePerOrder >= 5 ? "2.500–5.000 € (drag A/R ≤ 0,8%)" : "800–1.000 € (drag A/R ≤ 0,25%)";
        const targetTicketEn = avgFeePerOrder >= 5 ? "€2,500–€5,000 (≤0.8% round-trip drag)" : "€800–€1,000 (≤0.25% round-trip drag)";
        const impactScore = Math.min(96, Math.round(55 + (smallTickets.length / Math.max(1, paidFeeOrders.length)) * 35));
        recs.push({
          id: "rec_ticket_size",
          category: "costs",
          impactScore,
          impactLevel: impactScore >= 75 ? "high" : "medium",
          estimatedSavingEur: potentialSaving,
          metricBadge: `${smallTickets.length}/${paidFeeOrders.length} ordini ≤ ${smallTicketThreshold} €`,
          titleIt: `Aumenta la taglia media degli ordini per diluire la commissione media di ${avgFeePerOrder.toFixed(2)} €`,
          titleEn: `Increase average order size to dilute the €${avgFeePerOrder.toFixed(2)} average commission`,
          bodyIt: `Nel periodo selezionato hai eseguito ${smallTickets.length} ordini con controvalore ≤ ${smallTicketThreshold} € (taglia media ${avgTicketEur.toFixed(0)} €, fee media ${avgFeePerOrder.toFixed(2)} €). Su un ordine da ${worst.notional.toFixed(0)} €, l'andata e ritorno costa ${dragPct}% solo in commissioni.`,
          bodyEn: `In the selected period you placed ${smallTickets.length} orders ≤ €${smallTicketThreshold} (avg ticket €${avgTicketEur.toFixed(0)}, avg fee €${avgFeePerOrder.toFixed(2)}). On a €${worst.notional.toFixed(0)} ticket, round-trip fees alone create a ${dragPct}% hurdle.`,
          actionIt: `Valuta di accorpare ingressi ravvicinati portando il ticket minimo verso ${targetTicketIt} oppure usa Piani di Accumulo a commissioni ridotte dove disponibili.`,
          actionEn: `Consider consolidating nearby entries toward ${targetTicketEn} or using reduced-fee savings plans where available.`,
        });
      }

      // Rec A2: Risk/Reward asymmetry when win rate is decent/high yet net P&L is negative (classic stop-loss issue!)
      if (closed.length >= 3 && p.netGainTrading < -50 && losses.length > 0 && wins.length > 0 && Math.abs(avgLossEur) > avgWinEur * 1.4) {
        const payoffRatio = avgWinEur > 0 ? Math.abs(avgLossEur) / avgWinEur : 0;
        const impactScore = Math.min(95, Math.round(74 + Math.min(20, payoffRatio * 5)));
        recs.push({
          id: "rec_payoff_asymmetry",
          category: "risk",
          impactScore,
          impactLevel: "high",
          estimatedSavingEur: round2(Math.abs(p.netGainTrading) * 0.35),
          metricBadge: `Win ${(winRatePct * 100).toFixed(0)}% · Perdita media ${payoffRatio.toFixed(1)}× vincita`,
          titleIt: "Ribilancia il rapporto tra guadagno medio e perdita media (stop-loss)",
          titleEn: "Rebalance average loss vs average win payoff (stop-loss discipline)",
          bodyIt: `Nel periodo selezionato hai un win rate del ${(winRatePct * 100).toFixed(1)}% (${wins.length}/${closed.length}), ma il risultato netto è ${p.netGainTrading.toFixed(2)} € perché la perdita media (${Math.abs(avgLossEur).toFixed(2)} €) è ${payoffRatio.toFixed(1)}× superiore al guadagno medio (${avgWinEur.toFixed(2)} €).`,
          bodyEn: `In the selected period your win rate is ${(winRatePct * 100).toFixed(1)}% (${wins.length}/${closed.length}), yet net P&L is €${p.netGainTrading.toFixed(2)} because the average loss (€${Math.abs(avgLossEur).toFixed(2)}) is ${payoffRatio.toFixed(1)}× larger than the average win (€${avgWinEur.toFixed(2)}).`,
          actionIt: "Imposta uno stop-loss massimo predefinito per singola operazione (es. max 1,5× il target di profitto) per evitare che poche perdite grandi annullino molte chiusure in utile.",
          actionEn: "Define a strict max stop-loss per trade (e.g. ≤1.5× your target gain) so a few outsized losses do not erase many winning trades.",
        });
      }

      // Rec B: High fee/profit ratio ISIN
      if (highFeeIsins.length > 0) {
        const top = highFeeIsins[0];
        const pctText = top.feeToGrossRatio >= 1 ? "≥100%" : `${(top.feeToGrossRatio * 100).toFixed(1)}%`;
        const impactScore = top.netGain <= 0 ? 88 : 74;
        const targetMult = round2(Math.max(10, roundTripFeeEur * 5));
        recs.push({
          id: "rec_high_fee_isin",
          category: "efficiency",
          impactScore,
          impactLevel: impactScore >= 75 ? "high" : "medium",
          estimatedSavingEur: round2(top.commissions),
          metricBadge: `${top.title}: fee ${top.commissions.toFixed(0)} € (${pctText})`,
          titleIt: `Riduci le chiusure a margine troppo stretto su ${top.title}`,
          titleEn: `Avoid razor-thin exits on ${top.title}`,
          bodyIt: `Su ${top.title} (${top.isin}) le commissioni del periodo (${top.commissions.toFixed(2)} €) incidono per ${pctText} sul risultato lordo (${top.grossGain.toFixed(2)} €), lasciando un netto di ${top.netGain.toFixed(2)} €.`,
          bodyEn: `On ${top.title} (${top.isin}), period commissions (€${top.commissions.toFixed(2)}) represent ${pctText} of gross result (€${top.grossGain.toFixed(2)}), leaving €${top.netGain.toFixed(2)} net.`,
          actionIt: `Prima di chiudere, verifica che il margine lordo superi almeno 5× le commissioni A/R del broker (≥ ${targetMult.toFixed(0)} € lordi per questa struttura commissionale).`,
          actionEn: `Before closing a trade, ensure gross profit exceeds at least 5× round-trip commissions (≥€${targetMult.toFixed(0)} gross for this fee schedule).`,
        });
      }

      // Rec C: Close re-entries on same broker & ISIN
      if (closeReentries.length > 0) {
        const totalExtraFees = round2(closeReentries.reduce((s, r) => s + r.extraFeesEur, 0));
        const sameDayCount = closeReentries.filter((r) => r.daysBetween === 0).length;
        const impactScore = Math.min(92, 65 + closeReentries.length * 6 + sameDayCount * 4);
        recs.push({
          id: "rec_close_reentries",
          category: "discipline",
          impactScore,
          impactLevel: impactScore >= 75 ? "high" : "medium",
          estimatedSavingEur: totalExtraFees,
          metricBadge: `${closeReentries.length} re-entry ≤ ${reentryWindowDays}g`,
          titleIt: "Evita vendite e riacquisti ravvicinati sullo stesso titolo",
          titleEn: "Avoid rapid sell-and-rebuy cycles on the same ticker",
          bodyIt: `Rilevati ${closeReentries.length} re-entry entro ${reentryWindowDays} giorni dalla vendita sullo stesso ISIN (${sameDayCount} nello stesso giorno), generando ${totalExtraFees.toFixed(2)} € di commissioni extra nel periodo selezionato.`,
          bodyEn: `Detected ${closeReentries.length} re-entries within ${reentryWindowDays} days of selling the same ISIN (${sameDayCount} same-day), costing €${totalExtraFees.toFixed(2)} in extra commissions during the selected period.`,
          actionIt: "Introduci una regola di «cooling-off» di 2–5 giorni dopo una chiusura, oppure scala parzialmente la posizione invece di uscire e rientrare subito.",
          actionEn: "Apply a 2–5 day cooling-off rule after closing a position, or scale out partially instead of exiting and re-entering immediately.",
        });
      }

      // Rec D: Open unrealized drawdown / holding discipline (only relevant for current live portfolio, not past closed years!)
      if (!isHistoricalPeriod && openUnrealizedPl < -20) {
        const impactScore = Math.min(90, Math.round(60 + Math.abs(openUnrealizedPct) * 200));
        recs.push({
          id: "rec_unrealized_risk",
          category: "risk",
          impactScore,
          impactLevel: impactScore >= 75 ? "high" : "medium",
          estimatedSavingEur: 0,
          metricBadge: `P&L aperto ${(openUnrealizedPct * 100).toFixed(1)}%`,
          titleIt: "Monitora l'effetto disposizione tra chiusure in utile e posizioni aperte in perdita",
          titleEn: "Watch the disposition effect between winning exits and underwater open positions",
          bodyIt: `Il drawdown realizzato nel periodo è ${dd.maxDrawdownEur.toFixed(2)} € (win rate ${(winRatePct * 100).toFixed(1)}%), ma il portafoglio aperto mostra un P&L non realizzato di ${openUnrealizedPl.toFixed(2)} € (${(openUnrealizedPct * 100).toFixed(1)}%). Tenere aperti i titoli in rosso mentre si chiudono subito quelli in verde può sbilanciare il rischio.`,
          bodyEn: `Realized drawdown in the period is €${dd.maxDrawdownEur.toFixed(2)} (${(winRatePct * 100).toFixed(1)}% win rate), while open holdings carry €${openUnrealizedPl.toFixed(2)} (${(openUnrealizedPct * 100).toFixed(1)}%) unrealized P&L. Holding losers while taking quick gains can skew risk.`,
          actionIt: "Definisci un limite massimo di esposizione per singolo titolo (es. max 20–25% del portafoglio investito) prima di mediare al ribasso su posizioni già in perdita.",
          actionEn: "Set a max allocation cap per single stock (e.g. 20–25% of invested capital) before averaging down on losing positions.",
        });
      }

      // Rec E: Tax drag & short holding period vs compounding (only when real trading taxes were withheld!)
      if (avgHoldingDays <= 10 && closed.length >= 2 && Math.abs(p.tradingTaxes) > 1) {
        const impactScore = 62;
        recs.push({
          id: "rec_tax_compounding",
          category: "tax",
          impactScore,
          impactLevel: "medium",
          estimatedSavingEur: round2(Math.abs(p.tradingTaxes) * 0.25),
          metricBadge: `Holding medio ${avgHoldingDays.toFixed(1)}g · Tasse ${(taxIncidenceOnGrossPct * 100).toFixed(1)}%`,
          titleIt: "Considera l'impatto fiscale del 26% sulle rotazioni molto brevi",
          titleEn: "Account for 26% tax drag on very short holding periods",
          bodyIt: `Con un holding time medio di ${avgHoldingDays.toFixed(1)} giorni, le imposte trattenute (${Math.abs(p.tradingTaxes).toFixed(2)} €) incidono per il ${(taxIncidenceOnGrossPct * 100).toFixed(1)}% sul guadagno lordo, riducendo il capitale che può comporre nel tempo.`,
          bodyEn: `With an average holding period of ${avgHoldingDays.toFixed(1)} days, withheld taxes (€${Math.abs(p.tradingTaxes).toFixed(2)}) took ${(taxIncidenceOnGrossPct * 100).toFixed(1)}% of gross gains, reducing compounding capital.`,
          actionIt: "Confronta periodicamente il rendimento netto del trading breve con una quota core ad accumulo (dove la tassazione è differita alla vendita finale).",
          actionEn: "Periodically benchmark short-term net trading returns against a buy-and-hold accumulating core, where tax is deferred until final sale.",
        });
      }

      // Fallback recommendation if dataset is very small so we always give 3+ practical items
      if (recs.length < 3) {
        recs.push({
          id: "rec_expectancy_tracking",
          category: "efficiency",
          impactScore: 48,
          impactLevel: "low",
          estimatedSavingEur: 0,
          metricBadge: `Expectancy ${expectancyNetEur.toFixed(2)} €`,
          titleIt: "Mantieni un diario sintetico per ogni chiusura e controlla l'expectancy netta",
          titleEn: "Track net expectancy per trade as your sample grows",
          bodyIt: `La tua expectancy netta nel periodo selezionato è ${expectancyNetEur.toFixed(2)} € per operazione chiusa su ${closed.length} operazioni.`,
          bodyEn: `Your net expectancy in the selected period is €${expectancyNetEur.toFixed(2)} per closed trade across ${closed.length} closed trades.`,
          actionIt: "Rivedi mensilmente win rate, payoff medio e incidenza costi dopo ogni importazione.",
          actionEn: "Review win rate, average payoff, and cost drag monthly after each import.",
        });
      }
    }

    // Cap to top 5 sorted by impactScore desc
    recs.sort((a, b) => b.impactScore - a.impactScore);
    const topRecommendations = recs.slice(0, 5);

    return {
      settings: {
        smallTicketThreshold,
        reentryWindowDays,
        avgFeePerOrder,
        roundTripFeeEur,
      },
      costs: {
        totalTradingVolume,
        totalPaidFeesAbs,
        closedFeesAbs: effectiveFeesAbs,
        feeIncidenceOnVolumePct,
        closedFeeIncidenceOnVolumePct,
        feeShareOfGrossPct,
        taxIncidenceOnGrossPct,
        avgTicketEur,
        avgFeePerOrder,
        paidFeeOrdersCount: paidFeeOrders.length,
        feeBreakevenCurve,
      },
      diagnostics: {
        smallTickets,
        isinFeeAnalysis,
        highFeeIsins,
        closeReentries,
      },
      metrics: {
        closedCount: closed.length,
        winRatePct,
        expectancyNetEur,
        expectancyPct,
        avgWinEur,
        avgLossEur,
        avgHoldingDays,
        maxDrawdownEur: dd.maxDrawdownEur,
        maxDrawdownPct: dd.maxDrawdownPct,
        openUnrealizedPl,
        openUnrealizedPct,
      },
      recommendations: topRecommendations,
    };
  }

  TRApp.tradeCoach = {
    computeCoachInsights,
    computeHoldingPeriods,
    computeRealizedDrawdown,
    detectCloseReentries,
  };
})(window);
