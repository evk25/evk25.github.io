/**
 * hud.js — Perfetto/XLA-style Hardware Execution Trace & Telemetry Controller
 * Zero-dependency vanilla ES6+ (plain script, shares window.TPUVis with sim.js)
 */
(function () {
  'use strict';

  const DEFAULT_STATE = {
    gen: 'tpu7x',
    collective: 'allreduce',
    topologyAware: true,
    batchSize: 32,
    playing: true,
    cycle: 0,
    selectedNode: null
  };

  // Hardware specs & analytical constants per generation
  const GEN_SPECS = {
    v6e: {
      name: 'TPU v6e (Trillium)',
      hbmPeak: 1638,   // GB/s
      iciPeak: 800,    // GB/s bidirectional
      tflops: 918,     // BF16
      d2dFactor: 0,    // single-die
      torusDim: 2,     // 2D torus (extra perimeter hops)
      chipLabels: ['Chip 0', 'Chip 1', 'Chip 2', 'Chip 3', 'Chip 4', 'Chip 5', 'Chip 6', 'Chip 7']
    },
    v5p: {
      name: 'TPU v5p',
      hbmPeak: 2765,
      iciPeak: 1200,
      tflops: 459,
      d2dFactor: 0,
      torusDim: 3,     // 3D torus
      chipLabels: ['Chip 0', 'Chip 1', 'Chip 2', 'Chip 3', 'Chip 4', 'Chip 5', 'Chip 6', 'Chip 7']
    },
    tpu7x: {
      name: 'TPU7x (Ironwood)',
      hbmPeak: 7380,
      iciPeak: 1200,
      tflops: 4614,    // FP8 peak
      d2dFactor: 1,    // 4D dual-chiplet D2D superhighway
      torusDim: 4,     // 4D (x, y, z, chiplet)
      chipLabels: ['Chip 0a', 'Chip 0b', 'Chip 1a', 'Chip 1b', 'Chip 2a', 'Chip 2b', 'Chip 3a', 'Chip 3b']
    }
  };

  // Dieter Rams / Braun palette
  const COLORS = {
    bg: '#FFFFFF',
    bgAlt: '#F7F7F5',
    bgHeader: '#F2F2EE',
    border: '#D8D8D4',
    borderSubtle: '#E6E6E2',
    ink: '#181818',
    inkMuted: '#5C5C58',
    mxu: '#059669',
    mxuDark: '#047857',
    hbm: '#8C6D46',      // warm amber/slate
    hbmBg: '#EDE7DE',
    ici: '#2563EB',      // cobalt blue
    d2d: '#D97706',      // amber/orange D2D burst
    stallFill: '#D1D5DB',
    stallStroke: '#9CA3AF',
    switchBubble: '#E5E7EB',
    playhead: '#181818'
  };

  const FONT_MONO = "ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Monaco, Consolas, monospace";

  /**
   * Ensure window.TPUVis exists with pub/sub contract even if hud.js loads before sim.js.
   */
  function ensureTPUVis() {
    const api = (window.TPUVis = window.TPUVis || {});
    if (!api.state) {
      api.state = Object.assign({}, DEFAULT_STATE);
    } else {
      api.state = Object.assign({}, DEFAULT_STATE, api.state);
    }
    if (!Array.isArray(api._listeners)) {
      api._listeners = [];
    }
    if (typeof api.subscribe !== 'function') {
      api.subscribe = function (fn) {
        if (typeof fn === 'function' && api._listeners.indexOf(fn) === -1) {
          api._listeners.push(fn);
        }
        return function unsubscribe() {
          const idx = api._listeners.indexOf(fn);
          if (idx !== -1) api._listeners.splice(idx, 1);
        };
      };
    }
    if (typeof api.getState !== 'function') {
      api.getState = function () {
        return api.state;
      };
    }
    if (typeof api.setState !== 'function') {
      api.setState = function (patch) {
        if (!patch || typeof patch !== 'object') return api.state;
        api.state = Object.assign({}, api.state, patch);
        for (let i = 0; i < api._listeners.length; i++) {
          try {
            api._listeners[i](api.state);
          } catch (err) {
            // Keep other subscribers healthy
          }
        }
        return api.state;
      };
    }
    if (typeof api.stepCycle !== 'function') {
      api.stepCycle = function () {
        return api.setState({
          playing: false,
          cycle: (api.state.cycle || 0) + 1
        });
      };
    }
    return api;
  }

  /**
   * Compute physically-grounded telemetry metrics for the current state.
   */
  function computeTelemetry(state) {
    const spec = GEN_SPECS[state.gen] || GEN_SPECS.tpu7x;
    const batch = Math.max(1, Math.min(128, Number(state.batchSize) || 32));
    const isTpu7x = state.gen === 'tpu7x';
    const isTopoAware = isTpu7x && !!state.topologyAware;
    const isGpuCompare = state.collective === 'gpu_compare';
    const isAllGather = state.collective === 'allgather';

    // Arithmetic intensity grows with log/saturation of batch size
    // At batch=1..8, workload is heavily HBM memory-bound; by batch=32..128, compute-bound.
    const batchNorm = Math.log2(batch + 1) / Math.log2(129); // ~0.14 at B=1, ~0.72 at B=32, 1.0 at B=128
    const memBoundPenalty = Math.max(0, 1 - Math.pow(batch / 28, 0.72));

    // HBM utilization: high at moderate/high batch, lower peak efficiency on older gens
    let hbmRatio = 0.34 + 0.56 * batchNorm;
    if (state.gen === 'v6e') {
      hbmRatio = Math.min(0.96, hbmRatio * 1.06); // narrower HBM saturates sooner
    } else if (state.gen === 'v5p') {
      hbmRatio = Math.min(0.92, hbmRatio * 0.96);
    } else {
      // TPU7x 7,380 GB/s HBM3E
      hbmRatio = Math.min(0.91, (0.38 + 0.48 * batchNorm) * (isTopoAware ? 1.0 : 0.86));
    }

    if (isGpuCompare) {
      hbmRatio *= 0.74; // stalled waiting on leaf-spine switch fabric
    }

    const hbmUsed = Math.round(spec.hbmPeak * hbmRatio);

    // ICI saturation:
    // - v6e: 2D torus extra perimeter hops + lower 800 GB/s link -> high saturation
    // - v5p: 3D torus -> moderate-high saturation
    // - tpu7x + topologyAware ON: inner TP axis offloaded to D2D -> cuts external ICI traffic ~50%
    // - tpu7x + topologyAware OFF: naive sharding saturates external ICI links
    let iciSat = 52;
    if (state.gen === 'v6e') {
      iciSat = 78 + 16 * (1 - batchNorm * 0.35);
    } else if (state.gen === 'v5p') {
      iciSat = 58 + 14 * (1 - batchNorm * 0.3);
    } else {
      iciSat = isTopoAware
        ? 38 + 14 * batchNorm
        : 92 + 6 * (1 - batchNorm * 0.2);
    }

    if (isAllGather) {
      iciSat = Math.min(99, iciSat * 1.08);
    }
    if (isGpuCompare) {
      iciSat = Math.min(98, 84 + 12 * (1 - batchNorm * 0.25));
    }
    iciSat = Math.max(8, Math.min(99.5, iciSat));

    // Effective MXU Utilization %
    let mxuUtil = 88;
    if (state.gen === 'v6e') {
      // Memory-bound at low batch + 2D torus ICI bottleneck
      mxuUtil = 74 * (1 - 0.55 * memBoundPenalty) - (isAllGather ? 5 : 0);
    } else if (state.gen === 'v5p') {
      mxuUtil = 81 * (1 - 0.48 * memBoundPenalty) - (isAllGather ? 4 : 0);
    } else {
      if (isTopoAware) {
        // XLA software pipelining overlaps ICI beneath MXU compute
        mxuUtil = 94 * (1 - 0.42 * memBoundPenalty) - (isAllGather ? 2.5 : 0);
      } else {
        // Naive sharding: ICI congestion stalls MXU
        mxuUtil = 61 * (1 - 0.40 * memBoundPenalty) - (isAllGather ? 4 : 0);
      }
    }

    if (isGpuCompare) {
      // Multi-hop leaf-spine switch latency bubbles cut MXU efficiency sharply
      mxuUtil = Math.min(mxuUtil, 56 * (1 - 0.35 * memBoundPenalty));
    }

    mxuUtil = Math.max(14, Math.min(96.5, mxuUtil));

    // Determine dominant bottleneck for trace bubble generation
    let bottleneck = 'none';
    if (isGpuCompare) {
      bottleneck = 'switch';
    } else if (memBoundPenalty > 0.38) {
      bottleneck = 'hbm';
    } else if (isTpu7x && !isTopoAware) {
      bottleneck = 'ici';
    } else if (state.gen === 'v6e' && iciSat > 82) {
      bottleneck = 'ici';
    }

    const xlaOverlap = isTpu7x && isTopoAware && !isGpuCompare && batch >= 16;

    return {
      spec,
      mxuUtil,
      iciSat,
      hbmUsed,
      hbmPeak: spec.hbmPeak,
      cpuPct: 0, // Always 0% Host CPU involvement during TPU collectives
      memBoundPenalty,
      bottleneck,
      xlaOverlap,
      isTpu7x,
      isTopoAware,
      isGpuCompare
    };
  }

  function formatNumber(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  /**
   * Main HUD Controller
   */
  function initHUD() {
    const api = ensureTPUVis();

    // DOM elements
    const traceCanvas = document.getElementById('trace-canvas');
    const genSelector = document.getElementById('gen-selector');
    const collectiveSelector = document.getElementById('collective-selector');
    const topologyToggle = document.getElementById('topology-toggle');
    const batchSlider = document.getElementById('batch-slider');
    const batchValue = document.getElementById('batch-value');
    const btnPlayPause = document.getElementById('btn-play-pause');
    const btnStep = document.getElementById('btn-step');

    const metricMxu = document.getElementById('metric-mxu');
    const metricIci = document.getElementById('metric-ici');
    const metricHbm = document.getElementById('metric-hbm');
    const metricCpu = document.getElementById('metric-cpu');

    let currentState = Object.assign({}, DEFAULT_STATE, api.getState ? api.getState() : api.state);
    let telemetry = computeTelemetry(currentState);

    // Canvas state
    let ctx = traceCanvas ? traceCanvas.getContext('2d') : null;
    let canvasWidth = 800;
    let canvasHeight = 460;
    let dpr = window.devicePixelRatio || 1;
    let scrollPhase = 0; // smooth visual phase in cycles
    let lastTimestamp = 0;
    let lastObservedCycle = currentState.cycle || 0;
    let hoverInfo = null; // { x, y, label }

    // Wire up Generation Selector
    if (genSelector) {
      genSelector.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-gen]');
        if (!btn) return;
        const gen = btn.getAttribute('data-gen');
        if (gen && GEN_SPECS[gen]) {
          api.setState({ gen: gen });
        }
      });
    }

    // Wire up Collective Selector
    if (collectiveSelector) {
      collectiveSelector.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-collective]');
        if (!btn) return;
        const collective = btn.getAttribute('data-collective');
        if (collective) {
          api.setState({ collective: collective });
        }
      });
    }

    // Wire up Topology-Aware Sharding Toggle
    if (topologyToggle) {
      topologyToggle.addEventListener('click', function () {
        if (currentState.gen !== 'tpu7x') return;
        api.setState({ topologyAware: !currentState.topologyAware });
      });
    }

    // Wire up Batch Size Slider
    if (batchSlider) {
      batchSlider.addEventListener('input', function () {
        const val = parseInt(batchSlider.value, 10);
        if (!Number.isNaN(val)) {
          api.setState({ batchSize: Math.max(1, Math.min(128, val)) });
        }
      });
    }

    // Wire up Play/Pause
    if (btnPlayPause) {
      btnPlayPause.addEventListener('click', function () {
        api.setState({ playing: !currentState.playing });
      });
    }

    // Wire up Step Cycle
    if (btnStep) {
      btnStep.addEventListener('click', function () {
        if (typeof api.stepCycle === 'function') {
          api.stepCycle();
        } else {
          api.setState({ playing: false, cycle: (currentState.cycle || 0) + 1 });
        }
      });
    }

    // Sync DOM controls and metrics with state
    function syncDOM(state) {
      currentState = Object.assign({}, DEFAULT_STATE, state);
      telemetry = computeTelemetry(currentState);

      // Generation buttons
      if (genSelector) {
        const genBtns = genSelector.querySelectorAll('[data-gen]');
        for (let i = 0; i < genBtns.length; i++) {
          const btn = genBtns[i];
          const active = btn.getAttribute('data-gen') === currentState.gen;
          btn.classList.toggle('active', active);
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
      }

      // Collective buttons
      if (collectiveSelector) {
        const colBtns = collectiveSelector.querySelectorAll('[data-collective]');
        for (let i = 0; i < colBtns.length; i++) {
          const btn = colBtns[i];
          const active = btn.getAttribute('data-collective') === currentState.collective;
          btn.classList.toggle('active', active);
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
      }

      // Topology toggle (enabled & highlighted on TPU7x)
      if (topologyToggle) {
        const isTpu7x = currentState.gen === 'tpu7x';
        const checked = isTpu7x && !!currentState.topologyAware;
        topologyToggle.disabled = !isTpu7x;
        topologyToggle.setAttribute('aria-disabled', isTpu7x ? 'false' : 'true');
        topologyToggle.setAttribute('aria-checked', checked ? 'true' : 'false');
        topologyToggle.classList.toggle('active', checked);
        topologyToggle.classList.toggle('is-active', checked);
        topologyToggle.classList.toggle('is-disabled', !isTpu7x);
      }

      // Batch slider & readout
      if (batchSlider && Number(batchSlider.value) !== Number(currentState.batchSize)) {
        batchSlider.value = String(currentState.batchSize);
      }
      if (batchValue) {
        batchValue.textContent = String(currentState.batchSize);
      }

      // Play/Pause button
      if (btnPlayPause) {
        const isPlaying = !!currentState.playing;
        btnPlayPause.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
        btnPlayPause.classList.toggle('is-playing', isPlaying);
        btnPlayPause.textContent = isPlaying ? 'Pause' : 'Play';
      }

      // Live metrics
      if (metricMxu) {
        metricMxu.textContent = telemetry.mxuUtil.toFixed(1) + '%';
      }
      if (metricIci) {
        metricIci.textContent = telemetry.iciSat.toFixed(1) + '%';
      }
      if (metricHbm) {
        metricHbm.textContent =
          formatNumber(telemetry.hbmUsed) + ' / ' + formatNumber(telemetry.hbmPeak) + ' GB/s';
      }
      if (metricCpu) {
        metricCpu.textContent = telemetry.cpuPct + '%';
      }

      // If cycle jumped externally (e.g. stepCycle), snap phase smoothly
      if (currentState.cycle !== lastObservedCycle) {
        lastObservedCycle = currentState.cycle || 0;
        if (!currentState.playing) {
          scrollPhase = lastObservedCycle * 0.75;
        }
      }
    }

    // ResizeObserver & DPR handling for #trace-canvas
    function resizeTraceCanvas() {
      if (!traceCanvas) return;
      const rect = traceCanvas.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width || traceCanvas.clientWidth || 800));
      // Target comfortable height for 8 chips x 3 tracks + header
      const h = Math.max(380, Math.floor(rect.height || traceCanvas.clientHeight || 460));
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      canvasWidth = w;
      canvasHeight = h;
      traceCanvas.width = Math.round(w * dpr);
      traceCanvas.height = Math.round(h * dpr);
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      drawTrace();
    }

    if (traceCanvas) {
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(function () {
          resizeTraceCanvas();
        });
        ro.observe(traceCanvas);
      } else {
        window.addEventListener('resize', resizeTraceCanvas);
      }

      // Hover inspection on trace canvas
      traceCanvas.addEventListener('mousemove', function (e) {
        const rect = traceCanvas.getBoundingClientRect();
        hoverInfo = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top
        };
        if (!currentState.playing) {
          drawTrace();
        }
      });
      traceCanvas.addEventListener('mouseleave', function () {
        hoverInfo = null;
        if (!currentState.playing) {
          drawTrace();
        }
      });
    }

    /**
     * Draw diagonal hatch pattern inside a stall rectangle
     */
    function drawStallBubble(x, y, w, h, label) {
      if (w < 2) return;
      ctx.save();
      ctx.fillStyle = COLORS.stallFill;
      ctx.fillRect(x, y, w, h);

      // Clip for diagonal hatch
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      ctx.strokeStyle = COLORS.stallStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let hx = x - h; hx < x + w + h; hx += 6) {
        ctx.moveTo(hx, y + h);
        ctx.lineTo(hx + h, y);
      }
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = COLORS.stallStroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));

      if (w >= 34 && label) {
        ctx.fillStyle = '#4B5563';
        ctx.font = '600 8.5px ' + FONT_MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
      }
    }

    /**
     * Draw a solid hardware execution span
     */
    function drawSpan(x, y, w, h, fill, label, textColor) {
      if (w < 1.5) return;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
      if (w >= 28 && label) {
        ctx.fillStyle = textColor || '#FFFFFF';
        ctx.font = '600 8.5px ' + FONT_MONO;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + 4, y + h / 2 + 0.5);
      }
    }

    /**
     * Render the 8-chip x 3-track Perfetto/XLA hardware execution trace
     */
    function drawTrace() {
      if (!ctx || !traceCanvas) return;

      const W = canvasWidth;
      const H = canvasHeight;

      // Clear background
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, W, H);

      const headerH = 30;
      const footerH = 22;
      const gutterW = Math.min(118, Math.max(88, Math.floor(W * 0.14)));
      const timelineX = gutterW;
      const timelineW = Math.max(120, W - gutterW - 12);
      const bodyH = Math.max(240, H - headerH - footerH);

      const numChips = 8;
      const chipH = bodyH / numChips;
      const trackPadY = 2;
      const trackH = Math.max(4, Math.floor((chipH - 8) / 3));

      // Header bar (time ruler + mode badge)
      ctx.fillStyle = COLORS.bgHeader;
      ctx.fillRect(0, 0, W, headerH);
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, headerH + 0.5);
      ctx.lineTo(W, headerH + 0.5);
      ctx.stroke();

      // Left gutter header label
      ctx.fillStyle = COLORS.ink;
      ctx.font = '600 10px ' + FONT_MONO;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('TRACE / 8 CHIPS', 10, headerH / 2);

      // Time ticks across timeline
      const windowCycles = 16; // visible cycle window
      const pxPerCycle = timelineW / windowCycles;
      const phaseOffset = scrollPhase % 1;
      const baseCycle = Math.floor(scrollPhase);

      ctx.font = '500 9.5px ' + FONT_MONO;
      ctx.textBaseline = 'middle';

      for (let c = 0; c <= windowCycles + 1; c++) {
        const x = timelineX + (c - phaseOffset) * pxPerCycle;
        if (x < timelineX || x > timelineX + timelineW) continue;

        ctx.strokeStyle = COLORS.borderSubtle;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, headerH);
        ctx.lineTo(Math.round(x) + 0.5, headerH + bodyH);
        ctx.stroke();

        if (c % 2 === 0) {
          ctx.strokeStyle = COLORS.border;
          ctx.beginPath();
          ctx.moveTo(Math.round(x) + 0.5, headerH - 6);
          ctx.lineTo(Math.round(x) + 0.5, headerH);
          ctx.stroke();

          ctx.fillStyle = COLORS.inkMuted;
          ctx.textAlign = 'left';
          ctx.fillText('C' + String(baseCycle + c).padStart(3, '0'), x + 3, headerH / 2);
        }
      }

      // Draw each chip row (8 chips x 3 tracks)
      const labels = telemetry.spec.chipLabels;
      const period = 4.0; // cycles per macro-iteration

      for (let chip = 0; chip < numChips; chip++) {
        const chipTop = headerH + chip * chipH;

        // Subtle alternating chip band
        if (chip % 2 === 1) {
          ctx.fillStyle = COLORS.bgAlt;
          ctx.fillRect(0, chipTop, W, chipH);
        }

        // Chip separator line
        ctx.strokeStyle = COLORS.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(chipTop + chipH) + 0.5);
        ctx.lineTo(W, Math.round(chipTop + chipH) + 0.5);
        ctx.stroke();

        // Left gutter chip label
        ctx.fillStyle = COLORS.ink;
        ctx.font = '600 10px ' + FONT_MONO;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[chip], 10, chipTop + chipH * 0.36);

        // Sub-track micro labels in gutter
        ctx.fillStyle = COLORS.inkMuted;
        ctx.font = '500 8px ' + FONT_MONO;
        ctx.fillText('MXU·HBM·ICI', 10, chipTop + chipH * 0.72);

        // Track Y positions
        const yMxu = chipTop + 4;
        const yHbm = yMxu + trackH + trackPadY;
        const yIci = yHbm + trackH + trackPadY;

        // Slight per-chip ring skew so Ring All-Reduce / All-Gather ripples visibly
        const ringSkew = (chip * 0.14) % period;

        // Render repeating macro-iterations across visible window
        const startIter = Math.floor((scrollPhase - period) / period);
        const endIter = Math.ceil((scrollPhase + windowCycles + period) / period);

        ctx.save();
        ctx.beginPath();
        ctx.rect(timelineX, chipTop, timelineW, chipH);
        ctx.clip();

        for (let iter = startIter; iter <= endIter; iter++) {
          const iterStartCycle = iter * period + ringSkew;
          const iterX = timelineX + (iterStartCycle - scrollPhase) * pxPerCycle;
          const iterW = period * pxPerCycle;

          // Compute duty-cycle fractions based on physics model
          const mxuFrac = Math.max(0.18, Math.min(0.92, telemetry.mxuUtil / 100));
          const stallFrac = Math.max(0.04, 1 - mxuFrac - 0.04);

          if (telemetry.isGpuCompare) {
            // GPU Compare: Compute -> Multi-hop Leaf-Spine Switch Stall Bubble
            const compW = iterW * mxuFrac;
            const swW = iterW * stallFrac;

            drawSpan(iterX, yMxu, compW, trackH, COLORS.mxu, 'MXU');
            drawStallBubble(iterX + compW + 1, yMxu, swW - 2, trackH, 'SW HOP');

            // HBM load precedes compute
            drawSpan(iterX, yHbm, compW * 0.72, trackH, COLORS.hbm, 'HBM');
            // Network/Switch collective occupies ICI track in fragmented hops
            drawSpan(iterX + compW * 0.55, yIci, swW + compW * 0.35, trackH, '#6B7280', 'LEAF-SPINE');
          } else if (telemetry.xlaOverlap) {
            // TPU7x + Topology-Aware ON + Batch >= 16: XLA Software Pipelining!
            // ICI & D2D overlap directly beneath active MXU Compute
            const compW = iterW * mxuFrac;
            const tinyBubbleW = iterW * Math.max(0, 1 - mxuFrac - 0.02);

            drawSpan(iterX, yMxu, compW, trackH, COLORS.mxu, 'MXU 256×256');
            if (tinyBubbleW > 4) {
              drawStallBubble(iterX + compW + 1, yMxu, tinyBubbleW - 2, trackH, '');
            }

            // HBM3E prefetch/store
            const hbmW = iterW * Math.min(0.88, telemetry.hbmUsed / telemetry.hbmPeak);
            drawSpan(iterX, yHbm, hbmW, trackH, COLORS.hbm, 'HBM3E');

            // Overlapping ICI + D2D burst underneath MXU!
            const d2dW = iterW * 0.34;
            const iciW = iterW * (telemetry.iciSat / 100) * 0.56;
            drawSpan(iterX + iterW * 0.08, yIci, d2dW, trackH, COLORS.d2d, 'D2D');
            drawSpan(iterX + iterW * 0.08 + d2dW + 2, yIci, iciW, trackH, COLORS.ici, 'ICI');
          } else {
            // Memory-bound (low batch), 2D/3D torus, or TPU7x naive sharding (ICI bottleneck)
            const compW = iterW * mxuFrac;
            const stallW = iterW * stallFrac;
            const stallLabel =
              telemetry.bottleneck === 'hbm'
                ? 'HBM STALL'
                : telemetry.bottleneck === 'ici'
                  ? 'ICI STALL'
                  : 'STALL';

            drawSpan(iterX, yMxu, compW, trackH, COLORS.mxu, 'MXU');
            drawStallBubble(iterX + compW + 1, yMxu, stallW - 2, trackH, stallLabel);

            // HBM track
            const hbmW = iterW * Math.min(0.92, (telemetry.hbmUsed / telemetry.hbmPeak) * 0.9);
            drawSpan(iterX, yHbm, hbmW, trackH, COLORS.hbm, 'HBM');

            // ICI track (+ D2D if tpu7x)
            const iciW = iterW * Math.min(0.92, (telemetry.iciSat / 100) * 0.85);
            if (telemetry.isTpu7x) {
              // Naive sharding: tiny D2D, saturated external ICI
              drawSpan(iterX + compW * 0.25, yIci, iterW * 0.10, trackH, COLORS.d2d, '');
              drawSpan(iterX + compW * 0.25 + iterW * 0.12, yIci, iciW, trackH, COLORS.ici, 'ICI SAT');
            } else {
              drawSpan(iterX + compW * 0.3, yIci, iciW, trackH, COLORS.ici, 'ICI');
            }
          }
        }

        ctx.restore();
      }

      // Gutter vertical divider
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gutterW + 0.5, 0);
      ctx.lineTo(gutterW + 0.5, headerH + bodyH);
      ctx.stroke();

      // Playhead line
      const playheadX = timelineX + timelineW * 0.25;
      ctx.strokeStyle = COLORS.playhead;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(playheadX, headerH);
      ctx.lineTo(playheadX, headerH + bodyH);
      ctx.stroke();

      // Footer legend & pipeline status
      const footerY = headerH + bodyH;
      ctx.fillStyle = COLORS.bgHeader;
      ctx.fillRect(0, footerY, W, footerH);
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, footerY + 0.5);
      ctx.lineTo(W, footerY + 0.5);
      ctx.stroke();

      const legendItems = [
        { color: COLORS.mxu, label: 'MXU 256×256' },
        { color: COLORS.hbm, label: 'HBM3E Load/Store' },
        { color: COLORS.ici, label: 'ICI Send/Recv' }
      ];
      if (telemetry.isTpu7x) {
        legendItems.push({ color: COLORS.d2d, label: 'D2D Burst' });
      }
      legendItems.push({ color: COLORS.stallStroke, label: 'Stall Bubble', hatch: true });

      let lx = 10;
      const ly = footerY + footerH / 2;
      ctx.font = '500 9.5px ' + FONT_MONO;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < legendItems.length; i++) {
        const item = legendItems[i];
        if (item.hatch) {
          ctx.fillStyle = COLORS.stallFill;
          ctx.fillRect(lx, ly - 4, 9, 8);
          ctx.strokeStyle = COLORS.stallStroke;
          ctx.strokeRect(lx + 0.5, ly - 3.5, 8, 7);
        } else {
          ctx.fillStyle = item.color;
          ctx.fillRect(lx, ly - 4, 9, 8);
        }
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(item.label, lx + 13, ly + 0.5);
        lx += ctx.measureText(item.label).width + 26;
      }

      // Right-aligned status badge in footer
      const statusText = telemetry.isGpuCompare
        ? 'MODE: LEAF-SPINE SWITCH COMPARE'
        : telemetry.xlaOverlap
          ? 'XLA PIPELINING: OVERLAPPED'
          : 'BOTTLENECK: ' + telemetry.bottleneck.toUpperCase();
      ctx.fillStyle = telemetry.xlaOverlap ? COLORS.mxuDark : COLORS.inkMuted;
      ctx.textAlign = 'right';
      ctx.fillText(statusText, W - 10, ly + 0.5);

      // Subtle hover readout
      if (hoverInfo && hoverInfo.x > timelineX && hoverInfo.y > headerH && hoverInfo.y < footerY) {
        const hoveredChipIdx = Math.min(
          numChips - 1,
          Math.max(0, Math.floor((hoverInfo.y - headerH) / chipH))
        );
        const relY = hoverInfo.y - (headerH + hoveredChipIdx * chipH);
        const trackName = relY < 4 + trackH ? 'MXU Compute' : relY < 6 + trackH * 2 ? 'HBM3E DMA' : 'ICI / D2D';
        const tip = labels[hoveredChipIdx] + ' · ' + trackName;
        ctx.font = '600 9.5px ' + FONT_MONO;
        const tw = ctx.measureText(tip).width + 14;
        const tx = Math.min(W - tw - 6, Math.max(timelineX + 4, hoverInfo.x + 10));
        const ty = Math.max(headerH + 4, hoverInfo.y - 22);
        ctx.fillStyle = 'rgba(24, 24, 24, 0.92)';
        ctx.fillRect(tx, ty, tw, 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tip, tx + 7, ty + 9.5);
      }
    }

    // Animation loop
    function tick(ts) {
      if (!lastTimestamp) lastTimestamp = ts;
      const dt = Math.min(0.1, (ts - lastTimestamp) / 1000);
      lastTimestamp = ts;

      if (currentState.playing) {
        // Advance smooth trace scroll (faster at higher batch efficiency)
        const speed = telemetry.isGpuCompare ? 1.8 : 2.6;
        scrollPhase += dt * speed;
        drawTrace();
      }
      window.requestAnimationFrame(tick);
    }

    // Subscribe to window.TPUVis updates from sim.js or self
    api.subscribe(function (nextState) {
      syncDOM(nextState);
      drawTrace();
    });

    // Initial sync & render
    syncDOM(currentState);
    resizeTraceCanvas();
    window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHUD);
  } else {
    initHUD();
  }
})();
