/* Trade Republic Analytics — Smart Multi-Format CSV Parser & Exporter */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const FIELD_ALIASES = {
    date: ["data", "date", "datum", "timestamp", "time", "data operazione", "execution date", "valuta data", "created"],
    category: ["categoria", "category", "kategorie", "gruppo", "group"],
    type: ["tipo", "type", "typ", "azione", "action", "event", "operazione", "side", "direction"],
    assetClass: ["asset class", "asset_class", "classe", "class", "strumento", "instrument", "asset type"],
    title: ["titolo", "title", "name", "nome", "descrizione", "description", "note", "asset", "security", "wertpapier", "subtitle"],
    isin: ["isin", "ticker", "symbol", "codice isin", "wkn"],
    shares: ["quote", "shares", "quantity", "qty", "quantità", "quantita", "anzahl", "stück", "stueck", "units"],
    price: ["prezzo", "price", "kurs", "unit price", "prezzo unitario", "execution price"],
    amount: ["importo", "amount", "value", "wert", "controvalore", "gross", "totale", "total", "betrag", "netto", "net"],
    commission: ["commissione", "commissioni", "commission", "fee", "fees", "gebühr", "gebuehr", "gebühren", "costi"],
    tax: ["tassa", "tasse", "imposta", "imposte", "tax", "taxes", "steuer", "steuern", "ritenuta"],
    currency: ["valuta", "currency", "währung", "waehrung", "ccy"],
    cashImpact: ["impatto cassa", "cash impact", "cash_impact", "impatto", "saldo variazione", "net cash"],
  };

  function detectDelimiter(text) {
    const firstLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 5);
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
      if (counts.length === 0 || counts[0] === 0) return;
      const consistent = counts.every((c) => c === counts[0]);
      const score = counts[0] * (consistent ? 10 : 1);
      if (score > bestScore && sample.includes(delim)) {
        bestScore = score;
        best = delim;
      }
    });
    return best;
  }

  function parseCSVGrid(text, delimiter) {
    const cleaned = text.replace(/^\uFEFF/, "");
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

  function parseLocaleNumber(raw) {
    if (raw === null || raw === undefined) return 0;
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
    let s = String(raw).trim();
    if (!s || s === "-" || s === "—" || s === "N/A") return 0;
    // Strip currency symbols, spaces, NBSP
    s = s.replace(/[€$£\s\u00A0]/g, "").replace(/EUR|USD|GBP/gi, "");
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
        // US: 1,234.56
        s = s.replace(/,/g, "");
      }
    } else if (lastComma > -1) {
      // Only commas: check if thousands or decimal
      const after = s.slice(lastComma + 1);
      const commaCount = (s.match(/,/g) || []).length;
      if (commaCount > 1 || (after.length === 3 && s.length > 4 && !s.startsWith("0,"))) {
        // Likely thousands separator unless clearly decimal like 4,470 -> wait: shares can have 3 or 6 decimals!
        // In Italian TR exports, comma is almost always decimal if single comma
        if (commaCount > 1) s = s.replace(/,/g, "");
        else s = s.replace(",", ".");
      } else {
        s = s.replace(",", ".");
      }
    }
    const val = parseFloat(s);
    if (!Number.isFinite(val)) return 0;
    return neg ? -Math.abs(val) : val;
  }

  function parseDateISO(raw) {
    if (!raw) return null;
    const s = String(raw).trim();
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

  function detectColumns(headers) {
    const normalized = headers.map((h) => String(h || "").toLowerCase().trim());
    const mapping = {};
    const used = new Set();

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
        if (aliases.some((a) => normalized[i].includes(a))) {
          mapping[field] = i;
          used.add(i);
          return;
        }
      }
    });

    // Determine detected format label
    let formatName = "Generic CSV";
    if (mapping.date !== undefined && mapping.category !== undefined && mapping.cashImpact !== undefined) {
      formatName = "Trade Republic / Movimenti_TR";
    } else if (mapping.date !== undefined && mapping.type !== undefined && mapping.isin !== undefined) {
      formatName = "Trade Republic Export (pytr / Official)";
    } else if (mapping.date !== undefined && mapping.amount !== undefined) {
      formatName = "Broker CSV";
    }

    return { mapping, formatName };
  }

  function inferTypeAndCategory(rawType, rawCat, title, isin, shares, amount) {
    const t = String(rawType || "").toUpperCase().trim();
    const c = String(rawCat || "").toUpperCase().trim();
    const ttl = String(title || "").toLowerCase();

    // Already normalized
    if (["BUY", "SELL", "TRANSFER_INBOUND", "TRANSFER_OUTBOUND", "INTEREST_PAYMENT", "DIVIDEND", "TAX_REFUND", "CARD_TRANSACTION"].includes(t)) {
      const cat = c || (t === "BUY" || t === "SELL" ? "TRADING" : "CASH");
      return { type: t, category: cat };
    }

    // Italian / German / English Trade Republic event strings
    if (/buy|acquisto|kauf|savings.?plan|piano.?accumulo|sparplan|trade.*buy/i.test(t) || (/buy|acquisto|kauf/i.test(ttl) && isin)) {
      return { type: "BUY", category: "TRADING" };
    }
    if (/sell|vendita|verkauf|trade.*sell/i.test(t) || (/sell|vendita|verkauf/i.test(ttl) && isin)) {
      return { type: "SELL", category: "TRADING" };
    }
    if (/interest|interessi|zinsen/i.test(t) || /interest|interessi|zinsen/i.test(ttl)) {
      return { type: "INTEREST_PAYMENT", category: "CASH" };
    }
    if (/dividend|dividendo|dividende|ausschüttung/i.test(t) || /dividend|dividendo/i.test(ttl)) {
      return { type: "DIVIDEND", category: "CASH" };
    }
    if (/deposit|bonifico.?in.?entrata|einzahlung|incoming|transfer_in|versamento|top.?up/i.test(t) || /bonifico.?in.?entrata|deposit|einzahlung/i.test(ttl)) {
      return { type: "TRANSFER_INBOUND", category: "CASH" };
    }
    if (/withdrawal|prelievo|auszahlung|outgoing|transfer_out|bonifico.?in.?uscita/i.test(t) || /prelievo|withdrawal|auszahlung/i.test(ttl)) {
      return { type: "TRANSFER_OUTBOUND", category: "CASH" };
    }
    if (/tax|impost|steuer/i.test(t)) {
      return { type: "TAX_ADJUSTMENT", category: "CASH" };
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

  function mapRowsToMovements(rows, mapping, skipHeader = true) {
    const startIdx = skipHeader ? 1 : 0;
    const movements = [];

    for (let i = startIdx; i < rows.length; i++) {
      const r = rows[i];
      if (!r || r.length === 0) continue;

      const get = (field) => (mapping[field] !== undefined && mapping[field] !== "" ? r[Number(mapping[field])] : "");
      const date = parseDateISO(get("date"));
      if (!date) continue; // skip invalid/total rows

      let title = String(get("title") || "").trim();
      let isin = String(get("isin") || "").trim().toUpperCase();
      // Extract ISIN from note/title if missing
      if (!isin && title) {
        const isinMatch = title.match(/\b([A-Z]{2}[A-Z0-9]{9}[0-9])\b/);
        if (isinMatch) isin = isinMatch[1];
      }

      let shares = parseLocaleNumber(get("shares"));
      let price = parseLocaleNumber(get("price"));
      let amount = parseLocaleNumber(get("amount"));
      let commission = parseLocaleNumber(get("commission"));
      let tax = parseLocaleNumber(get("tax"));
      const currency = String(get("currency") || "EUR").trim().toUpperCase() || "EUR";
      let cashImpact = get("cashImpact") !== "" ? parseLocaleNumber(get("cashImpact")) : null;

      const { type, category } = inferTypeAndCategory(get("type"), get("category"), title, isin, shares, amount);
      const assetClass = inferAssetClass(get("assetClass"), title, isin, category);

      // Normalize signs to match Movimenti_TR convention:
      // BUY: shares > 0, amount < 0, commission <= 0
      // SELL: shares < 0, amount > 0, commission <= 0, tax <= 0 (normally)
      if (category === "TRADING") {
        if (type === "BUY") {
          shares = Math.abs(shares);
          if (amount > 0) amount = -amount;
        } else if (type === "SELL") {
          shares = -Math.abs(shares);
          if (amount < 0) amount = Math.abs(amount);
        }
        if (commission > 0) commission = -commission;
        // Infer missing price or amount if possible
        if (price === 0 && shares !== 0 && amount !== 0) {
          price = Math.abs(amount / shares);
        } else if (amount === 0 && shares !== 0 && price > 0) {
          amount = type === "BUY" ? -(Math.abs(shares) * price) : Math.abs(shares) * price;
        }
      } else {
        if (commission > 0) commission = -commission;
        if (tax > 0 && type === "INTEREST_PAYMENT") tax = -tax;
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
      });
    }

    // Sort chronologically (stable)
    movements.sort((a, b) => a.date.localeCompare(b.date));
    return movements;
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
        ]
          .map(escapeCell)
          .join(",")
      );
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  function deduplicateMerge(existing, incoming) {
    const keyOf = (m) =>
      `${m.date}|${m.category}|${m.type}|${m.isin}|${m.shares.toFixed(6)}|${m.amount.toFixed(2)}|${m.commission.toFixed(2)}|${m.tax.toFixed(2)}`;
    const seen = new Set(existing.map(keyOf));
    const merged = existing.slice();
    let added = 0;
    incoming.forEach((m) => {
      const k = keyOf(m);
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(m);
        added++;
      }
    });
    merged.sort((a, b) => a.date.localeCompare(b.date));
    return { merged, added };
  }

  TRApp.parser = {
    detectDelimiter,
    parseCSVGrid,
    parseLocaleNumber,
    parseDateISO,
    detectColumns,
    mapRowsToMovements,
    exportToCSV,
    deduplicateMerge,
  };
})(window);
