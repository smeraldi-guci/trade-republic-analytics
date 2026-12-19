/* Trade Republic Analytics — Interactive Bespoke SVG Charts (Zero-Dependency) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs).forEach((k) => {
      if (attrs[k] !== undefined && attrs[k] !== null) {
        el.setAttribute(k, String(attrs[k]));
      }
    });
    return el;
  }

  function niceTicks(minVal, maxVal, targetCount = 5) {
    if (minVal === maxVal) {
      if (minVal === 0) return [0, 0.25, 0.5, 0.75, 1];
      minVal = Math.min(0, minVal * 0.8);
      maxVal = Math.max(0, maxVal * 1.2);
    }
    const range = maxVal - minVal;
    const rawStep = range / Math.max(1, targetCount - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(Math.abs(rawStep) || 1)));
    const norm = rawStep / mag;
    let step;
    if (norm <= 1.2) step = 1 * mag;
    else if (norm <= 2.2) step = 2 * mag;
    else if (norm <= 2.8) step = 2.5 * mag;
    else if (norm <= 5.5) step = 5 * mag;
    else step = 10 * mag;

    const lo = Math.floor(minVal / step) * step;
    const hi = Math.ceil(maxVal / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step * 0.001; v += step) {
      ticks.push(Math.round(v * 1e6) / 1e6);
    }
    return ticks;
  }

  function formatShortDate(iso) {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}`;
  }

  function ensureTooltip(container) {
    let tip = container.querySelector(".chart-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tooltip";
      container.appendChild(tip);
    }
    return tip;
  }

  function positionTooltip(container, tip, clientX, clientY) {
    const rect = container.getBoundingClientRect();
    let left = clientX - rect.left + 14;
    let top = clientY - rect.top - 12;
    const tipRect = tip.getBoundingClientRect();
    if (left + tipRect.width > rect.width - 8) {
      left = clientX - rect.left - tipRect.width - 14;
    }
    if (top < 6) top = 6;
    if (top + tipRect.height > rect.height - 6) {
      top = Math.max(6, rect.height - tipRect.height - 6);
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function renderEmpty(container, message) {
    container.innerHTML = `<div class="chart-empty">${message}</div>`;
  }

  /* 1. Area Chart — Invested Capital Over Time (Stocks vs ETF, or Stocks-only if no ETFs) */
  function renderCapitalAreaChart(container, data, i18n, opts = {}) {
    container.innerHTML = "";
    if (!data || data.length === 0) {
      renderEmpty(container, i18n.t("noOpenPositions"));
      return;
    }
    const showEtf = opts.showEtf !== false;

    const W = 640;
    const H = 285;
    const pad = { top: 20, right: 20, bottom: 44, left: 68 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxVal = Math.max(100, ...data.map((d) => (showEtf ? Math.max(d.stocks, d.etf) : d.stocks)));
    const ticks = niceTicks(0, maxVal * 1.12, 5);
    const yMax = ticks[ticks.length - 1] || 100;

    const xAt = (i) => pad.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const yAt = (v) => pad.top + plotH - (v / yMax) * plotH;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    const defs = svgEl("defs");

    const gradStocks = svgEl("linearGradient", { id: "gradStocks", x1: "0", y1: "0", x2: "0", y2: "1" });
    gradStocks.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#2563eb", "stop-opacity": "0.32" }));
    gradStocks.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#2563eb", "stop-opacity": "0.02" }));
    defs.appendChild(gradStocks);

    const gradEtf = svgEl("linearGradient", { id: "gradEtf", x1: "0", y1: "0", x2: "0", y2: "1" });
    gradEtf.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#10b981", "stop-opacity": "0.35" }));
    gradEtf.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#10b981", "stop-opacity": "0.03" }));
    defs.appendChild(gradEtf);
    svg.appendChild(defs);

    // Gridlines & Y labels
    ticks.forEach((v) => {
      const y = yAt(v);
      svg.appendChild(svgEl("line", { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: "chart-grid" }));
      const txt = svgEl("text", { x: pad.left - 10, y: y + 4, "text-anchor": "end", class: "chart-axis-text" });
      txt.textContent = i18n.formatCurrency(v).replace(/,00\s*€/, " €").replace(/€\s*([0-9.,]+)\.00/, "€$1");
      svg.appendChild(txt);
    });

    // Area & line builders
    const buildPath = (key, closeArea) => {
      const pts = data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d[key]).toFixed(1)}`);
      if (!closeArea) return "M" + pts.join(" L");
      return `M${xAt(0).toFixed(1)},${yAt(0).toFixed(1)} L${pts.join(" L")} L${xAt(data.length - 1).toFixed(1)},${yAt(0).toFixed(1)} Z`;
    };

    svg.appendChild(svgEl("path", { d: buildPath("stocks", true), fill: "url(#gradStocks)" }));
    if (showEtf) svg.appendChild(svgEl("path", { d: buildPath("etf", true), fill: "url(#gradEtf)" }));
    svg.appendChild(svgEl("path", { d: buildPath("stocks", false), fill: "none", stroke: "#2563eb", "stroke-width": 2.4, "stroke-linejoin": "round" }));
    if (showEtf) svg.appendChild(svgEl("path", { d: buildPath("etf", false), fill: "none", stroke: "#10b981", "stroke-width": 2.4, "stroke-linejoin": "round" }));

    // X-axis labels (up to 6 evenly spaced)
    const labelStep = Math.max(1, Math.ceil(data.length / 6));
    data.forEach((d, i) => {
      if (i % labelStep === 0 || i === data.length - 1) {
        const txt = svgEl("text", { x: xAt(i), y: H - pad.bottom + 18, "text-anchor": "middle", class: "chart-axis-text" });
        txt.textContent = formatShortDate(d.date);
        svg.appendChild(txt);
      }
    });

    // Hover crosshair + dots
    const hoverLine = svgEl("line", { y1: pad.top, y2: pad.top + plotH, class: "chart-hover-line", opacity: 0 });
    const dotStock = svgEl("circle", { r: 4.5, fill: "#2563eb", stroke: "#fff", "stroke-width": 2, opacity: 0 });
    const dotEtf = svgEl("circle", { r: 4.5, fill: "#10b981", stroke: "#fff", "stroke-width": 2, opacity: 0 });
    svg.appendChild(hoverLine);
    svg.appendChild(dotStock);
    svg.appendChild(dotEtf);

    // Legend
    const legY = H - 8;
    const legItems = showEtf
      ? [
          { label: `${i18n.t("stocksLabel")} (€)`, color: "#2563eb", x: W / 2 - 90 },
          { label: `${i18n.t("etfLabel")} (€)`, color: "#10b981", x: W / 2 + 20 },
        ]
      : [{ label: `${i18n.t("stocksLabel")} (€)`, color: "#2563eb", x: W / 2 - 40 }];
    legItems.forEach((item) => {
      svg.appendChild(svgEl("rect", { x: item.x, y: legY - 8, width: 10, height: 10, rx: 3, fill: item.color }));
      const t = svgEl("text", { x: item.x + 15, y: legY + 1, class: "chart-legend-text" });
      t.textContent = item.label;
      svg.appendChild(t);
    });

    // Interactive overlay
    const overlay = svgEl("rect", { x: pad.left, y: pad.top, width: plotW, height: plotH, fill: "transparent", style: "cursor:crosshair" });
    svg.appendChild(overlay);
    container.appendChild(svg);
    const tip = ensureTooltip(container);

    overlay.addEventListener("mousemove", (e) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * W;
      let nearest = 0;
      let minDist = Infinity;
      data.forEach((_, i) => {
        const dist = Math.abs(xAt(i) - svgX);
        if (dist < minDist) {
          minDist = dist;
          nearest = i;
        }
      });
      const pt = data[nearest];
      const cx = xAt(nearest);
      hoverLine.setAttribute("x1", cx);
      hoverLine.setAttribute("x2", cx);
      hoverLine.setAttribute("opacity", "1");
      dotStock.setAttribute("cx", cx);
      dotStock.setAttribute("cy", yAt(pt.stocks));
      dotStock.setAttribute("opacity", "1");
      if (showEtf) {
        dotEtf.setAttribute("cx", cx);
        dotEtf.setAttribute("cy", yAt(pt.etf));
        dotEtf.setAttribute("opacity", "1");
      }

      tip.innerHTML = `
        <div class="tip-date">${pt.date}</div>
        <div class="tip-row"><span class="tip-dot" style="background:#2563eb"></span>${i18n.t("stocksLabel")}: <strong>${i18n.formatCurrency(pt.stocks)}</strong></div>
        ${showEtf ? `<div class="tip-row"><span class="tip-dot" style="background:#10b981"></span>${i18n.t("etfLabel")}: <strong>${i18n.formatCurrency(pt.etf)}</strong></div>` : ""}
      `;
      tip.classList.add("visible");
      positionTooltip(container, tip, e.clientX, e.clientY);
    });

    overlay.addEventListener("mouseleave", () => {
      hoverLine.setAttribute("opacity", "0");
      dotStock.setAttribute("opacity", "0");
      dotEtf.setAttribute("opacity", "0");
      tip.classList.remove("visible");
    });
  }

  /* 1b. Equity Curve — Cumulative Realized Profit (Gross vs Net EUR) */
  function renderEquityCurveChart(container, data, i18n) {
    container.innerHTML = "";
    if (!data || data.length === 0) {
      renderEmpty(container, i18n.t("noClosedTrades"));
      return;
    }

    const W = 640;
    const H = 285;
    const pad = { top: 24, right: 88, bottom: 44, left: 68 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const allVals = data.flatMap((d) => [d.cumGross, d.cumNet, 0]);
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const spread = Math.max(20, rawMax - rawMin);
    const ticks = niceTicks(rawMin < 0 ? rawMin - spread * 0.16 : 0, rawMax > 0 ? rawMax + spread * 0.16 : 0, 5);
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];

    const xAt = (i) => pad.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const yAt = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
    const zeroY = yAt(0);

    const last = data[data.length - 1];
    const netColor = last.cumNet >= 0 ? "#0e9d58" : "#da4437";
    const grossColor = last.cumGross >= 0 ? "#1a72e7" : "#da4437";

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    const defs = svgEl("defs");

    const gradNet = svgEl("linearGradient", { id: "gradEquityNet", x1: "0", y1: "0", x2: "0", y2: "1" });
    gradNet.appendChild(svgEl("stop", { offset: "0%", "stop-color": netColor, "stop-opacity": "0.28" }));
    gradNet.appendChild(svgEl("stop", { offset: "100%", "stop-color": netColor, "stop-opacity": "0.02" }));
    defs.appendChild(gradNet);
    svg.appendChild(defs);

    // Gridlines & Y labels
    ticks.forEach((v) => {
      const y = yAt(v);
      const isZero = Math.abs(v) < 1e-9;
      svg.appendChild(
        svgEl("line", {
          x1: pad.left,
          x2: W - pad.right,
          y1: y,
          y2: y,
          class: isZero ? "chart-zero-line" : "chart-grid",
        })
      );
      const txt = svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis-text" });
      txt.textContent = i18n.formatCurrency(v).replace(/,00\s*€/, " €");
      svg.appendChild(txt);
    });

    const buildLine = (key) => "M" + data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d[key]).toFixed(1)}`).join(" L");

    // Translucent gap band between Gross and Net (shows fees + taxes impact over time)
    const upperPts = data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.cumGross).toFixed(1)}`);
    const lowerPts = data.slice().reverse().map((d, revI) => {
      const i = data.length - 1 - revI;
      return `${xAt(i).toFixed(1)},${yAt(d.cumNet).toFixed(1)}`;
    });
    svg.appendChild(
      svgEl("path", {
        d: `M${upperPts.join(" L")} L${lowerPts.join(" L")} Z`,
        fill: "#d97706",
        "fill-opacity": "0.11",
      })
    );

    // Net area fill to zero line
    const netPts = data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.cumNet).toFixed(1)}`);
    svg.appendChild(
      svgEl("path", {
        d: `M${xAt(0).toFixed(1)},${zeroY.toFixed(1)} L${netPts.join(" L")} L${xAt(data.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`,
        fill: "url(#gradEquityNet)",
      })
    );

    // Gross dashed line & Net solid line
    svg.appendChild(
      svgEl("path", {
        d: buildLine("cumGross"),
        fill: "none",
        stroke: grossColor,
        "stroke-width": 2.2,
        "stroke-dasharray": "5,4",
        "stroke-linejoin": "round",
      })
    );
    svg.appendChild(
      svgEl("path", {
        d: buildLine("cumNet"),
        fill: "none",
        stroke: netColor,
        "stroke-width": 2.8,
        "stroke-linejoin": "round",
      })
    );

    // Trade dots when concise
    if (data.length <= 35) {
      data.forEach((d, i) => {
        if (d.isOrigin) return;
        svg.appendChild(svgEl("circle", { cx: xAt(i), cy: yAt(d.cumGross), r: 3, fill: grossColor }));
        svg.appendChild(svgEl("circle", { cx: xAt(i), cy: yAt(d.cumNet), r: 3.6, fill: netColor, stroke: "#fff", "stroke-width": 1.3 }));
      });
    }

    // Endpoint callout pills
    const lastX = xAt(data.length - 1);
    let yGrossEnd = yAt(last.cumGross);
    let yNetEnd = yAt(last.cumNet);
    if (Math.abs(yGrossEnd - yNetEnd) < 18) {
      if (yGrossEnd <= yNetEnd) {
        yGrossEnd -= 9;
        yNetEnd += 9;
      } else {
        yNetEnd -= 9;
        yGrossEnd += 9;
      }
    }

    const drawEndPill = (cx, cy, labelCy, text, color) => {
      svg.appendChild(svgEl("circle", { cx, cy, r: 4.8, fill: color, stroke: "#fff", "stroke-width": 2 }));
      svg.appendChild(svgEl("rect", { x: cx + 7, y: labelCy - 9, width: 76, height: 18, rx: 5, fill: color }));
      const t = svgEl("text", { x: cx + 45, y: labelCy + 3.5, "text-anchor": "middle", fill: "#ffffff", "font-size": "9.8", "font-weight": "700" });
      t.textContent = text;
      svg.appendChild(t);
    };

    drawEndPill(lastX, yAt(last.cumGross), yGrossEnd, i18n.formatCurrency(last.cumGross), grossColor);
    drawEndPill(lastX, yAt(last.cumNet), yNetEnd, i18n.formatCurrency(last.cumNet), netColor);

    // X-axis labels
    const labelStep = Math.max(1, Math.ceil(data.length / 6));
    data.forEach((d, i) => {
      if (i % labelStep === 0 || i === data.length - 1) {
        const txt = svgEl("text", { x: xAt(i), y: H - pad.bottom + 18, "text-anchor": "middle", class: "chart-axis-text" });
        txt.textContent = formatShortDate(d.date);
        svg.appendChild(txt);
      }
    });

    // Legend
    const legY = H - 8;
    const legItems = [
      { label: `${i18n.t("netGainLabel")} (€)`, color: netColor, x: W / 2 - 155, dashed: false },
      { label: `${i18n.t("grossGainLabel")} (€)`, color: grossColor, x: W / 2 + 10, dashed: true },
    ];
    legItems.forEach((item) => {
      if (item.dashed) {
        svg.appendChild(svgEl("line", { x1: item.x, x2: item.x + 14, y1: legY - 3, y2: legY - 3, stroke: item.color, "stroke-width": 2.4, "stroke-dasharray": "4,3" }));
      } else {
        svg.appendChild(svgEl("rect", { x: item.x, y: legY - 8, width: 11, height: 10, rx: 3, fill: item.color }));
      }
      const t = svgEl("text", { x: item.x + 18, y: legY + 1, class: "chart-legend-text" });
      t.textContent = item.label;
      svg.appendChild(t);
    });

    // Hover crosshair + tooltip
    const hoverLine = svgEl("line", { y1: pad.top, y2: pad.top + plotH, class: "chart-hover-line", opacity: 0 });
    const dotGross = svgEl("circle", { r: 4.8, fill: grossColor, stroke: "#fff", "stroke-width": 2, opacity: 0 });
    const dotNet = svgEl("circle", { r: 5.2, fill: netColor, stroke: "#fff", "stroke-width": 2, opacity: 0 });
    svg.appendChild(hoverLine);
    svg.appendChild(dotGross);
    svg.appendChild(dotNet);

    const overlay = svgEl("rect", { x: pad.left, y: pad.top, width: plotW, height: plotH, fill: "transparent", style: "cursor:crosshair" });
    svg.appendChild(overlay);
    container.appendChild(svg);
    const tip = ensureTooltip(container);

    overlay.addEventListener("mousemove", (e) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * W;
      let nearest = 0;
      let minDist = Infinity;
      data.forEach((_, i) => {
        const dist = Math.abs(xAt(i) - svgX);
        if (dist < minDist) {
          minDist = dist;
          nearest = i;
        }
      });
      const pt = data[nearest];
      const cx = xAt(nearest);
      hoverLine.setAttribute("x1", cx);
      hoverLine.setAttribute("x2", cx);
      hoverLine.setAttribute("opacity", "1");
      dotGross.setAttribute("cx", cx);
      dotGross.setAttribute("cy", yAt(pt.cumGross));
      dotGross.setAttribute("opacity", "1");
      dotNet.setAttribute("cx", cx);
      dotNet.setAttribute("cy", yAt(pt.cumNet));
      dotNet.setAttribute("opacity", "1");

      const header = pt.isOrigin ? `${pt.date} (Start)` : `${pt.date} · ${pt.title}`;
      const tradeRow = pt.isOrigin
        ? ""
        : `<div class="tip-row"><span class="tip-dot" style="background:var(--text-faint)"></span>Trade: <strong>${i18n.formatCurrency(pt.tradeNet, true)}</strong></div>`;

      tip.innerHTML = `
        <div class="tip-date">${header}</div>
        ${tradeRow}
        <div class="tip-row"><span class="tip-dot" style="background:${grossColor}"></span>${i18n.t("grossGainLabel")}: <strong>${i18n.formatCurrency(pt.cumGross)}</strong></div>
        <div class="tip-row"><span class="tip-dot" style="background:${netColor}"></span>${i18n.t("netGainLabel")}: <strong>${i18n.formatCurrency(pt.cumNet)}</strong></div>
        <div class="tip-row"><span class="tip-dot" style="background:#d97706"></span>${i18n.t("feesTaxesLabel")}: <strong>${i18n.formatCurrency(pt.cumDrag)}</strong></div>
      `;
      tip.classList.add("visible");
      positionTooltip(container, tip, e.clientX, e.clientY);
    });

    overlay.addEventListener("mouseleave", () => {
      hoverLine.setAttribute("opacity", "0");
      dotGross.setAttribute("opacity", "0");
      dotNet.setAttribute("opacity", "0");
      tip.classList.remove("visible");
    });
  }

  /* 2. Dual-Line Chart — Net Stock Return (%) vs Virtual ETF Return (%) — adapts to Stocks-only when no ETFs */
  function renderReturnLineChart(container, data, i18n, opts = {}) {
    container.innerHTML = "";
    if (!data || data.length === 0) {
      renderEmpty(container, i18n.t("noClosedTrades"));
      return;
    }
    const showEtf = opts.showEtf !== false;

    const W = 640;
    const H = 285;
    const pad = { top: 24, right: 74, bottom: 44, left: 58 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const allVals = showEtf
      ? data.flatMap((d) => [d.stockReturnPct, d.etfReturnPct, 0])
      : data.flatMap((d) => [d.stockReturnPct, 0]);
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const spread = Math.max(0.01, rawMax - rawMin);
    const ticks = niceTicks(rawMin - spread * 0.15, rawMax + spread * 0.18, 5);
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];

    const xAt = (i) => pad.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const yAt = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });

    // Gridlines + zero line
    ticks.forEach((v) => {
      const y = yAt(v);
      const isZero = Math.abs(v) < 1e-9;
      svg.appendChild(
        svgEl("line", {
          x1: pad.left,
          x2: W - pad.right,
          y1: y,
          y2: y,
          class: isZero ? "chart-zero-line" : "chart-grid",
        })
      );
      const txt = svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis-text" });
      txt.textContent = i18n.formatPct(v, 1);
      svg.appendChild(txt);
    });

    const last = data[data.length - 1];
    const stockColor = last.stockReturnPct >= 0 ? "#0e9d58" : "#da4437";
    const etfColor = last.etfReturnPct >= 0 ? "#9333ea" : "#da4437";

    const buildLine = (key) => "M" + data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d[key]).toFixed(1)}`).join(" L");

    svg.appendChild(svgEl("path", { d: buildLine("stockReturnPct"), fill: "none", stroke: stockColor, "stroke-width": 2.6, "stroke-linejoin": "round" }));
    if (showEtf) {
      svg.appendChild(svgEl("path", { d: buildLine("etfReturnPct"), fill: "none", stroke: etfColor, "stroke-width": 2.6, "stroke-linejoin": "round" }));
    }

    // Points if dataset is concise (<= 35 points)
    if (data.length <= 35) {
      data.forEach((d, i) => {
        svg.appendChild(svgEl("circle", { cx: xAt(i), cy: yAt(d.stockReturnPct), r: 2.8, fill: d.stockReturnPct >= 0 ? "#0e9d58" : "#da4437" }));
        if (showEtf) {
          svg.appendChild(svgEl("circle", { cx: xAt(i), cy: yAt(d.etfReturnPct), r: 2.8, fill: d.etfReturnPct < 0 ? "#da4437" : "#9333ea" }));
        }
      });
    }

    // End callout badges (inspired by the Google Sheet!)
    const lastX = xAt(data.length - 1);
    let yStockEnd = yAt(last.stockReturnPct);
    let yEtfEnd = yAt(last.etfReturnPct);
    // Avoid overlapping endpoint labels when both series are shown
    if (showEtf && Math.abs(yStockEnd - yEtfEnd) < 16) {
      if (yStockEnd <= yEtfEnd) {
        yStockEnd -= 8;
        yEtfEnd += 8;
      } else {
        yEtfEnd -= 8;
        yStockEnd += 8;
      }
    }

    const drawEndBadge = (cx, cy, labelCy, text, color) => {
      svg.appendChild(svgEl("circle", { cx, cy, r: 4.8, fill: color, stroke: "#fff", "stroke-width": 2 }));
      const pill = svgEl("rect", { x: cx + 7, y: labelCy - 9, width: 62, height: 18, rx: 5, fill: color });
      svg.appendChild(pill);
      const t = svgEl("text", { x: cx + 38, y: labelCy + 3.5, "text-anchor": "middle", fill: "#ffffff", "font-size": "10", "font-weight": "700" });
      t.textContent = text;
      svg.appendChild(t);
    };

    drawEndBadge(lastX, yAt(last.stockReturnPct), yStockEnd, i18n.formatPct(last.stockReturnPct, 2), stockColor);
    if (showEtf) {
      drawEndBadge(lastX, yAt(last.etfReturnPct), yEtfEnd, i18n.formatPct(last.etfReturnPct, 2), etfColor);
    }

    // X labels
    const labelStep = Math.max(1, Math.ceil(data.length / 6));
    data.forEach((d, i) => {
      if (i % labelStep === 0 || i === data.length - 1) {
        const txt = svgEl("text", { x: xAt(i), y: H - pad.bottom + 18, "text-anchor": "middle", class: "chart-axis-text" });
        txt.textContent = formatShortDate(d.date);
        svg.appendChild(txt);
      }
    });

    // Legend
    const legY = H - 8;
    const legItems = showEtf
      ? [
          { label: `${i18n.t("kpiStockReturn")} (%)`, color: stockColor, x: W / 2 - 175 },
          { label: `${i18n.t("kpiEtfReturn")} (%)`, color: etfColor, x: W / 2 + 15 },
        ]
      : [{ label: `${i18n.t("kpiStockReturn")} (%)`, color: stockColor, x: W / 2 - 80 }];
    legItems.forEach((item) => {
      svg.appendChild(svgEl("circle", { cx: item.x + 5, cy: legY - 3, r: 4.5, fill: item.color }));
      const t = svgEl("text", { x: item.x + 15, y: legY + 1, class: "chart-legend-text" });
      t.textContent = item.label;
      svg.appendChild(t);
    });

    // Hover
    const hoverLine = svgEl("line", { y1: pad.top, y2: pad.top + plotH, class: "chart-hover-line", opacity: 0 });
    const dotA = svgEl("circle", { r: 5, fill: stockColor, stroke: "#fff", "stroke-width": 2, opacity: 0 });
    const dotB = svgEl("circle", { r: 5, fill: etfColor, stroke: "#fff", "stroke-width": 2, opacity: 0 });
    svg.appendChild(hoverLine);
    svg.appendChild(dotA);
    svg.appendChild(dotB);

    const overlay = svgEl("rect", { x: pad.left, y: pad.top, width: plotW, height: plotH, fill: "transparent", style: "cursor:crosshair" });
    svg.appendChild(overlay);
    container.appendChild(svg);
    const tip = ensureTooltip(container);

    overlay.addEventListener("mousemove", (e) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * W;
      let nearest = 0;
      let minDist = Infinity;
      data.forEach((_, i) => {
        const dist = Math.abs(xAt(i) - svgX);
        if (dist < minDist) {
          minDist = dist;
          nearest = i;
        }
      });
      const pt = data[nearest];
      const cx = xAt(nearest);
      hoverLine.setAttribute("x1", cx);
      hoverLine.setAttribute("x2", cx);
      hoverLine.setAttribute("opacity", "1");
      dotA.setAttribute("cx", cx);
      dotA.setAttribute("cy", yAt(pt.stockReturnPct));
      dotA.setAttribute("opacity", "1");
      if (showEtf) {
        dotB.setAttribute("cx", cx);
        dotB.setAttribute("cy", yAt(pt.etfReturnPct));
        dotB.setAttribute("opacity", "1");
      }

      const ptStockColor = pt.stockReturnPct >= 0 ? "#0e9d58" : "#da4437";
      const ptEtfColor = pt.etfReturnPct < 0 ? "#da4437" : "#9333ea";
      dotA.setAttribute("fill", ptStockColor);
      if (showEtf) dotB.setAttribute("fill", ptEtfColor);
      tip.innerHTML = `
        <div class="tip-date">${pt.date}</div>
        <div class="tip-row"><span class="tip-dot" style="background:${ptStockColor}"></span>${i18n.t("stocksLabel")}: <strong>${i18n.formatPct(pt.stockReturnPct, 2, true)}</strong></div>
        ${showEtf ? `<div class="tip-row"><span class="tip-dot" style="background:${ptEtfColor}"></span>${i18n.t("etfLabel")}: <strong>${i18n.formatPct(pt.etfReturnPct, 2, true)}</strong></div>` : ""}
      `;
      tip.classList.add("visible");
      positionTooltip(container, tip, e.clientX, e.clientY);
    });

    overlay.addEventListener("mouseleave", () => {
      hoverLine.setAttribute("opacity", "0");
      dotA.setAttribute("opacity", "0");
      dotB.setAttribute("opacity", "0");
      tip.classList.remove("visible");
    });
  }

  /* 3. Grouped Bar Chart — Monthly (or auto-Quarterly for multi-year) Net Profit vs Fees + Taxes */
  function renderMonthlyBarChart(container, data, i18n, opts = {}) {
    container.innerHTML = "";
    if (!data || data.length === 0) {
      renderEmpty(container, i18n.t("noClosedTrades"));
      return;
    }

    const lang = i18n.getLang ? i18n.getLang() : "it";

    // Auto-aggregate to Quarterly when spanning > 18 months (or Yearly if > 48 quarters)
    // so multi-year histories (e.g. 2023–2026) stay crisp and readable!
    let mode = "month";
    let series = data.map((d) => ({
      key: d.ym,
      axisLabel: "",
      tipTitle: i18n.formatMonth(d.ym),
      netGain: d.netGain,
      feesAndTaxes: d.feesAndTaxes,
    }));

    const singleYear = new Set(data.map((d) => String(d.ym).slice(0, 4))).size === 1;
    if (data.length > 18) {
      mode = "quarter";
      const qMap = new Map();
      data.forEach((d) => {
        const yr = String(d.ym).slice(0, 4);
        const mo = parseInt(String(d.ym).slice(5, 7), 10) || 1;
        const q = Math.ceil(mo / 3);
        const qKey = `${yr}-Q${q}`;
        if (!qMap.has(qKey)) {
          qMap.set(qKey, {
            key: qKey,
            axisLabel: `Q${q} '${yr.slice(2)}`,
            tipTitle: lang === "en" ? `Q${q} ${yr}` : `T${q} ${yr} (Q${q})`,
            netGain: 0,
            feesAndTaxes: 0,
          });
        }
        const entry = qMap.get(qKey);
        entry.netGain += d.netGain;
        entry.feesAndTaxes += d.feesAndTaxes;
      });
      series = Array.from(qMap.values()).map((e) => ({
        ...e,
        netGain: Math.round((e.netGain + Number.EPSILON) * 100) / 100,
        feesAndTaxes: Math.round((e.feesAndTaxes + Number.EPSILON) * 100) / 100,
      }));
    } else {
      series.forEach((s) => {
        const full = i18n.formatMonth(s.key);
        const shortMo = full.slice(0, 3);
        s.axisLabel = singleYear ? shortMo : `${shortMo} '${s.key.slice(2, 4)}`;
      });
    }

    const W = 640;
    const H = 290;
    const pad = { top: 28, right: 20, bottom: 50, left: 68 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const minVal = Math.min(0, ...series.map((d) => d.netGain));
    const maxVal = Math.max(10, ...series.map((d) => Math.max(d.netGain, d.feesAndTaxes)));
    const ticks = niceTicks(minVal < 0 ? minVal * 1.2 : 0, maxVal * 1.15, 5);
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];
    const yAt = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
    const zeroY = yAt(0);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });

    // Subtle grouping badge when auto-aggregated to quarters
    if (mode === "quarter") {
      const badgeTxt = lang === "en" ? `Quarterly (${data.length} mo)` : `Trimestrale (${data.length} mesi)`;
      const bRect = svgEl("rect", { x: W - pad.right - 134, y: 4, width: 134, height: 18, rx: 9, fill: "rgba(37,99,235,0.10)" });
      svg.appendChild(bRect);
      const bLabel = svgEl("text", { x: W - pad.right - 67, y: 16, "text-anchor": "middle", fill: "#2563eb", "font-size": "9.5", "font-weight": "700" });
      bLabel.textContent = badgeTxt;
      svg.appendChild(bLabel);
    }

    const fmtAxisEur = (v) => {
      if (Math.abs(v) >= 10000) {
        const k = v / 1000;
        return `${Number.isInteger(k) ? k : k.toFixed(1)}k €`;
      }
      return i18n.formatCurrency(v).replace(/,00\s*€/, " €").replace(/\.00$/, "");
    };

    ticks.forEach((v) => {
      const y = yAt(v);
      const isZero = Math.abs(v) < 1e-9;
      svg.appendChild(svgEl("line", { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: isZero ? "chart-zero-line" : "chart-grid" }));
      const txt = svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis-text" });
      txt.textContent = fmtAxisEur(v);
      svg.appendChild(txt);
    });

    const tip = ensureTooltip(container);
    const groupW = plotW / series.length;
    const gap = groupW < 28 ? 1.5 : 3;
    const barW = Math.min(30, Math.max(3, (groupW * 0.76 - gap) / 2));
    const rx = barW < 6 ? 1.5 : 3.5;
    const showDataLabels = series.length <= 7;

    // Smart X-axis label thinning so labels never collide
    const maxLabels = Math.max(4, Math.floor(plotW / 56));
    const labelStep = Math.max(1, Math.ceil(series.length / maxLabels));
    let lastLabelX = -Infinity;

    // Hover slot highlight rect
    const hoverBg = svgEl("rect", { y: pad.top, height: plotH, rx: 4, fill: "rgba(148,163,184,0.12)", opacity: 0 });
    svg.appendChild(hoverBg);

    series.forEach((d, idx) => {
      const cx = pad.left + idx * groupW + groupW / 2;

      // Net Gain Bar (Emerald if >= 0 else Crimson)
      const netTop = d.netGain >= 0 ? yAt(d.netGain) : zeroY;
      const netH = Math.max(2, Math.abs(yAt(d.netGain) - zeroY));
      const barNet = svgEl("rect", {
        x: cx - barW - gap / 2,
        y: d.netGain === 0 ? zeroY - 1 : netTop,
        width: barW,
        height: d.netGain === 0 ? 1 : netH,
        rx,
        fill: d.netGain >= 0 ? "#0e9d58" : "#dc2626",
        class: "chart-bar",
      });
      svg.appendChild(barNet);

      if (showDataLabels && Math.abs(d.netGain) > 0.01) {
        const lbl = svgEl("text", {
          x: cx - barW / 2 - gap / 2,
          y: d.netGain >= 0 ? netTop - 5 : netTop + netH + 12,
          "text-anchor": "middle",
          class: "chart-data-label",
          fill: d.netGain >= 0 ? "#0e9d58" : "#dc2626",
        });
        lbl.textContent = i18n.formatCurrency(d.netGain);
        svg.appendChild(lbl);
      }

      // Fees + Taxes Bar (Amber — distinct from market losses)
      const costTop = yAt(d.feesAndTaxes);
      const costH = Math.max(2, Math.abs(zeroY - costTop));
      const barCost = svgEl("rect", {
        x: cx + gap / 2,
        y: d.feesAndTaxes === 0 ? zeroY - 1 : costTop,
        width: barW,
        height: d.feesAndTaxes === 0 ? 1 : costH,
        rx,
        fill: "#d97706",
        class: "chart-bar",
      });
      svg.appendChild(barCost);

      if (showDataLabels && d.feesAndTaxes > 0.01) {
        const lbl2 = svgEl("text", {
          x: cx + barW / 2 + gap / 2,
          y: costTop - 5,
          "text-anchor": "middle",
          class: "chart-data-label",
          fill: "#d97706",
        });
        lbl2.textContent = i18n.formatCurrency(d.feesAndTaxes);
        svg.appendChild(lbl2);
      }

      // Thinned X-axis label (guaranteed non-overlapping)
      const isRegularTick = idx % labelStep === 0;
      const isLast = idx === series.length - 1;
      if ((isRegularTick || isLast) && cx - lastLabelX >= 42) {
        const mTxt = svgEl("text", { x: cx, y: H - pad.bottom + 18, "text-anchor": "middle", class: "chart-axis-text" });
        mTxt.textContent = d.axisLabel;
        svg.appendChild(mTxt);
        lastLabelX = cx;
      }

      // Hover hitbox
      const hit = svgEl("rect", { x: pad.left + idx * groupW, y: pad.top, width: groupW, height: plotH, fill: "transparent", style: "cursor:pointer" });
      hit.addEventListener("mousemove", (e) => {
        hoverBg.setAttribute("x", pad.left + idx * groupW + 1);
        hoverBg.setAttribute("width", Math.max(2, groupW - 2));
        hoverBg.setAttribute("opacity", "1");
        const netDotColor = d.netGain >= 0 ? "#0e9d58" : "#da4437";
        tip.innerHTML = `
          <div class="tip-date">${d.tipTitle}</div>
          <div class="tip-row"><span class="tip-dot" style="background:${netDotColor}"></span>${i18n.t("netGainLabel")}: <strong>${i18n.formatCurrency(d.netGain, true)}</strong></div>
          <div class="tip-row"><span class="tip-dot" style="background:#d97706"></span>${i18n.t("feesTaxesLabel")}: <strong>${i18n.formatCurrency(d.feesAndTaxes)}</strong></div>
        `;
        tip.classList.add("visible");
        positionTooltip(container, tip, e.clientX, e.clientY);
      });
      hit.addEventListener("mouseleave", () => {
        hoverBg.setAttribute("opacity", "0");
        tip.classList.remove("visible");
      });
      if (typeof opts.onSelect === "function") {
        hit.addEventListener("click", () => opts.onSelect(d));
      }
      svg.appendChild(hit);
    });

    // Legend
    const legY = H - 8;
    const legItems = [
      { label: `${i18n.t("netGainLabel")} (€)`, color: "#0e9d58", x: W / 2 - 140 },
      { label: `${i18n.t("feesTaxesLabel")} (€)`, color: "#d97706", x: W / 2 + 10 },
    ];
    legItems.forEach((item) => {
      svg.appendChild(svgEl("rect", { x: item.x, y: legY - 8, width: 10, height: 10, rx: 3, fill: item.color }));
      const t = svgEl("text", { x: item.x + 15, y: legY + 1, class: "chart-legend-text" });
      t.textContent = item.label;
      svg.appendChild(t);
    });

    container.appendChild(svg);
  }

  /* 4. Waterfall Bridge Chart — Gross -> Commissions -> Taxes -> Net */
  function renderWaterfallChart(container, wf, i18n, opts = {}) {
    container.innerHTML = "";
    if (!wf || (wf.gross === 0 && wf.commissions === 0 && wf.taxes === 0 && wf.net === 0)) {
      renderEmpty(container, i18n.t("noClosedTrades"));
      return;
    }

    const W = 640;
    const H = 285;
    const pad = { top: 28, right: 24, bottom: 48, left: 66 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const afterComm = wf.gross + wf.commissions;
    const afterTax = afterComm + wf.taxes; // equals wf.net

    const bars = [
      { key: "gross", label: i18n.t("grossGainLabel"), start: 0, end: wf.gross, value: wf.gross, color: wf.gross >= 0 ? "#1a72e7" : "#da4437" },
      { key: "commissions", label: i18n.t("commissionsLabel"), start: wf.gross, end: afterComm, value: wf.commissions, color: "#d97706" },
      { key: "taxes", label: i18n.t("taxesLabel"), start: afterComm, end: afterTax, value: wf.taxes, color: wf.taxes <= 0 ? "#d97706" : "#0e9d58" },
      { key: "net", label: i18n.t("netGainLabel"), start: 0, end: wf.net, value: wf.net, color: wf.net >= 0 ? "#0e9d58" : "#dc2626", isTotal: true },
    ];

    const allPoints = [0, wf.gross, afterComm, afterTax, wf.net];
    const minVal = Math.min(...allPoints);
    const maxVal = Math.max(...allPoints);
    const spread = Math.max(10, maxVal - minVal);
    const ticks = niceTicks(minVal < 0 ? minVal - spread * 0.22 : 0, maxVal > 0 ? maxVal + spread * 0.18 : 0, 5);
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];
    const yAt = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    const tip = ensureTooltip(container);

    ticks.forEach((v) => {
      const y = yAt(v);
      svg.appendChild(svgEl("line", { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: v === 0 ? "chart-zero-line" : "chart-grid" }));
      const txt = svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis-text" });
      txt.textContent = i18n.formatCurrency(v).replace(/,00\s*€/, " €");
      svg.appendChild(txt);
    });

    const colW = plotW / bars.length;
    const barW = Math.min(78, colW * 0.56);

    // Connector lines
    for (let i = 0; i < bars.length - 1; i++) {
      const x1 = pad.left + i * colW + colW / 2 + barW / 2;
      const x2 = pad.left + (i + 1) * colW + colW / 2 - barW / 2;
      const y = yAt(bars[i].end);
      svg.appendChild(
        svgEl("line", {
          x1,
          x2,
          y1: y,
          y2: y,
          stroke: "var(--border-strong)",
          "stroke-dasharray": "4,3",
          "stroke-width": 1.3,
        })
      );
    }

    bars.forEach((b, i) => {
      const cx = pad.left + i * colW + colW / 2;
      const y1 = yAt(Math.max(b.start, b.end));
      const y2 = yAt(Math.min(b.start, b.end));
      const h = Math.max(3, y2 - y1);

      const rect = svgEl("rect", {
        x: cx - barW / 2,
        y: y1,
        width: barW,
        height: h,
        rx: 5,
        fill: b.color,
        class: "chart-bar",
        style: "cursor:pointer",
      });
      svg.appendChild(rect);

      // Value label (below bar when bar extends below 0, above otherwise)
      const labelBelow = b.end < 0 && b.start <= 0;
      const valTxt = svgEl("text", {
        x: cx,
        y: labelBelow ? y2 + 13 : y1 - 7,
        "text-anchor": "middle",
        class: "chart-data-label",
        fill: b.color,
      });
      valTxt.textContent = i18n.formatCurrency(b.value);
      svg.appendChild(valTxt);

      // X-axis label
      const xTxt = svgEl("text", { x: cx, y: H - pad.bottom + 18, "text-anchor": "middle", class: "chart-axis-text" });
      xTxt.textContent = b.label;
      svg.appendChild(xTxt);

      rect.addEventListener("mousemove", (e) => {
        tip.innerHTML = `
          <div class="tip-date">${b.label}</div>
          <div class="tip-row"><span class="tip-dot" style="background:${b.color}"></span><strong>${i18n.formatCurrency(b.value, !b.isTotal)}</strong></div>
        `;
        tip.classList.add("visible");
        positionTooltip(container, tip, e.clientX, e.clientY);
      });
      rect.addEventListener("mouseleave", () => tip.classList.remove("visible"));
      if (typeof opts.onSelect === "function") {
        rect.addEventListener("click", () => opts.onSelect(b.key, b));
      }
    });

    // Legend
    const legY = H - 8;
    const legItems = [
      { label: i18n.t("grossGainLabel"), color: "#1a72e7", x: W / 2 - 175 },
      { label: i18n.t("feesTaxesLabel"), color: "#d97706", x: W / 2 - 40 },
      { label: i18n.t("netGainLabel"), color: "#0e9d58", x: W / 2 + 100 },
    ];
    legItems.forEach((item) => {
      svg.appendChild(svgEl("rect", { x: item.x, y: legY - 8, width: 10, height: 10, rx: 3, fill: item.color }));
      const t = svgEl("text", { x: item.x + 15, y: legY + 1, class: "chart-legend-text" });
      t.textContent = item.label;
      svg.appendChild(t);
    });

    container.appendChild(svg);
  }

  /* 5. Donut Chart — Portfolio Allocation */
  function renderDonutChart(container, slices, i18n, opts = {}) {
    container.innerHTML = "";
    const total = (slices || []).reduce((s, x) => s + x.value, 0);
    if (!slices || slices.length === 0 || total <= 0) {
      renderEmpty(container, i18n.t("noOpenPositions"));
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "donut-layout";

    const size = 210;
    const cx = size / 2;
    const cy = size / 2;
    const r = 74;
    const strokeW = 28;
    const circ = 2 * Math.PI * r;

    const svg = svgEl("svg", { viewBox: `0 0 ${size} ${size}`, class: "donut-svg" });
    const tip = ensureTooltip(container);

    // Background ring
    svg.appendChild(svgEl("circle", { cx, cy, r, fill: "none", stroke: "var(--border)", "stroke-width": strokeW }));

    let offset = 0;
    const lang = i18n.getLang ? i18n.getLang() : "it";
    slices.forEach((sl) => {
      const pct = sl.value / total;
      const segLen = pct * circ;
      const label = sl.labelKey ? i18n.t(sl.labelKey) : sl.label;
      const secSub = lang === "en" ? sl.sectorNameEn : sl.sectorNameIt;
      const circle = svgEl("circle", {
        cx,
        cy,
        r,
        fill: "none",
        stroke: sl.color,
        "stroke-width": strokeW,
        "stroke-dasharray": `${Math.max(1, segLen - 2)} ${circ}`,
        "stroke-dashoffset": -offset,
        transform: `rotate(-90 ${cx} ${cy})`,
        style: "cursor:pointer; transition: stroke-width 0.15s ease;",
      });
      circle.addEventListener("mousemove", (e) => {
        circle.setAttribute("stroke-width", strokeW + 4);
        tip.innerHTML = `
          <div class="tip-date">${label}${secSub ? ` · ${secSub}` : ""}</div>
          <div class="tip-row"><span class="tip-dot" style="background:${sl.color}"></span><strong>${i18n.formatCurrency(sl.value)}</strong> (${i18n.formatPct(pct, 1)})</div>
        `;
        tip.classList.add("visible");
        positionTooltip(container, tip, e.clientX, e.clientY);
      });
      circle.addEventListener("mouseleave", () => {
        circle.setAttribute("stroke-width", strokeW);
        tip.classList.remove("visible");
      });
      if (typeof opts.onSelect === "function") {
        circle.addEventListener("click", () => opts.onSelect(sl));
      }
      svg.appendChild(circle);
      offset += segLen;
    });

    // Center total text
    const lblTop = svgEl("text", { x: cx, y: cy - 6, "text-anchor": "middle", class: "donut-center-label" });
    lblTop.textContent = i18n.t("totalRow");
    const lblVal = svgEl("text", { x: cx, y: cy + 14, "text-anchor": "middle", class: "donut-center-val" });
    lblVal.textContent = i18n.formatCurrency(total);
    svg.appendChild(lblTop);
    svg.appendChild(lblVal);

    // Legend list
    const list = document.createElement("div");
    list.className = "donut-legend";
    slices.forEach((sl) => {
      const pct = sl.value / total;
      const label = sl.labelKey ? i18n.t(sl.labelKey) : sl.label;
      const secSub = lang === "en" ? sl.sectorNameEn : sl.sectorNameIt;
      const row = document.createElement("div");
      row.className = "donut-legend-item";
      if (typeof opts.onSelect === "function") {
        row.style.cursor = "pointer";
        row.addEventListener("click", () => opts.onSelect(sl));
      }
      row.innerHTML = `
        <div class="donut-legend-left">
          <span class="donut-swatch" style="background:${sl.color}"></span>
          <span class="donut-name-wrap">
            <span class="donut-name">${label}</span>
            ${secSub ? `<span class="donut-sector-tag">${secSub}</span>` : ""}
          </span>
        </div>
        <div class="donut-legend-right">
          <span class="donut-val">${i18n.formatCurrency(sl.value)}</span>
          <span class="donut-pct">${i18n.formatPct(pct, 1)}</span>
        </div>
      `;
      list.appendChild(row);
    });

    wrap.appendChild(svg);
    wrap.appendChild(list);
    container.appendChild(wrap);
  }

  /* 5b. Sector Allocation Percentage Bar Chart */
  function renderSectorBarChart(container, sectors, i18n, opts = {}) {
    container.innerHTML = "";
    if (!sectors || sectors.length === 0) {
      renderEmpty(container, i18n.t("noOpenPositions"));
      return;
    }

    const lang = i18n.getLang ? i18n.getLang() : "it";
    const tip = ensureTooltip(container);
    const list = document.createElement("div");
    list.className = "sector-bars-list";

    sectors.forEach((sec) => {
      const name = lang === "en" ? sec.labelEn : sec.labelIt;
      const pctNum = Math.max(0, Math.min(100, (sec.pct || 0) * 100));
      const holdingsPreview = (sec.holdings || [])
        .slice(0, 4)
        .map((h) => h.title)
        .join(", ");
      const moreCount = (sec.holdings || []).length > 4 ? ` +${sec.holdings.length - 4}` : "";

      const item = document.createElement("div");
      item.className = "sector-bar-item";
      item.innerHTML = `
        <div class="sector-bar-top">
          <div class="sector-bar-title">
            <span class="sector-dot" style="background:${sec.color}"></span>
            <span class="sector-name">${name}</span>
            <span class="sector-count">(${sec.count})</span>
          </div>
          <div class="sector-bar-nums">
            <span class="sector-eur">${i18n.formatCurrency(sec.value)}</span>
            <strong class="sector-pct" style="color:${sec.color}">${i18n.formatPct(sec.pct, 1)}</strong>
          </div>
        </div>
        <div class="sector-track">
          <div class="sector-fill" style="width:${Math.max(1.5, pctNum).toFixed(1)}%;background:${sec.color}"></div>
        </div>
        <div class="sector-holdings-sub">${holdingsPreview}${moreCount}</div>
      `;

      item.addEventListener("mousemove", (e) => {
        const rowsHtml = (sec.holdings || [])
          .map(
            (h) =>
              `<div class="tip-row"><span class="tip-dot" style="background:${sec.color}"></span>${h.title}: <strong>${i18n.formatCurrency(h.value)}</strong> (${i18n.formatPct(h.pctOfPortfolio, 1)})</div>`
          )
          .join("");
        tip.innerHTML = `
          <div class="tip-date">${name} · ${i18n.formatPct(sec.pct, 1)}</div>
          ${rowsHtml}
        `;
        tip.classList.add("visible");
        positionTooltip(container, tip, e.clientX, e.clientY);
      });
      item.addEventListener("mouseleave", () => {
        tip.classList.remove("visible");
      });
      if (typeof opts.onSelect === "function") {
        item.style.cursor = "pointer";
        item.addEventListener("click", () => opts.onSelect(sec));
      }

      list.appendChild(item);
    });

    container.appendChild(list);
  }

  /* 6. Horizontal Bar Chart — Net Profit by ISIN / Asset (€) */
  function renderIsinBarChart(container, isinRows, i18n, opts = {}) {
    container.innerHTML = "";
    if (!isinRows || isinRows.length === 0) {
      renderEmpty(container, i18n.t("noClosedTrades"));
      return;
    }

    const sorted = isinRows.slice().sort((a, b) => b.netGain - a.netGain).slice(0, 8);
    const W = 640;
    const rowH = 34;
    const pad = { top: 18, right: 92, bottom: 26, left: 148 };
    const H = Math.max(220, pad.top + pad.bottom + sorted.length * rowH);
    const plotW = W - pad.left - pad.right;

    const minVal = Math.min(0, ...sorted.map((r) => r.netGain));
    const maxVal = Math.max(10, ...sorted.map((r) => r.netGain));
    const spread = Math.max(10, maxVal - minVal);
    const ticks = niceTicks(minVal < 0 ? minVal - spread * 0.15 : 0, maxVal + spread * 0.12, 4);
    const xMin = ticks[0];
    const xMax = ticks[ticks.length - 1];
    const xAt = (v) => pad.left + ((v - xMin) / (xMax - xMin || 1)) * plotW;
    const zeroX = xAt(0);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    const tip = ensureTooltip(container);

    ticks.forEach((v) => {
      const x = xAt(v);
      svg.appendChild(svgEl("line", { x1: x, x2: x, y1: pad.top, y2: H - pad.bottom, class: v === 0 ? "chart-zero-line" : "chart-grid" }));
      const txt = svgEl("text", { x, y: H - 6, "text-anchor": "middle", class: "chart-axis-text" });
      txt.textContent = i18n.formatCurrency(v).replace(/,00\s*€/, " €");
      svg.appendChild(txt);
    });

    sorted.forEach((r, idx) => {
      const yCenter = pad.top + idx * rowH + rowH / 2;
      const barH = 18;
      const x1 = r.netGain >= 0 ? zeroX : xAt(r.netGain);
      const w = Math.max(2, Math.abs(xAt(r.netGain) - zeroX));
      const color = r.netGain > 0.005 ? "#0e9d58" : r.netGain < -0.005 ? "#da4437" : "#94a3b8";

      const label = svgEl("text", { x: pad.left - 10, y: yCenter + 4, "text-anchor": "end", class: "chart-axis-text", style: "font-weight:600" });
      label.textContent = r.title.length > 18 ? r.title.slice(0, 17) + "…" : r.title;
      svg.appendChild(label);

      const bar = svgEl("rect", {
        x: x1,
        y: yCenter - barH / 2,
        width: w,
        height: barH,
        rx: 4,
        fill: color,
        class: "chart-bar",
        style: "cursor:pointer",
      });
      svg.appendChild(bar);

      const valTxt = svgEl("text", {
        x: r.netGain >= 0 ? x1 + w + 7 : x1 - 7,
        y: yCenter + 4,
        "text-anchor": r.netGain >= 0 ? "start" : "end",
        class: "chart-data-label",
        fill: color,
      });
      valTxt.textContent = `${i18n.formatCurrency(r.netGain)} (${i18n.formatPct(r.netReturnPct, 1)})`;
      svg.appendChild(valTxt);

      bar.addEventListener("mousemove", (e) => {
        tip.innerHTML = `
          <div class="tip-date">${r.title} (${r.isin})</div>
          <div class="tip-row"><span class="tip-dot" style="background:${color}"></span>${i18n.t("netGainLabel")}: <strong>${i18n.formatCurrency(r.netGain, true)}</strong></div>
          <div class="tip-row"><span class="tip-dot" style="background:#1a72e7"></span>${i18n.t("grossGainLabel")}: <strong>${i18n.formatCurrency(r.grossGain)}</strong></div>
          <div class="tip-row"><span class="tip-dot" style="background:#d97706"></span>${i18n.t("feesTaxesLabel")}: <strong>${i18n.formatCurrency(-r.commissions + r.tax)}</strong></div>
        `;
        tip.classList.add("visible");
        positionTooltip(container, tip, e.clientX, e.clientY);
      });
      bar.addEventListener("mouseleave", () => tip.classList.remove("visible"));
      if (typeof opts.onSelect === "function") {
        bar.addEventListener("click", () => opts.onSelect(r));
      }
    });

    container.appendChild(svg);
  }

  /* 7. Chronological Bar Chart — Single Closed Trade Net P&L + Expectancy Line */
  function renderTradePlBarChart(container, closedTrades, i18n, opts = {}) {
    container.innerHTML = "";
    if (!closedTrades || closedTrades.length === 0) {
      renderEmpty(container, i18n.t("noClosedTrades"));
      return;
    }

    const sorted = closedTrades.slice().sort((a, b) => a.date.localeCompare(b.date));
    const avgNet = sorted.reduce((s, t) => s + t.netGain, 0) / sorted.length;

    const W = 640;
    const H = 285;
    const pad = { top: 24, right: 24, bottom: 48, left: 66 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const minVal = Math.min(0, ...sorted.map((t) => t.netGain));
    const maxVal = Math.max(10, ...sorted.map((t) => t.netGain));
    const ticks = niceTicks(minVal < 0 ? minVal * 1.25 : 0, maxVal * 1.18, 5);
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];
    const yAt = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
    const zeroY = yAt(0);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    const tip = ensureTooltip(container);

    ticks.forEach((v) => {
      const y = yAt(v);
      svg.appendChild(svgEl("line", { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: v === 0 ? "chart-zero-line" : "chart-grid" }));
      const txt = svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis-text" });
      txt.textContent = i18n.formatCurrency(v).replace(/,00\s*€/, " €");
      svg.appendChild(txt);
    });

    const slotW = plotW / sorted.length;
    const barW = Math.min(42, Math.max(8, slotW * 0.56));
    const step = Math.max(1, Math.ceil(sorted.length / 8));

    sorted.forEach((tr, i) => {
      const cx = pad.left + i * slotW + slotW / 2;
      const top = tr.netGain >= 0 ? yAt(tr.netGain) : zeroY;
      const h = Math.max(2, Math.abs(yAt(tr.netGain) - zeroY));
      const color = tr.netGain > 0.005 ? "#0e9d58" : tr.netGain < -0.005 ? "#da4437" : "#94a3b8";

      const bar = svgEl("rect", {
        x: cx - barW / 2,
        y: Math.abs(tr.netGain) < 0.005 ? zeroY - 1 : top,
        width: barW,
        height: Math.abs(tr.netGain) < 0.005 ? 2 : h,
        rx: 4,
        fill: color,
        class: "chart-bar",
        style: "cursor:pointer",
      });
      svg.appendChild(bar);

      if (sorted.length <= 12 && Math.abs(tr.netGain) > 0.01) {
        const lbl = svgEl("text", {
          x: cx,
          y: tr.netGain >= 0 ? top - 5 : top + h + 12,
          "text-anchor": "middle",
          class: "chart-data-label",
          fill: color,
        });
        lbl.textContent = i18n.formatCurrency(tr.netGain);
        svg.appendChild(lbl);
      }

      if (i % step === 0 || i === sorted.length - 1) {
        const xTxt = svgEl("text", { x: cx, y: H - pad.bottom + 18, "text-anchor": "middle", class: "chart-axis-text" });
        xTxt.textContent = formatShortDate(tr.date);
        svg.appendChild(xTxt);
      }

      bar.addEventListener("mousemove", (e) => {
        tip.innerHTML = `
          <div class="tip-date">${tr.date} · ${tr.title}</div>
          <div class="tip-row"><span class="tip-dot" style="background:${color}"></span>${i18n.t("netGainLabel")}: <strong>${i18n.formatCurrency(tr.netGain, true)} (${i18n.formatPct(tr.netReturnPct, 2, true)})</strong></div>
          <div class="tip-row"><span class="tip-dot" style="background:#1a72e7"></span>${i18n.t("grossGainLabel")}: <strong>${i18n.formatCurrency(tr.grossGain)}</strong></div>
        `;
        tip.classList.add("visible");
        positionTooltip(container, tip, e.clientX, e.clientY);
      });
      bar.addEventListener("mouseleave", () => tip.classList.remove("visible"));
      if (typeof opts.onSelect === "function") {
        bar.addEventListener("click", () => opts.onSelect(tr));
      }
    });

    // Expectancy dashed reference line
    const avgY = yAt(avgNet);
    svg.appendChild(
      svgEl("line", {
        x1: pad.left,
        x2: W - pad.right,
        y1: avgY,
        y2: avgY,
        stroke: "#1a72e7",
        "stroke-width": 1.6,
        "stroke-dasharray": "5,4",
      })
    );
    const avgLbl = svgEl("text", {
      x: W - pad.right - 4,
      y: avgY - 5,
      "text-anchor": "end",
      fill: "#1a72e7",
      "font-size": "10",
      "font-weight": "700",
    });
    avgLbl.textContent = `Media: ${i18n.formatCurrency(avgNet, true)}`;
    svg.appendChild(avgLbl);

    container.appendChild(svg);
  }

  TRApp.charts = {
    renderCapitalAreaChart,
    renderEquityCurveChart,
    renderReturnLineChart,
    renderMonthlyBarChart,
    renderWaterfallChart,
    renderDonutChart,
    renderSectorBarChart,
    renderIsinBarChart,
    renderTradePlBarChart,
  };
})(window);
