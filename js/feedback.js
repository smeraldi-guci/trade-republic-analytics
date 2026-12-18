/* Trade Republic Analytics — Privacy-First Multi-Channel Feedback Module (Zero-Backend) */
(function (global) {
  const TRApp = (global.TRApp = global.TRApp || {});

  const STORAGE_KEYS = {
    items: "tr_analytics_feedback_items_v1",
    email: "tr_analytics_feedback_email_v1",
  };

  const APP_VERSION = "1.0.0";
  const recentErrors = [];

  // Lightweight runtime error capture for opt-in technical diagnostics (never touches financial data)
  window.addEventListener("error", (e) => {
    recentErrors.push({
      time: new Date().toISOString(),
      message: String(e.message || "Error").slice(0, 180),
    });
    if (recentErrors.length > 5) recentErrors.shift();
  });

  window.addEventListener("unhandledrejection", (e) => {
    recentErrors.push({
      time: new Date().toISOString(),
      message: String((e.reason && e.reason.message) || e.reason || "Promise rejection").slice(0, 180),
    });
    if (recentErrors.length > 5) recentErrors.shift();
  });

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadItems() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.items);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : Array.isArray(parsed.items) ? parsed.items : [];
    } catch {
      return [];
    }
  }

  function saveItems(items) {
    localStorage.setItem(
      STORAGE_KEYS.items,
      JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items })
    );
  }

  function loadDefaultEmail() {
    return localStorage.getItem(STORAGE_KEYS.email) || "";
  }

  function saveDefaultEmail(email) {
    localStorage.setItem(STORAGE_KEYS.email, String(email || "").trim());
  }

  function collectDiagnostics() {
    const activeTabBtn = document.querySelector(".tab.active");
    const activeTab = activeTabBtn ? activeTabBtn.getAttribute("data-tab") : "welcome";
    const activeMethodBtn = document.querySelector("[data-method].active");
    return {
      appVersion: APP_VERSION,
      timestamp: new Date().toISOString(),
      activeTab,
      theme: document.documentElement.getAttribute("data-theme") || "light",
      language: TRApp.i18n ? TRApp.i18n.getLang() : "it",
      costMethod: activeMethodBtn ? activeMethodBtn.getAttribute("data-method") : "PMC",
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      userAgent: navigator.userAgent,
      recentErrors: recentErrors.slice(),
    };
  }

  function formatReportMarkdown(entry) {
    const typeLabel = entry.type === "bug" ? "BUG REPORT" : "FEATURE REQUEST";
    const lines = [
      `# [${typeLabel}] ${entry.title}`,
      ``,
      `- **Tipo:** ${entry.type === "bug" ? "Segnalazione Bug" : "Suggerimento Feature"}`,
      `- **Priorità / Gravità:** ${entry.priority}`,
      `- **Sezione:** ${entry.section}`,
      `- **Data:** ${entry.createdAt}`,
      ``,
      `## Descrizione`,
      entry.description || "(nessuna descrizione)",
    ];
    if (entry.diagnostics) {
      const d = entry.diagnostics;
      lines.push(
        ``,
        `## Diagnostica Tecnica (Anonima — Nessun dato finanziario)`,
        `- App Version: v${d.appVersion}`,
        `- Active Tab: ${d.activeTab}`,
        `- Theme / Lang / Method: ${d.theme} / ${d.language} / ${d.costMethod}`,
        `- Viewport: ${d.viewport}`,
        `- Recent Errors: ${d.recentErrors.length ? d.recentErrors.map((e) => e.message).join(" | ") : "None"}`
      );
    }
    return lines.join("\n");
  }

  function downloadText(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  let currentView = "new"; // "new" | "archive"
  let currentType = "bug"; // "bug" | "feature"
  let toastFn = null;

  function buildDraftEntry() {
    const title = ($("fbTitle").value || "").trim();
    const description = ($("fbDesc").value || "").trim();
    const priority = $("fbPriority").value || "medium";
    const includeDiag = $("fbIncludeDiag").checked;
    const activeTabBtn = document.querySelector(".tab.active");
    const section = activeTabBtn ? activeTabBtn.textContent.trim() : "Schermata iniziale";

    return {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: currentType,
      title,
      description,
      priority,
      section,
      status: "open",
      createdAt: new Date().toISOString().slice(0, 16).replace("T", " "),
      diagnostics: includeDiag ? collectDiagnostics() : null,
    };
  }

  function updateDiagnosticsPreview() {
    const pre = $("fbDiagPreview");
    if (!pre) return;
    const d = collectDiagnostics();
    pre.textContent = `v${d.appVersion} · Tab: ${d.activeTab} · ${d.theme}/${d.language}/${d.costMethod} · ${d.viewport} · Errors: ${d.recentErrors.length}`;
  }

  function renderArchive() {
    const list = loadItems();
    const t = TRApp.i18n.t;
    const lang = TRApp.i18n.getLang();
    const countBadge = $("fbArchiveCount");
    if (countBadge) countBadge.textContent = String(list.length);

    const box = $("fbArchiveList");
    if (!box) return;
    if (list.length === 0) {
      box.innerHTML = `<div class="empty-inline" style="text-align:center;padding:26px 8px">${escapeHtml(t("fbArchiveEmpty"))}</div>`;
      return;
    }

    const prioMap = {
      high: lang === "en" ? "High" : "Alta",
      medium: lang === "en" ? "Medium" : "Media",
      low: lang === "en" ? "Low" : "Bassa",
    };

    box.innerHTML = list
      .map((item) => {
        const isDone = item.status === "done";
        const typeBadge =
          item.type === "bug"
            ? `<span class="badge badge-danger">${lang === "en" ? "Bug" : "Bug"}</span>`
            : `<span class="badge badge-purple">${lang === "en" ? "Feature" : "Feature"}</span>`;
        const stBadge = isDone
          ? `<span class="badge badge-success">${lang === "en" ? "Done" : "Risolto"}</span>`
          : `<span class="badge badge-amber">${lang === "en" ? "Open" : "Aperto"}</span>`;
        return `
        <div class="fb-archive-card ${isDone ? "is-done" : ""}">
          <div class="fb-archive-head">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${typeBadge}
              ${stBadge}
              <span class="badge badge-neutral">${escapeHtml(prioMap[item.priority] || item.priority)}</span>
              <span class="mono text-muted">${escapeHtml(item.createdAt)}</span>
            </div>
            <div style="display:flex;gap:4px">
              <button type="button" class="btn btn-ghost btn-sm js-fb-toggle" data-id="${escapeHtml(item.id)}" title="${lang === "en" ? "Toggle status" : "Cambia stato"}">${isDone ? "↺" : "✓"}</button>
              <button type="button" class="btn btn-ghost btn-sm js-fb-copy-item" data-id="${escapeHtml(item.id)}" title="${lang === "en" ? "Copy Markdown" : "Copia"}">📋</button>
              <button type="button" class="btn btn-ghost btn-sm js-fb-del" data-id="${escapeHtml(item.id)}" title="${lang === "en" ? "Delete" : "Elimina"}">✕</button>
            </div>
          </div>
          <div class="fb-archive-title">${escapeHtml(item.title)}</div>
          <div class="fb-archive-desc">${escapeHtml(item.description)}</div>
        </div>`;
      })
      .join("");
  }

  function switchModalView(view) {
    currentView = view;
    document.querySelectorAll("[data-fb-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-fb-view") === view);
    });
    $("fbPanelNew").classList.toggle("hidden", view !== "new");
    $("fbPanelArchive").classList.toggle("hidden", view !== "archive");
    $("fbFooterNew").classList.toggle("hidden", view !== "new");
    $("fbFooterArchive").classList.toggle("hidden", view !== "archive");
    if (view === "archive") renderArchive();
  }

  function openFeedbackModal() {
    updateDiagnosticsPreview();
    renderArchive();
    $("fbRecipientEmail").value = loadDefaultEmail();
    switchModalView("new");
    $("feedbackModal").classList.add("open");
    $("feedbackModal").setAttribute("aria-hidden", "false");
    setTimeout(() => $("fbTitle").focus(), 60);
  }

  function closeFeedbackModal() {
    $("feedbackModal").classList.remove("open");
    $("feedbackModal").setAttribute("aria-hidden", "true");
  }

  function validateForm() {
    const title = ($("fbTitle").value || "").trim();
    const desc = ($("fbDesc").value || "").trim();
    if (!title || !desc) {
      if (toastFn) toastFn(TRApp.i18n.t("fbValidationMsg"));
      if (!title) $("fbTitle").focus();
      else $("fbDesc").focus();
      return false;
    }
    return true;
  }

  function persistDraft(entry) {
    const items = loadItems();
    items.unshift(entry);
    saveItems(items);
    renderArchive();
  }

  function clearForm() {
    $("fbTitle").value = "";
    $("fbDesc").value = "";
  }

  function init({ showToast }) {
    toastFn = showToast;
    renderArchive();

    const btnOpen = $("btnOpenFeedback");
    const btnClose = $("btnCloseFeedback");
    const modal = $("feedbackModal");

    if (btnOpen) btnOpen.addEventListener("click", openFeedbackModal);
    if (btnClose) btnClose.addEventListener("click", closeFeedbackModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeFeedbackModal();
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal && modal.classList.contains("open")) {
        closeFeedbackModal();
      }
    });

    // Switch New / Archive tabs
    document.querySelectorAll("[data-fb-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchModalView(btn.getAttribute("data-fb-view")));
    });

    // Switch Bug / Feature type
    document.querySelectorAll("[data-fb-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentType = btn.getAttribute("data-fb-type");
        document.querySelectorAll("[data-fb-type]").forEach((b) => b.classList.toggle("active", b === btn));
        const t = TRApp.i18n.t;
        $("fbDesc").placeholder = currentType === "bug" ? t("fbBugPlaceholder") : t("fbFeaturePlaceholder");
      });
    });

    $("fbRecipientEmail").addEventListener("change", (e) => {
      saveDefaultEmail(e.target.value);
    });

    // Action 1: Save to local archive only
    $("btnFbSaveLocal").addEventListener("click", () => {
      if (!validateForm()) return;
      const entry = buildDraftEntry();
      persistDraft(entry);
      clearForm();
      if (toastFn) toastFn(TRApp.i18n.t("fbToastSaved"));
      switchModalView("archive");
    });

    // Action 2: Copy Markdown Report (+ save in archive)
    $("btnFbCopy").addEventListener("click", () => {
      if (!validateForm()) return;
      const entry = buildDraftEntry();
      const md = formatReportMarkdown(entry);
      persistDraft(entry);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(md).then(
          () => toastFn && toastFn(TRApp.i18n.t("fbToastCopied")),
          () => toastFn && toastFn(TRApp.i18n.t("fbToastSaved"))
        );
      } else {
        toastFn && toastFn(TRApp.i18n.t("fbToastSaved"));
      }
      clearForm();
    });

    // Action 3: Download Markdown Report (+ save in archive)
    $("btnFbDownload").addEventListener("click", () => {
      if (!validateForm()) return;
      const entry = buildDraftEntry();
      const md = formatReportMarkdown(entry);
      persistDraft(entry);
      downloadText(md, `feedback-${entry.type}-${entry.createdAt.slice(0, 10)}.md`, "text/markdown;charset=utf-8;");
      clearForm();
      if (toastFn) toastFn(TRApp.i18n.t("fbToastDownloaded"));
    });

    // Action 4: Open Pre-filled Email (mailto:) (+ save in archive)
    $("btnFbEmail").addEventListener("click", () => {
      if (!validateForm()) return;
      const entry = buildDraftEntry();
      const recipient = ($("fbRecipientEmail").value || "").trim();
      saveDefaultEmail(recipient);
      persistDraft(entry);

      const subject = `[Trade Republic Analytics] ${entry.type === "bug" ? "Bug" : "Feature"}: ${entry.title}`;
      const body = formatReportMarkdown(entry);
      const mailto = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailto;
      clearForm();
      if (toastFn) toastFn(TRApp.i18n.t("fbToastMailto"));
    });

    // Export full archive JSON / Markdown
    $("btnFbExportArchiveMd").addEventListener("click", () => {
      const list = loadItems();
      if (!list.length) return;
      const combined = list.map(formatReportMarkdown).join("\n\n---\n\n");
      downloadText(combined, `trade-republic-feedback-backlog.md`, "text/markdown;charset=utf-8;");
      if (toastFn) toastFn(TRApp.i18n.t("fbToastDownloaded"));
    });

    $("btnFbExportArchiveJson").addEventListener("click", () => {
      const list = loadItems();
      if (!list.length) return;
      downloadText(JSON.stringify(list, null, 2), `trade-republic-feedback-backlog.json`, "application/json;charset=utf-8;");
      if (toastFn) toastFn(TRApp.i18n.t("fbToastDownloaded"));
    });

    // Delegated archive actions
    document.addEventListener("click", (e) => {
      const tog = e.target.closest(".js-fb-toggle");
      if (tog) {
        const id = tog.getAttribute("data-id");
        const items = loadItems().map((x) => (x.id === id ? { ...x, status: x.status === "done" ? "open" : "done" } : x));
        saveItems(items);
        renderArchive();
        return;
      }
      const del = e.target.closest(".js-fb-del");
      if (del) {
        const id = del.getAttribute("data-id");
        saveItems(loadItems().filter((x) => x.id !== id));
        renderArchive();
        return;
      }
      const cpy = e.target.closest(".js-fb-copy-item");
      if (cpy) {
        const id = cpy.getAttribute("data-id");
        const found = loadItems().find((x) => x.id === id);
        if (found && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(formatReportMarkdown(found)).then(() => {
            if (toastFn) toastFn(TRApp.i18n.t("fbToastCopied"));
          });
        }
      }
    });
  }

  TRApp.feedback = {
    init,
    openFeedbackModal,
    loadItems,
    formatReportMarkdown,
  };
})(window);
