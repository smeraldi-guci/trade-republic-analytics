/* Trade Republic Analytics — Smart Multi-Format CSV & Excel (Fineco, TR, Multi-Broker) Parser & Exporter */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const DEFAULT_BROKER = "Trade Republic";

  const KNOWN_BROKERS = [
    "Trade Republic",
    "Fineco",
    "Directa",
    "DEGIRO",
    "Interactive Brokers",
    "Intesa Sanpaolo",
    "BG SAXO",
    "Scalable Capital",
  ];

  const FIELD_ALIASES = {
    date: ["data", "date", "datum", "timestamp", "time", "data operazione", "execution date", "valuta data", "created"],
    category: ["categoria", "category", "kategorie", "gruppo", "group"],
    type: ["tipo", "type", "typ", "azione", "action", "event", "segno", "side", "direction"],
    description: ["descrizione", "description", "causale", "dettaglio", "descrizione completa"],
    assetClass: ["asset class", "asset_class", "classe", "class", "strumento", "instrument", "asset type"],
    title: ["titolo", "title", "name", "nome", "note", "asset", "security", "wertpapier", "subtitle", "prodotto"],
    isin: ["isin", "codice isin", "ticker", "symbol", "wkn"],
    shares: ["quote", "shares", "quantity", "qty", "quantità", "quantita", "anzahl", "stück", "stueck", "units"],
    price: ["prezzo", "price", "kurs", "unit price", "prezzo unitario", "execution price"],
    fxRate: ["cambio", "tasso di cambio", "fx", "fx rate", "exchange rate", "tasso cambio"],
    amount: ["importo", "amount", "value", "wert", "controvalore", "gross", "totale", "total", "betrag", "netto", "net"],
    entrate: ["entrate", "accrediti", "credit", "inflow"],
    uscite: ["uscite", "addebiti", "debit", "outflow"],
    commission: [
      "commissioni amministrato",
      "commissione",
      "commissioni",
      "commission",
      "fee",
      "fees",
      "gebühr",
      "gebuehr",
      "gebühren",
      "costi",
    ],
    tax: ["tassa", "tasse", "imposta", "imposte", "tax", "taxes", "steuer", "steuern", "ritenuta"],
    currency: ["valuta", "divisa", "currency", "währung", "waehrung", "ccy"],
    cashImpact: ["impatto cassa", "cash impact", "cash_impact", "impatto", "saldo variazione", "net cash"],
    broker: ["banca", "broker", "bank", "intermediario", "piattaforma"],
  };

  const GENERIC_BROKER_PLACEHOLDERS = new Set([
    "default",
    "cash",
    "main",
    "principale",
    "securities",
    "titoli",
    "conto",
    "account",
    "none",
    "n/a",
    "-",
    "—",
  ]);

  function detectDelimiter(text) {
    const firstLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 12);
    const sample = firstLines.join("\n");
    const candidates = [",", ";", "\t"];
    let best = ",";
    let bestScore = -1;
    candidates.forEach((delim) => {
      const counts = firstLines.map((line) => {
        let inQuotes = false;
        let count = 0;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') inQuotes = !inQuotes;
          else if (ch === delim && !inQuotes) count++;
        }
        return count;
      });
      const nonZero = counts.filter((c) => c > 0);
      if (nonZero.length === 0) return;
      const maxCols = Math.max(...nonZero);
      const consistent = nonZero.length >= 2 && nonZero.every((c) => c === nonZero[0]);
      const score = maxCols * (consistent ? 10 : 2) + nonZero.length;
      if (score > bestScore && sample.includes(delim)) {
        bestScore = score;
        best = delim;
      }
    });
    return best;
  }

  function parseCSVGrid(text, delimiter) {
    const cleaned = String(text || "").replace(/^\uFEFF/, "");
    const delim = delimiter || detectDelimiter(cleaned);
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      const next = cleaned[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delim) {
          row.push(cell.trim());
          cell = "";
        } else if (ch === "\r" && next === "\n") {
          row.push(cell.trim());
          if (row.some((v) => v !== "")) rows.push(row);
          row = [];
          cell = "";
          i++;
        } else if (ch === "\n" || ch === "\r") {
          row.push(cell.trim());
          if (row.some((v) => v !== "")) rows.push(row);
          row = [];
          cell = "";
        } else {
          cell += ch;
        }
      }
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
    }
    return { rows, delimiter: delim };
  }

  function ensureFullSheetRange(ws) {
    if (!ws || typeof ws !== "object" || !global.XLSX || !global.XLSX.utils) return;
    let maxR = -1;
    let maxC = -1;
    const keys = Object.keys(ws);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k.charCodeAt(0) === 33) continue; // skip '!' metadata keys
      const cell = global.XLSX.utils.decode_cell(k);
      if (cell && Number.isFinite(cell.r) && Number.isFinite(cell.c)) {
        if (cell.r > maxR) maxR = cell.r;
        if (cell.c > maxC) maxC = cell.c;
      }
    }
    if (maxR >= 0 && maxC >= 0) {
      ws["!ref"] = global.XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    }
  }

  function cleanSheetRows(ws) {
    ensureFullSheetRange(ws);
    const rawRows = global.XLSX.utils.sheet_to_json(ws, {
      header: 1,
      raw: true,
      defval: "",
    });
    return rawRows
      .map((r) => (Array.isArray(r) ? r.map((c) => (c === null || c === undefined ? "" : c)) : []))
      .filter((r) => r.some((v) => String(v).trim() !== ""));
  }

  function extractFinecoPeriodFromRows(rows) {
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      const joined = (rows[i] || []).map((c) => String(c || "")).join(" ");
      const m = joined.match(/dal:?\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})\s+al:?\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})/i);
      if (m) {
        const from = parseDateISO(m[1]);
        const to = parseDateISO(m[2]);
        if (from && to) return { from, to };
      }
    }
    return null;
  }

  function extractFinecoAccountBalanceFromRows(rows) {
    let balance = null;
    let asOf = "";
    const period = extractFinecoPeriodFromRows(rows || []);
    if (period && period.to) asOf = period.to;
    for (let i = 0; i < Math.min((rows || []).length, 12); i++) {
      const joined = (rows[i] || []).map((c) => String(c || "")).join(" ");
      const m = joined.match(/saldo\s+finale\s*:?\s*([+-]?[\d.,]+)/i);
      if (m) {
        balance = round2(parseLocaleNumber(m[1]));
        break;
      }
    }
    if (balance === null) return null;
    return {
      broker: "Fineco",
      balance,
      asOf,
    };
  }

  function findRowMatchingHeaders(rows, requiredPatterns) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const cells = (rows[i] || []).map((c) => String(c || "").toLowerCase().trim());
      if (requiredPatterns.every((re) => cells.some((c) => re.test(c)))) {
        return i;
      }
    }
    return -1;
  }

  function parseFinecoProfitLossWorkbook(posRows, detRows, meta) {
    const broker = (meta && meta.broker) || "Fineco";
    const periodFromTitle = extractFinecoPeriodFromRows(posRows || []) || extractFinecoPeriodFromRows(detRows || []);

    // 1. Parse "Posizioni" sheet (exact official EUR P&L per ticker)
    const positions = [];
    if (Array.isArray(posRows) && posRows.length > 0) {
      const hIdx = findRowMatchingHeaders(posRows, [/descrizione/i, /p&l\s*eur/i]);
      if (hIdx >= 0) {
        const hdr = posRows[hIdx].map((c) => String(c || "").toLowerCase().trim());
        const colSym = hdr.findIndex((c) => /^simbolo$|^ticker$/i.test(c));
        const colDesc = hdr.findIndex((c) => /descrizione/i.test(c));
        const colMkt = hdr.findIndex((c) => /mercato/i.test(c));
        const colQty = hdr.findIndex((c) => /quantit/i.test(c));
        const colCur = hdr.findIndex((c) => /valuta|divisa/i.test(c));
        const colPlEur = hdr.findIndex((c) => /p&l\s*eur/i.test(c));

        for (let i = hIdx + 1; i < posRows.length; i++) {
          const r = posRows[i];
          const desc = colDesc >= 0 ? String(r[colDesc] || "").trim() : "";
          if (!desc || /^totale/i.test(desc)) continue;
          const symRaw = colSym >= 0 ? String(r[colSym] || "").trim() : "";
          const symbol = symRaw === "-" || symRaw === "—" ? "" : symRaw;
          const currency = colCur >= 0 ? String(r[colCur] || "EUR").trim().toUpperCase() || "EUR" : "EUR";
          const qty = colQty >= 0 ? Math.abs(parseLocaleNumber(r[colQty])) : 0;
          const plEur = colPlEur >= 0 ? round2(parseLocaleNumber(r[colPlEur])) : 0;
          const market = colMkt >= 0 ? String(r[colMkt] || "").trim() : "";
          positions.push({ symbol, title: desc, market, shares: qty, currency, plEur });
        }
      }
    }

    // 2. Parse "Dettagli" sheet (individual dated trades with entry/exit prices & native P&L)
    const details = [];
    if (Array.isArray(detRows) && detRows.length > 0) {
      const hIdx = findRowMatchingHeaders(detRows, [/descrizione/i, /data\s*operazione/i, /p\.?zo\s*medio/i]);
      if (hIdx >= 0) {
        const hdr = detRows[hIdx].map((c) => String(c || "").toLowerCase().trim());
        const colDesc = hdr.findIndex((c) => /descrizione/i.test(c));
        const colSym = hdr.findIndex((c) => /^simbolo$|^ticker$/i.test(c));
        const colDate = hdr.findIndex((c) => /data\s*operazione/i.test(c));
        const colSide = hdr.findIndex((c) => /segno/i.test(c));
        const colOpen = hdr.findIndex((c) => /apertura/i.test(c));
        const colClose = hdr.findIndex((c) => /chiusura/i.test(c));
        const colMkt = hdr.findIndex((c) => /mercato/i.test(c));
        // Note: Fineco spells this column "Quantittà" (double t) in real exports!
        const colQty = hdr.findIndex((c) => /quantit/i.test(c));
        const colCur = hdr.findIndex((c) => /valuta|divisa/i.test(c));
        const colPl = hdr.findIndex((c) => /^p&l/i.test(c));

        for (let i = hIdx + 1; i < detRows.length; i++) {
          const r = detRows[i];
          const desc = colDesc >= 0 ? String(r[colDesc] || "").trim() : "";
          const date = colDate >= 0 ? parseDateISO(r[colDate]) : null;
          if (!desc || !date) continue;
          const symRaw = colSym >= 0 ? String(r[colSym] || "").trim() : "";
          const symbol = symRaw === "-" || symRaw === "—" ? "" : symRaw;
          const side = colSide >= 0 ? String(r[colSide] || "S").trim().toUpperCase() : "S";
          const openPrice = colOpen >= 0 ? Math.abs(parseLocaleNumber(r[colOpen])) : 0;
          const closePrice = colClose >= 0 ? Math.abs(parseLocaleNumber(r[colClose])) : 0;
          const qty = colQty >= 0 ? Math.abs(parseLocaleNumber(r[colQty])) : 0;
          const currency = colCur >= 0 ? String(r[colCur] || "EUR").trim().toUpperCase() || "EUR" : "EUR";
          const plNative = colPl >= 0 ? round2(parseLocaleNumber(r[colPl])) : 0;
          const market = colMkt >= 0 ? String(r[colMkt] || "").trim() : "";
          details.push({
            date,
            title: desc,
            symbol,
            side,
            openPrice,
            closePrice,
            shares: qty,
            currency,
            plNative,
            market,
          });
        }
      }
    }

    const FX_REF = { EUR: 1.0, USD: 1.08, GBP: 0.85, CHF: 0.95, CAD: 1.48 };
    const keyOf = (title, symbol, currency) =>
      `${String(title || "").trim().toUpperCase()}||${String(symbol || "").trim().toUpperCase()}||${String(currency || "EUR").toUpperCase()}`;

    // Group details by (title, symbol, currency)
    const detGroups = {};
    details.forEach((d) => {
      const k = keyOf(d.title, d.symbol, d.currency);
      if (!detGroups[k]) detGroups[k] = [];
      detGroups[k].push(d);
    });

    const allDetailDates = details.map((d) => d.date).sort();
    const fallbackDate =
      (periodFromTitle && periodFromTitle.to) || allDetailDates[allDetailDates.length - 1] || new Date().toISOString().slice(0, 10);
    const period = periodFromTitle || {
      from: allDetailDates[0] || fallbackDate,
      to: allDetailDates[allDetailDates.length - 1] || fallbackDate,
    };

    const trades = [];
    const consumedKeys = new Set();

    const pushTradeGroup = (groupDetails, targetPlEur, fallbackPos) => {
      if (!groupDetails || groupDetails.length === 0) {
        if (!fallbackPos) return;
        const net = round2(targetPlEur);
        trades.push({
          date: period.to,
          broker,
          title: fallbackPos.title,
          symbol: fallbackPos.symbol || "",
          isin: fallbackPos.symbol || "",
          assetClass: inferAssetClass("", fallbackPos.title, "", "TRADING") || "STOCK",
          side: "S",
          shares: fallbackPos.shares || 0,
          openPriceNative: 0,
          closePriceNative: 0,
          nativeCurrency: fallbackPos.currency || "EUR",
          plNative: net,
          costBasis: 0,
          proceeds: net,
          commissions: 0,
          tax: 0,
          grossGain: net,
          netGain: net,
          netReturnPct: 0,
          sellPrice: 0,
          avgBuyPrice: 0,
          officialPnl: true,
        });
        return;
      }

      const cur = groupDetails[0].currency || "EUR";
      const fx = FX_REF[cur] || 1.08;
      const notionals = groupDetails.map((d) => Math.max(1, d.shares * (d.openPrice || d.closePrice || 1)));
      const totalNotional = notionals.reduce((s, n) => s + n, 0) || 1;

      // Compute exact EUR P&L per trade so sum === targetPlEur to the penny!
      let allocated;
      if (targetPlEur !== null && targetPlEur !== undefined) {
        if (groupDetails.length === 1) {
          allocated = [round2(targetPlEur)];
        } else if (cur === "EUR") {
          allocated = groupDetails.map((d) => round2(d.plNative));
        } else {
          const baseEur = groupDetails.map((d) => d.plNative / fx);
          const baseSum = baseEur.reduce((s, v) => s + v, 0);
          const fxDelta = targetPlEur - baseSum;
          allocated = groupDetails.map((_, idx) => round2(baseEur[idx] + fxDelta * (notionals[idx] / totalNotional)));
        }
        // Absorb any 1-cent rounding residual on the largest notional trade
        const sumAlloc = round2(allocated.reduce((s, v) => s + v, 0));
        const residual = round2(targetPlEur - sumAlloc);
        if (Math.abs(residual) >= 0.005) {
          let maxIdx = 0;
          for (let i = 1; i < notionals.length; i++) {
            if (notionals[i] > notionals[maxIdx]) maxIdx = i;
          }
          allocated[maxIdx] = round2(allocated[maxIdx] + residual);
        }
      } else {
        allocated = groupDetails.map((d) => round2(cur === "EUR" ? d.plNative : d.plNative / fx));
      }

      groupDetails.forEach((d, idx) => {
        const netEur = allocated[idx];
        const costBasisEur = round2((d.shares * d.openPrice) / fx);
        const proceedsEur = round2(costBasisEur + netEur);
        const netReturnPct = costBasisEur > 0 ? netEur / costBasisEur : 0;
        trades.push({
          date: d.date,
          broker,
          title: d.title,
          symbol: d.symbol || "",
          isin: d.symbol || "",
          assetClass: inferAssetClass("", d.title, "", "TRADING") || "STOCK",
          side: d.side || "S",
          shares: d.shares,
          openPriceNative: d.openPrice,
          closePriceNative: d.closePrice,
          nativeCurrency: cur,
          plNative: d.plNative,
          costBasis: costBasisEur,
          proceeds: proceedsEur,
          commissions: 0, // Already included in Fineco's official P.zo medio apertura/chiusura & P&L EUR
          tax: 0,
          grossGain: netEur,
          netGain: netEur,
          netReturnPct,
          sellPrice: round2(d.closePrice / fx),
          avgBuyPrice: round2(d.openPrice / fx),
          officialPnl: true,
        });
      });
    };

    positions.forEach((pos) => {
      const k = keyOf(pos.title, pos.symbol, pos.currency);
      const grp = detGroups[k];
      if (grp) {
        consumedKeys.add(k);
        pushTradeGroup(grp, pos.plEur, pos);
      } else {
        // Fallback match by title + currency if symbol differs
        const altKey = Object.keys(detGroups).find(
          (dk) => !consumedKeys.has(dk) && dk.startsWith(`${pos.title.toUpperCase()}||`) && dk.endsWith(`||${pos.currency}`)
        );
        if (altKey) {
          consumedKeys.add(altKey);
          pushTradeGroup(detGroups[altKey], pos.plEur, pos);
        } else {
          pushTradeGroup([], pos.plEur, pos);
        }
      }
    });

    // Include any detail groups not listed in Posizioni (if only Dettagli sheet existed)
    Object.keys(detGroups).forEach((k) => {
      if (!consumedKeys.has(k)) {
        pushTradeGroup(detGroups[k], null, null);
      }
    });

    trades.sort((a, b) => a.date.localeCompare(b.date));
    const totalPlEur = round2(trades.reduce((s, t) => s + t.netGain, 0));

    return {
      isOfficialPnl: true,
      broker,
      formatName: "Fineco — Profit & Loss (Ufficiale)",
      period,
      totalPlEur,
      trades,
      positionsSummary: positions,
      fileName: (meta && meta.fileName) || "",
    };
  }

  function deduplicateMergeOfficialPnl(existingStore, incomingBundle) {
    const prev =
      existingStore && typeof existingStore === "object"
        ? {
            periods: Array.isArray(existingStore.periods) ? existingStore.periods.slice() : [],
            trades: Array.isArray(existingStore.trades) ? existingStore.trades.slice() : [],
          }
        : { periods: [], trades: [] };

    if (!incomingBundle || !Array.isArray(incomingBundle.trades) || incomingBundle.trades.length === 0) {
      return { store: prev, added: 0 };
    }

    const broker = incomingBundle.broker || "Fineco";
    const pFrom = incomingBundle.period && incomingBundle.period.from;
    const pTo = incomingBundle.period && incomingBundle.period.to;

    // Remove previously imported official P&L trades/periods for the SAME broker & overlapping date window
    // so re-importing 2025.xlsx updates 2025 cleanly without duplicating!
    const keptPeriods = prev.periods.filter((p) => {
      if (p.broker !== broker) return true;
      if (pFrom && pTo && p.from <= pTo && p.to >= pFrom) return false;
      return true;
    });
    const keptTrades = prev.trades.filter((t) => {
      if ((t.broker || "Fineco") !== broker) return true;
      if (pFrom && pTo && t.date >= pFrom && t.date <= pTo) return false;
      return true;
    });

    const newTrades = incomingBundle.trades.map((t) => ({ ...t, broker }));
    const mergedPeriods = [
      ...keptPeriods,
      {
        broker,
        from: pFrom || newTrades[0].date,
        to: pTo || newTrades[newTrades.length - 1].date,
        totalPlEur: round2(newTrades.reduce((s, t) => s + t.netGain, 0)),
        tradeCount: newTrades.length,
        importedAt: new Date().toISOString(),
      },
    ].sort((a, b) => a.broker.localeCompare(b.broker) || a.from.localeCompare(b.from));

    const mergedTrades = [...keptTrades, ...newTrades].sort((a, b) => a.date.localeCompare(b.date));
    return {
      store: { periods: mergedPeriods, trades: mergedTrades },
      added: newTrades.length,
    };
  }

  function parseFinecoZainettoWorkbook(rows, meta) {
    const broker = (meta && meta.broker) || "Fineco";
    const hIdx = findRowMatchingHeaders(rows || [], [
      /data\s*valuta/i,
      /imponibile/i,
      /minus\s*recuperat/i,
      /impost/i,
      /minus\s*da\s*recuper/i,
    ]);
    if (hIdx < 0) return null;

    const hdr = rows[hIdx].map((c) => String(c || "").toLowerCase().trim());
    const colDateVal = hdr.findIndex((c) => /data\s*valuta/i.test(c));
    const colDateComp = hdr.findIndex((c) => /data\s*di\s*competenza/i.test(c));
    const colImponibile = hdr.findIndex((c) => /imponibile/i.test(c));
    const colRecovered = hdr.findIndex((c) => /minus\s*recuperat/i.test(c));
    const colTax = hdr.findIndex((c) => /^impost/i.test(c) || /imposta/i.test(c));
    const colResidue = hdr.findIndex((c) => /minus\s*da\s*recuper/i.test(c));

    const entries = [];
    for (let i = hIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!Array.isArray(r)) continue;
      const date =
        (colDateComp >= 0 ? parseDateISO(r[colDateComp]) : null) ||
        (colDateVal >= 0 ? parseDateISO(r[colDateVal]) : null);
      if (!date) continue;
      const valutaDate = colDateVal >= 0 ? parseDateISO(r[colDateVal]) || date : date;
      const imponibileEur = colImponibile >= 0 ? round2(parseLocaleNumber(r[colImponibile])) : 0;
      const minusRecuperateEur = colRecovered >= 0 ? round2(Math.abs(parseLocaleNumber(r[colRecovered]))) : 0;
      const impostaEur = colTax >= 0 ? round2(Math.abs(parseLocaleNumber(r[colTax]))) : 0;
      const minusDaRecuperareEur = colResidue >= 0 ? round2(Math.max(0, parseLocaleNumber(r[colResidue]))) : 0;
      entries.push({
        date,
        valutaDate,
        broker,
        imponibileEur,
        minusRecuperateEur,
        impostaEur,
        minusDaRecuperareEur,
        seq: i,
      });
    }

    entries.sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq);
    const totalTaxEur = round2(entries.reduce((s, e) => s + e.impostaEur, 0));
    const totalRecoveredEur = round2(entries.reduce((s, e) => s + e.minusRecuperateEur, 0));
    const latestMinusResidue = entries.length > 0 ? entries[entries.length - 1].minusDaRecuperareEur : 0;
    const period =
      entries.length > 0
        ? { from: entries[0].date, to: entries[entries.length - 1].date }
        : { from: "", to: "" };

    return {
      isOfficialTax: true,
      broker,
      formatName: "Fineco — Zainetto Fiscale (Ufficiale)",
      period,
      totalTaxEur,
      totalRecoveredEur,
      latestMinusResidue,
      entryCount: entries.length,
      entries,
      fileName: (meta && meta.fileName) || "",
    };
  }

  function deduplicateMergeOfficialTax(existingStore, incomingBundle) {
    const prev =
      existingStore && typeof existingStore === "object"
        ? {
            periods: Array.isArray(existingStore.periods) ? existingStore.periods.slice() : [],
            entries: Array.isArray(existingStore.entries) ? existingStore.entries.slice() : [],
          }
        : { periods: [], entries: [] };

    if (!incomingBundle || !Array.isArray(incomingBundle.entries) || incomingBundle.entries.length === 0) {
      return { store: prev, added: 0 };
    }

    const broker = incomingBundle.broker || "Fineco";
    const pFrom = (incomingBundle.period && incomingBundle.period.from) || incomingBundle.entries[0].date;
    const pTo =
      (incomingBundle.period && incomingBundle.period.to) ||
      incomingBundle.entries[incomingBundle.entries.length - 1].date;

    const keptPeriods = prev.periods.filter((p) => {
      if ((p.broker || "Fineco") !== broker) return true;
      if (pFrom && pTo && p.from <= pTo && p.to >= pFrom) return false;
      return true;
    });
    const keptEntries = prev.entries.filter((e) => {
      if ((e.broker || "Fineco") !== broker) return true;
      if (pFrom && pTo && e.date >= pFrom && e.date <= pTo) return false;
      return true;
    });

    const newEntries = incomingBundle.entries.map((e, idx) => ({
      ...e,
      broker,
      seq: typeof e.seq === "number" ? e.seq : idx,
    }));
    const mergedPeriods = [
      ...keptPeriods,
      {
        broker,
        from: pFrom,
        to: pTo,
        totalTaxEur: round2(newEntries.reduce((s, e) => s + (e.impostaEur || 0), 0)),
        totalRecoveredEur: round2(newEntries.reduce((s, e) => s + (e.minusRecuperateEur || 0), 0)),
        latestMinusResidue: newEntries.length > 0 ? newEntries[newEntries.length - 1].minusDaRecuperareEur : 0,
        entryCount: newEntries.length,
        importedAt: new Date().toISOString(),
      },
    ].sort((a, b) => a.broker.localeCompare(b.broker) || a.from.localeCompare(b.from));

    const mergedEntries = [...keptEntries, ...newEntries].sort(
      (a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0)
    );
    return {
      store: { periods: mergedPeriods, entries: mergedEntries },
      added: newEntries.length,
    };
  }

  function parseExcelArrayBuffer(arrayBuffer, fileName) {
    if (!global.XLSX) {
      throw new Error("Excel parser library (SheetJS) not loaded");
    }
    const wb = global.XLSX.read(new Uint8Array(arrayBuffer), {
      type: "array",
      cellDates: false,
      raw: true,
    });
    const sheetNames = wb.SheetNames || [];
    if (sheetNames.length === 0) {
      return { rows: [], sheetName: "", delimiter: "xlsx" };
    }

    // Detect Fineco Profit & Loss multi-sheet workbook (Posizioni + Dettagli)
    const posName = sheetNames.find((n) => /^posizioni$/i.test(n.trim()));
    const detName = sheetNames.find((n) => /^dettagli$/i.test(n.trim()));
    if (posName || detName) {
      const posRows = posName ? cleanSheetRows(wb.Sheets[posName]) : [];
      const detRows = detName ? cleanSheetRows(wb.Sheets[detName]) : [];
      const isFinecoPl =
        findRowMatchingHeaders(posRows, [/descrizione/i, /p&l\s*eur/i]) >= 0 ||
        findRowMatchingHeaders(detRows, [/descrizione/i, /data\s*operazione/i, /p\.?zo\s*medio/i]) >= 0;
      if (isFinecoPl) {
        const officialPnl = parseFinecoProfitLossWorkbook(posRows, detRows, {
          broker: "Fineco",
          fileName: fileName || "",
        });
        return {
          isOfficialPnl: true,
          officialPnl,
          rows: detRows.length ? detRows : posRows,
          sheetName: detName || posName,
          fileName: fileName || "",
          delimiter: "xlsx",
        };
      }
    }

    const preferred =
      sheetNames.find((n) => /movimenti|dossier|titoli|ordini|transazioni|transactions|trades/i.test(n)) ||
      sheetNames[0];
    const ws = wb.Sheets[preferred];
    const rows = cleanSheetRows(ws);

    // Detect Fineco Zainetto Fiscale workbook (Data valuta | Data di competenza | Imponibile EUR | Minus recuperate | Imposta | Minus da recuperare)
    if (
      findRowMatchingHeaders(rows, [
        /data\s*valuta/i,
        /imponibile/i,
        /minus\s*recuperat/i,
        /impost/i,
        /minus\s*da\s*recuper/i,
      ]) >= 0
    ) {
      const officialTax = parseFinecoZainettoWorkbook(rows, {
        broker: "Fineco",
        fileName: fileName || "",
      });
      if (officialTax && officialTax.entries.length > 0) {
        return {
          isOfficialTax: true,
          officialTax,
          rows,
          sheetName: preferred,
          fileName: fileName || "",
          delimiter: "xlsx",
        };
      }
    }

    const accountBalance = extractFinecoAccountBalanceFromRows(rows);

    return {
      rows,
      sheetName: preferred,
      fileName: fileName || "",
      delimiter: "xlsx",
      ...(accountBalance ? { accountBalance } : {}),
    };
  }

  function findHeaderRowIndex(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return 0;
    const allTokens = new Set([
      "operazione",
      "data valuta",
      "commissioni amministrato",
      ...Object.values(FIELD_ALIASES).flat(),
    ]);

    const limit = Math.min(rows.length, 25);
    let bestIdx = 0;
    let bestScore = -1;

    for (let i = 0; i < limit; i++) {
      const row = rows[i];
      if (!Array.isArray(row)) continue;
      const nonEmpty = row.map((c) => String(c || "").trim()).filter(Boolean);
      if (nonEmpty.length < 3) continue;

      let exactHits = 0;
      let partialHits = 0;
      nonEmpty.forEach((cell) => {
        const low = cell.toLowerCase();
        if (allTokens.has(low)) {
          exactHits++;
        } else {
          for (const tok of allTokens) {
            if (tok.length >= 4 && low.includes(tok)) {
              partialHits++;
              break;
            }
          }
        }
      });

      const score = exactHits * 10 + partialHits * 3;
      if (score > bestScore && exactHits >= 2) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function normalizeGrid(rows) {
    const headerRowIndex = findHeaderRowIndex(rows);
    const trimmed = rows.slice(headerRowIndex);
    return {
      rows: trimmed,
      headerRowIndex,
      skippedPreambleRows: headerRowIndex,
    };
  }

  function parseLocaleNumber(raw) {
    if (raw === null || raw === undefined) return 0;
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
    let s = String(raw).trim();
    if (!s || s === "-" || s === "—" || s === "N/A") return 0;
    // Strip currency symbols, spaces, NBSP
    s = s.replace(/[€$£\s\u00A0]/g, "").replace(/EUR|USD|GBP|CHF/gi, "");
    // Handle parentheses for negative numbers e.g. (500.00)
    let neg = false;
    if (s.startsWith("(") && s.endsWith(")")) {
      neg = true;
      s = s.slice(1, -1);
    }
    const lastComma = s.lastIndexOf(",");
    const lastDot = s.lastIndexOf(".");
    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) {
        // European: 1.234,56
        s = s.replace(/\./g, "").replace(",", ".");
      } else {
        // US / Excel formatted: 1,234.56
        s = s.replace(/,/g, "");
      }
    } else if (lastComma > -1) {
      const after = s.slice(lastComma + 1);
      const commaCount = (s.match(/,/g) || []).length;
      if (commaCount > 1) {
        s = s.replace(/,/g, "");
      } else if (after.length === 3 && s.length > 4 && !s.startsWith("0,")) {
        // In Italian exports comma is almost always decimal if single comma
        s = s.replace(",", ".");
      } else {
        s = s.replace(",", ".");
      }
    }
    const val = parseFloat(s);
    if (!Number.isFinite(val)) return 0;
    return neg ? -Math.abs(val) : val;
  }

  function parseDateISO(raw) {
    if (raw === null || raw === undefined || raw === "") return null;
    // Excel serial date number (e.g. 46374 -> 2026-12-18)
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
      const utcMs = Date.UTC(1899, 11, 30) + Math.floor(raw) * 86400000;
      const dt = new Date(utcMs);
      if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
    }
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      return raw.toISOString().slice(0, 10);
    }
    const s = String(raw).trim();
    // Numeric Excel serial string
    if (/^\d{5}(\.\d+)?$/.test(s)) {
      const num = parseFloat(s);
      if (num > 20000 && num < 80000) {
        const utcMs = Date.UTC(1899, 11, 30) + Math.floor(num) * 86400000;
        return new Date(utcMs).toISOString().slice(0, 10);
      }
    }
    // YYYY-MM-DD or ISO timestamp
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) {
      return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    }
    // DD/MM/YYYY or DD.MM.YYYY or DD-MM-YYYY
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (m) {
      return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
    // Fallback JS Date
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const mo = String(d.getMonth() + 1).padStart(2, "0");
      const da = String(d.getDate()).padStart(2, "0");
      return `${y}-${mo}-${da}`;
    }
    return null;
  }

  function detectColumns(headers, extraMeta) {
    const normalized = headers.map((h) => String(h || "").toLowerCase().trim());
    const mapping = {};
    const used = new Set();

    const findIdx = (exactList, substrList) => {
      for (let i = 0; i < normalized.length; i++) {
        if (used.has(i)) continue;
        if (exactList.includes(normalized[i])) {
          used.add(i);
          return i;
        }
      }
      if (substrList && substrList.length) {
        for (let i = 0; i < normalized.length; i++) {
          if (used.has(i)) continue;
          if (substrList.some((a) => normalized[i].includes(a))) {
            used.add(i);
            return i;
          }
        }
      }
      return undefined;
    };

    // Detect Fineco "Movimenti Dossier Titoli" explicitly first!
    // Headers: Operazione | Data valuta | Descrizione | Titolo | Isin | Segno | Quantita | Divisa | Prezzo | Cambio | Controvalore | Commissioni amministrato
    const hasSegno = normalized.includes("segno");
    const hasOperazione = normalized.includes("operazione");
    const hasControvalore = normalized.some((h) => h.includes("controvalore"));
    const hasCommAmministrato = normalized.some((h) => h.includes("commissioni amministrato"));
    const hasDataValuta = normalized.includes("data valuta");
    const isFinecoDossier =
      hasSegno && (hasControvalore || hasCommAmministrato || hasDataValuta || (hasOperazione && normalized.includes("isin")));

    if (isFinecoDossier) {
      const setIf = (key, idx) => {
        if (idx !== undefined) mapping[key] = idx;
      };
      setIf("date", findIdx(["operazione", "data operazione", "data"], ["operazione"]));
      setIf("type", findIdx(["segno"], ["segno"]));
      setIf("description", findIdx(["descrizione"], ["descrizione"]));
      setIf("title", findIdx(["titolo"], ["titolo"]));
      setIf("isin", findIdx(["isin", "codice isin"], ["isin"]));
      setIf("shares", findIdx(["quantita", "quantità", "qta"], ["quantit"]));
      setIf("currency", findIdx(["divisa", "valuta"], ["divisa", "valuta"]));
      setIf("price", findIdx(["prezzo"], ["prezzo"]));
      setIf("fxRate", findIdx(["cambio"], ["cambio"]));
      setIf("amount", findIdx(["controvalore"], ["controvalore"]));
      setIf("commission", findIdx(["commissioni amministrato", "commissioni"], ["commission"]));
      setIf("tax", findIdx(["imposte", "imposta", "ritenuta", "tasse"], ["impost", "ritenut", "tass"]));
      setIf("broker", findIdx(["banca", "broker"], ["banca", "broker"]));

      return {
        mapping,
        formatName: "Fineco — Movimenti Dossier Titoli",
        detectedBroker: "Fineco",
        brokerAutoDetected: true,
        preset: "fineco_dossier",
      };
    }

    // Detect Fineco "Movimenti Conto" (Data_Operazione | Data_Valuta | Entrate | Uscite | Descrizione | Descrizione_Completa | Stato)
    const normalizedSpaced = normalized.map((h) => h.replace(/_/g, " "));
    const hasEntrate = normalizedSpaced.some((h) => h === "entrate");
    const hasUscite = normalizedSpaced.some((h) => h === "uscite");
    const isFinecoConto = hasEntrate && hasUscite && normalizedSpaced.some((h) => h.includes("descrizione"));

    if (isFinecoConto) {
      const findSpacedIdx = (exactList, substrList) => {
        for (let i = 0; i < normalizedSpaced.length; i++) {
          if (used.has(i)) continue;
          if (exactList.includes(normalizedSpaced[i])) {
            used.add(i);
            return i;
          }
        }
        if (substrList && substrList.length) {
          for (let i = 0; i < normalizedSpaced.length; i++) {
            if (used.has(i)) continue;
            if (substrList.some((a) => normalizedSpaced[i].includes(a))) {
              used.add(i);
              return i;
            }
          }
        }
        return undefined;
      };
      const setIf = (key, idx) => {
        if (idx !== undefined) mapping[key] = idx;
      };
      setIf("date", findSpacedIdx(["data operazione", "data"], ["data operazione", "data"]));
      setIf("entrate", findSpacedIdx(["entrate"], ["entrat"]));
      setIf("uscite", findSpacedIdx(["uscite"], ["uscit"]));
      const fullDescIdx = findSpacedIdx(["descrizione completa"], ["descrizione completa"]);
      const shortDescIdx = findSpacedIdx(["descrizione", "causale"], ["descrizione", "causale"]);
      setIf("title", fullDescIdx !== undefined ? fullDescIdx : shortDescIdx);
      setIf("description", shortDescIdx !== undefined ? shortDescIdx : fullDescIdx);
      setIf("currency", findSpacedIdx(["divisa", "valuta"], ["divisa", "valuta"]));
      setIf("broker", findSpacedIdx(["banca", "broker"], ["banca", "broker"]));

      return {
        mapping,
        formatName: "Fineco — Movimenti Conto",
        detectedBroker: "Fineco",
        brokerAutoDetected: true,
        preset: "fineco_conto",
      };
    }

    // Generic multi-broker column matching
    Object.keys(FIELD_ALIASES).forEach((field) => {
      const aliases = FIELD_ALIASES[field];
      // Exact match first
      for (let i = 0; i < normalized.length; i++) {
        if (used.has(i)) continue;
        if (aliases.includes(normalized[i])) {
          mapping[field] = i;
          used.add(i);
          return;
        }
      }
      // Substring match
      for (let i = 0; i < normalized.length; i++) {
        if (used.has(i)) continue;
        if (aliases.some((a) => a.length >= 4 && normalized[i].includes(a))) {
          mapping[field] = i;
          used.add(i);
          return;
        }
      }
    });

    // If "title" wasn't matched but "description" was, use description as title
    if (mapping.title === undefined && mapping.description !== undefined) {
      mapping.title = mapping.description;
    }

    // Determine detected format & broker (returns empty detectedBroker if unknown so UI assigns "Banca 1", "Banca 2", ...)
    let formatName = "Generic CSV / Excel";
    let detectedBroker = "";
    let brokerAutoDetected = false;
    const sheetOrFile = String((extraMeta && (extraMeta.fileName || extraMeta.sheetName)) || "").toLowerCase();
    const sampleRows = Array.isArray(extraMeta && extraMeta.sampleRows) ? extraMeta.sampleRows : [];
    const sampleBlob = sampleRows
      .slice(0, 12)
      .map((r) => (Array.isArray(r) ? r.join(" ") : String(r || "")))
      .join(" ")
      .toLowerCase();

    // Check explicit non-placeholder broker column value in sample rows first
    let explicitColBroker = "";
    if (mapping.broker !== undefined && sampleRows.length > 0) {
      for (let i = 0; i < Math.min(sampleRows.length, 10); i++) {
        const rawB = String((sampleRows[i] && sampleRows[i][mapping.broker]) || "").trim();
        if (rawB && !GENERIC_BROKER_PLACEHOLDERS.has(rawB.toLowerCase())) {
          explicitColBroker = rawB;
          break;
        }
      }
    }

    const looksLikeTradeRepublic =
      sheetOrFile.includes("trade") ||
      sheetOrFile.includes("movimenti_tr") ||
      sheetOrFile.includes("pytr") ||
      (mapping.date !== undefined && mapping.category !== undefined && mapping.cashImpact !== undefined) ||
      (mapping.date !== undefined && mapping.type !== undefined && mapping.isin !== undefined && (normalized.includes("value") || normalized.includes("note") || normalized.includes("quote"))) ||
      /transfer_inbound|interest_payment|saveback|trade republic/i.test(sampleBlob);

    if (explicitColBroker) {
      detectedBroker = explicitColBroker;
      brokerAutoDetected = true;
      formatName = `${explicitColBroker} Export`;
    } else if (sheetOrFile.includes("fineco")) {
      detectedBroker = "Fineco";
      brokerAutoDetected = true;
      formatName = "Fineco Export";
    } else if (sheetOrFile.includes("directa") || (normalized.includes("ticker") && normalized.includes("data valuta"))) {
      detectedBroker = "Directa";
      brokerAutoDetected = true;
      formatName = "Directa Export";
    } else if (sheetOrFile.includes("degiro") || (normalized.includes("prodotto") && normalized.includes("borsa"))) {
      detectedBroker = "DEGIRO";
      brokerAutoDetected = true;
      formatName = "DEGIRO Export";
    } else if (sheetOrFile.includes("ibkr") || sheetOrFile.includes("interactive")) {
      detectedBroker = "Interactive Brokers";
      brokerAutoDetected = true;
      formatName = "Interactive Brokers Export";
    } else if (sheetOrFile.includes("intesa")) {
      detectedBroker = "Intesa Sanpaolo";
      brokerAutoDetected = true;
      formatName = "Intesa Sanpaolo Export";
    } else if (sheetOrFile.includes("saxo")) {
      detectedBroker = "BG SAXO";
      brokerAutoDetected = true;
      formatName = "BG SAXO Export";
    } else if (sheetOrFile.includes("scalable")) {
      detectedBroker = "Scalable Capital";
      brokerAutoDetected = true;
      formatName = "Scalable Capital Export";
    } else if (looksLikeTradeRepublic) {
      formatName =
        mapping.category !== undefined && mapping.cashImpact !== undefined
          ? "Trade Republic / Movimenti_TR"
          : "Trade Republic Export (pytr / Official)";
      detectedBroker = "Trade Republic";
      brokerAutoDetected = true;
    } else if (mapping.date !== undefined && mapping.amount !== undefined) {
      formatName = "Broker CSV / Excel";
    }

    return { mapping, formatName, detectedBroker, brokerAutoDetected, preset: "generic" };
  }

  function inferTypeAndCategory(rawType, rawCat, title, isin, shares, amount, rawDesc) {
    const t = String(rawType || "").toUpperCase().trim();
    const c = String(rawCat || "").toUpperCase().trim();
    const ttl = String(title || "").toLowerCase();
    const desc = String(rawDesc || "").toLowerCase();
    const combinedDesc = `${desc} ${ttl}`.trim();

    // Fineco single-letter trade sides: A = Acquisto (BUY), V = Vendita (SELL)
    if (t === "A" || t === "ACQ" || t === "ACQUISTO") {
      return { type: "BUY", category: "TRADING" };
    }
    if (t === "V" || t === "VEN" || t === "VENDITA") {
      return { type: "SELL", category: "TRADING" };
    }

    // Already normalized
    if (
      [
        "BUY",
        "SELL",
        "TRANSFER_INBOUND",
        "TRANSFER_OUTBOUND",
        "INTEREST_PAYMENT",
        "DIVIDEND",
        "TAX_REFUND",
        "TAX_ADJUSTMENT",
        "CARD_TRANSACTION",
      ].includes(t)
    ) {
      const cat = c || (t === "BUY" || t === "SELL" ? "TRADING" : "CASH");
      return { type: t, category: cat };
    }

    // Dividends & coupons (check before ISIN/shares fallback because Fineco dividend rows include share count!)
    if (/dividend|dividendo|dividende|ausschüttung|cedola|stacco cedola/i.test(t) || /dividend|dividendo|cedola/i.test(desc)) {
      return { type: "DIVIDEND", category: "CASH" };
    }
    if (/interest|interessi|zinsen/i.test(t) || /interest|interessi|zinsen/i.test(combinedDesc)) {
      return { type: "INTEREST_PAYMENT", category: "CASH" };
    }
    if (/impost|ritenut|capital.?gain|bollo|tax|steuer/i.test(t) || (/impost|ritenut|capital.?gain|bollo/i.test(desc) && !/compravendita/i.test(desc))) {
      return { type: "TAX_ADJUSTMENT", category: "CASH" };
    }

    // Italian / German / English trade strings
    if (/buy|acquisto|kauf|savings.?plan|piano.?accumulo|sparplan|trade.*buy/i.test(t) || (/buy|acquisto|kauf/i.test(combinedDesc) && isin)) {
      return { type: "BUY", category: "TRADING" };
    }
    if (/sell|vendita|verkauf|trade.*sell/i.test(t) || (/sell|vendita|verkauf/i.test(combinedDesc) && isin)) {
      return { type: "SELL", category: "TRADING" };
    }
    if (/dividend|dividendo/i.test(ttl)) {
      return { type: "DIVIDEND", category: "CASH" };
    }
    if (/deposit|bonifico.?in.?entrata|einzahlung|incoming|transfer_in|versamento|top.?up|bonifico a vostro favore/i.test(t) || /bonifico.?in.?entrata|deposit|einzahlung|bonifico a vostro favore/i.test(combinedDesc)) {
      return { type: "TRANSFER_INBOUND", category: "CASH" };
    }
    if (/withdrawal|prelievo|auszahlung|outgoing|transfer_out|bonifico.?in.?uscita|bonifico disposto/i.test(t) || /prelievo|withdrawal|auszahlung|bonifico.?in.?uscita/i.test(combinedDesc)) {
      return { type: "TRANSFER_OUTBOUND", category: "CASH" };
    }

    // Fallback based on ISIN / shares / amount sign
    if (isin || Math.abs(shares) > 0) {
      if (shares < 0 || (shares === 0 && amount > 0)) return { type: "SELL", category: "TRADING" };
      return { type: "BUY", category: "TRADING" };
    }
    if (amount > 0) return { type: "TRANSFER_INBOUND", category: "CASH" };
    if (amount < 0) return { type: "TRANSFER_OUTBOUND", category: "CASH" };
    return { type: t || "OTHER", category: c || "CASH" };
  }

  function inferAssetClass(rawClass, title, isin, category) {
    const ac = String(rawClass || "").toUpperCase().trim();
    if (ac === "ETF" || ac === "FUND" || ac === "FONDO") return "FUND";
    if (ac === "STOCK" || ac === "AZIONE" || ac === "AZIONI" || ac === "EQUITY") return "STOCK";
    if (ac === "CRYPTO" || ac === "BOND") return ac;
    if (category !== "TRADING") return "";
    // Heuristic for ETFs (UCITS, MSCI, FTSE, S&P 500, Vanguard, iShares, Amundi, Xtrackers, IE00/LU ISINs with ETF keywords)
    const ttl = String(title || "");
    if (/ETF|UCITS|FTSE|MSCI|S&P\s*500|All-World|NASDAQ\s*100|Vanguard|iShares|Amundi|Xtrackers|Invesco|Core\s+World|\(Acc\)|\(Dist\)/i.test(ttl)) {
      return "FUND";
    }
    if (isin && /^(IE|LU)/i.test(isin) && /world|index|euro|bond|treasury|acc|dist/i.test(ttl)) {
      return "FUND";
    }
    return "STOCK";
  }

  function mapRowsToMovements(rows, mapping, skipHeader = true, options = {}) {
    const startIdx = skipHeader ? 1 : 0;
    const defaultBroker = String(options.broker || DEFAULT_BROKER).trim() || DEFAULT_BROKER;
    const forceBroker = Boolean(options.forceBroker);
    const preset = options.preset || "generic";
    const movements = [];

    for (let i = startIdx; i < rows.length; i++) {
      const r = rows[i];
      if (!r || r.length === 0) continue;

      const get = (field) => (mapping[field] !== undefined && mapping[field] !== "" ? r[Number(mapping[field])] : "");
      const date = parseDateISO(get("date"));
      if (!date) continue; // skip invalid/blank/total rows

      const rawDesc = String(get("description") || "").trim();
      let title = String(get("title") || "").trim() || rawDesc;

      // Fineco Dossier Titoli: skip securities lending ("Lending online") transfers so they never create fake trades
      if (preset === "fineco_dossier" && /\blending\b/i.test(rawDesc)) {
        continue;
      }

      let isin = String(get("isin") || "").trim().toUpperCase();
      // Extract ISIN from title/description if missing
      if (!isin && (title || rawDesc)) {
        const isinMatch = `${title} ${rawDesc}`.match(/\b([A-Z]{2}[A-Z0-9]{9}[0-9])\b/);
        if (isinMatch) isin = isinMatch[1];
      }

      let shares = parseLocaleNumber(get("shares"));
      let price = parseLocaleNumber(get("price"));
      const fxRate = parseLocaleNumber(get("fxRate"));
      let amount = parseLocaleNumber(get("amount"));
      // Support split Entrate/Uscite columns (e.g. Fineco Movimenti Conto)
      if (mapping.amount === undefined && (mapping.entrate !== undefined || mapping.uscite !== undefined)) {
        const inflow = Math.abs(parseLocaleNumber(get("entrate")));
        const outflow = Math.abs(parseLocaleNumber(get("uscite")));
        amount = inflow > 0 ? inflow : outflow > 0 ? -outflow : 0;
      }

      let commission = parseLocaleNumber(get("commission"));
      let tax = parseLocaleNumber(get("tax"));
      const rawCurrency = String(get("currency") || "EUR").trim().toUpperCase() || "EUR";
      let currency = rawCurrency;
      let cashImpact = get("cashImpact") !== "" ? parseLocaleNumber(get("cashImpact")) : null;
      const rawBrokerCell = String(get("broker") || "").trim();
      const validCellBroker =
        rawBrokerCell && !GENERIC_BROKER_PLACEHOLDERS.has(rawBrokerCell.toLowerCase()) ? rawBrokerCell : "";
      const rowBroker = forceBroker ? defaultBroker : validCellBroker || defaultBroker;

      // Fineco Dossier Titoli: "Conversione" rows represent exact reverse splits / ISIN replacements
      if (preset === "fineco_dossier" && /\bconversione\b/i.test(rawDesc)) {
        const rawSign = String(get("type") || "").toUpperCase().trim();
        const isOut = rawSign === "V" || rawSign === "VEN" || rawSign === "SELL" || shares < 0;
        const convType = isOut ? "CONVERSION_OUT" : "CONVERSION_IN";
        if (rawCurrency !== "EUR" && price > 0 && fxRate > 0) {
          price = price / fxRate;
        }
        movements.push({
          date,
          category: "CORPORATE_ACTION",
          type: convType,
          assetClass: inferAssetClass(get("assetClass"), title, isin, "TRADING") || "STOCK",
          title: title || isin || "Conversione",
          isin,
          shares: isOut ? -Math.abs(shares) : Math.abs(shares),
          price,
          amount: 0,
          commission: 0,
          tax: 0,
          currency: "EUR",
          cashImpact: 0,
          broker: rowBroker,
          ...(rawCurrency !== "EUR" && fxRate > 0 ? { originalCurrency: rawCurrency, fxRate } : {}),
          _srcIdx: i,
        });
        continue;
      }

      // Fineco Movimenti Conto: classify Dividends, Dividend Withholding Tax, Tobin Tax, Stamp Duties, Account Fees & Transfers
      if (preset === "fineco_conto") {
        const descBlob = `${rawDesc} ${title}`.toLowerCase();
        const inflow = Math.abs(parseLocaleNumber(get("entrate")));
        const outflow = Math.abs(parseLocaleNumber(get("uscite")));
        const netAmt = inflow > 0 ? inflow : outflow > 0 ? -outflow : amount;
        let cType = netAmt >= 0 ? "TRANSFER_INBOUND" : "TRANSFER_OUTBOUND";
        let cAmount = netAmt;
        let cTax = 0;
        let cTitle = title || rawDesc;

        if (/ritenut.*dividend|rit\.?\s*div/i.test(descBlob)) {
          cType = "DIVIDEND_TAX";
          cAmount = 0;
          cTax = -Math.abs(outflow || netAmt);
          const cleanedAsset = String(title || "").replace(/^rit\.?\s*div\.?\s*(?:su\s*[\d.,]+\s*)?/i, "").trim();
          cTitle = cleanedAsset || rawDesc || "Ritenuta dividendo";
        } else if (/dividendo|dividendi|^div\.?\s*su\b/i.test(descBlob)) {
          cType = "DIVIDEND";
          cAmount = Math.abs(inflow || netAmt);
          cTax = 0;
          const cleanedAsset = String(title || "").replace(/^div\.?\s*(?:su\s*[\d.,]+\s*)/i, "").trim();
          cTitle = cleanedAsset || rawDesc || "Dividendo";
        } else if (/tobin|transazioni\s*finanziari|\bttf\b/i.test(descBlob)) {
          cType = "TOBIN_TAX";
          cAmount = 0;
          cTax = -Math.abs(outflow || netAmt);
          cTitle = rawDesc || title || "Tobin Tax";
        } else if (/bollo.*(dossier|titoli|strumenti)/i.test(descBlob)) {
          cType = "STAMP_DUTY_DOSSIER";
          cAmount = 0;
          cTax = -Math.abs(outflow || netAmt);
          cTitle = rawDesc || "Imposta bollo dossier titoli";
        } else if (/bollo.*conto/i.test(descBlob)) {
          cType = "STAMP_DUTY_CASH";
          cAmount = 0;
          cTax = -Math.abs(outflow || netAmt);
          cTitle = rawDesc || "Imposta bollo conto corrente";
        } else if (/canone/i.test(descBlob)) {
          cType = "ACCOUNT_FEE";
          cAmount = netAmt;
          cTax = 0;
          cTitle = title || rawDesc || "Canone conto";
        } else if (/capital\s*gain|imposta\s*sostitutiva|plusvalenz/i.test(descBlob)) {
          cType = "TAX_ADJUSTMENT";
          cAmount = 0;
          cTax = -Math.abs(outflow || netAmt);
          cTitle = rawDesc || title || "Imposta Capital Gain";
        } else if (/interessi/i.test(descBlob)) {
          cType = "INTEREST_PAYMENT";
          cAmount = netAmt;
          cTax = 0;
        }

        movements.push({
          date,
          category: "CASH",
          type: cType,
          assetClass: "",
          title: cTitle,
          isin,
          shares: 0,
          price: 0,
          amount: round2(cAmount),
          commission: 0,
          tax: round2(cTax),
          currency: "EUR",
          cashImpact: round2(cAmount + cTax),
          broker: rowBroker,
          sourcePreset: "fineco_conto",
          _srcIdx: i,
        });
        continue;
      }

      const { type, category } = inferTypeAndCategory(
        get("type"),
        get("category"),
        title,
        isin,
        shares,
        amount,
        rawDesc
      );
      const assetClass = inferAssetClass(get("assetClass"), title, isin, category);

      // Fineco Dossier Titoli: Controvalore is already in EUR, while Prezzo and Commissioni amministrato
      // are denominated in native Divisa (e.g. USD $12.95) with Cambio = EUR/Divisa.
      // Convert both unit price and commission to EUR so PMC, live quotes, and EUR fees stay exact!
      if (preset === "fineco_dossier" && rawCurrency !== "EUR") {
        if (price > 0 && fxRate > 0) {
          price = price / fxRate;
        } else if (shares !== 0 && amount !== 0) {
          price = Math.abs(amount / shares);
        }
        if (commission !== 0 && fxRate > 0) {
          commission = commission / fxRate;
        }
        currency = "EUR";
      }

      // Normalize signs to match canonical convention:
      // BUY: shares > 0, amount < 0, commission <= 0
      // SELL: shares < 0, amount > 0, commission <= 0, tax <= 0
      if (category === "TRADING") {
        if (type === "BUY") {
          shares = Math.abs(shares);
          if (amount > 0) amount = -amount;
        } else if (type === "SELL") {
          shares = -Math.abs(shares);
          if (amount < 0) amount = Math.abs(amount);
        }
        if (commission > 0) commission = -commission;
        if (price === 0 && shares !== 0 && amount !== 0) {
          price = Math.abs(amount / shares);
        } else if (amount === 0 && shares !== 0 && price > 0) {
          amount = type === "BUY" ? -(Math.abs(shares) * price) : Math.abs(shares) * price;
        }
      } else {
        // CASH movements (e.g. Fineco Dividendo includes eligible share count in Quantita -> zero out shares)
        if (type === "DIVIDEND") {
          shares = 0;
          if (amount < 0) amount = Math.abs(amount);
        } else if (type === "TAX_ADJUSTMENT") {
          shares = 0;
          if (amount > 0) amount = -amount;
        }
        if (commission > 0) commission = -commission;
        if (tax > 0 && (type === "INTEREST_PAYMENT" || type === "DIVIDEND")) tax = -tax;
      }

      if (cashImpact === null) {
        cashImpact = round2(amount + commission + tax);
      }

      if (!title) {
        if (type === "TRANSFER_INBOUND") title = "Bonifico in entrata";
        else if (type === "TRANSFER_OUTBOUND") title = "Prelievo / Bonifico in uscita";
        else if (type === "INTEREST_PAYMENT") title = "Interessi liquidità";
        else if (type === "DIVIDEND") title = isin || "Dividendo";
        else title = isin || type;
      }

      movements.push({
        date,
        category,
        type,
        assetClass,
        title,
        isin,
        shares,
        price,
        amount: round2(amount),
        commission: round2(commission),
        tax: round2(tax),
        currency,
        cashImpact: round2(cashImpact),
        broker: rowBroker,
        ...(rawCurrency !== "EUR" && fxRate > 0 ? { originalCurrency: rawCurrency, fxRate } : {}),
        _srcIdx: i,
      });
    }

    // For Fineco Movimenti Conto: pair same-day DIVIDEND + DIVIDEND_TAX on the same title into one enriched DIVIDEND row
    // so gross amount (+5.36) and withholding tax (-1.39) stay linked (net = +3.97) and deduplicate cleanly with Dossier Titoli!
    let finalMovements = movements;
    if (preset === "fineco_conto") {
      const pairedTaxIdx = new Set();
      const divAssetNorm = (t) =>
        String(t || "")
          .replace(/^(rit\.?\s*)?div\.?\s*(su\s*[\d.,]+\s*)?/i, "")
          .replace(/[^a-z0-9]/gi, "")
          .toUpperCase();
      movements.forEach((m, idx) => {
        if (m.type !== "DIVIDEND") return;
        const normA = divAssetNorm(m.title);
        for (let j = 0; j < movements.length; j++) {
          if (pairedTaxIdx.has(j)) continue;
          const tRow = movements[j];
          if (tRow.type !== "DIVIDEND_TAX") continue;
          if (tRow.date !== m.date || tRow.broker !== m.broker) continue;
          const normB = divAssetNorm(tRow.title);
          if (normA && normB && (normA.includes(normB) || normB.includes(normA))) {
            m.tax = round2((m.tax || 0) + (tRow.tax || 0));
            m.cashImpact = round2((m.amount || 0) + (m.tax || 0));
            pairedTaxIdx.add(j);
            break;
          }
        }
      });
      if (pairedTaxIdx.size > 0) {
        finalMovements = movements.filter((_, idx) => !pairedTaxIdx.has(idx));
      }
    }

    // Sort chronologically ascending; on the same date enforce BUY -> CONVERSION_OUT -> CONVERSION_IN -> SELL
    // (critical for newest-first exports like Fineco Movimenti Dossier Titoli and reverse-split conversions!)
    const sameDayPrio = (m) => {
      if (m.type === "BUY") return 1;
      if (m.type === "CONVERSION_OUT") return 2;
      if (m.type === "CONVERSION_IN") return 3;
      if (m.type === "SELL") return 4;
      return 5;
    };
    finalMovements.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      const pa = sameDayPrio(a);
      const pb = sameDayPrio(b);
      if (pa !== pb && (a.category === "CORPORATE_ACTION" || b.category === "CORPORATE_ACTION" || (a.isin && a.isin === b.isin))) {
        return pa - pb;
      }
      return a._srcIdx - b._srcIdx;
    });

    return finalMovements.map(({ _srcIdx, ...clean }) => clean);
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function exportToCSV(movements) {
    const headers = [
      "Data",
      "Categoria",
      "Tipo",
      "Asset Class",
      "Titolo",
      "ISIN",
      "Quote",
      "Prezzo",
      "Importo",
      "Commissione",
      "Tassa",
      "Valuta",
      "Impatto Cassa",
      "Banca",
    ];
    const escapeCell = (v) => {
      const s = String(v === null || v === undefined ? "" : v);
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    };
    const lines = [headers.join(",")];
    movements.forEach((m) => {
      lines.push(
        [
          m.date,
          m.category,
          m.type,
          m.assetClass || "",
          m.title,
          m.isin || "",
          m.shares ? m.shares.toFixed(6) : "",
          m.price ? m.price.toFixed(4) : "",
          m.amount.toFixed(2),
          m.commission.toFixed(2),
          m.tax.toFixed(2),
          m.currency || "EUR",
          m.cashImpact.toFixed(2),
          m.broker || DEFAULT_BROKER,
        ]
          .map(escapeCell)
          .join(",")
      );
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  function deduplicateMerge(existing, incoming) {
    const exactKeyOf = (m) =>
      `${m.broker || DEFAULT_BROKER}|${m.date}|${m.category}|${m.type}|${m.isin}|${Number(m.shares || 0).toFixed(6)}|${Number(m.amount || 0).toFixed(2)}|${Number(m.commission || 0).toFixed(2)}|${Number(m.tax || 0).toFixed(2)}`;
    const tradeKeyOf = (m) =>
      `${m.broker || DEFAULT_BROKER}|${m.date}|${m.category}|${m.type}|${m.isin}|${Number(m.shares || 0).toFixed(6)}`;

    // Multiset union: preserves legitimate identical same-day partial fills within the same file
    // while deduplicating overlapping exports. For TRADING rows, matches across exports even when one
    // file omits the Commissioni column or rounds FX Controvalore by <= 0.05 EUR, keeping the richer row!
    const merged = existing.slice();
    const existingTradeBuckets = {};
    const existingOtherCounts = {};

    merged.forEach((m, idx) => {
      if (m && m.category === "TRADING") {
        const tk = tradeKeyOf(m);
        if (!existingTradeBuckets[tk]) existingTradeBuckets[tk] = [];
        existingTradeBuckets[tk].push(idx);
      } else {
        const k = exactKeyOf(m);
        existingOtherCounts[k] = (existingOtherCounts[k] || 0) + 1;
      }
    });

    const consumedTradeIdx = new Set();
    const incomingOtherSeen = {};
    let added = 0;

    incoming.forEach((m) => {
      if (m && m.category === "TRADING") {
        const tk = tradeKeyOf(m);
        const candidates = existingTradeBuckets[tk] || [];
        let matchIdx = -1;
        for (let i = 0; i < candidates.length; i++) {
          const exIdx = candidates[i];
          if (consumedTradeIdx.has(exIdx)) continue;
          const ex = merged[exIdx];
          if (Math.abs((Number(ex.amount) || 0) - (Number(m.amount) || 0)) <= 0.05) {
            matchIdx = exIdx;
            break;
          }
        }
        if (matchIdx >= 0) {
          consumedTradeIdx.add(matchIdx);
          const ex = merged[matchIdx];
          const inHasFee = Math.abs(Number(m.commission) || 0) >= 0.005;
          const exHasTax = Math.abs(Number(ex.tax) || 0) >= 0.005;
          const inHasTax = Math.abs(Number(m.tax) || 0) >= 0.005;
          const feeChanged = inHasFee && Math.abs((Number(ex.commission) || 0) - (Number(m.commission) || 0)) >= 0.005;
          if (feeChanged || (!exHasTax && inHasTax)) {
            const nextFee = inHasFee ? m.commission : ex.commission;
            const nextTax = inHasTax ? m.tax : ex.tax;
            merged[matchIdx] = {
              ...ex,
              commission: nextFee,
              tax: nextTax,
              ...(m.originalCurrency ? { originalCurrency: m.originalCurrency } : {}),
              ...(m.fxRate ? { fxRate: m.fxRate } : {}),
              cashImpact: round2((ex.amount || 0) + (nextFee || 0) + (nextTax || 0)),
            };
          }
        } else {
          merged.push(m);
          added++;
        }
      } else if (m && m.type === "DIVIDEND") {
        // Cross-file Dividend deduplication: Dossier Titoli records net dividend (3.97, tax 0, with ISIN)
        // while Movimenti Conto records gross (+5.36) + withholding (-1.39) = net 3.97 (without ISIN).
        // Merge them into ONE enriched DIVIDEND record keeping ISIN + gross + tax!
        const inNet = round2((Number(m.amount) || 0) + (Number(m.tax) || 0));
        const tokensOf = (s) =>
          String(s || "")
            .toUpperCase()
            .replace(/[^A-Z0-9\s]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length >= 4);
        const inTokens = tokensOf(m.title);
        let divMatchIdx = -1;
        for (let i = 0; i < merged.length; i++) {
          const ex = merged[i];
          if (!ex || ex.type !== "DIVIDEND") continue;
          if ((ex.broker || DEFAULT_BROKER) !== (m.broker || DEFAULT_BROKER)) continue;
          if (ex.date !== m.date) continue;
          const exNet = round2((Number(ex.amount) || 0) + (Number(ex.tax) || 0));
          if (Math.abs(exNet - inNet) > 0.05) continue;
          const exTokens = tokensOf(ex.title);
          const sameIsin = ex.isin && m.isin && ex.isin === m.isin;
          const sharedToken = inTokens.some((w) => exTokens.includes(w));
          if (sameIsin || sharedToken || (!ex.isin && !m.isin)) {
            divMatchIdx = i;
            break;
          }
        }
        if (divMatchIdx >= 0) {
          const ex = merged[divMatchIdx];
          const inHasTaxSplit = Math.abs(Number(m.tax) || 0) >= 0.005;
          const exHasTaxSplit = Math.abs(Number(ex.tax) || 0) >= 0.005;
          merged[divMatchIdx] = {
            ...ex,
            isin: ex.isin || m.isin || "",
            title: ex.isin ? ex.title : m.title || ex.title,
            amount: inHasTaxSplit ? m.amount : exHasTaxSplit ? ex.amount : ex.amount,
            tax: inHasTaxSplit ? m.tax : exHasTaxSplit ? ex.tax : ex.tax,
            cashImpact: round2((inHasTaxSplit ? m.amount + m.tax : ex.amount + ex.tax)),
          };
        } else {
          const k = exactKeyOf(m);
          incomingOtherSeen[k] = (incomingOtherSeen[k] || 0) + 1;
          if (incomingOtherSeen[k] > (existingOtherCounts[k] || 0)) {
            merged.push(m);
            added++;
          }
        }
      } else {
        const k = exactKeyOf(m);
        incomingOtherSeen[k] = (incomingOtherSeen[k] || 0) + 1;
        if (incomingOtherSeen[k] > (existingOtherCounts[k] || 0)) {
          merged.push(m);
          added++;
        }
      }
    });

    const sameDayPrio = (m) => {
      if (m.type === "BUY") return 1;
      if (m.type === "CONVERSION_OUT") return 2;
      if (m.type === "CONVERSION_IN") return 3;
      if (m.type === "SELL") return 4;
      return 5;
    };
    merged.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      const pa = sameDayPrio(a);
      const pb = sameDayPrio(b);
      if (pa !== pb && (a.category === "CORPORATE_ACTION" || b.category === "CORPORATE_ACTION" || (a.isin && a.isin === b.isin))) {
        return pa - pb;
      }
      return 0;
    });
    return { merged, added };
  }

  TRApp.parser = {
    DEFAULT_BROKER,
    KNOWN_BROKERS,
    detectDelimiter,
    parseCSVGrid,
    parseExcelArrayBuffer,
    parseFinecoProfitLossWorkbook,
    deduplicateMergeOfficialPnl,
    parseFinecoZainettoWorkbook,
    deduplicateMergeOfficialTax,
    extractFinecoAccountBalanceFromRows,
    findHeaderRowIndex,
    normalizeGrid,
    parseLocaleNumber,
    parseDateISO,
    detectColumns,
    mapRowsToMovements,
    exportToCSV,
    deduplicateMerge,
  };
})(window);
