# Trade Republic Analytics

**Web app client-side (100% locale e privata)** per analizzare gli export CSV di **Trade Republic** con dashboard personalizzabile, calcolo P&L in regime **PMC (Prezzo Medio di Carico)** e **FIFO**, **Cassetto Fiscale** di riconciliazione e **Trade Coach**.

> **Privacy-first:** nessun backend, nessun database esterno, nessun tracciamento. I tuoi file CSV vengono elaborati esclusivamente nel tuo browser e salvati solo in `localStorage`.

---

## Funzionalità principali (v1.0.0)

- **Importazione CSV multi-file & multi-anno:** drag & drop di uno o più file CSV insieme, incolla testo, riconoscimento automatico del formato (`Movimenti_TR`, export `pytr` / Trade Republic), mappatura colonne interattiva e aggiunta incrementale con **deduplica automatica**.
- **Filtri rapidi per Anno & Intervallo Date:** selettore dinamico per anno (`Tutti gli anni`, `2026`, `2025`, ...) con calcolo **PMC/FIFO cross-anno** coerente dallo storico completo.
- **Dashboard personalizzabile (Drag & Drop):** due aree separate (**Riquadri KPI** e **Grafici & Widget**), spostamento/rimozione card, catalogo di **16 KPI** e **10 Grafici/Widget** (Curva Equity Lordo vs Netto, Rendimento Azioni vs ETF, Barre Mensili, Waterfall costi, Allocazione Portafoglio, P&L per Titolo/ISIN, P&L per singolo Trade, Quotazione ETF modificabile live) e ripristino default in un clic.
- **Legenda colori semantica unificata:** Verde (Guadagno Netto), Blu (Guadagno Lordo), Viola (Rendimento Positivo ETF), Rosso (Perdite & ETF Negativo), Ambra (Commissioni & Tasse), Ciano (Interessi & Dividendi), Grigio/Neutro (Pareggio & Flussi).
- **Riepilogo Periodo, Portafoglio Aperto, Riepilogo per ISIN & Operazioni Chiuse:** Win Rate, Holding Medio, Fee/Lordo, Media/Trade, prezzi modificabili live per P&L non realizzato ed export CSV pulito.
- **Cassetto Fiscale (Stima & Riconciliazione — Solo Trading):** stima plus/minusvalenze PMC vs FIFO, zainetto manuale per minusvalenze pregresse/esterne, riconciliazione scostamenti rispetto ai PDF ufficiali ed export Audit (CSV, JSON, Stampa) con `transaction_id` collegati.
- **Suggerimenti (Trade Coach & Costi):** analisi incidenza commissioni/tasse, rilevamento ticket piccoli, ISIN con alto rapporto fee/profitto, re-entry ravvicinati e raccomandazioni ordinate per impatto.
- **Feedback zero-backend & Tutorial interattivo:** onboarding guidato alla prima apertura (riapribile da *Guida*), bilingue **IT / EN** e modalità **Light / Dark**.

---

## Avvio rapido in locale

Non serve installare Node.js né alcuna dipendenza:

1. **Modalità diretta (offline):** fai doppio clic su `index.html`.
2. **Server locale PowerShell (Windows):**
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1
   ```
   Poi apri `http://localhost:8765/`.

---

## Pubblicazione gratuita su GitHub Pages

1. Carica questa cartella in un repository GitHub (branch `main`).
2. Vai in **Settings → Pages → Build and deployment**.
3. Seleziona **Source:** `Deploy from a branch`, **Branch:** `main`, cartella `/ (root)` e salva.
4. Dopo ~1 minuto l'app è disponibile pubblicamente con HTTPS su `https://<tuo-username>.github.io/<nome-repo>/`.

---

## Test unitari

Apri `tests/test-runner.html` nel browser (o `http://localhost:8765/tests/test-runner.html`) per eseguire la suite di test sui moduli fiscali, Trade Coach e invarianti di calcolo (basata su dati sintetici anonimizzati).

---

## Disclaimer

> *Stima gestionale e di riconciliazione: questa applicazione non è affiliata a Trade Republic Bank GmbH e non sostituisce il prospetto fiscale ufficiale o il parere di un commercialista.*

## Licenza

Distribuito sotto licenza [MIT](LICENSE).
