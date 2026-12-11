/**
 * Groq LPU Die & Plesiosynchronous 4-Chip C2C Rack Visualizer
 * Zero-dependency ES6+ HTML5 Canvas module.
 * Dieter Rams / Braun industrial-design hardware schematic aesthetic.
 */
(function () {
  'use strict';

  const MAX_CYCLES = 64;
  const CYCLES_PER_SECOND = 2.4; // Readable, precision-oscilloscope playback speed

  // Minimalist / v3.css Functional Palette
  const COLORS = {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    substrate: '#FAFAFA',
    hairline: '#D8D8D8',
    grid: '#E8E8E8',
    ink: '#282828',
    inkMuted: '#595959',
    inkFaint: '#888888',
    MEM: '#1D5FD6',
    MXM: '#0F8A5F',
    VXM: '#C87A0A',
    SXM: '#7B3FE4',
    ICU: '#D63B2F',
    MEM_BG: 'rgba(29, 95, 214, 0.08)',
    MXM_BG: 'rgba(15, 138, 95, 0.08)',
    VXM_BG: 'rgba(200, 122, 10, 0.08)',
    SXM_BG: 'rgba(123, 63, 228, 0.08)',
    ICU_BG: 'rgba(214, 59, 47, 0.09)',
    MEM_ACTIVE: 'rgba(29, 95, 214, 0.22)',
    MXM_ACTIVE: 'rgba(15, 138, 95, 0.22)',
    VXM_ACTIVE: 'rgba(200, 122, 10, 0.22)',
    SXM_ACTIVE: 'rgba(123, 63, 228, 0.22)',
  };

  const MONO_FONT = 'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';
  const SANS_FONT = '-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif';

  // Fallback 20-column symmetric Inverted Tile Layout (used if compiler.js hasn't populated window.GroqLPU)
  const FALLBACK_SLICE_LAYOUT = [
    { index: 0, unit: 'MEM', side: 'W', label: 'MEM 0' },
    { index: 1, unit: 'MEM', side: 'W', label: 'MEM 1' },
    { index: 2, unit: 'VXM', side: 'W', label: 'VXM 0' },
    { index: 3, unit: 'VXM', side: 'W', label: 'VXM 1' },
    { index: 4, unit: 'MXM', side: 'W', label: 'MXM 0' },
    { index: 5, unit: 'MXM', side: 'W', label: 'MXM 1' },
    { index: 6, unit: 'MXM', side: 'W', label: 'MXM 2' },
    { index: 7, unit: 'MXM', side: 'W', label: 'MXM 3' },
    { index: 8, unit: 'SXM', side: 'C', label: 'SXM 0' },
    { index: 9, unit: 'SXM', side: 'C', label: 'SXM 1' },
    { index: 10, unit: 'SXM', side: 'C', label: 'SXM 2' },
    { index: 11, unit: 'SXM', side: 'C', label: 'SXM 3' },
    { index: 12, unit: 'MXM', side: 'E', label: 'MXM 4' },
    { index: 13, unit: 'MXM', side: 'E', label: 'MXM 5' },
    { index: 14, unit: 'MXM', side: 'E', label: 'MXM 6' },
    { index: 15, unit: 'MXM', side: 'E', label: 'MXM 7' },
    { index: 16, unit: 'VXM', side: 'E', label: 'VXM 2' },
    { index: 17, unit: 'VXM', side: 'E', label: 'VXM 3' },
    { index: 18, unit: 'MEM', side: 'E', label: 'MEM 2' },
    { index: 19, unit: 'MEM', side: 'E', label: 'MEM 3' },
  ];

  // Fallback Transformer layer compiled schedule (T = 0..64) matching compiler.js schema
  const FALLBACK_SCHEDULE = [
    {
      id: 'blk-mem-load-x',
      op: 'MEM Read Activations',
      stage: 'QKV MatMul',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 0,
      tEnd: 10,
      streamId: 'S00',
      dir: 'E',
      isUTurn: false,
      currentAmps: 42,
      label: 'MEM LD X',
      desc: 'Stream activations from West SRAM onto S00 (320-lane SIMD)',
    },
    {
      id: 'blk-mem-load-wqkv',
      op: 'MEM Read QKV Weights',
      stage: 'QKV MatMul',
      unit: 'MEM',
      sliceStart: 18,
      sliceEnd: 19,
      tStart: 2,
      tEnd: 12,
      streamId: 'S04',
      dir: 'W',
      isUTurn: false,
      currentAmps: 46,
      label: 'MEM LD W_qkv',
      desc: 'Stream QKV weight tiles Westward from East SRAM on S04',
    },
    {
      id: 'blk-mxm-qkv-w',
      op: 'QKV MatMul (West)',
      stage: 'QKV MatMul',
      unit: 'MXM',
      sliceStart: 4,
      sliceEnd: 7,
      tStart: 6,
      tEnd: 20,
      streamId: 'S00',
      dir: 'E',
      isUTurn: false,
      currentAmps: 118,
      label: 'MXM QKV (W)',
      desc: 'Systolic 320x320 INT8/FP16 partial sums across West MXM',
    },
    {
      id: 'blk-mxm-qkv-e',
      op: 'QKV MatMul (East)',
      stage: 'QKV MatMul',
      unit: 'MXM',
      sliceStart: 12,
      sliceEnd: 15,
      tStart: 10,
      tEnd: 24,
      streamId: 'S04',
      dir: 'W',
      isUTurn: false,
      currentAmps: 122,
      label: 'MXM QKV (E)',
      desc: 'Systolic QKV projection on East MXM columns',
    },
    {
      id: 'blk-vxm-rope',
      op: 'RoPE / Scale',
      stage: 'RoPE / Scale',
      unit: 'VXM',
      sliceStart: 2,
      sliceEnd: 3,
      tStart: 18,
      tEnd: 28,
      streamId: 'S08',
      dir: 'E',
      isUTurn: false,
      currentAmps: 68,
      label: 'VXM RoPE',
      desc: 'Rotary positional embedding & 1/sqrt(d_k) scaling via stream chaining',
    },
    {
      id: 'blk-sxm-transpose',
      op: 'SXM Transpose',
      stage: 'SXM Transpose',
      unit: 'SXM',
      sliceStart: 8,
      sliceEnd: 11,
      tStart: 24,
      tEnd: 36,
      streamId: 'S12',
      dir: 'W',
      isUTurn: true,
      currentAmps: 74,
      label: 'SXM PERM + U-TURN',
      desc: '320-lane vector transpose & East-to-West stream U-turn',
    },
    {
      id: 'blk-vxm-softmax',
      op: 'Softmax',
      stage: 'Softmax',
      unit: 'VXM',
      sliceStart: 16,
      sliceEnd: 17,
      tStart: 30,
      tEnd: 42,
      streamId: 'S16',
      dir: 'W',
      isUTurn: true,
      currentAmps: 72,
      label: 'VXM Softmax',
      desc: 'Numerically stable exp/sum normalization chained into U-turn',
    },
    {
      id: 'blk-mem-load-wo',
      op: 'MEM Read W_o',
      stage: 'Output MatMul',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 36,
      tEnd: 46,
      streamId: 'S20',
      dir: 'E',
      isUTurn: false,
      currentAmps: 48,
      label: 'MEM LD W_o',
      desc: 'Load output projection weights from West SRAM',
    },
    {
      id: 'blk-mxm-out-w',
      op: 'Output MatMul (W)',
      stage: 'Output MatMul',
      unit: 'MXM',
      sliceStart: 4,
      sliceEnd: 7,
      tStart: 40,
      tEnd: 54,
      streamId: 'S20',
      dir: 'E',
      isUTurn: false,
      currentAmps: 125,
      label: 'MXM Out (W)',
      desc: 'Output projection MatMul accumulating into stream registers',
    },
    {
      id: 'blk-mxm-out-e',
      op: 'Output MatMul (E)',
      stage: 'Output MatMul',
      unit: 'MXM',
      sliceStart: 12,
      sliceEnd: 15,
      tStart: 44,
      tEnd: 58,
      streamId: 'S24',
      dir: 'E',
      isUTurn: false,
      currentAmps: 120,
      label: 'MXM Out (E)',
      desc: 'East MXM output projection & residual accumulation',
    },
    {
      id: 'blk-sxm-gather',
      op: 'SXM Gather',
      stage: 'Output MatMul',
      unit: 'SXM',
      sliceStart: 8,
      sliceEnd: 11,
      tStart: 50,
      tEnd: 58,
      streamId: 'S28',
      dir: 'E',
      isUTurn: false,
      currentAmps: 66,
      label: 'SXM Gather',
      desc: 'Merge partial sums across center switch columns',
    },
    {
      id: 'blk-mem-store',
      op: 'MEM Store Output',
      stage: 'Output MatMul',
      unit: 'MEM',
      sliceStart: 18,
      sliceEnd: 19,
      tStart: 54,
      tEnd: 64,
      streamId: 'S28',
      dir: 'E',
      isUTurn: false,
      currentAmps: 45,
      label: 'MEM ST Y',
      desc: 'Write final Transformer layer activations to East SRAM',
    },
  ];

  // Ensure shared namespace exists without clobbering compiler.js exports
  window.GroqLPU = window.GroqLPU || {};
  if (!Array.isArray(window.GroqLPU.SLICE_LAYOUT) || window.GroqLPU.SLICE_LAYOUT.length !== 20) {
    window.GroqLPU.SLICE_LAYOUT = FALLBACK_SLICE_LAYOUT;
  }

  // Helper: read current slice layout & schedule dynamically
  function getSliceLayout() {
    const layout = window.GroqLPU && window.GroqLPU.SLICE_LAYOUT;
    if (Array.isArray(layout) && layout.length === 20) {
      return layout;
    }
    return FALLBACK_SLICE_LAYOUT;
  }

  function getSchedule() {
    const sched = window.GroqLPU && window.GroqLPU.SCHEDULE;
    if (Array.isArray(sched) && sched.length > 0) {
      return sched;
    }
    return FALLBACK_SCHEDULE;
  }

  // Normalize Stream IDs to S00..S31 format
  function formatStreamId(raw) {
    if (raw === undefined || raw === null) return 'S00';
    if (typeof raw === 'number') {
      const n = Math.max(0, Math.min(31, Math.floor(raw)));
      return 'S' + String(n).padStart(2, '0');
    }
    const str = String(raw).trim();
    const match = str.match(/(\d+)/);
    if (match) {
      const n = Math.max(0, Math.min(31, parseInt(match[1], 10)));
      return 'S' + String(n).padStart(2, '0');
    }
    return str.toUpperCase();
  }

  function streamIdToNum(raw) {
    const str = String(raw ?? '0');
    const match = str.match(/(\d+)/);
    return match ? parseInt(match[1], 10) % 32 : 0;
  }

  function normalizeDir(raw) {
    const s = String(raw || 'E').toUpperCase();
    if (s.startsWith('W') || s === 'LEFT' || s === 'WEST') return 'W';
    return 'E';
  }

  function getUnitColor(unit) {
    const u = String(unit || 'MEM').toUpperCase();
    return COLORS[u] || COLORS.MEM;
  }

  function getUnitBg(unit, active) {
    const u = String(unit || 'MEM').toUpperCase();
    if (active) {
      return COLORS[u + '_ACTIVE'] || COLORS.MEM_ACTIVE;
    }
    return COLORS[u + '_BG'] || COLORS.MEM_BG;
  }

  function getStreamTransformLabel(unit) {
    switch (String(unit || '').toUpperCase()) {
      case 'MEM':
        return 'RAW WEIGHTS / ACT';
      case 'MXM':
        return 'SYSTOLIC PARTIAL SUMS';
      case 'VXM':
        return 'NORM / ROPE VECTORS';
      case 'SXM':
        return 'PERMUTED / TRANSPOSED';
      default:
        return '320-LANE SIMD';
    }
  }

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  }

  // Rounded rectangle helper
  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // Main Simulator Controller
  const state = {
    mode: 'single', // 'single' | 'ring'
    isPlaying: true,
    cycle: 0,
    simTime: 0, // Continuous fractional cycle 0..64.999
    lastTimestamp: 0,
    selectedBlock: null,
    width: 900,
    height: 460,
    dpr: 1,
    animPhase: 0, // Continuous visual phase even when paused for crisp subtle indicators
  };

  // DOM Elements
  const dom = {
    canvas: null,
    ctx: null,
    btnSingle: null,
    btnRing: null,
    btnPlayPause: null,
    btnStep: null,
    btnReset: null,
    scrubber: null,
    scrubberVal: null,
    readoutCycle: null,
    readoutStreams: null,
    readoutSramBw: null,
    readoutOverhead: null,
    readoutJitter: null,
  };

  // Compute active schedule blocks at a given integer cycle
  function getActiveBlocks(cycle) {
    const sched = getSchedule();
    return sched.filter((b) => {
      const t0 = Number(b.tStart) || 0;
      const t1 = Number(b.tEnd) || t0 + 1;
      return cycle >= t0 && cycle <= t1;
    });
  }

  function getActiveStreamIds(activeBlocks) {
    const seen = new Set();
    for (const b of activeBlocks) {
      seen.add(formatStreamId(b.streamId));
    }
    return Array.from(seen).sort();
  }

  // Realistic dynamic SRAM bandwidth (80-150 TB/s during active MEM phases)
  function computeSramBandwidth(cycle, activeBlocks, mode) {
    const memBlocks = activeBlocks.filter((b) => String(b.unit).toUpperCase() === 'MEM');
    if (memBlocks.length > 0) {
      let memSliceCount = 0;
      for (const b of memBlocks) {
        const span = Math.max(1, (Number(b.sliceEnd) || 0) - (Number(b.sliceStart) || 0) + 1);
        memSliceCount += span;
      }
      // Base 84 TB/s for 2 MEM slices, up to ~148 TB/s when both West & East SRAM banks stream concurrently
      const bankFactor = Math.min(4, memSliceCount);
      const base = 82 + (bankFactor - 1) * 18.5;
      // Deterministic sinusoidal micro-ripple representing burst alignment (no randomness)
      const ripple = Math.sin(cycle * 0.9) * 4.2 + Math.cos(cycle * 0.45) * 2.1;
      const bw = Math.max(80.0, Math.min(150.0, base + ripple));
      return mode === 'ring' ? `${bw.toFixed(1)} TB/s/die` : `${bw.toFixed(1)} TB/s`;
    }

    // During pure compute/chaining phases, intermediate tensors stay in Stream Registers (minimal SRAM traffic)
    if (activeBlocks.length > 0) {
      const residual = 14.0 + Math.min(18.0, activeBlocks.length * 4.5) + Math.sin(cycle * 0.7) * 1.6;
      return mode === 'ring' ? `${residual.toFixed(1)} TB/s/die` : `${residual.toFixed(1)} TB/s`;
    }

    return mode === 'ring' ? '0.0 TB/s/die' : '0.0 TB/s';
  }

  function dispatchCycleChange(activeStreams) {
    window.dispatchEvent(
      new CustomEvent('groq:cycle-change', {
        detail: {
          cycle: state.cycle,
          activeStreams: activeStreams,
          mode: state.mode,
        },
      })
    );
  }

  function updateReadoutsAndControls(shouldDispatch) {
    const activeBlocks = getActiveBlocks(state.cycle);
    const activeStreams = getActiveStreamIds(activeBlocks);
    const cycleText = `T = ${pad2(state.cycle)} / ${MAX_CYCLES}`;

    if (dom.scrubber && Number(dom.scrubber.value) !== state.cycle) {
      dom.scrubber.value = String(state.cycle);
    }
    if (dom.scrubberVal) {
      dom.scrubberVal.textContent = cycleText;
    }
    if (dom.readoutCycle) {
      dom.readoutCycle.textContent = cycleText;
    }
    if (dom.readoutStreams) {
      dom.readoutStreams.textContent = activeStreams.length > 0 ? activeStreams.join(', ') : 'IDLE';
    }
    if (dom.readoutSramBw) {
      dom.readoutSramBw.textContent = computeSramBandwidth(state.cycle, activeBlocks, state.mode);
    }
    if (dom.readoutOverhead) {
      dom.readoutOverhead.textContent = '0%';
    }
    if (dom.readoutJitter) {
      dom.readoutJitter.textContent = '0.00 ns';
    }

    if (shouldDispatch) {
      dispatchCycleChange(activeStreams);
    }
  }

  function updateModeButtons() {
    if (dom.btnSingle) {
      const isSingle = state.mode === 'single';
      dom.btnSingle.classList.toggle('active', isSingle);
      dom.btnSingle.classList.toggle('is-active', isSingle);
      dom.btnSingle.setAttribute('aria-pressed', String(isSingle));
    }
    if (dom.btnRing) {
      const isRing = state.mode === 'ring';
      dom.btnRing.classList.toggle('active', isRing);
      dom.btnRing.classList.toggle('is-active', isRing);
      dom.btnRing.setAttribute('aria-pressed', String(isRing));
    }
  }

  function updatePlayButton() {
    if (!dom.btnPlayPause) return;
    dom.btnPlayPause.textContent = state.isPlaying ? 'Pause' : 'Play';
    dom.btnPlayPause.setAttribute('aria-pressed', String(state.isPlaying));
    dom.btnPlayPause.classList.toggle('active', state.isPlaying);
    dom.btnPlayPause.classList.toggle('is-active', state.isPlaying);
  }

  function setCycle(newCycle, opts) {
    const options = opts || {};
    const clamped = Math.max(0, Math.min(MAX_CYCLES, Math.round(newCycle)));
    state.cycle = clamped;
    state.simTime = clamped;
    if (options.clearSelection) {
      state.selectedBlock = null;
    }
    updateReadoutsAndControls(true);
    render();
  }

  function resizeCanvas() {
    if (!dom.canvas) return;
    const rect = dom.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || dom.canvas.clientWidth || 900));
    const h = Math.max(300, Math.floor(rect.height || dom.canvas.clientHeight || 460));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    if (w === state.width && h === state.height && dpr === state.dpr && dom.canvas.width === Math.round(w * dpr)) {
      return;
    }

    state.width = w;
    state.height = h;
    state.dpr = dpr;
    dom.canvas.width = Math.round(w * dpr);
    dom.canvas.height = Math.round(h * dpr);
    render();
  }

  // =========================================================================
  // RENDERING: SINGLE LPU DIE MODE (Inverted Tile Floorplan)
  // =========================================================================

  function renderSingleDie(ctx, w, h) {
    const layout = getSliceLayout();
    const schedule = getSchedule();
    const activeBlocks = getActiveBlocks(state.cycle);
    const frac = state.isPlaying ? state.simTime - Math.floor(state.simTime) : 0.5;

    // Margins & layout metrics
    const padX = Math.max(16, Math.min(28, w * 0.025));
    const topHeaderH = 34;
    const bottomFooterH = 28;
    const icuH = Math.max(28, Math.min(36, h * 0.075));
    const groupBarH = 22;

    const dieX = padX;
    const dieW = w - padX * 2;
    const northIcuY = topHeaderH;
    const groupBarY = northIcuY + icuH + 6;
    const colsTopY = groupBarY + groupBarH;
    const southIcuY = h - bottomFooterH - icuH;
    const colsH = Math.max(140, southIcuY - colsTopY - 6);
    const colW = dieW / 20;

    // 1. Top Header Strip
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 11px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LPU DIE FLOORPLAN — 20 VERTICAL FUNCTIONAL SLICES (INVERTED TILE)', dieX, 17);

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = `500 10.5px ${MONO_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`T = N + d_func + δ  |  T = ${pad2(state.cycle)} / ${MAX_CYCLES}  |  ZERO HANDSHAKE`, dieX + dieW, 17);

    // 2. North & South ICUs (Instruction Control Units)
    drawIcuBar(ctx, dieX, northIcuY, dieW, icuH, 'NORTH ICU — STATIC VLIW INSTRUCTION DISPATCH', 'N', activeBlocks, colW);
    drawIcuBar(ctx, dieX, southIcuY, dieW, icuH, 'SOUTH ICU — ORTHOGONAL INSTRUCTION WAVEFRONT', 'S', activeBlocks, colW);

    // 3. Functional Group Bracket Headers
    const groups = [
      { start: 0, end: 1, unit: 'MEM', label: 'W-MEM' },
      { start: 2, end: 3, unit: 'VXM', label: 'W-VXM' },
      { start: 4, end: 7, unit: 'MXM', label: 'WEST MXM' },
      { start: 8, end: 11, unit: 'SXM', label: 'CENTER SXM' },
      { start: 12, end: 15, unit: 'MXM', label: 'EAST MXM' },
      { start: 16, end: 17, unit: 'VXM', label: 'E-VXM' },
      { start: 18, end: 19, unit: 'MEM', label: 'E-MEM' },
    ];

    for (const g of groups) {
      const gx = dieX + g.start * colW;
      const gw = (g.end - g.start + 1) * colW;
      const color = getUnitColor(g.unit);

      ctx.fillStyle = COLORS.surface;
      ctx.fillRect(gx, groupBarY, gw, groupBarH);
      ctx.strokeStyle = COLORS.hairline;
      ctx.lineWidth = 1;
      ctx.strokeRect(gx + 0.5, groupBarY + 0.5, gw - 1, groupBarH - 1);

      // Top color accent bar
      ctx.fillStyle = color;
      ctx.fillRect(gx + 1, groupBarY + 1, gw - 2, 2.5);

      ctx.fillStyle = color;
      ctx.font = `700 ${gw < 56 ? 8.5 : 9.5}px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(g.label, gx + gw / 2, groupBarY + groupBarH / 2 + 1.5);
    }

    // Determine which columns are active right now
    const activeSliceMap = new Array(20).fill(null);
    for (const b of activeBlocks) {
      const s0 = Math.max(0, Math.min(19, Number(b.sliceStart) || 0));
      const s1 = Math.max(s0, Math.min(19, Number(b.sliceEnd) || s0));
      for (let s = s0; s <= s1; s++) {
        activeSliceMap[s] = b;
      }
    }

    // 4. Render 20 Vertical Functional Columns
    for (let i = 0; i < 20; i++) {
      const slice = layout[i];
      const cx = dieX + i * colW;
      const activeBlk = activeSliceMap[i];
      const isSelected =
        state.selectedBlock &&
        i >= Number(state.selectedBlock.sliceStart) &&
        i <= Number(state.selectedBlock.sliceEnd);
      const unitColor = getUnitColor(slice.unit);

      // Column background
      ctx.fillStyle = getUnitBg(slice.unit, Boolean(activeBlk));
      ctx.fillRect(cx, colsTopY, colW, colsH);

      // Subtle architectural striations inside MEM (SRAM banks) and MXM (systolic cells)
      if (slice.unit === 'MEM') {
        ctx.strokeStyle = 'rgba(29, 95, 214, 0.11)';
        ctx.lineWidth = 1;
        for (let y = colsTopY + 18; y < colsTopY + colsH - 18; y += 12) {
          ctx.beginPath();
          ctx.moveTo(cx + 3, y);
          ctx.lineTo(cx + colW - 3, y);
          ctx.stroke();
        }
      } else if (slice.unit === 'MXM') {
        ctx.fillStyle = 'rgba(15, 138, 95, 0.08)';
        for (let y = colsTopY + 20; y < colsTopY + colsH - 20; y += 18) {
          ctx.fillRect(cx + 4, y, colW - 8, 6);
        }
      }

      // Column hairline border
      ctx.strokeStyle = activeBlk ? unitColor : COLORS.hairline;
      ctx.lineWidth = activeBlk ? 1.2 : 1;
      ctx.strokeRect(cx + 0.5, colsTopY + 0.5, colW - 1, colsH - 1);

      // Selected block highlight border
      if (isSelected) {
        ctx.fillStyle = 'rgba(40, 40, 40, 0.07)';
        ctx.fillRect(cx + 1, colsTopY + 1, colW - 2, colsH - 2);
      }

      // Slice index at top & unit tag at bottom of column
      ctx.fillStyle = activeBlk ? unitColor : COLORS.inkFaint;
      ctx.font = `600 9px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(pad2(i), cx + colW / 2, colsTopY + 4);

      ctx.textBaseline = 'bottom';
      ctx.fillText(slice.unit, cx + colW / 2, colsTopY + colsH - 4);
    }

    // Draw unified selection box if a block is selected from compiler.js
    if (state.selectedBlock) {
      const s0 = Math.max(0, Math.min(19, Number(state.selectedBlock.sliceStart) || 0));
      const s1 = Math.max(s0, Math.min(19, Number(state.selectedBlock.sliceEnd) || s0));
      const sx = dieX + s0 * colW;
      const sw = (s1 - s0 + 1) * colW;
      ctx.save();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(sx + 1, colsTopY + 1, sw - 2, colsH - 2);
      ctx.restore();
    }

    // 5. Horizontal 320-Lane SIMD Conveyor Belt Tracks
    // Collect distinct stream IDs from schedule to assign deterministic vertical lanes
    const allStreamIds = Array.from(new Set(schedule.map((b) => formatStreamId(b.streamId)))).sort();
    const trackStreams = allStreamIds.length > 0 ? allStreamIds.slice(0, 8) : ['S00', 'S04', 'S08', 'S12', 'S16', 'S24'];
    const trackCount = Math.max(4, trackStreams.length);
    const trackPadTop = 24;
    const trackPadBot = 24;
    const trackAreaH = Math.max(80, colsH - trackPadTop - trackPadBot);
    const trackSpacing = trackAreaH / trackCount;

    function getTrackY(streamId) {
      const sid = formatStreamId(streamId);
      let idx = trackStreams.indexOf(sid);
      if (idx === -1) {
        idx = streamIdToNum(sid) % trackCount;
      }
      return colsTopY + trackPadTop + (idx + 0.5) * trackSpacing;
    }

    // Draw subtle conveyor belt guide rails across all 20 columns
    for (let t = 0; t < trackCount; t++) {
      const ty = colsTopY + trackPadTop + (t + 0.5) * trackSpacing;
      const sid = trackStreams[t] || `S${pad2(t * 4)}`;
      const isSelectedStream = state.selectedBlock && formatStreamId(state.selectedBlock.streamId) === sid;

      ctx.save();
      ctx.strokeStyle = isSelectedStream ? 'rgba(40, 40, 40, 0.35)' : 'rgba(40, 40, 40, 0.11)';
      ctx.lineWidth = isSelectedStream ? 1.5 : 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(dieX + 2, ty);
      ctx.lineTo(dieX + dieW - 2, ty);
      ctx.stroke();
      ctx.restore();

      // Left edge stream lane label
      ctx.fillStyle = isSelectedStream ? COLORS.ink : COLORS.inkFaint;
      ctx.font = `${isSelectedStream ? '700' : '500'} 8.5px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(sid, dieX + 4, ty - 8);
    }

    // 6. Animate Horizontal SIMD Data Streams & U-Turns + Vertical ICU Instruction Waves
    let primaryIntersection = null;

    for (const blk of activeBlocks) {
      const s0 = Math.max(0, Math.min(19, Number(blk.sliceStart) || 0));
      const s1 = Math.max(s0, Math.min(19, Number(blk.sliceEnd) || s0));
      const t0 = Number(blk.tStart) || 0;
      const t1 = Math.max(t0 + 1, Number(blk.tEnd) || t0 + 1);
      const dir = normalizeDir(blk.dir);
      const sid = formatStreamId(blk.streamId);
      const unitColor = getUnitColor(blk.unit);
      const ty = getTrackY(sid);

      // Compute smooth horizontal progress across the block's target slice span
      const progress = Math.max(0, Math.min(1, (state.cycle + frac - t0) / (t1 - t0 + 1)));
      const spanLeftX = dieX + s0 * colW;
      const spanRightX = dieX + (s1 + 1) * colW;
      const spanW = spanRightX - spanLeftX;

      // Conveyor packet position along the slice span
      const packetW = Math.max(38, Math.min(colW * 2.2, spanW * 0.85));
      const packetH = Math.min(20, Math.max(14, trackSpacing * 0.56));
      const travelDist = Math.max(0, spanW - packetW);
      const packetX =
        dir === 'E'
          ? spanLeftX + progress * travelDist
          : spanRightX - packetW - progress * travelDist;
      const packetCenterX = packetX + packetW / 2;

      // Determine current column under packet center to show color transformation
      const currentColIdx = Math.max(0, Math.min(19, Math.floor((packetCenterX - dieX) / colW)));
      const colColor = getUnitColor(layout[currentColIdx].unit);

      // Draw active conveyor ribbon across the entire block span
      ctx.fillStyle = colColor;
      ctx.globalAlpha = 0.14;
      ctx.fillRect(spanLeftX + 2, ty - packetH / 2 - 2, spanW - 4, packetH + 4);
      ctx.globalAlpha = 1;

      // Draw East-to-West U-Turn hairpin loop if block has isUTurn
      if (blk.isUTurn) {
        drawUTurnLoop(ctx, spanRightX - 4, ty, Math.min(20, trackSpacing * 0.65), colColor);
      }

      // Draw Vertical Instruction Waves dropping from North ICU & rising from South ICU
      const waveX = packetCenterX;
      drawInstructionWave(ctx, waveX, northIcuY + icuH, ty, 'N', frac);
      drawInstructionWave(ctx, waveX, southIcuY, ty, 'S', frac);

      // Draw the 320-lane SIMD Data Packet
      ctx.save();
      roundRect(ctx, packetX, ty - packetH / 2, packetW, packetH, 3);
      ctx.fillStyle = colColor;
      ctx.fill();
      ctx.strokeStyle = COLORS.surface;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Stream ID + directional arrow inside packet
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 9px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const arrow = dir === 'E' ? '→' : '←';
      const pillLabel = dir === 'E' ? `${sid} ${arrow}` : `${arrow} ${sid}`;
      ctx.fillText(pillLabel, packetCenterX, ty + 0.5);
      ctx.restore();

      // Draw Orthogonal Intersection Crosshair / Pulse (Control Wave meets Data Stream)
      drawIntersectionReticle(ctx, waveX, ty, frac, blk === state.selectedBlock);

      if (!primaryIntersection || (state.selectedBlock && blk.id === state.selectedBlock.id)) {
        primaryIntersection = {
          x: waveX,
          y: ty,
          blk,
          sid,
          unitColor: colColor,
        };
      }
    }

    // 7. Timing Formula & Transformation Annotation near Primary Intersection
    if (primaryIntersection) {
      const { x, y, blk, sid, unitColor } = primaryIntersection;
      const boxW = Math.min(250, dieW * 0.42);
      const boxH = 38;
      let bx = x + 16;
      if (bx + boxW > dieX + dieW - 6) {
        bx = x - boxW - 16;
      }
      bx = Math.max(dieX + 6, bx);
      let by = y - boxH - 10;
      if (by < colsTopY + 8) {
        by = y + 14;
      }

      ctx.save();
      roundRect(ctx, bx, by, boxW, boxH, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fill();
      ctx.strokeStyle = COLORS.ICU;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Left color tab
      ctx.fillStyle = unitColor;
      ctx.fillRect(bx + 1, by + 1, 3.5, boxH - 2);

      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 9.5px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${sid} · ${blk.label || blk.op}`, bx + 9, by + 5);

      ctx.fillStyle = COLORS.ICU;
      ctx.font = `600 8.5px ${MONO_FONT}`;
      ctx.fillText(
        `T=${pad2(state.cycle)}=N+d_func+δ · ${getStreamTransformLabel(blk.unit)}`,
        bx + 9,
        by + 20
      );
      ctx.restore();
    }

    // 8. Bottom Status / Selection Footer Strip
    const footerY = h - bottomFooterH / 2;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = `500 9.5px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    if (state.selectedBlock) {
      const sb = state.selectedBlock;
      ctx.fillStyle = COLORS.ink;
      ctx.fillText(
        `SELECTED: ${sb.label || sb.op}  |  SLICES ${pad2(sb.sliceStart)}–${pad2(sb.sliceEnd)}  |  ${formatStreamId(sb.streamId)}  |  T=${pad2(sb.tStart)}..${pad2(sb.tEnd)}`,
        dieX,
        footerY
      );
    } else {
      ctx.fillText(
        '320-LANE SIMD HORIZONTAL CONVEYOR (E/W)  ⊥  NORTH/SOUTH ICU INSTRUCTION WAVES (ZERO BACKPRESSURE)',
        dieX,
        footerY
      );
    }

    ctx.fillStyle = COLORS.inkFaint;
    ctx.textAlign = 'right';
    ctx.fillText('SRAM 80–150 TB/s  |  0% ARBITRATION', dieX + dieW, footerY);
  }

  function drawIcuBar(ctx, x, y, w, h, title, side, activeBlocks, colW) {
    ctx.save();
    ctx.fillStyle = COLORS.ICU_BG;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = COLORS.ICU;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    // Highlight active dispatch pins for slices executing this cycle
    for (const blk of activeBlocks) {
      const s0 = Math.max(0, Math.min(19, Number(blk.sliceStart) || 0));
      const s1 = Math.max(s0, Math.min(19, Number(blk.sliceEnd) || s0));
      const px = x + s0 * colW;
      const pw = (s1 - s0 + 1) * colW;
      ctx.fillStyle = 'rgba(214, 59, 47, 0.24)';
      ctx.fillRect(px + 1, y + 1, pw - 2, h - 2);

      // Pin tick on inner edge
      const pinY = side === 'N' ? y + h - 3 : y;
      ctx.fillStyle = COLORS.ICU;
      ctx.fillRect(px + 2, pinY, pw - 4, 3);
    }

    ctx.fillStyle = COLORS.ICU;
    ctx.font = `700 9.5px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + w / 2, y + h / 2);
    ctx.restore();
  }

  function drawInstructionWave(ctx, x, startY, targetY, fromSide, frac) {
    ctx.save();
    // Dashed vertical dispatch beam
    ctx.strokeStyle = 'rgba(214, 59, 47, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, startY);
    ctx.lineTo(x, targetY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving wavefront chevron pulse traveling from ICU to target tile
    const waveProg = (frac * 1.0) % 1;
    const wy = startY + (targetY - startY) * (0.25 + 0.75 * waveProg);
    ctx.fillStyle = COLORS.ICU;
    ctx.beginPath();
    if (fromSide === 'N') {
      ctx.moveTo(x, wy + 5);
      ctx.lineTo(x - 4.5, wy - 3);
      ctx.lineTo(x + 4.5, wy - 3);
    } else {
      ctx.moveTo(x, wy - 5);
      ctx.lineTo(x - 4.5, wy + 3);
      ctx.lineTo(x + 4.5, wy + 3);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawIntersectionReticle(ctx, x, y, frac, isSelected) {
    ctx.save();
    const r = 11 + frac * 6;
    const alpha = Math.max(0.15, 0.75 * (1 - frac));

    ctx.strokeStyle = `rgba(214, 59, 47, ${alpha.toFixed(2)})`;
    ctx.lineWidth = isSelected ? 2 : 1.3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp Braun crosshair ticks
    ctx.strokeStyle = COLORS.ICU;
    ctx.lineWidth = 1.4;
    const tick = 5;
    ctx.beginPath();
    ctx.moveTo(x - 13, y);
    ctx.lineTo(x - 13 + tick, y);
    ctx.moveTo(x + 13 - tick, y);
    ctx.lineTo(x + 13, y);
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x, y - 13 + tick);
    ctx.moveTo(x, y + 13 - tick);
    ctx.lineTo(x, y + 13);
    ctx.stroke();
    ctx.restore();
  }

  function drawUTurnLoop(ctx, x, y, radius, color) {
    ctx.save();
    const r = Math.max(9, Math.min(18, radius));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y + r * 0.55, r * 0.55, -Math.PI / 2, Math.PI / 2, false);
    ctx.stroke();

    // Westward return arrowhead
    const ax = x - 3;
    const ay = y + r * 1.1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ax - 5, ay);
    ctx.lineTo(ax + 2, ay - 3.5);
    ctx.lineTo(ax + 2, ay + 3.5);
    ctx.closePath();
    ctx.fill();

    // Micro badge
    ctx.font = `700 8px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('U-TURN', x + r * 0.65 + 2, y + r * 0.55);
    ctx.restore();
  }

  // =========================================================================
  // RENDERING: 4-CHIP PLESIOSYNCHRONOUS C2C RING MODE
  // =========================================================================

  function renderFourChipRing(ctx, w, h) {
    const layout = getSliceLayout();
    const activeBlocks = getActiveBlocks(state.cycle);
    const frac = state.isPlaying ? state.simTime - Math.floor(state.simTime) : 0.5;

    const padX = Math.max(16, Math.min(28, w * 0.025));
    const headerH = 34;
    const footerH = 34;
    const availW = w - padX * 2;
    const availH = h - headerH - footerH;

    // 1. Header Strip
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 11px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PLESIOSYNCHRONOUS 4-CHIP C2C RING — HARDWARE ALIGNED COUNTERS (HAC)', padX, 17);

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = `500 10.5px ${MONO_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`SWITCHLESS RING  |  GLOBAL HAC = ${pad2(state.cycle)}  |  JITTER 0.00 ns`, padX + availW, 17);

    // 2. Compute 2x2 Chip Card Geometry
    const gapX = Math.max(96, Math.min(180, availW * 0.22));
    const gapY = Math.max(48, Math.min(72, availH * 0.18));
    const chipW = (availW - gapX) / 2;
    const chipH = (availH - gapY) / 2;

    const chips = [
      { id: 0, name: 'CHIP 0', role: 'PRIMARY HEADS 0–7', x: padX, y: headerH },
      { id: 1, name: 'CHIP 1', role: 'HEADS 8–15 · C2C RX', x: padX + chipW + gapX, y: headerH },
      { id: 2, name: 'CHIP 2', role: 'HEADS 16–23 · RING', x: padX + chipW + gapX, y: headerH + chipH + gapY },
      { id: 3, name: 'CHIP 3', role: 'HEADS 24–31 · RING', x: padX, y: headerH + chipH + gapY },
    ];

    // 3. Draw Switchless C2C Ring Links between Chips (0->1, 1->2, 2->3, 3->0)
    // Top link: Chip 0 -> Chip 1 (Featured Cycle 42 -> Cycle 47 deterministic transfer)
    const topLinkY = chips[0].y + chipH * 0.48;
    const topX1 = chips[0].x + chipW;
    const topX2 = chips[1].x;
    drawFeaturedC2CLink(ctx, topX1, topX2, topLinkY, state.cycle, frac);

    // Right link: Chip 1 -> Chip 2
    const rightLinkX = chips[1].x + chipW * 0.5;
    drawVerticalC2CLink(ctx, rightLinkX, chips[1].y + chipH, chips[2].y, 'Chip 1 → Chip 2', 48, 53, state.cycle, frac, 'down');

    // Bottom link: Chip 2 -> Chip 3
    const botLinkY = chips[2].y + chipH * 0.52;
    drawHorizontalC2CLink(ctx, chips[2].x, chips[3].x + chipW, botLinkY, 'Chip 2 → Chip 3 (5-clk)', 54, 59, state.cycle, frac, 'left');

    // Left link: Chip 3 -> Chip 0
    const leftLinkX = chips[0].x + chipW * 0.5;
    drawVerticalC2CLink(ctx, leftLinkX, chips[3].y, chips[0].y + chipH, 'Chip 3 → Chip 0', 60, 64, state.cycle, frac, 'up');

    // 4. Center Ring Telemetry Medallion
    const centerX = padX + availW / 2;
    const centerY = headerH + availH / 2;
    const medW = Math.min(gapX - 16, 152);
    const medH = 54;
    if (medW > 84) {
      ctx.save();
      roundRect(ctx, centerX - medW / 2, centerY - medH / 2, medW, medH, 4);
      ctx.fillStyle = COLORS.surface;
      ctx.fill();
      ctx.strokeStyle = COLORS.hairline;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 9.5px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('C2C SWITCHLESS RING', centerX, centerY - medH / 2 + 8);

      ctx.fillStyle = COLORS.MXM;
      ctx.font = `600 8.5px ${MONO_FONT}`;
      ctx.fillText('HAC LOCKED Δφ = 0.00 ns', centerX, centerY - medH / 2 + 23);

      ctx.fillStyle = COLORS.inkMuted;
      ctx.font = `500 8px ${MONO_FONT}`;
      ctx.fillText('5-CLK FLIGHT · NO ROUTER', centerX, centerY - medH / 2 + 37);
      ctx.restore();
    }

    // 5. Render each of the 4 LPU Chips
    for (const chip of chips) {
      const isC2CSource = chip.id === 0 && state.cycle >= 40 && state.cycle <= 43;
      const isC2CTarget = chip.id === 1 && state.cycle >= 46 && state.cycle <= 50;
      drawMiniLpuChip(ctx, chip, chipW, chipH, layout, activeBlocks, frac, isC2CSource, isC2CTarget);
    }

    // 6. Bottom Plesiosynchronous Telemetry Bar
    const footY = h - footerH / 2;
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 9.5px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const transferStatus =
      state.cycle < 42
        ? 'NEXT C2C FLIGHT: Chip 0 (T=42) → Chip 1 Reg S08 (T=47)'
        : state.cycle <= 47
          ? `IN FLIGHT [T=${pad2(state.cycle)}]: Chip 0 (T=42) → Chip 1 Reg S08 (T=47) | 5-CLK DETERMINISTIC`
          : 'ARRIVED @ T=47: Chip 1 Stream Reg S08 → Ring Propagation Active (0% Arbitration)';
    ctx.fillText(transferStatus, padX, footY);

    ctx.fillStyle = COLORS.MXM;
    ctx.textAlign = 'right';
    ctx.fillText('HAC SYNC: C0=C1=C2=C3=T' + pad2(state.cycle), padX + availW, footY);
  }

  function drawMiniLpuChip(ctx, chip, w, h, layout, activeBlocks, frac, highlightTx, highlightRx) {
    ctx.save();
    roundRect(ctx, chip.x, chip.y, w, h, 4);
    ctx.fillStyle = COLORS.surface;
    ctx.fill();
    ctx.strokeStyle = highlightTx || highlightRx ? COLORS.ICU : COLORS.ink;
    ctx.lineWidth = highlightTx || highlightRx ? 1.6 : 1;
    ctx.stroke();

    // Top chip header bar
    const topBarH = 24;
    ctx.fillStyle = COLORS.substrate;
    ctx.fillRect(chip.x + 1, chip.y + 1, w - 2, topBarH);
    ctx.strokeStyle = COLORS.hairline;
    ctx.beginPath();
    ctx.moveTo(chip.x, chip.y + topBarH);
    ctx.lineTo(chip.x + w, chip.y + topBarH);
    ctx.stroke();

    // Chip Name
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 10px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(chip.name, chip.x + 8, chip.y + topBarH / 2);

    // Hardware Aligned Counter (HAC) Badge
    const hacText = `HAC T=${pad2(state.cycle)}`;
    const badgeW = 66;
    const badgeX = chip.x + w - badgeW - 6;
    roundRect(ctx, badgeX, chip.y + 4, badgeW, topBarH - 8, 2);
    ctx.fillStyle = COLORS.ink;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 8.5px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(hacText, badgeX + badgeW / 2, chip.y + topBarH / 2 + 0.5);

    // Mini 20-column die floorplan inside chip card
    const innerPad = 8;
    const icuMiniH = 7;
    const dieX = chip.x + innerPad;
    const dieW = w - innerPad * 2;
    const northY = chip.y + topBarH + 6;
    const colsY = northY + icuMiniH + 2;
    const southY = chip.y + h - innerPad - icuMiniH;
    const colsH = Math.max(36, southY - colsY - 2);
    const colW = dieW / 20;

    // Mini North/South ICU bars
    ctx.fillStyle = COLORS.ICU_BG;
    ctx.fillRect(dieX, northY, dieW, icuMiniH);
    ctx.fillRect(dieX, southY, dieW, icuMiniH);
    ctx.strokeStyle = 'rgba(214, 59, 47, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(dieX, northY, dieW, icuMiniH);
    ctx.strokeRect(dieX, southY, dieW, icuMiniH);

    // Mini 20 functional columns
    const activeSet = new Set();
    for (const b of activeBlocks) {
      const s0 = Math.max(0, Math.min(19, Number(b.sliceStart) || 0));
      const s1 = Math.max(s0, Math.min(19, Number(b.sliceEnd) || s0));
      for (let s = s0; s <= s1; s++) activeSet.add(s);
    }

    for (let i = 0; i < 20; i++) {
      const cx = dieX + i * colW;
      const isAct = activeSet.has(i);
      const u = layout[i].unit;
      ctx.fillStyle = getUnitBg(u, isAct);
      ctx.fillRect(cx, colsY, colW, colsH);
      ctx.strokeStyle = isAct ? getUnitColor(u) : COLORS.grid;
      ctx.lineWidth = 0.6;
      ctx.strokeRect(cx, colsY, colW, colsH);
    }

    // Mini horizontal SIMD stream pulse inside each chip (phase-shifted per chip for ring pipeline)
    const streamY = colsY + colsH * 0.5;
    const pProgress = ((state.cycle + frac + chip.id * 5) % 16) / 16;
    const px = dieX + pProgress * (dieW - 22);
    ctx.fillStyle = highlightRx ? COLORS.ICU : COLORS.MXM;
    roundRect(ctx, px, streamY - 5, 22, 10, 2);
    ctx.fill();

    // Mini vertical ICU intersection line
    ctx.strokeStyle = 'rgba(214, 59, 47, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 11, northY + icuMiniH);
    ctx.lineTo(px + 11, southY);
    ctx.stroke();

    // Special Tx / Rx port badges for Cycle 42 -> 47 transfer
    if (chip.id === 0) {
      ctx.fillStyle = highlightTx ? COLORS.ICU : COLORS.inkMuted;
      ctx.font = `700 8px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText('TX @ T=42 →', chip.x + w - 8, colsY + colsH - 6);
    } else if (chip.id === 1) {
      ctx.fillStyle = highlightRx ? COLORS.ICU : COLORS.inkMuted;
      ctx.font = `700 8px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('→ S08 RX @ T=47', chip.x + 8, colsY + colsH - 6);
    }

    ctx.restore();
  }

  function drawFeaturedC2CLink(ctx, x1, x2, y, cycle, frac) {
    ctx.save();
    const len = x2 - x1;
    const inFlight = cycle >= 42 && cycle <= 47;
    const arrived = cycle > 47;

    // Dual switchless C2C wires
    ctx.strokeStyle = inFlight ? COLORS.ICU : COLORS.inkMuted;
    ctx.lineWidth = inFlight ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y - 4);
    ctx.lineTo(x2, y - 4);
    ctx.moveTo(x1, y + 4);
    ctx.lineTo(x2, y + 4);
    ctx.stroke();

    // 5-cycle deterministic flight ticks (T=42..47)
    for (let t = 42; t <= 47; t++) {
      const tx = x1 + ((t - 42) / 5) * len;
      ctx.strokeStyle = t <= cycle && inFlight ? COLORS.ICU : COLORS.hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx, y - 8);
      ctx.lineTo(tx, y + 8);
      ctx.stroke();
    }

    // Top annotation above link
    ctx.fillStyle = inFlight ? COLORS.ICU : COLORS.ink;
    ctx.font = `700 8.5px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('C0 T=42 → C1 T=47', x1 + len / 2, y - 11);

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = `500 8px ${MONO_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText('5-CLK · S08 · 0 ARB', x1 + len / 2, y + 11);

    // Animated packet on link
    let pFrac;
    let pktColor;
    let pktLabel;
    if (inFlight) {
      pFrac = Math.max(0, Math.min(1, (cycle + frac - 42) / 5));
      pktColor = COLORS.ICU;
      pktLabel = `S08 T${pad2(cycle)}`;
    } else {
      // Continuous background deterministic ring stream
      pFrac = ((cycle + frac) % 5) / 5;
      pktColor = arrived ? COLORS.MXM : COLORS.MEM;
      pktLabel = 'S08 →';
    }

    const pw = 42;
    const px = x1 + pFrac * Math.max(0, len - pw);
    roundRect(ctx, px, y - 8, pw, 16, 3);
    ctx.fillStyle = pktColor;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 8px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pktLabel, px + pw / 2, y + 0.5);

    ctx.restore();
  }

  function drawHorizontalC2CLink(ctx, x1, x2, y, label, tStart, tEnd, cycle, frac, dir) {
    ctx.save();
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const len = maxX - minX;
    const inFlight = cycle >= tStart && cycle <= tEnd;

    ctx.strokeStyle = inFlight ? COLORS.SXM : COLORS.hairline;
    ctx.lineWidth = inFlight ? 2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(minX, y);
    ctx.lineTo(maxX, y);
    ctx.stroke();

    const pFrac = inFlight
      ? Math.max(0, Math.min(1, (cycle + frac - tStart) / Math.max(1, tEnd - tStart)))
      : ((cycle + frac + 2) % 5) / 5;
    const pos = dir === 'left' ? maxX - 24 - pFrac * Math.max(0, len - 24) : minX + pFrac * Math.max(0, len - 24);

    roundRect(ctx, pos, y - 6, 24, 12, 2);
    ctx.fillStyle = inFlight ? COLORS.SXM : COLORS.MEM;
    ctx.fill();

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = `500 8px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, minX + len / 2, y + 9);
    ctx.restore();
  }

  function drawVerticalC2CLink(ctx, x, y1, y2, label, tStart, tEnd, cycle, frac, dir) {
    ctx.save();
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const len = maxY - minY;
    const inFlight = cycle >= tStart && cycle <= tEnd;

    ctx.strokeStyle = inFlight ? COLORS.VXM : COLORS.hairline;
    ctx.lineWidth = inFlight ? 2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, minY);
    ctx.lineTo(x, maxY);
    ctx.stroke();

    const pFrac = inFlight
      ? Math.max(0, Math.min(1, (cycle + frac - tStart) / Math.max(1, tEnd - tStart)))
      : ((cycle + frac + 1) % 5) / 5;
    const py = dir === 'up' ? maxY - 14 - pFrac * Math.max(0, len - 14) : minY + pFrac * Math.max(0, len - 14);

    roundRect(ctx, x - 7, py, 14, 14, 2);
    ctx.fillStyle = inFlight ? COLORS.VXM : COLORS.MXM;
    ctx.fill();

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = `500 8px ${MONO_FONT}`;
    ctx.textAlign = dir === 'down' ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, dir === 'down' ? x - 12 : x + 12, minY + len / 2);
    ctx.restore();
  }

  // =========================================================================
  // MAIN RENDER & ANIMATION LOOP
  // =========================================================================

  function render() {
    if (!dom.ctx || !dom.canvas) return;
    const ctx = dom.ctx;
    const w = state.width;
    const h = state.height;

    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    // Clear canvas with Dieter Rams off-white background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, w, h);

    if (state.mode === 'ring') {
      renderFourChipRing(ctx, w, h);
    } else {
      renderSingleDie(ctx, w, h);
    }

    ctx.restore();
  }

  function tick(timestamp) {
    if (!state.lastTimestamp) {
      state.lastTimestamp = timestamp;
    }
    const dt = Math.min(0.1, (timestamp - state.lastTimestamp) / 1000);
    state.lastTimestamp = timestamp;

    if (state.isPlaying) {
      state.simTime += dt * CYCLES_PER_SECOND;
      if (state.simTime >= MAX_CYCLES + 1) {
        state.simTime = state.simTime % (MAX_CYCLES + 1);
      }
      const nextCycle = Math.min(MAX_CYCLES, Math.floor(state.simTime));
      if (nextCycle !== state.cycle) {
        state.cycle = nextCycle;
        updateReadoutsAndControls(true);
      }
      render();
    }

    window.requestAnimationFrame(tick);
  }

  // =========================================================================
  // INITIALIZATION & DOM BINDINGS
  // =========================================================================

  function init() {
    dom.canvas = document.getElementById('lpu-canvas');
    if (!dom.canvas) return;
    dom.ctx = dom.canvas.getContext('2d');

    dom.btnSingle = document.getElementById('btn-mode-single');
    dom.btnRing = document.getElementById('btn-mode-ring');
    dom.btnPlayPause = document.getElementById('btn-play-pause');
    dom.btnStep = document.getElementById('btn-step-clk');
    dom.btnReset = document.getElementById('btn-reset-clk');
    dom.scrubber = document.getElementById('cycle-scrubber');
    dom.scrubberVal = document.getElementById('cycle-scrubber-val');

    dom.readoutCycle = document.getElementById('readout-cycle');
    dom.readoutStreams = document.getElementById('readout-streams');
    dom.readoutSramBw = document.getElementById('readout-sram-bw');
    dom.readoutOverhead = document.getElementById('readout-overhead');
    dom.readoutJitter = document.getElementById('readout-jitter');

    // Mode toggle buttons
    if (dom.btnSingle) {
      dom.btnSingle.addEventListener('click', () => {
        if (state.mode !== 'single') {
          state.mode = 'single';
          updateModeButtons();
          updateReadoutsAndControls(true);
          render();
        }
      });
    }

    if (dom.btnRing) {
      dom.btnRing.addEventListener('click', () => {
        if (state.mode !== 'ring') {
          state.mode = 'ring';
          updateModeButtons();
          updateReadoutsAndControls(true);
          render();
        }
      });
    }

    // Transport controls
    if (dom.btnPlayPause) {
      dom.btnPlayPause.addEventListener('click', () => {
        state.isPlaying = !state.isPlaying;
        state.lastTimestamp = 0;
        updatePlayButton();
        render();
      });
    }

    if (dom.btnStep) {
      dom.btnStep.addEventListener('click', () => {
        state.isPlaying = false;
        updatePlayButton();
        const next = state.cycle >= MAX_CYCLES ? 0 : state.cycle + 1;
        setCycle(next);
      });
    }

    if (dom.btnReset) {
      dom.btnReset.addEventListener('click', () => {
        state.isPlaying = false;
        updatePlayButton();
        setCycle(0, { clearSelection: true });
      });
    }

    if (dom.scrubber) {
      dom.scrubber.min = '0';
      dom.scrubber.max = String(MAX_CYCLES);
      dom.scrubber.step = '1';
      dom.scrubber.addEventListener('input', (e) => {
        state.isPlaying = false;
        updatePlayButton();
        setCycle(Number(e.target.value));
      });
    }

    // Listen for block selection from compiler.js
    window.addEventListener('groq:block-select', (e) => {
      const detail = e && e.detail ? e.detail : null;
      const block = detail ? detail.block : null;
      if (!block) {
        state.selectedBlock = null;
        render();
        return;
      }
      state.selectedBlock = block;
      state.isPlaying = false;
      updatePlayButton();
      const targetCycle = Number.isFinite(Number(block.tStart)) ? Number(block.tStart) : state.cycle;
      setCycle(targetCycle);
    });

    // ResizeObserver for crisp high-DPI scaling
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        resizeCanvas();
      });
      ro.observe(dom.canvas);
      if (dom.canvas.parentElement) {
        ro.observe(dom.canvas.parentElement);
      }
    }
    window.addEventListener('resize', resizeCanvas);

    // Expose simulator API on window.GroqLPU for debugging/integration
    window.GroqLPU.sim = {
      setCycle: (c) => setCycle(c),
      setMode: (m) => {
        if (m === 'single' || m === 'ring') {
          state.mode = m;
          updateModeButtons();
          updateReadoutsAndControls(true);
          render();
        }
      },
      getState: () => ({
        mode: state.mode,
        cycle: state.cycle,
        isPlaying: state.isPlaying,
      }),
    };

    updateModeButtons();
    updatePlayButton();
    resizeCanvas();
    updateReadoutsAndControls(true);
    window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
