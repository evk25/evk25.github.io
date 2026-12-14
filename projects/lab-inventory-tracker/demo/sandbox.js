(function () {
  "use strict";

  const TAG_PILLS = [
    "Propulsion",
    "Motors",
    "Propellers",
    "Avionics",
    "Power & Batteries",
    "Perception",
    "Cameras & Sensors",
    "Hardware",
  ];

  const BUCKET_COLORS = [
    "#2563eb",
    "#059669",
    "#d97706",
    "#7c3aed",
    "#db2777",
    "#0891b2",
    "#dc2626",
  ];

  const BY_PROJECT_SPARE_ID = "__spare_inventory__";
  const BY_PROJECT_CONSUMED_ID = "__consumed__";

  let initialSeed = null;
  let state = null;

  // Exact production kiosk state
  let returnMode = false; // false = Lab Inventory, true = View Project / Return Items
  let activeFilterProjectId = null;
  let query = "";
  let stockFilter = "all"; // "all" | "in_stock" | "out"
  let selectedTags = []; // cumulative tags
  let tagMatchMode = "any"; // default OR ("any"), switchable to "all" when >= 2 tags selected
  let freqOnly = false;
  let selectedItemId = null;
  let selectedQty = 1;
  let showNewProj = false;
  let draggedItemId = null;
  let mouseDropTarget = null;
  let flashedBucketId = null;
  let flashTimer = null;

  // Modals, Journal, Sound, Toast
  let detailsItemId = null;
  let debugOpen = false;
  let journalOpen = false;
  let soundMuted = false;
  let toastState = null;
  let toastTimer = null;

  // TouchWiz drop SFX (exact audio buffer pipeline from PartTransferWorkspace.tsx)
  let sharedAudioCtx = null;
  let rawSfxBytesPromise = null;
  let decodedSfxBuffer = null;
  let decodingSfx = false;
  const TOUCHWIZ_URL = "./touchwiz-click.wav";

  const root = document.getElementById("lit-sandbox-root");
  if (!root) return;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hexToRgba(hex, alpha) {
    const m = /^#([0-9a-fA-F]{6})$/.exec((hex || "").trim());
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }

  function preloadTouchWizBytes() {
    if (!rawSfxBytesPromise) {
      rawSfxBytesPromise = fetch(TOUCHWIZ_URL)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null);
    }
    return rawSfxBytesPromise;
  }

  function getOrCreateAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  }

  function ensureTouchWizDecoded() {
    if (decodedSfxBuffer || decodingSfx) return;
    const ctx = getOrCreateAudioCtx();
    if (!ctx) return;
    decodingSfx = true;
    preloadTouchWizBytes()
      .then((buf) => {
        if (!buf) {
          decodingSfx = false;
          return;
        }
        return ctx.decodeAudioData(buf.slice(0)).then((decoded) => {
          decodedSfxBuffer = decoded;
          decodingSfx = false;
        });
      })
      .catch(() => {
        decodingSfx = false;
      });
  }

  function playTouchWizSfx() {
    if (soundMuted) return;
    try {
      const ctx = getOrCreateAudioCtx();
      if (ctx && decodedSfxBuffer) {
        const buf = decodedSfxBuffer;
        const fire = () => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        };
        if (ctx.state === "suspended") {
          ctx.resume().then(fire).catch(() => {});
        } else {
          fire();
        }
        return;
      }
      ensureTouchWizDecoded();
      const fallback = new Audio(TOUCHWIZ_URL);
      fallback.play().catch(() => {});
    } catch (_) {
      // Ignore autoplay blocks
    }
  }

  function showToast(message, undoFn) {
    if (toastTimer) clearTimeout(toastTimer);
    toastState = { message, undoFn: undoFn || null };
    renderToastOnly();
    toastTimer = setTimeout(() => {
      toastState = null;
      renderToastOnly();
    }, 4200);
  }

  function renderToastOnly() {
    const existing = root.querySelector(".toast");
    if (existing) existing.remove();
    if (!toastState) return;
    const div = document.createElement("div");
    div.className = "toast";
    div.innerHTML = `<span>${escapeHtml(toastState.message)}</span>`;
    if (toastState.undoFn) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm";
      btn.textContent = "Undo";
      btn.addEventListener("click", () => {
        const fn = toastState.undoFn;
        toastState = null;
        if (fn) fn();
      });
      div.appendChild(btn);
    }
    root.appendChild(div);
  }

  function triggerBucketFlash(bucketId) {
    playTouchWizSfx();
    if (flashTimer) clearTimeout(flashTimer);
    flashedBucketId = bucketId;
    render();
    flashTimer = setTimeout(() => {
      flashedBucketId = null;
      render();
    }, 420);
  }

  function getItem(id) {
    return state.items.find((i) => i.id === id) || null;
  }

  function getProject(id) {
    return state.projects.find((p) => p.id === id) || null;
  }

  function getAllocationQty(itemId, projectId) {
    const a = state.allocations.find(
      (al) => al.item_id === itemId && al.project_id === projectId
    );
    return a ? a.quantity : 0;
  }

  function getAvailableQty(item) {
    if (returnMode) {
      return activeFilterProjectId
        ? getAllocationQty(item.id, activeFilterProjectId)
        : 0;
    }
    return item.quantity;
  }

  function allocateItem(itemId, projectId, delta) {
    const item = getItem(itemId);
    const proj = getProject(projectId);
    if (!item || !proj || delta === 0) return;

    const currentAlloc = getAllocationQty(itemId, projectId);
    const actualDelta =
      delta > 0
        ? Math.min(delta, item.quantity)
        : -Math.min(Math.abs(delta), currentAlloc);

    if (actualDelta === 0) {
      showToast(
        delta > 0 ? "Item Out of Stock" : `None left in ${proj.name}`
      );
      return;
    }

    item.quantity -= actualDelta;
    const nextAlloc = currentAlloc + actualDelta;
    state.allocations = state.allocations.filter(
      (a) => !(a.item_id === itemId && a.project_id === projectId)
    );
    if (nextAlloc > 0) {
      state.allocations.push({
        item_id: itemId,
        project_id: projectId,
        quantity: nextAlloc,
      });
    }

    const moveQty = Math.abs(actualDelta);
    state.journal.unshift({
      id: Date.now(),
      action: actualDelta > 0 ? "CHECK_OUT" : "CHECK_IN",
      item_name: item.name,
      from_location: actualDelta > 0 ? item.home_location_label : proj.name,
      to_location: actualDelta > 0 ? proj.name : item.home_location_label,
      quantity: moveQty,
      timestamp: "Just now",
    });

    selectedItemId = null;
    selectedQty = 1;
    triggerBucketFlash(actualDelta > 0 ? projectId : BY_PROJECT_SPARE_ID);
    showToast(
      actualDelta > 0
        ? `Moved ${moveQty} × "${item.name}" to ${proj.name}`
        : `Returned ${moveQty} × "${item.name}" to Spare Inventory`,
      () => allocateItem(itemId, projectId, -actualDelta)
    );
  }

  function consumeItem(itemId, projectId, qty) {
    const item = getItem(itemId);
    const proj = getProject(projectId);
    if (!item || !proj || qty <= 0) return;

    const currentAlloc = getAllocationQty(itemId, projectId);
    const consumeQty = Math.min(qty, currentAlloc);
    if (consumeQty <= 0) return;

    const nextAlloc = currentAlloc - consumeQty;
    state.allocations = state.allocations.filter(
      (a) => !(a.item_id === itemId && a.project_id === projectId)
    );
    if (nextAlloc > 0) {
      state.allocations.push({
        item_id: itemId,
        project_id: projectId,
        quantity: nextAlloc,
      });
    }

    state.journal.unshift({
      id: Date.now(),
      action: "CONSUMED",
      item_name: item.name,
      from_location: proj.name,
      to_location: "Consumed / Destroyed",
      quantity: consumeQty,
      timestamp: "Just now",
    });

    selectedItemId = null;
    selectedQty = 1;
    triggerBucketFlash(BY_PROJECT_CONSUMED_ID);
    showToast(
      `Marked ${consumeQty} × "${item.name}" as consumed from ${proj.name}`,
      () => {
        // Undo consume: restore allocation
        const cur = getAllocationQty(itemId, projectId);
        state.allocations = state.allocations.filter(
          (a) => !(a.item_id === itemId && a.project_id === projectId)
        );
        state.allocations.push({
          item_id: itemId,
          project_id: projectId,
          quantity: cur + consumeQty,
        });
        state.journal.unshift({
          id: Date.now(),
          action: "CHECK_OUT",
          item_name: item.name,
          from_location: "Undo Consumed",
          to_location: proj.name,
          quantity: consumeQty,
          timestamp: "Just now",
        });
        render();
        showToast(`Restored ${consumeQty} × "${item.name}" to ${proj.name}`);
      }
    );
  }

  function createProjectBucket(name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = "proj-" + Date.now();
    const color = BUCKET_COLORS[state.projects.length % BUCKET_COLORS.length];
    state.projects.push({
      id,
      name: trimmed,
      description: "Quick-created on Kiosk",
      color,
      is_incomplete: true,
    });
    showNewProj = false;
    render();
    showToast(`Created project bucket "${trimmed}"`);
  }

  function exportLowStockCsv() {
    const lowItems = state.items.filter((i) => i.quantity <= i.min_quantity);
    const headers = [
      "Part Name",
      "Current Spare Qty",
      "Min Baseline Qty",
      "Recommended Order Qty",
      "Home Bin",
      "Supplier",
      "Reorder URL",
    ];
    const rows = lowItems.map((i) => {
      const orderQty = Math.max(i.min_quantity * 2 - i.quantity, i.min_quantity);
      return [
        i.name,
        i.quantity,
        i.min_quantity,
        orderQty,
        i.home_location_label,
        i.supplier_name,
        i.purchase_url,
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "low-stock-reorder-demo.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${lowItems.length} low-stock SKUs to CSV`);
  }

  function resetSandbox() {
    state = clone(initialSeed);
    query = "";
    stockFilter = "all";
    selectedTags = [];
    tagMatchMode = "any";
    freqOnly = false;
    selectedItemId = null;
    selectedQty = 1;
    returnMode = false;
    activeFilterProjectId = state.projects[0] ? state.projects[0].id : null;
    showNewProj = false;
    detailsItemId = null;
    debugOpen = false;
    renderModals();
    render();
    showToast("Sandbox reset to initial demo inventory");
  }

  function getFilteredItems() {
    const q = query.trim().toLowerCase();
    const selLower = selectedTags.map((t) => t.toLowerCase());

    return state.items.filter((item) => {
      if (returnMode) {
        const alloc = activeFilterProjectId
          ? getAllocationQty(item.id, activeFilterProjectId)
          : 0;
        if (alloc <= 0) return false;
      } else {
        if (stockFilter === "in_stock" && item.quantity <= 0) return false;
        if (stockFilter === "out" && item.quantity > 0) return false;
      }

      if (freqOnly && !item.frequent) return false;

      if (selLower.length > 0) {
        const itemTagsLower = (item.tags || []).map((t) => t.toLowerCase());
        if (tagMatchMode === "all") {
          if (!selLower.every((t) => itemTagsLower.includes(t))) return false;
        } else {
          if (!selLower.some((t) => itemTagsLower.includes(t))) return false;
        }
      }

      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.specs || "").toLowerCase().includes(q) ||
        (item.home_location_label || "").toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }

  function renderFloorplanSvg(item) {
    const boxes = state.storage_units
      .map((u) => {
        const isActive = u.id === item.unit_id;
        const fill = isActive ? "#dbeafe" : "#ffffff";
        const stroke = isActive ? "#2563eb" : "#64748b";
        const sw = isActive ? 2.5 : 1.5;
        const pin = isActive
          ? `<circle cx="${u.map_x + u.width - 7}" cy="${u.map_y + 8}" r="4.5" fill="#059669" />
             <circle cx="${u.map_x + u.width - 7}" cy="${u.map_y + 8}" r="8" fill="none" stroke="#059669" stroke-width="1.5" opacity="0.55" />`
          : "";
        return `
          <rect x="${u.map_x}" y="${u.map_y}" width="${u.width}" height="${u.height}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />
          <text x="${u.map_x + 4}" y="${u.map_y + 11}" font-size="6.2" font-weight="700" fill="#111827">${escapeHtml(u.name.split(":")[0])}</text>
          <text x="${u.map_x + 4}" y="${u.map_y + 19}" font-size="4.8" fill="#475569">${escapeHtml(u.zone)}</text>
          ${pin}
        `;
      })
      .join("");

    return `
      <svg viewBox="0 0 100 94" class="locate-floorplan-svg" width="100%" height="165" role="img" aria-label="Lab floorplan diagram">
        <rect x="1" y="1" width="98" height="92" fill="#eef2f6" stroke="#cbd5e1" stroke-width="1" />
        <text x="50" y="9" text-anchor="middle" font-size="4.6" fill="#64748b" font-family="monospace">LAB FLOORPLAN</text>
        ${boxes}
        <rect x="38" y="87" width="24" height="5" fill="#cbd5e1" />
        <text x="50" y="91" text-anchor="middle" font-size="4" fill="#334155" font-family="monospace">DOOR</text>
      </svg>
    `;
  }

  function renderShelfSvg(item) {
    const unit =
      state.storage_units.find((u) => u.id === item.unit_id) ||
      state.storage_units[0];
    const shelves = unit.shelves || ["Shelf 1", "Shelf 2", "Shelf 3"];
    const rowCount = shelves.length;
    const rowH = Math.floor(74 / rowCount);
    const binCols = 4;

    let rowsHtml = "";
    shelves.forEach((shelfLabel, rIdx) => {
      const y = 14 + rIdx * rowH;
      rowsHtml += `<text x="4" y="${y + 7}" font-size="4.6" font-weight="700" fill="#475569" font-family="monospace">${escapeHtml(shelfLabel)}</text>`;
      for (let c = 0; c < binCols; c++) {
        const bx = 34 + c * 15.5;
        const by = y + 1;
        const bh = rowH - 5;
        const isHit = rIdx === item.shelf_index && c === item.bin_slot;
        rowsHtml += `
          <rect x="${bx}" y="${by}" width="13.5" height="${bh}" rx="1.5"
            fill="${isHit ? "#10b981" : "#ffffff"}"
            stroke="${isHit ? "#047857" : "#94a3b8"}"
            stroke-width="${isHit ? "2" : "1"}" />
          ${
            isHit
              ? `<text x="${bx + 6.75}" y="${by + bh / 2 + 1.8}" text-anchor="middle" font-size="4.6" font-weight="700" fill="#ffffff">HERE</text>`
              : ""
          }
        `;
      }
    });

    return `
      <svg viewBox="0 0 100 94" class="locate-floorplan-svg" width="100%" height="165" role="img" aria-label="Shelf bin diagram">
        <rect x="1" y="1" width="98" height="92" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1" />
        <text x="50" y="9" text-anchor="middle" font-size="4.8" font-weight="700" fill="#111827" font-family="monospace">${escapeHtml(unit.name)}</text>
        ${rowsHtml}
      </svg>
    `;
  }

  function renderModals() {
    const existing = document.getElementById("kiosk-modal-host");
    if (existing) existing.remove();

    if (detailsItemId) {
      const item = getItem(detailsItemId);
      if (!item) return;
      const isOut = item.quantity <= 0;
      const isLow = item.quantity > 0 && item.quantity <= item.min_quantity;
      const statusBadge = isOut
        ? `<span class="badge badge-low">Out of Stock (Min: ${item.min_quantity})</span>`
        : isLow
        ? `<span class="badge badge-project">Running Low (Min: ${item.min_quantity})</span>`
        : `<span class="badge badge-home">In Stock (Min: ${item.min_quantity})</span>`;

      const itemAllocs = state.allocations.filter(
        (a) => a.item_id === item.id && a.quantity > 0
      );
      const allocRowsHtml = itemAllocs
        .map((a) => {
          const p = getProject(a.project_id);
          if (!p) return "";
          return `
            <div class="locate-bucket-row" style="background-color:${hexToRgba(p.color, 0.25)};">
              <strong>${escapeHtml(p.name)}</strong>
              <span class="badge" style="background:#ffffff;">${a.quantity} checked out</span>
            </div>
          `;
        })
        .join("");

      const backdrop = document.createElement("div");
      backdrop.id = "kiosk-modal-host";
      backdrop.className = "kiosk-modal-backdrop";
      backdrop.innerHTML = `
        <div class="modal-card locate-modal-card" role="dialog" aria-modal="true" aria-label="Part details and shelf map">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
            <div>
              <div style="font-weight:700;font-size:17px;">${escapeHtml(item.name)}</div>
              <div style="font-size:13px;color:var(--muted);margin-top:2px;">${escapeHtml(item.specs)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                <span class="badge">Spare Qty: ${item.quantity}</span>
                ${statusBadge}
                <span class="badge badge-home">Home: ${escapeHtml(item.home_location_label)}</span>
              </div>
            </div>
            <button type="button" class="btn btn-sm" data-close-modal>Close</button>
          </div>

          ${
            itemAllocs.length > 0
              ? `<div>
                  <div class="locate-panel-title" style="margin-bottom:4px;">Checked Out to Projects</div>
                  <div class="locate-buckets-list">${allocRowsHtml}</div>
                </div>`
              : ""
          }

          <div class="locate-grid">
            <div class="locate-panel">
              <div class="locate-panel-title">1. Lab Floorplan</div>
              ${renderFloorplanSvg(item)}
              <div class="locate-panel-caption">Highlighted storage unit in the lab bay.</div>
            </div>
            <div class="locate-panel">
              <div class="locate-panel-title">2. Shelf &amp; Bin Diagram</div>
              ${renderShelfSvg(item)}
              <div class="locate-panel-caption">Home Bin: <strong>${escapeHtml(item.home_location_label)}</strong></div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid var(--border);">
            <button type="button" class="btn btn-sm" data-export-csv>Export Low-Stock Order (CSV)</button>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(item.purchase_url)}" target="_blank" rel="noopener noreferrer">
              Reorder at ${escapeHtml(item.supplier_name)} &#8599;
            </a>
          </div>
        </div>
      `;

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop || e.target.closest("[data-close-modal]")) {
          detailsItemId = null;
          renderModals();
        }
      });
      const csvBtn = backdrop.querySelector("[data-export-csv]");
      if (csvBtn) csvBtn.addEventListener("click", exportLowStockCsv);
      document.body.appendChild(backdrop);
      return;
    }

    if (debugOpen) {
      const backdrop = document.createElement("div");
      backdrop.id = "kiosk-modal-host";
      backdrop.className = "kiosk-modal-backdrop";
      backdrop.innerHTML = `
        <div class="modal-card debug-modal-card" role="dialog" aria-modal="true" aria-label="Kiosk Debug Info">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <span style="font-weight:700;font-size:17px;">Kiosk Debug Info</span>
            <button type="button" class="btn btn-sm" data-close-modal>Close</button>
          </div>
          <div class="debug-info-list">
            <div class="debug-info-row">
              <span class="debug-info-label">Mode</span>
              <span class="debug-info-value">Client-Side Portfolio Sandbox</span>
            </div>
            <div class="debug-info-row">
              <span class="debug-info-label">Tracked SKUs</span>
              <span class="debug-info-value">${state.items.length} sample items</span>
            </div>
            <div class="debug-info-row">
              <span class="debug-info-label">Drop SFX</span>
              <span class="debug-info-value">${soundMuted ? "Muted" : "TouchWiz Click (Active)"}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn btn-sm" data-debug-reset>Reset Sandbox</button>
          </div>
          <div class="debug-credit">
            <div>Built by Evan Kaba '27</div>
            <div style="font-weight:600;font-size:12px;margin-top:2px;">github:evk25</div>
          </div>
        </div>
      `;
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop || e.target.closest("[data-close-modal]")) {
          debugOpen = false;
          renderModals();
        }
      });
      const rstBtn = backdrop.querySelector("[data-debug-reset]");
      if (rstBtn) rstBtn.addEventListener("click", resetSandbox);
      document.body.appendChild(backdrop);
    }
  }

  function render() {
    const focusSearch =
      document.activeElement && document.activeElement.id === "kiosk-search-input";
    const selStart = focusSearch ? document.activeElement.selectionStart : null;

    if (!activeFilterProjectId || !getProject(activeFilterProjectId)) {
      activeFilterProjectId = state.projects[0] ? state.projects[0].id : null;
    }
    const activeFilterProject = getProject(activeFilterProjectId);
    const filteredItems = getFilteredItems();
    const freqCount = state.items.filter((i) => i.frequent).length;
    const hasFilters = selectedTags.length > 0 || freqOnly;
    const hasSelectedItem = Boolean(selectedItemId && getItem(selectedItemId));

    const totalUnits = returnMode
      ? filteredItems.reduce(
          (sum, it) =>
            sum +
            (activeFilterProject
              ? getAllocationQty(it.id, activeFilterProject.id)
              : 0),
          0
        )
      : filteredItems.reduce((sum, it) => sum + it.quantity, 0);

    // Left pane header
    let leftHeaderHtml = "";
    if (returnMode) {
      const projOptions = state.projects
        .map(
          (p) =>
            `<option value="${escapeHtml(p.id)}" ${
              activeFilterProject && p.id === activeFilterProject.id
                ? "selected"
                : ""
            }>${escapeHtml(p.name)}</option>`
        )
        .join("");
      const projBg = activeFilterProject ? activeFilterProject.color : "#2563eb";
      leftHeaderHtml = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap;">
          <span style="color:#000000;white-space:nowrap;">Project:</span>
          <select aria-label="Select project" id="kiosk-project-select" class="kiosk-header-project-select" style="background-color:${escapeHtml(projBg)};border-color:${escapeHtml(projBg)};">
            ${projOptions}
          </select>
          <span style="white-space:nowrap;">(${filteredItems.length} unique, ${totalUnits} total)</span>
        </div>
      `;
    } else {
      leftHeaderHtml = `
        <span style="white-space:nowrap;">${
          freqOnly ? "★ Freq. " : ""
        }Results (${filteredItems.length} unique, ${totalUnits} total)</span>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          ${
            selectedTags.length >= 2
              ? `<button type="button" id="kiosk-match-mode-btn" class="pill pill-match-mode" style="padding:4px 10px;font-size:12px;line-height:1.2;" title="Switch between requiring ALL selected tags (AND) or ANY selected tag (OR)">Match: ${
                  tagMatchMode === "all" ? "All" : "Any"
                }</button>`
              : ""
          }
          ${
            selectedTags.length > 0
              ? `<span style="font-size:12px;font-weight:600;color:var(--primary);white-space:nowrap;">${selectedTags.length} ${
                  selectedTags.length === 1 ? "tag" : "tags"
                } active</span>`
              : ""
          }
          <select aria-label="Filter by stock status" id="kiosk-stock-select" class="kiosk-header-stock-select">
            <option value="all" ${stockFilter === "all" ? "selected" : ""}>All Stock</option>
            <option value="in_stock" ${stockFilter === "in_stock" ? "selected" : ""}>In Stock (&gt;0)</option>
            <option value="out" ${stockFilter === "out" ? "selected" : ""}>Out of Stock (0)</option>
          </select>
        </div>
      `;
    }

    // Left pane rows (exact KioskResultRow)
    let rowsHtml = "";
    if (filteredItems.length === 0) {
      rowsHtml = returnMode
        ? `<div style="padding:24px;text-align:center;color:var(--muted);">No items currently checked out to <strong>${escapeHtml(
            activeFilterProject ? activeFilterProject.name : "this project"
          )}</strong>.</div>`
        : `<div style="padding:24px;text-align:center;color:var(--muted);">No matching parts found.</div>`;
    } else {
      rowsHtml = filteredItems
        .map((item) => {
          const availQty = getAvailableQty(item);
          const isOut = availQty <= 0;
          const isSelected = selectedItemId === item.id;
          const qtyBadgeClass = returnMode
            ? "badge-project"
            : isOut
            ? "badge-low"
            : "";
          const qtyLabel = returnMode ? `Out: ${availQty}` : `Qty: ${availQty}`;

          return `
            <div data-item-id="${escapeHtml(item.id)}"
              class="item-card kiosk-result-row ${isSelected ? "selected" : ""} ${
            isOut ? "out-of-stock" : ""
          }"
              draggable="${isOut ? "false" : "true"}">
              <div class="kiosk-result-row-body">
                <div style="min-width:0;flex:1;">
                  <div class="item-title kiosk-result-title">
                    ${
                      item.frequent
                        ? `<span style="color:#d97706;font-size:13px;" title="Popular / Frequent item">★</span>`
                        : ""
                    }
                    <span>${escapeHtml(item.name)}</span>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                  ${
                    !isSelected
                      ? `<span class="badge ${qtyBadgeClass}" style="font-size:12px;padding:4px 9px;">${qtyLabel}</span>`
                      : ""
                  }
                  <button type="button" class="btn btn-sm" data-details-id="${escapeHtml(
                    item.id
                  )}">Details</button>
                  ${
                    isSelected
                      ? `<div class="select-qty-stepper">
                          <button type="button" class="select-qty-btn ${
                            selectedQty <= 1 ? "is-disabled" : ""
                          }" data-step-item="${escapeHtml(
                          item.id
                        )}" data-step-delta="-1" aria-label="Decrease selected quantity">&minus;</button>
                          <span class="select-qty-val">${selectedQty} of ${availQty}</span>
                          <button type="button" class="select-qty-btn ${
                            selectedQty >= availQty ? "is-disabled" : ""
                          }" data-step-item="${escapeHtml(
                          item.id
                        )}" data-step-delta="1" aria-label="Increase selected quantity">+</button>
                        </div>`
                      : ""
                  }
                </div>
              </div>
              <button type="button" class="kiosk-row-drawer-btn ${
                isSelected ? "open" : ""
              }" data-drawer-id="${escapeHtml(item.id)}" aria-label="${
            isSelected ? "Close quantity selector" : "Open quantity selector"
          }">${isSelected ? "×" : "+"}</button>
            </div>
          `;
        })
        .join("");
    }

    // Right pane cards (exact KioskProjectCard or Return/Consume targets)
    let rightCardsHtml = "";
    if (returnMode) {
      const actions = [
        { id: BY_PROJECT_SPARE_ID, label: "Spare Inventory", color: "#059669" },
        { id: BY_PROJECT_CONSUMED_ID, label: "Consumed", color: "#dc2626" },
      ];
      rightCardsHtml = actions
        .map((action) => {
          const isDropTarget = mouseDropTarget === action.id;
          const isFlashing = flashedBucketId === action.id;
          const bg =
            isDropTarget || isFlashing
              ? hexToRgba(action.color, 0.5)
              : hexToRgba(action.color, 0.25);
          const borderColor =
            hasSelectedItem || isFlashing ? action.color : "transparent";
          return `
            <div data-bucket-id="${action.id}"
              class="bucket-card kiosk-bucket-card ${
                hasSelectedItem ? "ready-target" : ""
              } ${isDropTarget ? "drop-active" : ""}"
              style="background-color:${bg};border-color:${borderColor};">
              <div class="bucket-header">
                <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <span>${escapeHtml(action.label)}</span>
                  ${
                    hasSelectedItem
                      ? `<span style="color:${action.color};font-size:15px;font-weight:700;flex-shrink:0;">Select</span>`
                      : ""
                  }
                </span>
              </div>
            </div>
          `;
        })
        .join("");
    } else {
      rightCardsHtml = state.projects
        .map((proj) => {
          const isDropTarget = mouseDropTarget === proj.id;
          const isFlashing = flashedBucketId === proj.id;
          const bg =
            isDropTarget || isFlashing
              ? hexToRgba(proj.color, 0.5)
              : hexToRgba(proj.color, 0.25);
          const borderColor =
            hasSelectedItem || isFlashing ? proj.color : "transparent";
          return `
            <div data-bucket-id="${escapeHtml(proj.id)}"
              class="bucket-card kiosk-bucket-card ${
                hasSelectedItem ? "ready-target" : ""
              } ${isDropTarget ? "drop-active" : ""}"
              style="background-color:${bg};border-color:${borderColor};">
              <div class="bucket-header">
                <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(
                    proj.name
                  )}</span>
                  ${
                    hasSelectedItem
                      ? `<span style="color:${escapeHtml(
                          proj.color
                        )};font-size:15px;font-weight:700;flex-shrink:0;">Select</span>`
                      : ""
                  }
                  ${
                    proj.is_incomplete
                      ? `<span class="badge badge-project">Incomplete</span>`
                      : ""
                  }
                </span>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // TagFilterBar pills
    const selectedSet = new Set(selectedTags.map((t) => t.toLowerCase()));
    const tagPillsHtml = TAG_PILLS.map((tag) => {
      const isActive = selectedSet.has(tag.toLowerCase());
      return `<button type="button" class="pill kiosk-filter-pill ${
        isActive ? "active" : ""
      }" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
    }).join("");

    // Movement Journal drawer rows
    const journalRowsHtml = state.journal
      .slice(0, 12)
      .map(
        (j) => `
          <div class="lit-journal-row">
            <div>
              <span class="lit-action-tag ${escapeHtml(j.action)}">${escapeHtml(
          j.action
        )}</span>
              <strong>${j.quantity} × ${escapeHtml(j.item_name)}</strong>
              <span style="color:var(--muted);">(${escapeHtml(
                j.from_location
              )} &rarr; ${escapeHtml(j.to_location)})</span>
            </div>
            <span style="color:var(--muted);font-size:11px;">${escapeHtml(
              j.timestamp
            )}</span>
          </div>
        `
      )
      .join("");

    root.innerHTML = `
      <div class="kiosk-shell">
        <div class="kiosk-controls">
          <div class="kiosk-search-row">
            <img src="./lab-logo.svg" alt="Lab Logo" class="kiosk-home-logo" />
            <div class="kiosk-search-input-wrap">
              <input id="kiosk-search-input" class="input"
                placeholder="Search spare inventory by part, tag, spec, material, or home bin..."
                value="${escapeHtml(query)}" />
              ${
                query
                  ? `<button type="button" id="kiosk-clear-search" class="btn">Clear</button>`
                  : ""
              }
            </div>
            <div class="kiosk-stock-wrap">
              <button type="button" id="kiosk-return-mode-btn" class="kiosk-return-mode-btn">
                ${returnMode ? "Lab Inventory" : "View Project / Return Items"}
              </button>
            </div>
          </div>

          <div class="tag-filter-wrapper">
            <div class="pill-row kiosk-filter-row">
              <button type="button" class="pill kiosk-filter-pill ${
                !hasFilters ? "active" : ""
              }" data-tag="__ALL__">All</button>
              <button type="button" class="pill kiosk-filter-pill pill-freq ${
                freqOnly ? "active" : ""
              }" data-tag="__FREQ__">★ Freq.${
      freqCount > 0 ? ` (${freqCount})` : ""
    }</button>
              ${tagPillsHtml}
              <button type="button" id="kiosk-debug-btn" class="pill kiosk-filter-pill pill-debug ${
                debugOpen ? "active" : ""
              }">Debug</button>
            </div>
          </div>
        </div>

        <div class="kiosk-main">
          <div class="pane pane-left">
            <div class="pane-header">${leftHeaderHtml}</div>
            <div class="pane-scroll">${rowsHtml}</div>
          </div>

          <div class="pane">
            <div class="pane-header" style="padding:0 10px 0 12px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span style="white-space:nowrap;">${
                  returnMode ? "Move Project Items To" : "Projects"
                }</span>
                ${
                  hasSelectedItem
                    ? `<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--danger);color:#ffffff;font-size:12px;font-weight:700;line-height:1.2;white-space:nowrap;">Select item destination</span>`
                    : ""
                }
              </div>
              ${
                !returnMode
                  ? `<button type="button" id="kiosk-quick-create-toggle" class="btn btn-sm ${
                      showNewProj ? "" : "btn-primary"
                    }" style="border-radius:999px;padding:4px 10px;font-size:12px;line-height:1.2;">${
                      showNewProj ? "Cancel" : "+ Quick Create"
                    }</button>`
                  : ""
              }
            </div>
            <div class="pane-scroll">
              ${
                showNewProj && !returnMode
                  ? `<form id="kiosk-quick-create-form" class="kiosk-quick-create">
                      <div style="display:flex;gap:6px;width:100%;">
                        <input id="kiosk-quick-create-input" class="input" placeholder="Quick project name..." required />
                        <button class="btn btn-primary btn-sm" type="submit" style="flex-shrink:0;">Create</button>
                      </div>
                      <div class="kiosk-quick-create-hint">
                        Marked <strong>Incomplete</strong>: fill in owner &amp; details later on the Wiki Portal.
                      </div>
                    </form>`
                  : ""
              }
              ${rightCardsHtml}
            </div>
          </div>
        </div>
      </div>

      <div class="lit-sandbox-footer">
        <div class="lit-sandbox-footer-bar">
          <button type="button" id="lit-journal-toggle" class="lit-journal-toggle-btn">
            <span>Movement Journal (${state.journal.length})</span>
            <span>${journalOpen ? "&#9650;" : "&#9660;"}</span>
          </button>
          <div class="lit-footer-actions">
            <a href="/projects/lab-inventory-tracker/" class="btn btn-sm">&larr; Project Page</a>
            <button type="button" id="lit-mute-btn" class="btn btn-sm">${
              soundMuted ? "SFX: Off" : "SFX: On"
            }</button>
            <button type="button" id="lit-reset-btn" class="btn btn-sm">Reset Sandbox</button>
          </div>
        </div>
        ${journalOpen ? `<div class="lit-journal-list">${journalRowsHtml}</div>` : ""}
      </div>
    `;

    bindEvents();
    renderToastOnly();

    if (focusSearch) {
      const inp = document.getElementById("kiosk-search-input");
      if (inp) {
        inp.focus();
        if (selStart !== null) inp.setSelectionRange(selStart, selStart);
      }
    }
  }

  function bindEvents() {
    // Search input
    const searchInput = document.getElementById("kiosk-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        query = e.target.value;
        render();
      });
    }

    const clearBtn = document.getElementById("kiosk-clear-search");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        query = "";
        render();
        const inp = document.getElementById("kiosk-search-input");
        if (inp) inp.focus();
      });
    }

    // View Project / Return Items mode toggle
    const returnModeBtn = document.getElementById("kiosk-return-mode-btn");
    if (returnModeBtn) {
      returnModeBtn.addEventListener("click", () => {
        returnMode = !returnMode;
        if (returnMode) showNewProj = false;
        selectedItemId = null;
        selectedQty = 1;
        render();
      });
    }

    // Header selects
    const stockSelect = document.getElementById("kiosk-stock-select");
    if (stockSelect) {
      stockSelect.addEventListener("change", (e) => {
        stockFilter = e.target.value;
        selectedItemId = null;
        selectedQty = 1;
        render();
      });
    }

    const projSelect = document.getElementById("kiosk-project-select");
    if (projSelect) {
      projSelect.addEventListener("change", (e) => {
        activeFilterProjectId = e.target.value;
        selectedItemId = null;
        selectedQty = 1;
        render();
      });
    }

    const matchModeBtn = document.getElementById("kiosk-match-mode-btn");
    if (matchModeBtn) {
      matchModeBtn.addEventListener("click", () => {
        tagMatchMode = tagMatchMode === "all" ? "any" : "all";
        render();
      });
    }

    // Tag pills
    root.querySelectorAll("[data-tag]").forEach((pill) => {
      pill.addEventListener("click", () => {
        const tag = pill.dataset.tag;
        if (tag === "__ALL__") {
          selectedTags = [];
          freqOnly = false;
        } else if (tag === "__FREQ__") {
          freqOnly = !freqOnly;
        } else {
          const exists = selectedTags.some(
            (t) => t.toLowerCase() === tag.toLowerCase()
          );
          if (exists) {
            selectedTags = selectedTags.filter(
              (t) => t.toLowerCase() !== tag.toLowerCase()
            );
          } else {
            selectedTags = [...selectedTags, tag];
          }
        }
        render();
      });
    });

    // Debug modal trigger
    const debugBtn = document.getElementById("kiosk-debug-btn");
    if (debugBtn) {
      debugBtn.addEventListener("click", () => {
        debugOpen = true;
        renderModals();
      });
    }

    // Details modal triggers
    root.querySelectorAll("[data-details-id]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        detailsItemId = btn.dataset.detailsId;
        renderModals();
      });
    });

    // Quantity stepper buttons
    root.querySelectorAll("[data-step-item]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.stepItem;
        const delta = parseInt(btn.dataset.stepDelta, 10);
        const item = getItem(id);
        if (!item) return;
        const maxQty = getAvailableQty(item);
        if (delta > 0) {
          if (selectedQty >= maxQty) {
            showToast(
              returnMode ? "Max checked-out qty selected" : "Item Out of Stock"
            );
            return;
          }
          selectedQty = Math.min(selectedQty + 1, maxQty);
        } else {
          if (selectedQty <= 1) return;
          selectedQty = Math.max(1, selectedQty - 1);
        }
        render();
      });
    });

    // Row right-edge drawer '+' / '×' toggle
    root.querySelectorAll("[data-drawer-id]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.drawerId;
        const item = getItem(id);
        if (!item) return;
        const maxQty = getAvailableQty(item);
        if (selectedItemId === id) {
          selectedItemId = null;
          selectedQty = 1;
        } else if (maxQty <= 0) {
          showToast(returnMode ? "None left in project" : "Item Out of Stock");
          return;
        } else {
          selectedItemId = id;
          selectedQty = 1;
        }
        render();
      });
    });

    // Item rows (tap-to-select/increment + HTML5 drag with custom ghost)
    root.querySelectorAll("[data-item-id]").forEach((row) => {
      const id = row.dataset.itemId;
      const item = getItem(id);
      if (!item) return;

      row.addEventListener("click", () => {
        const maxQty = getAvailableQty(item);
        if (maxQty <= 0) {
          showToast(returnMode ? "None left in project" : "Item Out of Stock");
          return;
        }
        if (selectedItemId === id) {
          if (selectedQty >= maxQty) {
            showToast(
              returnMode ? "Max checked-out qty selected" : "Item Out of Stock"
            );
            return;
          }
          selectedQty = Math.min(selectedQty + 1, maxQty);
        } else {
          selectedItemId = id;
          selectedQty = 1;
        }
        render();
      });

      if (getAvailableQty(item) > 0) {
        row.addEventListener("dragstart", (e) => {
          draggedItemId = id;
          e.dataTransfer.setData("text/plain", id);
          e.dataTransfer.effectAllowed = "move";
          const qty = id === selectedItemId ? selectedQty : 1;
          const ghost = document.createElement("div");
          ghost.className = "drag-ghost-rect";
          ghost.style.top = "-9999px";
          ghost.style.left = "-9999px";
          ghost.innerHTML = `<span class="drag-ghost-name">${escapeHtml(
            item.name
          )}</span><span class="drag-ghost-qty">×${qty}</span>`;
          document.body.appendChild(ghost);
          e.dataTransfer.setDragImage(
            ghost,
            Math.round(ghost.offsetWidth / 2),
            Math.round(ghost.offsetHeight / 2)
          );
          requestAnimationFrame(() => ghost.remove());
        });

        row.addEventListener("dragend", () => {
          draggedItemId = null;
          if (mouseDropTarget !== null) {
            mouseDropTarget = null;
            render();
          }
        });
      }
    });

    // Quick Create toggle & form
    const qcToggle = document.getElementById("kiosk-quick-create-toggle");
    if (qcToggle) {
      qcToggle.addEventListener("click", () => {
        showNewProj = !showNewProj;
        render();
        const inp = document.getElementById("kiosk-quick-create-input");
        if (inp) inp.focus();
      });
    }

    const qcForm = document.getElementById("kiosk-quick-create-form");
    if (qcForm) {
      qcForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = document.getElementById("kiosk-quick-create-input");
        if (inp && inp.value.trim()) createProjectBucket(inp.value);
      });
    }

    // Bucket / Return / Consume cards (drop + tap-to-assign)
    root.querySelectorAll("[data-bucket-id]").forEach((bucket) => {
      const targetId = bucket.dataset.bucketId;

      bucket.addEventListener("dragenter", (e) => {
        e.preventDefault();
        if (mouseDropTarget !== targetId) {
          mouseDropTarget = targetId;
          bucket.classList.add("drop-active");
        }
      });

      bucket.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!bucket.classList.contains("drop-active")) {
          bucket.classList.add("drop-active");
        }
      });

      bucket.addEventListener("dragleave", (e) => {
        if (!bucket.contains(e.relatedTarget)) {
          bucket.classList.remove("drop-active");
          if (mouseDropTarget === targetId) mouseDropTarget = null;
        }
      });

      bucket.addEventListener("drop", (e) => {
        e.preventDefault();
        bucket.classList.remove("drop-active");
        mouseDropTarget = null;
        const id = e.dataTransfer.getData("text/plain") || draggedItemId;
        if (!id) return;
        const qtyToMove = id === selectedItemId ? selectedQty : 1;
        if (targetId === BY_PROJECT_SPARE_ID) {
          if (activeFilterProjectId) allocateItem(id, activeFilterProjectId, -qtyToMove);
        } else if (targetId === BY_PROJECT_CONSUMED_ID) {
          if (activeFilterProjectId) consumeItem(id, activeFilterProjectId, qtyToMove);
        } else {
          allocateItem(id, targetId, qtyToMove);
        }
      });

      bucket.addEventListener("click", () => {
        if (!selectedItemId) return;
        if (targetId === BY_PROJECT_SPARE_ID) {
          if (activeFilterProjectId) allocateItem(selectedItemId, activeFilterProjectId, -selectedQty);
        } else if (targetId === BY_PROJECT_CONSUMED_ID) {
          if (activeFilterProjectId) consumeItem(selectedItemId, activeFilterProjectId, selectedQty);
        } else {
          allocateItem(selectedItemId, targetId, selectedQty);
        }
      });
    });

    // Footer controls
    const journalToggle = document.getElementById("lit-journal-toggle");
    if (journalToggle) {
      journalToggle.addEventListener("click", () => {
        journalOpen = !journalOpen;
        render();
      });
    }

    const muteBtn = document.getElementById("lit-mute-btn");
    if (muteBtn) {
      muteBtn.addEventListener("click", () => {
        soundMuted = !soundMuted;
        render();
      });
    }

    const resetBtn = document.getElementById("lit-reset-btn");
    if (resetBtn) resetBtn.addEventListener("click", resetSandbox);
  }

  // Unlock TouchWiz audio on first gesture (matching production)
  const unlockAudio = () => {
    ensureTouchWizDecoded();
    const ctx = getOrCreateAudioCtx();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  window.addEventListener("click", unlockAudio, { once: true });
  window.addEventListener("touchstart", unlockAudio, { once: true, passive: true });

  // Escape closes modals
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (detailsItemId || debugOpen)) {
      detailsItemId = null;
      debugOpen = false;
      renderModals();
    }
  });

  // Boot
  preloadTouchWizBytes();
  fetch("./demo-inventory.json")
    .then((res) => {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then((data) => {
      initialSeed = data;
      state = clone(data);
      activeFilterProjectId = state.projects[0] ? state.projects[0].id : null;
      render();
    })
    .catch((err) => {
      root.innerHTML = `<div style="padding:20px;color:#dc2626;font-size:14px;">Failed to load demo inventory data (${escapeHtml(
        String(err)
      )}).</div>`;
    });
})();
