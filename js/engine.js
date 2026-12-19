/* Trade Republic Analytics — Financial Calculation Engine (PMC & FIFO) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  /* Sector Classification & Sector Color Families */
  const SECTOR_CATALOG = {
    etf: {
      it: "ETF & Fondi",
      en: "ETFs & Funds",
      color: "#7c3aed",
      shades: ["#7c3aed", "#9333ea", "#6d28d9", "#a855f7", "#c084fc"],
    },
    automotive: {
      it: "Automotive & Mobilità",
      en: "Automotive & Mobility",
      color: "#d97706",
      shades: ["#d97706", "#f59e0b", "#b45309", "#fbbf24", "#ea580c"],
    },
    tech: {
      it: "Tecnologia & Semiconduttori",
      en: "Tech & Semiconductors",
      color: "#2563eb",
      shades: ["#2563eb", "#3b82f6", "#1d4ed8", "#60a5fa", "#4f46e5"],
    },
    finance: {
      it: "Finanza & Fintech",
      en: "Finance & Fintech",
      color: "#059669",
      shades: ["#059669", "#10b981", "#047857", "#34d399", "#14b8a6"],
    },
    energy: {
      it: "Energia & Clean Tech",
      en: "Energy & Clean Tech",
      color: "#0284c7",
      shades: ["#0284c7", "#06b6d4", "#0891b2", "#38bdf8", "#0ea5e9"],
    },
    industrials: {
      it: "Industria & Aerospazio",
      en: "Industrials & Aerospace",
      color: "#475569",
      shades: ["#475569", "#64748b", "#334155", "#94a3b8", "#3f6212"],
    },
    healthcare: {
      it: "Sanità & Biotech",
      en: "Healthcare & Biotech",
      color: "#e11d48",
      shades: ["#e11d48", "#f43f5e", "#be123c", "#fb7185", "#ec4899"],
    },
    consumer: {
      it: "Consumi & Media",
      en: "Consumer & Media",
      color: "#c2410c",
      shades: ["#c2410c", "#f97316", "#9a3412", "#fb923c", "#d946ef"],
    },
    other: {
      it: "Altro",
      en: "Other",
      color: "#6b7280",
      shades: ["#6b7280", "#9ca3af", "#4b5563", "#84cc16", "#a16207"],
    },
  };

  const KNOWN_ISIN_SECTORS = {
    NL00150001Q9: "automotive", // Stellantis
    US62914V1061: "automotive", // NIO
    US88160R1014: "automotive", // Tesla
    NL0011585146: "automotive", // Ferrari
    NL0010545661: "automotive", // CNH Industrial
    US67066G1040: "tech", // NVIDIA
    NL0000226223: "tech", // STMicroelectronics
    US45569U1016: "tech", // indie Semiconductor
    US18452B2097: "tech", // CleanSpark
    US60741F1049: "tech", // Mobileye
    US0378331005: "tech", // Apple
    US5949181045: "tech", // Microsoft
    US02079K3059: "tech", // Alphabet
    US30303M1027: "tech", // Meta
    US0079031078: "tech", // AMD
    NL0010273215: "tech", // ASML
    US83406F1021: "finance", // SoFi Tech
    US70450Y1038: "finance", // PayPal
    US8522341036: "finance", // Block
    US19260Q1076: "finance", // Coinbase
    IT0005239360: "finance", // UniCredit
    IT0000072618: "finance", // Intesa Sanpaolo
    IT0005366767: "finance", // Nexi
    IT0000072170: "finance", // FinecoBank
    IE00BNC17X36: "energy", // Fusion Fuel Green
    IE00045C7B38: "energy", // Fusion Fuel post-split
    IT0003132476: "energy", // Eni
    IT0003128367: "energy", // Enel
    IT0000433307: "energy", // Saras
    IT0005340051: "industrials", // Sciuker Frames
    IT0003856405: "industrials", // Leonardo
    US84615Q1031: "industrials", // SpaceX
    US92766K4031: "industrials", // Virgin Galactic
    IT0003828271: "healthcare", // Recordati
    IT0004056880: "healthcare", // Amplifon
    NL0015435975: "consumer", // Campari
    US9344231041: "consumer", // Warner Bros
    US0231351067: "consumer", // Amazon
  };

  function classifySector(isin, title, assetClass) {
    if (String(assetClass || "").toUpperCase() === "FUND") return "etf";
    const isinUp = String(isin || "").trim().toUpperCase();
    if (isinUp && KNOWN_ISIN_SECTORS[isinUp]) return KNOWN_ISIN_SECTORS[isinUp];
    const s = String(title || "").toUpperCase();
    if (/\b(ETF|UCITS|VANGUARD|ISHARES|AMUNDI|XTRACKERS|MSCI|FTSE|S&P\s*500)\b/.test(s)) return "etf";
    if (/\b(STELLANTIS|TESLA|NIO|FERRARI|VOLKSWAGEN|BMW|MERCEDES|RENAULT|FORD|RIVIAN|LUCID|PORSCHE|PIRELLI|CNH|IVECO|AUTO|MOTORS?)\b/.test(s)) return "automotive";
    if (/\b(NVIDIA|STMICRO|SEMICOND|SMICNDCT|INDIE|CLEANSPARK|APPLE|MICROSOFT|ALPHABET|GOOGLE|META|AMD|INTEL|TSMC|ASML|BROADCOM|QUALCOMM|MOBILEYE|PALANTIR|MARA|RIOT|ORACLE|SAP|INFINEON|TECH|SOFTWARE|CLOUD|CYBER|MICRO)\b/.test(s)) return "tech";
    if (/\b(SOFI|PAYPAL|BLOCK|COINBASE|UNICREDIT|INTESA|NEXI|FINECO|BANCA|BANK|MEDIOBANCA|GENERALI|POSTE|JPMORGAN|GOLDMAN|VISA|MASTERCARD|ALLIANZ|BNP|FINANC|ASSICUR|BPM|BPER|MPS)\b/.test(s)) return "finance";
    if (/\b(FUSION FUEL|ENI|ENEL|SNAM|TERNA|SAIPEM|SARAS|A2A|ERG|PLUG|SOLAR|ENPHASE|EXXON|CHEVRON|SHELL|TOTAL|NEXTERA|ENERGY|ENERGIA|OIL|GAS|HYDROGEN|GREEN)\b/.test(s)) return "energy";
    if (/\b(SCIUKER|LEONARDO|SPACEX|VIRGIN GALACTIC|BOEING|AIRBUS|PRYSMIAN|WEBUILD|BUZZI|SIEMENS|CATERPILLAR|HONEYWELL|LOCKHEED|RHEINMETALL|AERO|DEFENSE|FRAMES|INDUSTR)\b/.test(s)) return "industrials";
    if (/\b(RECORDATI|AMPLIFON|DIASORIN|BIOVIE|CALIDI|NEXALIN|REVIVA|PFIZER|MODERNA|LILLY|NOVO|ASTRAZENECA|ROCHE|NOVARTIS|MERCK|PHARM|BIO|HEALTH|MED)\b/.test(s)) return "healthcare";
    if (/\b(CAMPARI|WARNER|NETFLIX|DISNEY|SPOTIFY|LVMH|MONCLER|CUCINELLI|COCA|PEPSI|NIKE|STARBUCKS|MCDONALD|WALMART|COSTCO|AMAZON|RETAIL|MEDIA|FOOD|BEVERAGE)\b/.test(s)) return "consumer";
    return "other";
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function dateAddDays(iso, days) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }

  function isDateAllowed(iso, startDate, endDate, monthSet) {
    if (!iso || iso < startDate || iso > endDate) return false;
    if (monthSet && monthSet.size > 0) {
      return monthSet.has(iso.slice(5, 7));
    }
    return true;
  }

  function getMonthsBetween(startIso, endIso, monthSet) {
    if (!startIso || !endIso || startIso > endIso) return [];
    const [sy, sm] = startIso.split("-").map(Number);
    const [ey, em] = endIso.split("-").map(Number);
    const months = [];
    let y = sy;
    let m = sm;
    while (y < ey || (y === ey && m <= em)) {
      const mm = String(m).padStart(2, "0");
      if (!monthSet || monthSet.size === 0 || monthSet.has(mm)) {
        months.push(`${y}-${mm}`);
      }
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
    const officialPnl = options.officialPnl || null;
    const officialTax = options.officialTax || null;
    const accountBalances = options.accountBalances || {};
    const selectedMonths = Array.isArray(options.selectedMonths)
      ? options.selectedMonths.map((m) => String(m).padStart(2, "0")).filter((m) => /^(0[1-9]|1[0-2])$/.test(m))
      : [];
    const monthSet = selectedMonths.length > 0 && selectedMonths.length < 12 ? new Set(selectedMonths) : null;

    // Always process inventory chronologically up to endDate so cost basis is accurate;
    // on the same date enforce BUY -> CONVERSION_OUT -> CONVERSION_IN -> SELL ONLY when a CORPORATE_ACTION is involved
    // (preserving true chronological intraday order for normal TRADING BUY/SELL pairs like same-day re-entries!)
    const sameDayPriority = (m) => {
      if (m.type === "BUY") return 1;
      if (m.type === "CONVERSION_OUT") return 2;
      if (m.type === "CONVERSION_IN") return 3;
      if (m.type === "SELL") return 4;
      return 5;
    };
    const movementsUpToEnd = allMovements
      .map((m, idx) => ({ ...m, _idx: idx }))
      .filter((m) => m.date <= endDate)
      .sort((a, b) => {
        const cmp = a.date.localeCompare(b.date);
        if (cmp !== 0) return cmp;
        if (a.category === "CORPORATE_ACTION" || b.category === "CORPORATE_ACTION") {
          const pa = sameDayPriority(a);
          const pb = sameDayPriority(b);
          if (pa !== pb) return pa - pb;
        }
        return a._idx - b._idx;
      });

    const inventory = {}; // broker::isin -> { broker, title, isin, assetClass, shares, netShares, costPool, feePool, lots: [...] }
    const pendingConversions = {}; // broker::ROOT_TITLE -> { costPool, feePool, date, assetClass }
    const allClosedTrades = [];
    const allUnmatchedSells = [];

    const conversionRootKey = (broker, title) => {
      const cleaned = String(title || "")
        .replace(/^\*+\s*/, "")
        .replace(/\b(FITT|FRAZ)\b/gi, "")
        .trim()
        .toUpperCase();
      const tokens = cleaned.split(/\s+/).filter(Boolean);
      const root = tokens.slice(0, 2).join(" ");
      return `${broker}::${root}`;
    };

    // Build per-(broker, title, date) short-cover BUY share budget from Official P&L (side === "B")
    // so short-covering BUY movements never inflate long open positions!
    const officialShortCovers = {};
    if (officialPnl && Array.isArray(officialPnl.trades)) {
      officialPnl.trades.forEach((tr) => {
        if (!tr || String(tr.side || "").toUpperCase() !== "B" || !tr.date || !(tr.shares > 0)) return;
        const b = tr.broker || "Fineco";
        const tNorm = String(tr.title || "").trim().toUpperCase();
        const k = `${b}||${tNorm}||${tr.date}`;
        officialShortCovers[k] = (officialShortCovers[k] || 0) + Math.abs(Number(tr.shares) || 0);
      });
    }

    movementsUpToEnd.forEach((m) => {
      // Handle reverse splits / ISIN conversions ("Conversione" rows from Fineco Dossier Titoli)
      if (m.category === "CORPORATE_ACTION" && (m.type === "CONVERSION_OUT" || m.type === "CONVERSION_IN")) {
        const broker = m.broker || "Fineco";
        const absShares = Math.abs(Number(m.shares) || 0);
        if (absShares <= 1e-7) return;
        const isFractionalStub = /\b(FITT|FRAZ)\b/i.test(String(m.title || "")) || absShares < 1;

        const key = `${broker}::${m.isin || m.title}`;
        const rootKey = conversionRootKey(broker, m.title);

        if (m.type === "CONVERSION_OUT") {
          const pos = inventory[key];
          if (!pos || pos.shares <= 1e-6) return;
          const ratio = absShares >= pos.shares * 0.999 ? 1 : Math.min(1, absShares / pos.shares);
          const transferCost = pos.costPool * ratio;
          const transferFee = pos.feePool * ratio;
          const transferDate = pos.lastBuyDate || m.date;

          if (ratio >= 0.999) {
            pos.shares = 0;
            pos.netShares = 0;
            pos.costPool = 0;
            pos.feePool = 0;
            pos.lots = [];
          } else {
            pos.shares = Math.max(0, pos.shares - absShares);
            pos.netShares = Math.max(0, pos.netShares - absShares);
            pos.costPool = Math.max(0, pos.costPool - transferCost);
            pos.feePool = Math.max(0, pos.feePool - transferFee);
            let rem = absShares;
            while (rem > 1e-9 && pos.lots.length > 0) {
              const lot = pos.lots[0];
              const take = Math.min(rem, lot.shares);
              const lr = lot.shares > 0 ? take / lot.shares : 0;
              lot.shares -= take;
              lot.cost -= lot.cost * lr;
              lot.fee -= lot.fee * lr;
              rem -= take;
              if (lot.shares <= 1e-7) pos.lots.shift();
            }
          }

          if (!pendingConversions[rootKey]) {
            pendingConversions[rootKey] = {
              costPool: 0,
              feePool: 0,
              date: transferDate,
              assetClass: pos.assetClass || m.assetClass || "STOCK",
            };
          }
          pendingConversions[rootKey].costPool += transferCost;
          pendingConversions[rootKey].feePool += transferFee;
        } else if (m.type === "CONVERSION_IN") {
          const pending = pendingConversions[rootKey];
          if (pending) {
            delete pendingConversions[rootKey];
          }
          const rawTitle = String(m.title || "").trim();
          const cleanTitle = rawTitle.replace(/^\*+\s*/, "").trim() || m.isin || "";
          if (!inventory[key]) {
            inventory[key] = {
              broker,
              isin: m.isin || "",
              title: cleanTitle,
              assetClass: (pending && pending.assetClass) || m.assetClass || "STOCK",
              shares: 0,
              netShares: 0,
              totalBought: 0,
              totalSold: 0,
              lastBuyDate: "",
              lastSellDate: "",
              costPool: 0,
              feePool: 0,
              lots: [],
              lastPrice: m.price || 0,
            };
          }
          const pos = inventory[key];
          if (cleanTitle && (!isFractionalStub || !pos.title || /\b(FITT|FRAZ)\b/i.test(pos.title))) {
            pos.title = cleanTitle;
          }
          if (m.price > 0 && !isFractionalStub) pos.lastPrice = m.price;
          const transferCost = pending ? pending.costPool : 0;
          const transferFee = pending ? pending.feePool : 0;
          const transferDate = (pending && pending.date) || m.date;

          pos.shares += absShares;
          pos.netShares += absShares;
          pos.totalBought += absShares;
          pos.lastBuyDate = m.date;
          pos.costPool += transferCost;
          pos.feePool += transferFee;
          pos.lots.push({
            date: transferDate,
            shares: absShares,
            cost: transferCost,
            fee: transferFee,
            unitCost: absShares > 0 ? transferCost / absShares : 0,
            unitFee: absShares > 0 ? transferFee / absShares : 0,
          });
        }
        return;
      }

      if (m.category !== "TRADING") return;
      const broker = m.broker || "Trade Republic";
      const key = `${broker}::${m.isin || m.title}`;
      if (!inventory[key]) {
        inventory[key] = {
          broker,
          isin: m.isin || "",
          title: m.title,
          assetClass: m.assetClass || "STOCK",
          shares: 0,
          netShares: 0,
          totalBought: 0,
          totalSold: 0,
          lastBuyDate: "",
          lastSellDate: "",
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
        pos.netShares += absShares;
        pos.totalBought += absShares;
        pos.lastBuyDate = m.date;

        // If Official P&L explicitly flags this BUY as a short-cover (side === "B"),
        // do not add the covered shares to the long open inventory pool!
        const coverKey = `${broker}||${String(m.title || "").trim().toUpperCase()}||${m.date}`;
        const coverAvail = officialShortCovers[coverKey] || 0;
        let longBuyShares = absShares;
        if (coverAvail > 1e-7) {
          const usedForCover = Math.min(absShares, coverAvail);
          officialShortCovers[coverKey] = Math.max(0, coverAvail - usedForCover);
          longBuyShares = Math.max(0, absShares - usedForCover);
        }

        if (longBuyShares > 1e-7) {
          const longFrac = absShares > 1e-9 ? longBuyShares / absShares : 1;
          const longAmt = absAmount * longFrac;
          const longFee = absFee * longFrac;
          pos.shares += longBuyShares;
          pos.costPool += longAmt;
          pos.feePool += longFee;
          pos.lots.push({
            date: m.date,
            shares: longBuyShares,
            cost: longAmt,
            fee: longFee,
            unitCost: longBuyShares > 0 ? longAmt / longBuyShares : 0,
            unitFee: longBuyShares > 0 ? longFee / longBuyShares : 0,
          });
        }
      } else if (m.type === "SELL") {
        pos.netShares -= absShares;
        pos.totalSold += absShares;
        pos.lastSellDate = m.date;
        // Guard against unmatched sells (positions bought before the imported history window)
        // so missing cost basis never fabricates a 100% phantom gain!
        const matchedShares = Math.min(absShares, pos.shares);
        const unmatchedShares = Math.max(0, absShares - matchedShares);

        if (matchedShares <= 1e-7) {
          allUnmatchedSells.push({
            date: m.date,
            broker,
            title: m.title,
            isin: m.isin,
            assetClass: m.assetClass || pos.assetClass || "STOCK",
            shares: absShares,
            proceeds: round2(absAmount),
            commissions: round2(absFee),
            tax: round2(m.tax),
            sellPrice: m.price,
            partial: false,
          });
          return;
        }

        const matchFrac = absShares > 1e-9 ? matchedShares / absShares : 1;
        if (unmatchedShares > 1e-5) {
          const unmFrac = 1 - matchFrac;
          allUnmatchedSells.push({
            date: m.date,
            broker,
            title: m.title,
            isin: m.isin,
            assetClass: m.assetClass || pos.assetClass || "STOCK",
            shares: unmatchedShares,
            proceeds: round2(absAmount * unmFrac),
            commissions: round2(absFee * unmFrac),
            tax: round2(m.tax * unmFrac),
            sellPrice: m.price,
            partial: true,
          });
        }

        let costBasis = 0;
        let allocatedBuyFee = 0;

        if (method === "FIFO") {
          let remaining = matchedShares;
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
          pos.shares = Math.max(0, pos.shares - matchedShares);
          pos.costPool = pos.lots.reduce((s, l) => s + l.cost, 0);
          pos.feePool = pos.lots.reduce((s, l) => s + l.fee, 0);
        } else {
          // PMC — Weighted Average Cost (Italian regime amministrato)
          const ratio = pos.shares > 1e-9 ? Math.min(1, matchedShares / pos.shares) : 0;
          costBasis = pos.costPool * ratio;
          allocatedBuyFee = pos.feePool * ratio;
          pos.shares = Math.max(0, pos.shares - matchedShares);
          pos.costPool = Math.max(0, pos.costPool - costBasis);
          pos.feePool = Math.max(0, pos.feePool - allocatedBuyFee);
          if (pos.shares < 1e-6) {
            pos.shares = 0;
            pos.costPool = 0;
            pos.feePool = 0;
          }
        }

        const proceeds = absAmount * matchFrac;
        const sellFee = absFee * matchFrac;
        const costBasisR = round2(costBasis);
        const commissionsR = round2(allocatedBuyFee + sellFee);
        const taxR = round2(m.tax * matchFrac); // negative when tax paid
        const grossGainR = round2(proceeds - costBasisR);
        const netGainR = round2(grossGainR - commissionsR + taxR);
        const netReturnPct = costBasisR > 0 ? netGainR / costBasisR : 0;

        allClosedTrades.push({
          date: m.date,
          broker,
          title: m.title,
          isin: m.isin,
          assetClass: m.assetClass || pos.assetClass || "STOCK",
          shares: matchedShares,
          costBasis: costBasisR,
          proceeds: round2(proceeds),
          commissions: commissionsR,
          tax: taxR,
          grossGain: grossGainR,
          netGain: netGainR,
          netReturnPct,
          sellPrice: m.price,
          avgBuyPrice: matchedShares > 0 ? costBasisR / matchedShares : 0,
        });
      }
    });

    // Filter to active date window [startDate, endDate] and optional multi-month subset
    const movementsInPeriod = movementsUpToEnd.filter((m) => isDateAllowed(m.date, startDate, endDate, monthSet));
    let closedInPeriod = allClosedTrades.filter((t) => isDateAllowed(t.date, startDate, endDate, monthSet));
    let unmatchedSellsInPeriod = allUnmatchedSells.filter((t) => isDateAllowed(t.date, startDate, endDate, monthSet));

    // If Official P&L reports (e.g. Fineco Profit & Loss Excel) are imported for specific (broker, period) ranges,
    // use those authoritative P&L trades instead of movement-reconstructed closed trades / unmatched sells!
    const officialPeriods =
      officialPnl && Array.isArray(officialPnl.periods) ? officialPnl.periods : [];
    const officialTradesRaw =
      officialPnl && Array.isArray(officialPnl.trades) ? officialPnl.trades : [];
    const hasOfficialPnlInPeriod = officialPeriods.some((p) => p.from <= endDate && p.to >= startDate);

    if (officialPeriods.length > 0 && officialTradesRaw.length > 0) {
      const isCovered = (broker, date) =>
        officialPeriods.some((p) => p.broker === broker && date >= p.from && date <= p.to);

      // Build title -> ISIN map from movements to enrich Official P&L trades that only list ticker symbol
      const titleToIsin = {};
      allMovements.forEach((m) => {
        if (m && m.title && m.isin) {
          titleToIsin[String(m.title).trim().toUpperCase()] = m.isin;
        }
      });

      const nonCoveredClosed = closedInPeriod.filter((t) => !isCovered(t.broker || "Trade Republic", t.date));
      unmatchedSellsInPeriod = unmatchedSellsInPeriod.filter((t) => !isCovered(t.broker || "Trade Republic", t.date));

      const officialInPeriod = officialTradesRaw
        .filter((t) => isDateAllowed(t.date, startDate, endDate, monthSet))
        .map((t) => {
          const enrichedIsin =
            (t.isin && /^[A-Z]{2}[A-Z0-9]{10}$/.test(t.isin) ? t.isin : "") ||
            titleToIsin[String(t.title || "").trim().toUpperCase()] ||
            t.symbol ||
            "—";
          return {
            ...t,
            isin: enrichedIsin,
          };
        });

      closedInPeriod = [...nonCoveredClosed, ...officialInPeriod].sort((a, b) => a.date.localeCompare(b.date));
    }

    // Detect reverse-split ISIN replacements that were subsequently liquidated under the new ISIN:
    // If an ISIN had 0 buys and a non-fractional SELL (>= 1 share, not "**... FITT/FRAZ") whose title
    // matches an earlier-bought open position under a DIFFERENT ISIN on the same broker, the old ISIN was converted & sold.
    const reverseSplitClosedKeys = new Set();
    const invEntries = Object.entries(inventory);
    const unmatchedByBrokerTitle = {};
    allUnmatchedSells.forEach((u) => {
      const rawT = String(u.title || "").trim();
      if (!rawT || rawT.startsWith("**") || (u.shares || 0) < 1) return;
      const uKey = `${u.broker || "Trade Republic"}::${u.isin || rawT}`;
      const uPos = inventory[uKey];
      // Only treat as reverse-split liquidation if the new ISIN itself had 0 buys
      if (uPos && uPos.totalBought > 1e-5) return;
      const bt = `${u.broker || "Trade Republic"}||${rawT.toUpperCase()}`;
      if (!unmatchedByBrokerTitle[bt]) unmatchedByBrokerTitle[bt] = [];
      unmatchedByBrokerTitle[bt].push(u);
    });
    invEntries.forEach(([k, p]) => {
      if (p.shares <= 1e-5) return;
      const bt = `${p.broker || "Trade Republic"}||${String(p.title || "").trim().toUpperCase()}`;
      const candidates = unmatchedByBrokerTitle[bt];
      if (!candidates) return;
      const liquidatedUnderNewIsin = candidates.some(
        (u) => u.isin && p.isin && u.isin !== p.isin && (!p.lastBuyDate || u.date >= p.lastBuyDate)
      );
      if (liquidatedUnderNewIsin) {
        reverseSplitClosedKeys.add(k);
      }
    });

    // Open Positions as of endDate (excluding flat/short-closed positions and liquidated reverse-split old ISINs)
    const openPositions = invEntries
      .filter(([k, p]) => {
        if (p.shares <= 1e-5 || p.costPool <= 0.01) return false;
        if (reverseSplitClosedKeys.has(k)) return false;
        // If total shares sold >= total shares bought across the full timeline, the position is closed/flat
        // (eliminates ghost positions caused by short sales or settled futures/CFDs without explicit short tags)
        if (p.netShares <= 1e-5) return false;
        return true;
      })
      .map(([, p]) => {
        const pmc = p.shares > 0 ? p.costPool / p.shares : 0;
        // If short covers without Official P&L inflated p.shares above netShares (while no post-sell re-accumulation occurred),
        // align open shares to netShares when all sells occurred on/after buys so open invested capital stays realistic.
        const effectiveShares =
          p.shares > p.netShares + 1e-5 && p.totalSold > 1e-5 && p.netShares > 1e-5 ? p.netShares : p.shares;
        const shareRatio = p.shares > 1e-9 ? effectiveShares / p.shares : 1;
        const effectiveCostPool = p.costPool * shareRatio;
        const effectiveFeePool = p.feePool * shareRatio;
        const hasCustom = customPrices[p.isin] !== undefined && Number(customPrices[p.isin]) > 0;
        const hasLive = livePrices[p.isin] !== undefined && Number(livePrices[p.isin]) > 0;
        const currentPrice = hasCustom
          ? Number(customPrices[p.isin])
          : hasLive
          ? Number(livePrices[p.isin])
          : p.lastPrice || pmc;
        const priceSource = hasCustom ? "manual" : hasLive ? "live" : "csv";
        const marketValue = round2(effectiveShares * currentPrice);
        const invested = round2(effectiveCostPool);
        const unrealizedPl = round2(marketValue - invested);
        const unrealizedPct = invested > 0 ? unrealizedPl / invested : 0;
        const sectorKey = classifySector(p.isin, p.title, p.assetClass);
        const sectorMeta = SECTOR_CATALOG[sectorKey] || SECTOR_CATALOG.other;
        return {
          broker: p.broker || "Trade Republic",
          isin: p.isin,
          title: p.title,
          assetClass: p.assetClass,
          sectorKey,
          sectorNameIt: sectorMeta.it,
          sectorNameEn: sectorMeta.en,
          sectorColor: sectorMeta.color,
          shares: effectiveShares,
          pmc,
          invested,
          paidFees: round2(effectiveFeePool),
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
    // For brokers covered by Official P&L (where t.commissions === 0 because Fineco embeds fees in P&L),
    // surface the real EUR commissions paid in movementsInPeriod, and incorporate official Zainetto Fiscale taxes
    // so KPIs, Waterfall, Monthly Bars, and Period Summary show exact fees & taxes while preserving authoritative netGain!
    const isPnlCovered = (broker, date) =>
      officialPeriods.some((p) => p.broker === broker && date >= p.from && date <= p.to);

    const officialTaxEntriesAll =
      officialTax && Array.isArray(officialTax.entries) ? officialTax.entries : [];
    const officialTaxEntriesUpToEnd = officialTaxEntriesAll.filter((e) => e && e.date && e.date <= endDate);
    const officialTaxEntriesInPeriod = officialTaxEntriesUpToEnd.filter((e) =>
      isDateAllowed(e.date, startDate, endDate, monthSet)
    );
    const hasOfficialTaxInPeriod = officialTaxEntriesInPeriod.length > 0;
    const officialTaxTotalNeg = round2(
      -officialTaxEntriesInPeriod.reduce((s, e) => s + Math.abs(Number(e.impostaEur) || 0), 0)
    );
    const officialTaxRecoveredTotal = round2(
      officialTaxEntriesInPeriod.reduce((s, e) => s + Math.abs(Number(e.minusRecuperateEur) || 0), 0)
    );
    const officialTaxLatestResidue =
      officialTaxEntriesUpToEnd.length > 0
        ? round2(Number(officialTaxEntriesUpToEnd[officialTaxEntriesUpToEnd.length - 1].minusDaRecuperareEur) || 0)
        : 0;

    const officialCoveredCommissionsNeg =
      officialPeriods.length > 0
        ? round2(
            movementsInPeriod
              .filter((m) => m.category === "TRADING" && isPnlCovered(m.broker || "Trade Republic", m.date))
              .reduce((s, m) => s + (Number(m.commission) || 0), 0)
          )
        : 0;

    const baseGrossGainTrading = round2(closedInPeriod.reduce((s, t) => s + t.grossGain, 0));
    const baseAllocatedCommissions = round2(-closedInPeriod.reduce((s, t) => s + t.commissions, 0)); // negative
    const baseTradingTaxes = round2(closedInPeriod.reduce((s, t) => s + t.tax, 0)); // negative
    const netGainBeforeOfficialTax = round2(closedInPeriod.reduce((s, t) => s + t.netGain, 0));

    // Option A (fiscally exact): Fineco Official P&L already nets commissions but is BEFORE Zainetto 26% capital gain tax.
    // Therefore: Gross = P&L + |commissions|, Taxes = -|Zainetto tax|, True Net = P&L - |Zainetto tax|.
    const allocatedCommissions = round2(baseAllocatedCommissions + officialCoveredCommissionsNeg);
    const tradingTaxes = round2(baseTradingTaxes + officialTaxTotalNeg);
    const grossGainTrading = round2(baseGrossGainTrading + Math.abs(officialCoveredCommissionsNeg));
    const netGainTrading = round2(netGainBeforeOfficialTax + officialTaxTotalNeg);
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

    const dividendsGross = round2(
      movementsInPeriod.filter((m) => m.type === "DIVIDEND").reduce((s, m) => s + (Number(m.amount) || 0), 0)
    );
    const dividendsTax = round2(
      movementsInPeriod
        .filter((m) => m.type === "DIVIDEND" || m.type === "DIVIDEND_TAX")
        .reduce((s, m) => s + (Number(m.tax) || 0), 0)
    );
    const dividendsNet = round2(dividendsGross + dividendsTax);

    const tobinTax = round2(
      movementsInPeriod
        .filter((m) => m.type === "TOBIN_TAX")
        .reduce((s, m) => s + (Number(m.tax) || Number(m.amount) || 0), 0)
    );
    const stampDutyDossier = round2(
      movementsInPeriod
        .filter((m) => m.type === "STAMP_DUTY_DOSSIER")
        .reduce((s, m) => s + (Number(m.tax) || Number(m.amount) || 0), 0)
    );
    const stampDutyCash = round2(
      movementsInPeriod
        .filter((m) => m.type === "STAMP_DUTY_CASH")
        .reduce((s, m) => s + (Number(m.tax) || Number(m.amount) || 0), 0)
    );
    const accountFeesNet = round2(
      movementsInPeriod.filter((m) => m.type === "ACCOUNT_FEE").reduce((s, m) => s + (Number(m.amount) || 0), 0)
    );
    const otherTaxesTotal = round2(tobinTax + stampDutyDossier + stampDutyCash);

    // Cash Balance: use official "Saldo Finale" from bank account statement (e.g. Fineco Movimenti Conto)
    // for any broker that provided it, so partial-window bank exports don't distort cash balance;
    // sum ledger cashImpact for brokers without an explicit statement balance (e.g. Trade Republic).
    const brokersInScope = Array.from(
      new Set(movementsUpToEnd.map((m) => (m && m.broker) || "Trade Republic"))
    );
    let estimatedCashBalance = 0;
    let officialBalanceBrokers = 0;
    let officialCashAsOf = "";
    brokersInScope.forEach((b) => {
      const balInfo = accountBalances && accountBalances[b];
      if (balInfo && typeof balInfo.balance === "number" && Number.isFinite(balInfo.balance)) {
        estimatedCashBalance += balInfo.balance;
        officialBalanceBrokers++;
        if (balInfo.asOf && (!officialCashAsOf || balInfo.asOf > officialCashAsOf)) {
          officialCashAsOf = balInfo.asOf;
        }
      } else {
        estimatedCashBalance += movementsUpToEnd
          .filter((m) => ((m && m.broker) || "Trade Republic") === b)
          .reduce((s, m) => s + (Number(m.cashImpact) || 0), 0);
      }
    });
    estimatedCashBalance = round2(estimatedCashBalance);
    const hasOfficialCashBalance =
      officialBalanceBrokers > 0 && officialBalanceBrokers === brokersInScope.length;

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
    const monthsList = getMonthsBetween(startDate, endDate, monthSet);
    const monthlySummary = monthsList.map((ym) => {
      const mMoves = movementsInPeriod.filter((m) => m.date.startsWith(ym));
      const mTrading = mMoves.filter((m) => m.category === "TRADING");
      const mClosed = closedInPeriod.filter((t) => t.date.startsWith(ym));
      const mWins = mClosed.filter((t) => t.netGain > 0);
      const mLosses = mClosed.filter((t) => t.netGain < 0);

      const mCoveredCommNeg =
        officialPeriods.length > 0
          ? round2(
              mTrading
                .filter((m) => isPnlCovered(m.broker || "Trade Republic", m.date))
                .reduce((s, m) => s + (Number(m.commission) || 0), 0)
            )
          : 0;
      const mOfficialTaxNeg =
        officialTaxEntriesInPeriod.length > 0
          ? round2(
              -officialTaxEntriesInPeriod
                .filter((e) => e.date.startsWith(ym))
                .reduce((s, e) => s + Math.abs(Number(e.impostaEur) || 0), 0)
            )
          : 0;
      const netGain = round2(mClosed.reduce((s, t) => s + t.netGain, 0) + mOfficialTaxNeg);
      const commissions = round2(-mClosed.reduce((s, t) => s + t.commissions, 0) + mCoveredCommNeg);
      const taxes = round2(mClosed.reduce((s, t) => s + t.tax, 0) + mOfficialTaxNeg);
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
        if (!monthSet || monthSet.has(cur.slice(5, 7))) {
          days.push(cur);
        }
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

      const openPosByKey = {};
      etfPositions.forEach((pos) => {
        openPosByKey[`${pos.broker || "Trade Republic"}::${pos.isin || pos.title}`] = pos;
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
          const k = `${m.broker || "Trade Republic"}::${m.isin || m.title}`;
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
            effectivePrice = openPosByKey[k]?.currentPrice || b.lastTradePrice || b.cost / b.shares;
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

    const hasInterest = movementsInPeriod.some((m) => m && m.type === "INTEREST_PAYMENT");
    const hasDividends =
      Math.abs(dividendsNet) > 0.005 ||
      Math.abs(dividendsGross) > 0.005 ||
      movementsInPeriod.some((m) => m && (m.type === "DIVIDEND" || m.type === "DIVIDEND_TAX"));
    const hasOtherTaxes =
      Math.abs(otherTaxesTotal) > 0.005 ||
      movementsInPeriod.some(
        (m) => m && (m.type === "TOBIN_TAX" || m.type === "STAMP_DUTY_DOSSIER" || m.type === "STAMP_DUTY_CASH")
      );
    const hasAccountFees = movementsInPeriod.some((m) => m && m.type === "ACCOUNT_FEE");
    const hasOpenEtf = openPositions.some((p) => p.assetClass === "FUND");
    const hasEtfInReturnChart = hasOpenEtf;
    const hasEtfInCapitalChart = hasOpenEtf;
    const hasCashFlows =
      allMovements.some((m) => m && (m.type === "TRANSFER_INBOUND" || m.type === "TRANSFER_OUTBOUND")) ||
      officialBalanceBrokers > 0;

    return {
      method,
      startDate,
      endDate,
      selectedMonths,
      dataFlags: {
        hasInterest,
        hasDividends,
        hasOtherTaxes,
        hasAccountFees,
        hasEtf: hasOpenEtf,
        hasEtfInReturnChart,
        hasEtfInCapitalChart,
        hasCashFlows,
      },
      movementsInPeriod,
      closedInPeriod,
      unmatchedSells: unmatchedSellsInPeriod,
      hasOfficialPnlInPeriod,
      hasOfficialTaxInPeriod,
      officialTaxSummary: {
        hasData: officialTaxEntriesUpToEnd.length > 0,
        hasPeriodData: hasOfficialTaxInPeriod,
        taxPaidAbs: round2(Math.abs(officialTaxTotalNeg)),
        recoveredEur: officialTaxRecoveredTotal,
        latestMinusResidue: officialTaxLatestResidue,
        entryCount: officialTaxEntriesInPeriod.length,
      },
      openPositions,
      isinSummary,
      monthlySummary,
      monthlyTotals,
      periodSummary: {
        grossGainTrading,
        allocatedCommissions,
        tradingTaxes,
        netGainBeforeOfficialTax,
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
        dividendsGross,
        dividendsTax,
        dividendsNet,
        tobinTax,
        stampDutyDossier,
        stampDutyCash,
        accountFeesNet,
        otherTaxesTotal,
        estimatedCashBalance,
        hasOfficialCashBalance,
        officialCashAsOf,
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
          { labelKey: "stocksLabel", value: openStocksInvested, color: "#2563eb" },
          { labelKey: "etfLabel", value: openEtfInvested, color: "#7c3aed" },
        ].filter((x) => x.value > 0),
        allocationByAsset: (() => {
          // Aggregate same ISIN across brokers when viewing "All" so each holding is one crisp slice,
          // and assign distinct shades from the holding's Sector color family!
          const grouped = {};
          openPositions.forEach((p) => {
            const gk = p.isin || p.title;
            if (!grouped[gk]) {
              grouped[gk] = {
                label: p.title,
                isin: p.isin,
                sectorKey: p.sectorKey,
                sectorNameIt: p.sectorNameIt,
                sectorNameEn: p.sectorNameEn,
                value: 0,
              };
            }
            grouped[gk].value = round2(grouped[gk].value + p.invested);
          });
          const sortedAssets = Object.values(grouped).sort((a, b) => b.value - a.value);
          const sectorShadeIdx = {};
          return sortedAssets.map((a) => {
            const cat = SECTOR_CATALOG[a.sectorKey] || SECTOR_CATALOG.other;
            const sIdx = sectorShadeIdx[a.sectorKey] || 0;
            sectorShadeIdx[a.sectorKey] = sIdx + 1;
            const color = cat.shades[sIdx % cat.shades.length];
            return {
              label: a.label,
              isin: a.isin,
              sectorKey: a.sectorKey,
              sectorNameIt: a.sectorNameIt,
              sectorNameEn: a.sectorNameEn,
              value: a.value,
              color,
            };
          });
        })(),
        allocationBySector: (() => {
          const bySec = {};
          const totalInv = openPositions.reduce((s, p) => s + p.invested, 0);
          // Combine same ISIN within each sector
          const holdingMap = {};
          openPositions.forEach((p) => {
            const gk = p.isin || p.title;
            if (!holdingMap[gk]) {
              holdingMap[gk] = {
                title: p.title,
                isin: p.isin,
                sectorKey: p.sectorKey,
                value: 0,
              };
            }
            holdingMap[gk].value = round2(holdingMap[gk].value + p.invested);
          });
          Object.values(holdingMap).forEach((h) => {
            const cat = SECTOR_CATALOG[h.sectorKey] || SECTOR_CATALOG.other;
            if (!bySec[h.sectorKey]) {
              bySec[h.sectorKey] = {
                sectorKey: h.sectorKey,
                labelIt: cat.it,
                labelEn: cat.en,
                color: cat.color,
                value: 0,
                pct: 0,
                count: 0,
                holdings: [],
              };
            }
            bySec[h.sectorKey].value = round2(bySec[h.sectorKey].value + h.value);
            bySec[h.sectorKey].count += 1;
            bySec[h.sectorKey].holdings.push({
              title: h.title,
              isin: h.isin,
              value: h.value,
              pctOfPortfolio: totalInv > 0 ? h.value / totalInv : 0,
            });
          });
          return Object.values(bySec)
            .map((sec) => {
              sec.pct = totalInv > 0 ? sec.value / totalInv : 0;
              sec.holdings.sort((a, b) => b.value - a.value);
              return sec;
            })
            .sort((a, b) => b.value - a.value);
        })(),
        // Period-based allocation built from all BUY orders in [startDate, endDate] (for historical year analysis)
        investedAllocationByAsset: (() => {
          const buys = movementsInPeriod.filter((m) => m.category === "TRADING" && m.type === "BUY" && Math.abs(m.amount || 0) > 0.005);
          const grouped = {};
          buys.forEach((m) => {
            const gk = (m.isin || m.title || "").trim().toUpperCase();
            if (!gk) return;
            if (!grouped[gk]) {
              const secKey = classifySector(m.isin, m.title, m.assetClass);
              const cat = SECTOR_CATALOG[secKey] || SECTOR_CATALOG.other;
              grouped[gk] = {
                label: m.title || m.isin,
                isin: m.isin || "",
                sectorKey: secKey,
                sectorNameIt: cat.it,
                sectorNameEn: cat.en,
                value: 0,
              };
            }
            grouped[gk].value = round2(grouped[gk].value + Math.abs(m.amount || 0));
          });
          const sorted = Object.values(grouped).sort((a, b) => b.value - a.value);
          const MAX_SLICES = 10;
          const top = sorted.slice(0, MAX_SLICES);
          const tail = sorted.slice(MAX_SLICES);
          const sectorShadeIdx = {};
          const slices = top.map((a) => {
            const cat = SECTOR_CATALOG[a.sectorKey] || SECTOR_CATALOG.other;
            const sIdx = sectorShadeIdx[a.sectorKey] || 0;
            sectorShadeIdx[a.sectorKey] = sIdx + 1;
            return {
              label: a.label,
              isin: a.isin,
              sectorKey: a.sectorKey,
              sectorNameIt: a.sectorNameIt,
              sectorNameEn: a.sectorNameEn,
              value: a.value,
              color: cat.shades[sIdx % cat.shades.length],
            };
          });
          if (tail.length > 0) {
            const tailVal = round2(tail.reduce((s, x) => s + x.value, 0));
            slices.push({
              label: `Altri titoli (${tail.length})`,
              labelEn: `Other assets (${tail.length})`,
              isin: "",
              isOtherBucket: true,
              otherAssets: tail.map((x) => ({ isin: x.isin, title: x.label, value: x.value })),
              sectorKey: "other",
              sectorNameIt: "Vari settori",
              sectorNameEn: "Various sectors",
              value: tailVal,
              color: "#94a3b8",
            });
          }
          return slices;
        })(),
        investedAllocationBySector: (() => {
          const buys = movementsInPeriod.filter((m) => m.category === "TRADING" && m.type === "BUY" && Math.abs(m.amount || 0) > 0.005);
          const holdingMap = {};
          let totalBuy = 0;
          buys.forEach((m) => {
            const amt = Math.abs(m.amount || 0);
            totalBuy += amt;
            const gk = (m.isin || m.title || "").trim().toUpperCase();
            if (!gk) return;
            if (!holdingMap[gk]) {
              holdingMap[gk] = {
                title: m.title || m.isin,
                isin: m.isin || "",
                sectorKey: classifySector(m.isin, m.title, m.assetClass),
                value: 0,
              };
            }
            holdingMap[gk].value = round2(holdingMap[gk].value + amt);
          });
          const bySec = {};
          Object.values(holdingMap).forEach((h) => {
            const cat = SECTOR_CATALOG[h.sectorKey] || SECTOR_CATALOG.other;
            if (!bySec[h.sectorKey]) {
              bySec[h.sectorKey] = {
                sectorKey: h.sectorKey,
                labelIt: cat.it,
                labelEn: cat.en,
                color: cat.color,
                value: 0,
                pct: 0,
                count: 0,
                holdings: [],
              };
            }
            bySec[h.sectorKey].value = round2(bySec[h.sectorKey].value + h.value);
            bySec[h.sectorKey].count += 1;
            bySec[h.sectorKey].holdings.push({
              title: h.title,
              isin: h.isin,
              value: h.value,
              pctOfPortfolio: totalBuy > 0 ? h.value / totalBuy : 0,
            });
          });
          return Object.values(bySec)
            .map((sec) => {
              sec.pct = totalBuy > 0 ? sec.value / totalBuy : 0;
              sec.holdings.sort((a, b) => b.value - a.value);
              return sec;
            })
            .sort((a, b) => b.value - a.value);
        })(),
      },
    };
  }

  TRApp.engine = {
    computeAnalytics,
    classifySector,
    SECTOR_CATALOG,
    round2,
  };
})(window);
