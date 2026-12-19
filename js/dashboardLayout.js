/* Trade Republic Analytics — Customizable Drag-and-Drop Dashboard Layout Manager */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const STORAGE_KEY = "tr_analytics_dashboard_layout_v1";

  const DEFAULT_KPIS = [
    "netGain",
    "stockReturn",
    "etfReturn",
    "winRate",
    "invested",
    "interest",
    "dividends",
    "feesTaxes",
    "otherTaxes",
    "cashEst",
  ];

  const DEFAULT_CHARTS = [
    "equity",
    "returnLine",
    "monthlyBar",
    "waterfall",
    "allocation",
    "sectorAllocation",
    "etfQuote",
  ];

  const KPI_CATALOG_META = {
    netGain: {
      it: ["Guadagno Netto Realizzato", "Profitto netto da operazioni chiuse al netto di tasse e commissioni"],
      en: ["Realized Net Profit", "Net profit from closed trades after fees & taxes"],
      primary: true,
    },
    stockReturn: {
      it: ["Rendimento Netto Azioni", "Rendimento % netto sul costo di carico chiuso"],
      en: ["Net Stock Return", "Net % return on closed cost basis"],
      primary: true,
    },
    etfReturn: {
      it: ["Rendimento Virtuale ETF", "Rendimento attuale degli ETF rispetto al PMC"],
      en: ["Virtual ETF Return", "Current ETF return vs average cost"],
      primary: true,
    },
    winRate: {
      it: ["% Operazioni in Profitto", "Percentuale di chiusure positive sul totale chiuse"],
      en: ["Win Rate", "Percentage of profitable closed trades"],
      primary: true,
    },
    invested: {
      it: ["Capitale Investito Aperto", "Capitale attualmente allocato su Azioni ed ETF"],
      en: ["Open Invested Capital", "Capital currently allocated to Stocks & ETFs"],
      primary: false,
    },
    interest: {
      it: ["Interessi Liquidità Netti", "Interessi sulla liquidità al netto delle imposte"],
      en: ["Net Cash Interest", "Cash interest net of withholding tax"],
      primary: false,
    },
    dividends: {
      it: ["Dividendi Netti", "Dividendi azionari accreditati nel periodo al netto delle ritenute"],
      en: ["Net Dividends", "Stock dividends credited in period net of withholding taxes"],
      primary: false,
    },
    feesTaxes: {
      it: ["Commissioni & Tasse Trading", "Impatto complessivo di commissioni pagate e tasse trading"],
      en: ["Trading Fees & Taxes", "Total paid commissions and trading taxes"],
      primary: false,
    },
    otherTaxes: {
      it: ["Tobin Tax & Bolli", "Imposta di bollo dossier titoli, bollo conto e Tobin Tax"],
      en: ["Tobin Tax & Stamp Duty", "Securities stamp duty, account stamp duty, and Tobin Tax"],
      primary: false,
    },
    cashEst: {
      it: ["Liquidità Stimata", "Saldo cassa stimato a partire da tutti i movimenti"],
      en: ["Estimated Cash", "Estimated cash balance from ledger movements"],
      primary: false,
    },
    // Extra optional KPIs
    unrealizedPl: {
      it: ["P&L Non Realizzato Aperto", "Profitto o perdita virtuale sul portafoglio aperto (aggiornato dai prezzi)"],
      en: ["Open Unrealized P&L", "Floating profit or loss across open holdings"],
      primary: false,
      extra: true,
    },
    grossGain: {
      it: ["Guadagno Lordo Realizzato", "Profitto lordo prima di commissioni e imposte (in Blu)"],
      en: ["Realized Gross Profit", "Gross profit before fees and taxes (Blue)"],
      primary: false,
      extra: true,
    },
    totalNetAll: {
      it: ["Guadagno Totale Netto (Trading + Interessi)", "Somma del netto da trading e degli interessi liquidità"],
      en: ["Total Net Return (Trading + Interest)", "Combined net profit from trading and cash interest"],
      primary: false,
      extra: true,
    },
    expectancy: {
      it: ["Expectancy Media / Trade", "Guadagno netto medio per singola operazione chiusa"],
      en: ["Avg Expectancy / Trade", "Average net profit per closed trade"],
      primary: false,
      extra: true,
    },
    avgHolding: {
      it: ["Holding Time Medio", "Durata media in giorni delle posizioni chiuse"],
      en: ["Avg Holding Time", "Average holding duration in days for closed trades"],
      primary: false,
      extra: true,
    },
    deposits: {
      it: ["Bonifici in Entrata", "Totale versamenti effettuati sul conto nel periodo"],
      en: ["Inbound Transfers", "Total deposits in selected period"],
      primary: false,
      extra: true,
    },
    closedCount: {
      it: ["Operazioni Chiuse", "Numero totale di chiusure con dettaglio vinte / pari / perse"],
      en: ["Closed Trades Count", "Total closed trades broken down by win / flat / loss"],
      primary: false,
      extra: true,
    },
    maxDrawdown: {
      it: ["Max Drawdown Realizzato", "Massima flessione picco-valle sulla curva equity chiusa"],
      en: ["Max Realized Drawdown", "Largest peak-to-trough drop on realized equity"],
      primary: false,
      extra: true,
    },
  };

  const CHART_CATALOG_META = {
    equity: {
      it: ["Curva Equity: Guadagno Lordo vs Netto (€)", "Crescita dei profitti realizzati trade dopo trade e fascia costi"],
      en: ["Equity Curve: Cumulative Gross vs Net (€)", "Realized profit growth trade by trade with fee/tax band"],
    },
    returnLine: {
      it: ["Rendimento Netto Azioni (%) vs ETF (%)", "Confronto percentuale nel tempo tra Azioni ed ETF"],
      en: ["Net Stock Return (%) vs ETF Return (%)", "Percentage return comparison over time"],
    },
    monthlyBar: {
      it: ["Andamento Mensile: Netto vs Costi (€)", "Barre mensili di guadagno netto rispetto a commissioni + tasse"],
      en: ["Monthly Breakdown: Net vs Costs (€)", "Monthly net profit compared to commissions & taxes"],
    },
    waterfall: {
      it: ["Waterfall: Dal Lordo al Netto (€)", "Impatto sequenziale di commissioni e imposte sulle chiusure"],
      en: ["Waterfall: Gross to Net Bridge (€)", "Sequential impact of fees and taxes on closed trades"],
    },
    allocation: {
      it: ["Allocazione Attuale Portafoglio", "Diagramma a torta con palette colori per settore e dettaglio per titolo"],
      en: ["Current Portfolio Allocation", "Donut chart with sector color families and per-holding breakdown"],
    },
    sectorAllocation: {
      it: ["Allocazione Settoriale (%)", "Peso percentuale del portafoglio aperto suddiviso per settore di appartenenza"],
      en: ["Sector Allocation (%)", "Open portfolio percentage breakdown grouped by market sector"],
    },
    etfQuote: {
      it: ["Quotazione ETF di Riferimento", "Widget interattivo per modificare il prezzo attuale dell'ETF"],
      en: ["Reference ETF Quote", "Interactive widget to update live ETF quote"],
    },
    // Extra optional charts/widgets
    isinBar: {
      it: ["Guadagno Netto per Titolo / ISIN (€)", "Barre orizzontali ordinate per individuare i titoli migliori e peggiori"],
      en: ["Net Profit by Asset / ISIN (€)", "Ranked horizontal bars spotting top winners and laggards"],
      extra: true,
    },
    tradePl: {
      it: ["P&L per Singola Operazione Chiusa (€)", "Barre cronologiche per ogni chiusura con linea della media (Expectancy)"],
      en: ["Per-Trade Closed Net P&L (€)", "Chronological bars per closed trade with Expectancy line"],
      extra: true,
    },
    openTop: {
      it: ["Riepilogo Rapido Posizioni Aperte", "Mini-tabella compatta con quote, PMC e P&L non realizzato live"],
      en: ["Quick Open Positions Summary", "Compact mini-table with shares, PMC and live unrealized P&L"],
      extra: true,
    },
    capitalArea: {
      it: ["Andamento Capitale Investito (Azioni vs ETF)", "Esposizione netta cumulata nel tempo tra Azioni ed ETF"],
      en: ["Invested Capital Over Time (Stocks vs ETF)", "Cumulative net exposure over time"],
      extra: true,
    },
  };

  let layoutState = {
    kpis: DEFAULT_KPIS.slice(),
    charts: DEFAULT_CHARTS.slice(),
  };

  let editMode = false;
  let dragState = { zone: null, id: null };
  let pickerZone = "kpi";
  let onChangeCb = null;

  function loadLayout() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.kpis) && Array.isArray(parsed.charts)) {
        const validKpis = parsed.kpis.filter((id) => Boolean(KPI_CATALOG_META[id]));
        const validCharts = parsed.charts.filter((id) => Boolean(CHART_CATALOG_META[id]));
        // Smoothly add the new default Sector Allocation chart for users migrating from layout v1
        if ((parsed.version || 1) < 2 && !validCharts.includes("sectorAllocation")) {
          const allocIdx = validCharts.indexOf("allocation");
          if (allocIdx >= 0) validCharts.splice(allocIdx + 1, 0, "sectorAllocation");
          else validCharts.push("sectorAllocation");
        }
        // Smoothly add auto-contextual Dividends & Tobin/Stamp Duty KPIs for users migrating from layout v2
        if ((parsed.version || 1) < 3) {
          if (!validKpis.includes("dividends")) {
            const intIdx = validKpis.indexOf("interest");
            if (intIdx >= 0) validKpis.splice(intIdx + 1, 0, "dividends");
            else validKpis.push("dividends");
          }
          if (!validKpis.includes("otherTaxes")) {
            const feeIdx = validKpis.indexOf("feesTaxes");
            if (feeIdx >= 0) validKpis.splice(feeIdx + 1, 0, "otherTaxes");
            else validKpis.push("otherTaxes");
          }
        }
        layoutState = {
          kpis: validKpis,
          charts: validCharts,
        };
        if ((parsed.version || 1) < 3) saveLayout();
      }
    } catch {
      layoutState = { kpis: DEFAULT_KPIS.slice(), charts: DEFAULT_CHARTS.slice() };
    }
  }

  function saveLayout() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, ...layoutState }));
  }

  function resetLayout() {
    layoutState = { kpis: DEFAULT_KPIS.slice(), charts: DEFAULT_CHARTS.slice() };
    localStorage.removeItem(STORAGE_KEY);
    if (onChangeCb) onChangeCb();
  }

  function isDefaultLayout() {
    return (
      JSON.stringify(layoutState.kpis) === JSON.stringify(DEFAULT_KPIS) &&
      JSON.stringify(layoutState.charts) === JSON.stringify(DEFAULT_CHARTS)
    );
  }

  function reorderInZone(zone, fromId, toId) {
    const arr = zone === "kpi" ? layoutState.kpis : layoutState.charts;
    const fromIdx = arr.indexOf(fromId);
    const toIdx = arr.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    saveLayout();
    if (onChangeCb) onChangeCb();
  }

  function stepMoveInZone(zone, id, delta) {
    const arr = zone === "kpi" ? layoutState.kpis : layoutState.charts;
    const idx = arr.indexOf(id);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= arr.length) return;
    const [moved] = arr.splice(idx, 1);
    arr.splice(nextIdx, 0, moved);
    saveLayout();
    if (onChangeCb) onChangeCb();
  }

  function removeCard(zone, id) {
    if (zone === "kpi") {
      layoutState.kpis = layoutState.kpis.filter((x) => x !== id);
    } else {
      layoutState.charts = layoutState.charts.filter((x) => x !== id);
    }
    saveLayout();
    if (onChangeCb) onChangeCb();
  }

  function addCard(zone, id) {
    const arr = zone === "kpi" ? layoutState.kpis : layoutState.charts;
    if (!arr.includes(id)) {
      arr.push(id);
      saveLayout();
      if (onChangeCb) onChangeCb();
    }
  }

  function attachZoneDnD(containerEl, zone) {
    if (!containerEl) return;
    containerEl.querySelectorAll("[data-card-id]").forEach((card) => {
      const id = card.getAttribute("data-card-id");
      card.setAttribute("draggable", editMode ? "true" : "false");

      card.addEventListener("dragstart", (e) => {
        if (!editMode) {
          e.preventDefault();
          return;
        }
        dragState = { zone, id };
        card.classList.add("is-dragging");
        e.dataTransfer.effectAllowed = "move";
        try {
          e.dataTransfer.setData("text/plain", `${zone}:${id}`);
        } catch {}
      });

      card.addEventListener("dragend", () => {
        card.classList.remove("is-dragging");
        containerEl.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
        dragState = { zone: null, id: null };
      });

      card.addEventListener("dragover", (e) => {
        if (!editMode || dragState.zone !== zone || dragState.id === id) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        card.classList.add("drag-over");
      });

      card.addEventListener("dragleave", () => {
        card.classList.remove("drag-over");
      });

      card.addEventListener("drop", (e) => {
        if (!editMode || dragState.zone !== zone || !dragState.id || dragState.id === id) return;
        e.preventDefault();
        card.classList.remove("drag-over");
        reorderInZone(zone, dragState.id, id);
      });
    });
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildEditControlsHtml(zone, id, idx, total) {
    if (!editMode) return "";
    const lang = TRApp.i18n ? TRApp.i18n.getLang() : "it";
    return `
      <div class="card-edit-bar" data-no-drag="true">
        <span class="drag-handle" title="${lang === "en" ? "Drag to reorder" : "Trascina per spostare"}">⋮⋮</span>
        <div class="card-edit-btns">
          <button type="button" class="card-mini-btn js-dash-move" data-zone="${zone}" data-id="${id}" data-delta="-1" ${idx === 0 ? "disabled" : ""} title="${lang === "en" ? "Move earlier" : "Sposta prima"}">‹</button>
          <button type="button" class="card-mini-btn js-dash-move" data-zone="${zone}" data-id="${id}" data-delta="1" ${idx === total - 1 ? "disabled" : ""} title="${lang === "en" ? "Move later" : "Sposta dopo"}">›</button>
          <button type="button" class="card-mini-btn card-mini-remove js-dash-remove" data-zone="${zone}" data-id="${id}" title="${lang === "en" ? "Remove card" : "Rimuovi card"}">×</button>
        </div>
      </div>`;
  }

  function openAddCardModal(zone) {
    pickerZone = zone;
    renderAddCardModal();
    const modal = document.getElementById("addCardModal");
    if (modal) {
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
    }
  }

  function closeAddCardModal() {
    const modal = document.getElementById("addCardModal");
    if (modal) {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    }
  }

  function renderAddCardModal() {
    const lang = TRApp.i18n ? TRApp.i18n.getLang() : "it";
    const isKpi = pickerZone === "kpi";
    const catalog = isKpi ? KPI_CATALOG_META : CHART_CATALOG_META;
    const activeIds = isKpi ? layoutState.kpis : layoutState.charts;

    const titleEl = document.getElementById("addCardModalTitle");
    const subEl = document.getElementById("addCardModalSub");
    const listEl = document.getElementById("addCardModalList");
    if (!listEl) return;

    if (titleEl) {
      titleEl.textContent = isKpi
        ? lang === "en"
          ? "Add KPI Cards"
          : "Aggiungi Riquadri KPI"
        : lang === "en"
        ? "Add Charts & Widgets"
        : "Aggiungi Grafici e Widget";
    }
    if (subEl) {
      subEl.textContent = isKpi
        ? lang === "en"
          ? "Choose numeric metrics to display in the top KPI zone."
          : "Scegli i riquadri numerici da aggiungere nell'area KPI superiore."
        : lang === "en"
        ? "Choose charts or widgets to display in the visual analytics zone."
        : "Scegli i grafici o widget da aggiungere nell'area grafici sottostante.";
    }

    listEl.innerHTML = Object.keys(catalog)
      .map((id) => {
        const meta = catalog[id];
        const [label, desc] = meta[lang] || meta.it;
        const already = activeIds.includes(id);
        const extraTag = meta.extra
          ? `<span class="badge badge-purple">${lang === "en" ? "New" : "Extra"}</span>`
          : "";
        return `
        <div class="picker-card ${already ? "is-added" : ""}">
          <div class="picker-card-info">
            <div class="picker-card-title">${escapeHtml(label)} ${extraTag}</div>
            <div class="picker-card-desc">${escapeHtml(desc)}</div>
          </div>
          ${
            already
              ? `<button type="button" class="btn btn-ghost btn-sm js-picker-remove" data-zone="${pickerZone}" data-id="${id}">${lang === "en" ? "Remove" : "Rimuovi"}</button>`
              : `<button type="button" class="btn btn-primary btn-sm js-picker-add" data-zone="${pickerZone}" data-id="${id}">+ ${lang === "en" ? "Add" : "Aggiungi"}</button>`
          }
        </div>`;
      })
      .join("");
  }

  function init(onChange) {
    onChangeCb = onChange;
    loadLayout();

    const btnToggle = document.getElementById("btnToggleDashEdit");
    const btnAddKpi = document.getElementById("btnAddKpiCard");
    const btnAddChart = document.getElementById("btnAddChartCard");
    const btnReset = document.getElementById("btnResetDashLayout");
    const btnClosePicker = document.getElementById("btnCloseAddCardModal");
    const btnDonePicker = document.getElementById("btnDoneAddCardModal");
    const modal = document.getElementById("addCardModal");

    if (btnToggle) {
      btnToggle.addEventListener("click", () => {
        editMode = !editMode;
        if (onChangeCb) onChangeCb();
      });
    }
    if (btnAddKpi) btnAddKpi.addEventListener("click", () => openAddCardModal("kpi"));
    if (btnAddChart) btnAddChart.addEventListener("click", () => openAddCardModal("chart"));
    if (btnReset) {
      btnReset.addEventListener("click", () => {
        resetLayout();
      });
    }
    if (btnClosePicker) btnClosePicker.addEventListener("click", closeAddCardModal);
    if (btnDonePicker) btnDonePicker.addEventListener("click", closeAddCardModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeAddCardModal();
      });
    }

    document.addEventListener("click", (e) => {
      const rmBtn = e.target.closest(".js-dash-remove");
      if (rmBtn) {
        removeCard(rmBtn.getAttribute("data-zone"), rmBtn.getAttribute("data-id"));
        return;
      }
      const mvBtn = e.target.closest(".js-dash-move");
      if (mvBtn) {
        stepMoveInZone(mvBtn.getAttribute("data-zone"), mvBtn.getAttribute("data-id"), Number(mvBtn.getAttribute("data-delta")));
        return;
      }
      const addBtn = e.target.closest(".js-picker-add");
      if (addBtn) {
        addCard(addBtn.getAttribute("data-zone"), addBtn.getAttribute("data-id"));
        renderAddCardModal();
        return;
      }
      const pRmBtn = e.target.closest(".js-picker-remove");
      if (pRmBtn) {
        removeCard(pRmBtn.getAttribute("data-zone"), pRmBtn.getAttribute("data-id"));
        renderAddCardModal();
      }
    });
  }

  TRApp.dashboardLayout = {
    init,
    getLayout: () => layoutState,
    isEditMode: () => editMode,
    isDefaultLayout,
    resetLayout,
    attachZoneDnD,
    buildEditControlsHtml,
    openAddCardModal,
    DEFAULT_KPIS,
    DEFAULT_CHARTS,
  };
})(window);
